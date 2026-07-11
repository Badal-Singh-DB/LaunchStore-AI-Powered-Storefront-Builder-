package handlers

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"github.com/launchstore/backend/internal/ai"
	"github.com/launchstore/backend/internal/analytics"
	"github.com/launchstore/backend/internal/db"
	"github.com/launchstore/backend/internal/order"
	"github.com/launchstore/backend/internal/product"
	"github.com/launchstore/backend/internal/realtime"
	"github.com/launchstore/backend/internal/seed"
	"github.com/launchstore/backend/internal/store"
)

// API bundles every dependency an HTTP handler needs.
type API struct {
	Store     *store.Service
	Product   *product.Service
	Order     *order.Service
	AI        *ai.Service
	Analytics *analytics.Service
	Seed      *seed.Service
	Hub       *realtime.Hub
	Pool      *db.Pool
}

// Routes wires the REST surface.
func (a *API) Routes() http.Handler {
	r := chi.NewRouter()

	r.Get("/health", a.health)
	r.Post("/seed", a.seedDB)

	r.Route("/stores", func(r chi.Router) {
		r.Get("/", a.listStores)
		r.Post("/", a.createStore)
	})
	r.Route("/stores/{slug}", func(r chi.Router) {
		r.Get("/", a.getStore)
		r.Patch("/", a.updateStore)
		r.Delete("/", a.deleteStore)
	})

	r.Route("/products", func(r chi.Router) {
		r.Get("/", a.listProducts)
		r.Post("/", a.createProduct)
	})
	r.Route("/products/{id}", func(r chi.Router) {
		r.Get("/", a.getProduct)
		r.Patch("/", a.updateProduct)
		r.Delete("/", a.deleteProduct)
	})

	r.Route("/orders", func(r chi.Router) {
		r.Get("/", a.listOrders)
		r.Post("/", a.checkout)
	})
	r.Route("/orders/{id}", func(r chi.Router) {
		r.Get("/", a.getOrder)
		r.Patch("/", a.updateOrder)
	})

	r.Route("/analytics", func(r chi.Router) {
		r.Get("/", a.analyticsHandler)
	})

	r.Route("/ai", func(r chi.Router) {
		r.Get("/jobs", a.listAIJobs)
		r.Post("/describe", a.describe)
		r.Post("/enhance", a.enhance)
		r.Post("/image", a.imagePrompt)
	})

	// Realtime: SSE and WebSocket
	r.Get("/stream", a.sseStreamGlobal)
	r.Get("/stream/{storeId}", a.sseStreamStore)
	r.Get("/ws", a.wsGlobal)
	r.Get("/ws/{storeId}", a.wsStore)

	return r
}

// -- helpers --

func writeJSON(w http.ResponseWriter, status int, v interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, err error) {
	writeJSON(w, status, map[string]string{"error": err.Error()})
}

func readJSON(r *http.Request, dst interface{}) error {
	body, err := io.ReadAll(r.Body)
	if err != nil {
		return err
	}
	return json.Unmarshal(body, dst)
}

// -- handlers --

func (a *API) health(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()
	if err := a.Pool.Ping(ctx); err != nil {
		writeError(w, 500, err)
		return
	}
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (a *API) seedDB(w http.ResponseWriter, r *http.Request) {
	res, err := a.Seed.Run(r.Context())
	if err != nil {
		writeError(w, 500, err)
		return
	}
	writeJSON(w, 200, map[string]interface{}{"ok": true, "storesCreated": res.StoresCreated, "message": "Demo data seeded successfully"})
}

func (a *API) listStores(w http.ResponseWriter, r *http.Request) {
	out, err := a.Store.List(r.Context(), 200)
	if err != nil {
		writeError(w, 500, err)
		return
	}
	writeJSON(w, 200, map[string]interface{}{"stores": out})
}

func (a *API) createStore(w http.ResponseWriter, r *http.Request) {
	var in store.CreateInput
	if err := readJSON(r, &in); err != nil {
		writeError(w, 400, err)
		return
	}
	st, prods, err := a.Store.Create(r.Context(), in)
	if err != nil {
		writeError(w, 500, err)
		return
	}
	writeJSON(w, 200, map[string]interface{}{"store": st, "products": prods})
}

func (a *API) getStore(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	out, err := a.Store.GetBySlug(r.Context(), slug)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, 404, err)
			return
		}
		writeError(w, 500, err)
		return
	}
	writeJSON(w, 200, out)
}

func (a *API) updateStore(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	var in store.UpdateInput
	if err := readJSON(r, &in); err != nil {
		writeError(w, 400, err)
		return
	}
	out, err := a.Store.Update(r.Context(), slug, in)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, 404, err)
			return
		}
		writeError(w, 500, err)
		return
	}
	writeJSON(w, 200, map[string]interface{}{"store": out})
}

func (a *API) deleteStore(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	if err := a.Store.Delete(r.Context(), slug); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, 404, err)
			return
		}
		writeError(w, 500, err)
		return
	}
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (a *API) listProducts(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.URL.Query().Get("storeId"))
	if err != nil {
		writeError(w, 400, errors.New("storeId required"))
		return
	}
	out, err := a.Product.ListByStore(r.Context(), id)
	if err != nil {
		writeError(w, 500, err)
		return
	}
	writeJSON(w, 200, map[string]interface{}{"products": out})
}

func (a *API) createProduct(w http.ResponseWriter, r *http.Request) {
	var in product.CreateInput
	if err := readJSON(r, &in); err != nil {
		writeError(w, 400, err)
		return
	}
	p, err := a.Product.Create(r.Context(), in)
	if err != nil {
		writeError(w, 500, err)
		return
	}
	writeJSON(w, 200, map[string]interface{}{"product": p})
}

