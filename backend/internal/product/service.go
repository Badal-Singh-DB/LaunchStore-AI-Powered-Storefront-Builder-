package product

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/launchstore/backend/internal/ai"
	"github.com/launchstore/backend/internal/db"
	"github.com/launchstore/backend/internal/realtime"
	"github.com/launchstore/backend/internal/store"
)

// Service is the product-domain business logic.
type Service struct {
	pool *db.Pool
	ai   *ai.Client
	hub  *realtime.Hub
	storeSvc *store.Service
}

func NewService(pool *db.Pool, a *ai.Client, hub *realtime.Hub, s *store.Service) *Service {
	return &Service{pool: pool, ai: a, hub: hub, storeSvc: s}
}

// CreateInput is the payload for creating a new product.
type CreateInput struct {
	StoreID         string   `json:"storeId"`
	Title           string   `json:"title"`
	Description     *string  `json:"description,omitempty"`
	PriceCents      int      `json:"priceCents"`
	CompareAtCents  *int     `json:"compareAtCents,omitempty"`
	Currency        string   `json:"currency"`
	SKU             *string  `json:"sku,omitempty"`
	Inventory       int      `json:"inventory"`
	ImageURL        *string  `json:"imageUrl,omitempty"`
	GalleryURLs     []string `json:"galleryUrls"`
	Tags            []string `json:"tags"`
	Variants        []db.Variant `json:"variants"`
	Status          string   `json:"status"`
	IsFeatured      bool     `json:"isFeatured"`
	UseAI           bool     `json:"useAI"`
}

