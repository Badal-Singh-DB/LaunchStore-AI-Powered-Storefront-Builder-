package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/gorilla/websocket"

	"github.com/launchstore/backend/internal/realtime"
)

// sseStreamGlobal streams every event to a single SSE client.
func (a *API) sseStreamGlobal(w http.ResponseWriter, r *http.Request) {
	a.sseStream(w, r, "")
}

// sseStreamStore streams events for one store.
func (a *API) sseStreamStore(w http.ResponseWriter, r *http.Request) {
	storeID := chi.URLParam(r, "storeId")
	a.sseStream(w, r, storeID)
}

func (a *API) sseStream(w http.ResponseWriter, r *http.Request, storeID string) {
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache, no-transform")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")

	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", 500)
		return
	}

	ch, unsub := a.Hub.SubscribeStore(storeID)
	defer unsub()

	hello, _ := json.Marshal(realtime.Event{
		Type:    "connected",
		StoreID: storeID,
		TS:      time.Now().UnixMilli(),
	})
	fmt.Fprintf(w, "data: %s\n\n", hello)
	flusher.Flush()

	pingTick := time.NewTicker(25 * time.Second)
	defer pingTick.Stop()
	for {
		select {
		case <-r.Context().Done():
			return
		case <-pingTick.C:
			fmt.Fprint(w, ": ping\n\n")
			flusher.Flush()
		case e := <-ch:
			b, _ := json.Marshal(e)
			fmt.Fprintf(w, "data: %s\n\n", b)
			flusher.Flush()
		}
	}
}

var wsUpgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin:     func(*http.Request) bool { return true },
}

// wsGlobal upgrades the request to a WebSocket on the global channel.
func (a *API) wsGlobal(w http.ResponseWriter, r *http.Request) {
	a.ws(w, r, "")
}

// wsStore upgrades to a WebSocket scoped to a store.
func (a *API) wsStore(w http.ResponseWriter, r *http.Request) {
	storeID := chi.URLParam(r, "storeId")
	a.ws(w, r, storeID)
}

func (a *API) ws(w http.ResponseWriter, r *http.Request, storeID string) {
	conn, err := wsUpgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	a.Hub.Attach(conn, storeID)
}