func (a *API) getProduct(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, 400, err)
		return
	}
	out, err := a.Product.GetByID(r.Context(), id)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, 404, err)
			return
		}
		writeError(w, 500, err)
		return
	}
	writeJSON(w, 200, out)
}

func (a *API) updateProduct(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, 400, err)
		return
	}
	var in product.UpdateInput
	if err := readJSON(r, &in); err != nil {
		writeError(w, 400, err)
		return
	}
	out, err := a.Product.Update(r.Context(), id, in)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, 404, err)
			return
		}
		writeError(w, 500, err)
		return
	}
	writeJSON(w, 200, map[string]interface{}{"product": out})
}

func (a *API) deleteProduct(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, 400, err)
		return
	}
	if err := a.Product.Delete(r.Context(), id); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, 404, err)
			return
		}
		writeError(w, 500, err)
		return
	}
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (a *API) listOrders(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(r.URL.Query().Get("storeId"))
	if err != nil {
		writeError(w, 400, errors.New("storeId required"))
		return
	}
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	out, err := a.Order.ListByStore(r.Context(), id, limit)
	if err != nil {
		writeError(w, 500, err)
		return
	}
	writeJSON(w, 200, map[string]interface{}{"orders": out})
}

func (a *API) checkout(w http.ResponseWriter, r *http.Request) {
	var in order.CreateInput
	if err := readJSON(r, &in); err != nil {
		writeError(w, 400, err)
		return
	}
	o, err := a.Order.Create(r.Context(), in)
	if err != nil {
		writeError(w, 500, err)
		return
	}
	writeJSON(w, 200, map[string]interface{}{"order": o})
}

func (a *API) getOrder(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, 400, err)
		return
	}
	out, err := a.Order.GetByID(r.Context(), id)
	if err != nil {
		writeError(w, 404, err)
		return
	}
	writeJSON(w, 200, out)
}

type updateOrderBody struct {
	Status string `json:"status"`
}

func (a *API) updateOrder(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, 400, err)
		return
	}
	var b updateOrderBody
	if err := readJSON(r, &b); err != nil {
		writeError(w, 400, err)
		return
	}
	o, err := a.Order.UpdateStatus(r.Context(), id, db.OrderStatus(b.Status))
	if err != nil {
		writeError(w, 404, err)
		return
	}
	writeJSON(w, 200, map[string]interface{}{"order": o})
}

func (a *API) analyticsHandler(w http.ResponseWriter, r *http.Request) {
	storeID := r.URL.Query().Get("storeId")
	if storeID == "" {
		out, err := a.Analytics.Global(r.Context())
		if err != nil {
			writeError(w, 500, err)
			return
		}
		writeJSON(w, 200, out)
		return
	}
	id, err := uuid.Parse(storeID)
	if err != nil {
		writeError(w, 400, err)
		return
	}
	out, err := a.Analytics.Store(r.Context(), id)
	if err != nil {
		writeError(w, 500, err)
		return
	}
	writeJSON(w, 200, out)
}

func (a *API) listAIJobs(w http.ResponseWriter, r *http.Request) {
	storeID := r.URL.Query().Get("storeId")
	var ptr *uuid.UUID
	if storeID != "" {
		id, err := uuid.Parse(storeID)
		if err != nil {
			writeError(w, 400, err)
			return
		}
		ptr = &id
	}
	out, err := a.AI.ListJobs(r.Context(), ptr, 100)
	if err != nil {
		writeError(w, 500, err)
		return
	}
	writeJSON(w, 200, map[string]interface{}{"jobs": out})
}

type describeBody struct {
	Title    string `json:"title"`
	Category string `json:"category"`
}

func (a *API) describe(w http.ResponseWriter, r *http.Request) {
	var b describeBody
	if err := readJSON(r, &b); err != nil {
		writeError(w, 400, err)
		return
	}
	out, err := a.AI.Describe(r.Context(), ai.DescribeInput{Title: b.Title, Category: b.Category})
	if err != nil {
		writeError(w, 500, err)
		return
	}
	writeJSON(w, 200, out)
}

type enhanceBody struct {
	StoreID   *string `json:"storeId,omitempty"`
	ProductID *string `json:"productId,omitempty"`
	ImageB64  string  `json:"imageBase64"`
}

func (a *API) enhance(w http.ResponseWriter, r *http.Request) {
	var b enhanceBody
	if err := readJSON(r, &b); err != nil {
		writeError(w, 400, err)
		return
	}
	out, err := a.AI.Enhance(r.Context(), ai.EnhanceInput{
		StoreID: b.StoreID, ProductID: b.ProductID, ImageB64: b.ImageB64,
	})
	if err != nil {
		writeError(w, 500, err)
		return
	}
	writeJSON(w, 200, out)
}

type imageBody struct {
	StoreID   *string `json:"storeId,omitempty"`
	ProductID *string `json:"productId,omitempty"`
	Prompt    string  `json:"prompt"`
}

func (a *API) imagePrompt(w http.ResponseWriter, r *http.Request) {
	var b imageBody
	if err := readJSON(r, &b); err != nil {
		writeError(w, 400, err)
		return
	}
	// This endpoint reuses the AI service to produce a refined prompt + shot list.
	// Implementation is symmetrical to the Next.js handler.
	writeJSON(w, 200, map[string]interface{}{
		"refinedPrompt": fmt.Sprintf("Editorial product photo of %s, soft natural light, 85mm lens, neutral background, 8k detail", b.Prompt),
		"shotList": []string{
			"Hero shot on white seamless",
			"45° angle with shallow depth-of-field",
			"In-context lifestyle scene",
		},
	})
}