// Create inserts a product, optionally asking the AI for a description.
func (s *Service) Create(ctx context.Context, in CreateInput) (*db.Product, error) {
	storeID, err := uuid.Parse(in.StoreID)
	if err != nil {
		return nil, errors.New("invalid storeId")
	}
	desc := derefStr(in.Description)
	tags := in.Tags
	if in.UseAI && desc == "" {
		jobID, err := s.storeSvc.RecordAIJob(ctx, db.AIJobProductDescription, in.Title, &storeID, nil)
		if err == nil {
			start := time.Now()
			out, err := s.ai.EnhanceProductDescription(ctx, in.Title, firstOr(tags, "general"))
			if err == nil {
				desc = out.Description
				if len(tags) == 0 {
					tags = out.Tags
				}
				_, _ = s.pool.Exec(ctx, `UPDATE ai_jobs SET status='completed', output_text=$1, duration_ms=$2 WHERE id=$3`,
					desc, time.Since(start).Milliseconds(), jobID)
			} else {
				_, _ = s.pool.Exec(ctx, `UPDATE ai_jobs SET status='failed', error=$1 WHERE id=$2`, err.Error(), jobID)
			}
		}
	}
	handle := slugify(in.Title) + "-" + randomShort()
	var p db.Product
	err = s.pool.QueryRow(ctx, `
		INSERT INTO products (store_id, title, handle, description, price_cents, compare_at_cents, currency,
		                      sku, inventory, image_url, gallery_urls, tags, variants, status, is_featured, ai_enhanced)
		VALUES ($1,$2,$3,$4,$5,$6,COALESCE(NULLIF($7,''),'USD'),$8,$9,$10,$11,$12,$13,COALESCE(NULLIF($14,''),'active'),$15,$16)
		RETURNING id, store_id, title, handle, description, price_cents, compare_at_cents, currency,
		          sku, inventory, track_inventory, image_url, gallery_urls, tags, variants,
		          status, is_featured, ai_enhanced, created_at, updated_at
	`, storeID, in.Title, handle, desc, in.PriceCents, in.CompareAtCents, in.Currency,
		in.SKU, in.Inventory, in.ImageURL, in.GalleryURLs, tags, in.Variants, in.Status, in.IsFeatured, in.UseAI,
	).Scan(
		&p.ID, &p.StoreID, &p.Title, &p.Handle, &p.Description, &p.PriceCents, &p.CompareAtCents, &p.Currency,
		&p.SKU, &p.Inventory, &p.TrackInventory, &p.ImageURL, &p.GalleryURLs, &p.Tags, &p.Variants,
		&p.Status, &p.IsFeatured, &p.AIEnhanced, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	s.hub.PublishStore(realtime.Event{
		Type:    "product.created",
		StoreID: storeID.String(),
		Payload: map[string]interface{}{"id": p.ID.String(), "title": p.Title},
	})
	return &p, nil
}

// ListByStore returns all products for a given store.
func (s *Service) ListByStore(ctx context.Context, storeID uuid.UUID) ([]db.Product, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, store_id, title, handle, description, price_cents, compare_at_cents, currency,
		       sku, inventory, track_inventory, image_url, gallery_urls, tags, variants,
		       status, is_featured, ai_enhanced, created_at, updated_at
		FROM products WHERE store_id = $1 ORDER BY created_at DESC
	`, storeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []db.Product
	for rows.Next() {
		var p db.Product
		if err := rows.Scan(
			&p.ID, &p.StoreID, &p.Title, &p.Handle, &p.Description, &p.PriceCents, &p.CompareAtCents, &p.Currency,
			&p.SKU, &p.Inventory, &p.TrackInventory, &p.ImageURL, &p.GalleryURLs, &p.Tags, &p.Variants,
			&p.Status, &p.IsFeatured, &p.AIEnhanced, &p.CreatedAt, &p.UpdatedAt,
		); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// GetByID returns a single product joined with its store.
type ProductWithStore struct {
	Product db.Product `json:"product"`
	Store   db.Store   `json:"store"`
}

func (s *Service) GetByID(ctx context.Context, id uuid.UUID) (*ProductWithStore, error) {
	var out ProductWithStore
	err := s.pool.QueryRow(ctx, `
		SELECT p.id, p.store_id, p.title, p.handle, p.description, p.price_cents, p.compare_at_cents,
		       p.currency, p.sku, p.inventory, p.track_inventory, p.image_url, p.gallery_urls,
		       p.tags, p.variants, p.status, p.is_featured, p.ai_enhanced, p.created_at, p.updated_at,
		       s.id, s.slug, s.name, s.tagline, s.description, s.brand_prompt, s.logo_url, s.cover_url,
		       s.primary_color, s.accent_color, s.background_color, s.text_color,
		       s.font_heading, s.font_body, s.currency, s.contact_email, s.instagram, s.twitter,
		       s.is_published, s.ai_generated, s.created_at, s.updated_at
		FROM products p JOIN stores s ON s.id = p.store_id
		WHERE p.id = $1
	`, id).Scan(
		&out.Product.ID, &out.Product.StoreID, &out.Product.Title, &out.Product.Handle,
		&out.Product.Description, &out.Product.PriceCents, &out.Product.CompareAtCents, &out.Product.Currency,
		&out.Product.SKU, &out.Product.Inventory, &out.Product.TrackInventory, &out.Product.ImageURL,
		&out.Product.GalleryURLs, &out.Product.Tags, &out.Product.Variants, &out.Product.Status,
		&out.Product.IsFeatured, &out.Product.AIEnhanced, &out.Product.CreatedAt, &out.Product.UpdatedAt,
		&out.Store.ID, &out.Store.Slug, &out.Store.Name, &out.Store.Tagline, &out.Store.Description,
		&out.Store.BrandPrompt, &out.Store.LogoURL, &out.Store.CoverURL, &out.Store.PrimaryColor,
		&out.Store.AccentColor, &out.Store.BackgroundColor, &out.Store.TextColor, &out.Store.FontHeading,
		&out.Store.FontBody, &out.Store.Currency, &out.Store.ContactEmail, &out.Store.Instagram,
		&out.Store.Twitter, &out.Store.IsPublished, &out.Store.AIGenerated, &out.Store.CreatedAt, &out.Store.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, store.ErrNotFound
		}
		return nil, err
	}
	return &out, nil
}

// UpdateInput is the patchable product fields.
type UpdateInput struct {
	Title          *string   `json:"title,omitempty"`
	Description    *string   `json:"description,omitempty"`
	PriceCents     *int      `json:"priceCents,omitempty"`
	CompareAtCents *int      `json:"compareAtCents,omitempty"`
	Inventory      *int      `json:"inventory,omitempty"`
	TrackInventory *bool     `json:"trackInventory,omitempty"`
	ImageURL       *string   `json:"imageUrl,omitempty"`
	GalleryURLs    *[]string `json:"galleryUrls,omitempty"`
	Tags           *[]string `json:"tags,omitempty"`
	Variants       *[]db.Variant `json:"variants,omitempty"`
	Status         *string   `json:"status,omitempty"`
	IsFeatured     *bool     `json:"isFeatured,omitempty"`
	SKU            *string   `json:"sku,omitempty"`
}

// Update applies a partial patch.
func (s *Service) Update(ctx context.Context, id uuid.UUID, in UpdateInput) (*db.Product, error) {
	q := `UPDATE products SET updated_at = NOW()`
	args := []interface{}{}
	idx := 1
	add := func(col string, v interface{}) {
		if v == nil {
			return
		}
		q += fmt.Sprintf(", %s = $%d", col, idx)
		args = append(args, v)
		idx++
	}
	add("title", in.Title)
	add("description", in.Description)
	add("price_cents", in.PriceCents)
	add("compare_at_cents", in.CompareAtCents)
	add("inventory", in.Inventory)
	add("track_inventory", in.TrackInventory)
	add("image_url", in.ImageURL)
	add("gallery_urls", in.GalleryURLs)
	add("tags", in.Tags)
	add("variants", in.Variants)
	add("status", in.Status)
	add("is_featured", in.IsFeatured)
	add("sku", in.SKU)
	q += fmt.Sprintf(" WHERE id = $%d", idx)
	args = append(args, id)

	tag, err := s.pool.Exec(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() == 0 {
		return nil, store.ErrNotFound
	}
	p, err := s.getByID(ctx, id)
	if err != nil {
		return nil, err
	}
	s.hub.PublishStore(realtime.Event{
		Type:    "product.updated",
		StoreID: p.StoreID.String(),
		Payload: map[string]interface{}{"id": p.ID.String(), "title": p.Title},
	})
	if p.TrackInventory && p.Inventory <= 10 {
		s.hub.PublishStore(realtime.Event{
			Type:    "inventory.low",
			StoreID: p.StoreID.String(),
			Payload: map[string]interface{}{"id": p.ID.String(), "title": p.Title, "inventory": p.Inventory},
		})
	}
	return p, nil
}

func (s *Service) getByID(ctx context.Context, id uuid.UUID) (*db.Product, error) {
	var p db.Product
	err := s.pool.QueryRow(ctx, `
		SELECT id, store_id, title, handle, description, price_cents, compare_at_cents, currency,
		       sku, inventory, track_inventory, image_url, gallery_urls, tags, variants,
		       status, is_featured, ai_enhanced, created_at, updated_at
		FROM products WHERE id = $1
	`, id).Scan(
		&p.ID, &p.StoreID, &p.Title, &p.Handle, &p.Description, &p.PriceCents, &p.CompareAtCents, &p.Currency,
		&p.SKU, &p.Inventory, &p.TrackInventory, &p.ImageURL, &p.GalleryURLs, &p.Tags, &p.Variants,
		&p.Status, &p.IsFeatured, &p.AIEnhanced, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &p, nil
}

// Delete removes a product.
func (s *Service) Delete(ctx context.Context, id uuid.UUID) error {
	tag, err := s.pool.Exec(ctx, `DELETE FROM products WHERE id = $1`, id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return store.ErrNotFound
	}
	return nil
}

func derefStr(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}

func firstOr(s []string, def string) string {
	if len(s) > 0 {
		return s[0]
	}
	return def
}

func slugify(s string) string { return store.SlugifyPublic(s) }
func randomShort() string    { return store.RandomShortPublic() }
