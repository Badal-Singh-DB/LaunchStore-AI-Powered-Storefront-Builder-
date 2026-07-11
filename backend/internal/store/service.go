package store

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/launchstore/backend/internal/ai"
	"github.com/launchstore/backend/internal/db"
	"github.com/launchstore/backend/internal/realtime"
)

// Service is the store-domain business logic.
type Service struct {
	pool *db.Pool
	ai   *ai.Client
	hub  *realtime.Hub
}

func NewService(pool *db.Pool, a *ai.Client, hub *realtime.Hub) *Service {
	return &Service{pool: pool, ai: a, hub: hub}
}

// StoreWithMetrics is a Store enriched with counts and revenue.
type StoreWithMetrics struct {
	db.Store
	ProductCount int `json:"productCount"`
	OrderCount   int `json:"orderCount"`
	RevenueCents int `json:"revenueCents"`
}

// List returns the most recent stores with counts.
func (s *Service) List(ctx context.Context, limit int) ([]StoreWithMetrics, error) {
	if limit <= 0 {
		limit = 200
	}
	rows, err := s.pool.Query(ctx, `
		SELECT s.id, s.slug, s.name, s.tagline, s.description, s.brand_prompt,
		       s.logo_url, s.cover_url, s.primary_color, s.accent_color,
		       s.background_color, s.text_color, s.font_heading, s.font_body,
		       s.currency, s.contact_email, s.instagram, s.twitter,
		       s.is_published, s.ai_generated, s.created_at, s.updated_at,
		       COALESCE(pc.cnt, 0) AS product_count,
		       COALESCE(oc.cnt, 0) AS order_count,
		       COALESCE(oc.rev, 0) AS revenue_cents
		FROM stores s
		LEFT JOIN (
			SELECT store_id, COUNT(*) AS cnt FROM products GROUP BY store_id
		) pc ON pc.store_id = s.id
		LEFT JOIN (
			SELECT store_id, COUNT(*) AS cnt, COALESCE(SUM(total_cents), 0) AS rev
			FROM orders GROUP BY store_id
		) oc ON oc.store_id = s.id
		ORDER BY s.created_at DESC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []StoreWithMetrics
	for rows.Next() {
		var swm StoreWithMetrics
		if err := rows.Scan(
			&swm.ID, &swm.Slug, &swm.Name, &swm.Tagline, &swm.Description, &swm.BrandPrompt,
			&swm.LogoURL, &swm.CoverURL, &swm.PrimaryColor, &swm.AccentColor,
			&swm.BackgroundColor, &swm.TextColor, &swm.FontHeading, &swm.FontBody,
			&swm.Currency, &swm.ContactEmail, &swm.Instagram, &swm.Twitter,
			&swm.IsPublished, &swm.AIGenerated, &swm.CreatedAt, &swm.UpdatedAt,
			&swm.ProductCount, &swm.OrderCount, &swm.RevenueCents,
		); err != nil {
			return nil, err
		}
		out = append(out, swm)
	}
	return out, rows.Err()
}

// GetBySlug returns a single store with its products and recent orders.
type StoreDetail struct {
	Store        db.Store     `json:"store"`
	Products     []db.Product `json:"products"`
	RecentOrders []RecentOrder `json:"recentOrders"`
}

type RecentOrder struct {
	ID            uuid.UUID `json:"id"`
	OrderNumber   string    `json:"orderNumber"`
	CustomerEmail string    `json:"customerEmail"`
	TotalCents    int       `json:"totalCents"`
	Status        string    `json:"status"`
	CreatedAt     time.Time `json:"createdAt"`
}

func (s *Service) GetBySlug(ctx context.Context, slug string) (*StoreDetail, error) {
	var st db.Store
	err := s.pool.QueryRow(ctx, `
		SELECT id, slug, name, tagline, description, brand_prompt, logo_url, cover_url,
		       primary_color, accent_color, background_color, text_color,
		       font_heading, font_body, currency, contact_email, instagram, twitter,
		       is_published, ai_generated, created_at, updated_at
		FROM stores WHERE slug = $1
	`, slug).Scan(
		&st.ID, &st.Slug, &st.Name, &st.Tagline, &st.Description, &st.BrandPrompt,
		&st.LogoURL, &st.CoverURL, &st.PrimaryColor, &st.AccentColor,
		&st.BackgroundColor, &st.TextColor, &st.FontHeading, &st.FontBody,
		&st.Currency, &st.ContactEmail, &st.Instagram, &st.Twitter,
		&st.IsPublished, &st.AIGenerated, &st.CreatedAt, &st.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}

	products, err := s.listProducts(ctx, st.ID)
	if err != nil {
		return nil, err
	}
	orders, err := s.listRecentOrders(ctx, st.ID, 5)
	if err != nil {
		return nil, err
	}
	return &StoreDetail{Store: st, Products: products, RecentOrders: orders}, nil
}

func (s *Service) listProducts(ctx context.Context, storeID uuid.UUID) ([]db.Product, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, store_id, title, handle, description, price_cents, compare_at_cents,
		       currency, sku, inventory, track_inventory, image_url, gallery_urls,
		       tags, variants, status, is_featured, ai_enhanced, created_at, updated_at
		FROM products WHERE store_id = $1 AND status = 'active'
		ORDER BY created_at DESC
	`, storeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []db.Product
	for rows.Next() {
		var p db.Product
		if err := rows.Scan(
			&p.ID, &p.StoreID, &p.Title, &p.Handle, &p.Description, &p.PriceCents,
			&p.CompareAtCents, &p.Currency, &p.SKU, &p.Inventory, &p.TrackInventory,
			&p.ImageURL, &p.GalleryURLs, &p.Tags, &p.Variants, &p.Status,
			&p.IsFeatured, &p.AIEnhanced, &p.CreatedAt, &p.UpdatedAt,
		); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

func (s *Service) listRecentOrders(ctx context.Context, storeID uuid.UUID, limit int) ([]RecentOrder, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, order_number, customer_email, total_cents, status, created_at
		FROM orders WHERE store_id = $1
		ORDER BY created_at DESC LIMIT $2
	`, storeID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []RecentOrder
	for rows.Next() {
		var o RecentOrder
		if err := rows.Scan(&o.ID, &o.OrderNumber, &o.CustomerEmail, &o.TotalCents, &o.Status, &o.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, o)
	}
	return out, rows.Err()
}

// CreateInput is the payload for creating a new store.
type CreateInput struct {
	BrandPrompt string `json:"brandPrompt"`
	UseAI       bool   `json:"useAI"`
}

// Create generates (or scaffolds) a store and inserts it with starter products.
func (s *Service) Create(ctx context.Context, in CreateInput) (*db.Store, []db.Product, error) {
	if len(strings.TrimSpace(in.BrandPrompt)) < 8 {
		return nil, nil, errors.New("brandPrompt too short")
	}

	var (
		storeData *ai.GeneratedStore
		jobID     *uuid.UUID
	)
	if in.UseAI {
		id, err := s.recordAIJob(ctx, "store_generation", in.BrandPrompt, nil, nil)
		if err != nil {
			return nil, nil, err
		}
		jobID = &id
		start := time.Now()
		out, err := s.ai.GenerateStore(ctx, in.BrandPrompt)
		if err != nil {
			s.failAIJob(ctx, id, err)
			return nil, nil, err
		}
		dur := int(time.Since(start).Milliseconds())
		s.completeAIJob(ctx, id, out.StoreName, dur)
		storeData = out
	} else {
		storeData = &ai.GeneratedStore{
			StoreName:       in.BrandPrompt,
			Slug:            slugify(in.BrandPrompt),
			Tagline:         "New store",
			PrimaryColor:    "#0F172A",
			AccentColor:     "#6366F1",
			BackgroundColor: "#FFFFFF",
			TextColor:       "#0F172A",
			FontHeading:     "Inter",
			FontBody:        "Inter",
		}
	}

	slug := storeData.Slug
	if slug == "" {
		slug = slugify(storeData.StoreName)
	}
	slug = s.ensureUniqueSlug(ctx, slug)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, nil, err
	}
	defer tx.Rollback(ctx)

	var st db.Store
	err = tx.QueryRow(ctx, `
		INSERT INTO stores (slug, name, tagline, description, brand_prompt, primary_color, accent_color,
		                    background_color, text_color, font_heading, font_body, ai_generated, is_published)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,TRUE)
		RETURNING id, slug, name, tagline, description, brand_prompt, logo_url, cover_url,
		          primary_color, accent_color, background_color, text_color,
		          font_heading, font_body, currency, contact_email, instagram, twitter,
		          is_published, ai_generated, created_at, updated_at
	`, slug, storeData.StoreName, storeData.Tagline, storeData.Description, in.BrandPrompt,
		storeData.PrimaryColor, storeData.AccentColor, storeData.BackgroundColor, storeData.TextColor,
		storeData.FontHeading, storeData.FontBody, in.UseAI,
	).Scan(
		&st.ID, &st.Slug, &st.Name, &st.Tagline, &st.Description, &st.BrandPrompt,
		&st.LogoURL, &st.CoverURL, &st.PrimaryColor, &st.AccentColor,
		&st.BackgroundColor, &st.TextColor, &st.FontHeading, &st.FontBody,
		&st.Currency, &st.ContactEmail, &st.Instagram, &st.Twitter,
		&st.IsPublished, &st.AIGenerated, &st.CreatedAt, &st.UpdatedAt,
	)
	if err != nil {
		return nil, nil, err
	}

	products := make([]db.Product, 0, len(storeData.Products))
	for _, p := range storeData.Products {
		handle := p.Handle
		if handle == "" {
			handle = slugify(p.Title)
		}
		handle = handle + "-" + randomShort()
		var prod db.Product
		err := tx.QueryRow(ctx, `
			INSERT INTO products (store_id, title, handle, description, price_cents, tags, ai_enhanced, status, inventory)
			VALUES ($1,$2,$3,$4,$5,$6,TRUE,'active',100)
			RETURNING id, store_id, title, handle, description, price_cents, compare_at_cents,
			          currency, sku, inventory, track_inventory, image_url, gallery_urls,
			          tags, variants, status, is_featured, ai_enhanced, created_at, updated_at
		`, st.ID, p.Title, handle, p.Description, p.PriceCents, p.Tags,
		).Scan(
			&prod.ID, &prod.StoreID, &prod.Title, &prod.Handle, &prod.Description, &prod.PriceCents,
			&prod.CompareAtCents, &prod.Currency, &prod.SKU, &prod.Inventory, &prod.TrackInventory,
			&prod.ImageURL, &prod.GalleryURLs, &prod.Tags, &prod.Variants, &prod.Status,
			&prod.IsFeatured, &prod.AIEnhanced, &prod.CreatedAt, &prod.UpdatedAt,
		)
		if err != nil {
			return nil, nil, err
		}
		products = append(products, prod)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, nil, err
	}

	_ = jobID

	s.hub.PublishStore(realtime.Event{
		Type:    "store.updated",
		StoreID: st.ID.String(),
		Payload: map[string]interface{}{"slug": st.Slug, "name": st.Name},
	})
	return &st, products, nil
}

// UpdateInput is the set of patchable store fields.
type UpdateInput struct {
	Name            *string `json:"name,omitempty"`
	Tagline         *string `json:"tagline,omitempty"`
	Description     *string `json:"description,omitempty"`
	PrimaryColor    *string `json:"primaryColor,omitempty"`
	AccentColor     *string `json:"accentColor,omitempty"`
	BackgroundColor *string `json:"backgroundColor,omitempty"`
	TextColor       *string `json:"textColor,omitempty"`
	FontHeading     *string `json:"fontHeading,omitempty"`
	FontBody        *string `json:"fontBody,omitempty"`
	ContactEmail    *string `json:"contactEmail,omitempty"`
	Instagram       *string `json:"instagram,omitempty"`
	Twitter         *string `json:"twitter,omitempty"`
	IsPublished     *bool   `json:"isPublished,omitempty"`
	LogoURL         *string `json:"logoUrl,omitempty"`
	CoverURL        *string `json:"coverUrl,omitempty"`
}

// Update applies a partial patch to a store.
func (s *Service) Update(ctx context.Context, slug string, in UpdateInput) (*db.Store, error) {
	q := `UPDATE stores SET updated_at = NOW()`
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
	add("name", in.Name)
	add("tagline", in.Tagline)
	add("description", in.Description)
	add("primary_color", in.PrimaryColor)
	add("accent_color", in.AccentColor)
	add("background_color", in.BackgroundColor)
	add("text_color", in.TextColor)
	add("font_heading", in.FontHeading)
	add("font_body", in.FontBody)
	add("contact_email", in.ContactEmail)
	add("instagram", in.Instagram)
	add("twitter", in.Twitter)
	add("is_published", in.IsPublished)
	add("logo_url", in.LogoURL)
	add("cover_url", in.CoverURL)
	q += fmt.Sprintf(" WHERE slug = $%d RETURNING id", idx)
	args = append(args, slug)
	var id uuid.UUID
	if err := s.pool.QueryRow(ctx, q, args...).Scan(&id); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return s.getByID(ctx, id)
}

func (s *Service) getByID(ctx context.Context, id uuid.UUID) (*db.Store, error) {
	var st db.Store
	err := s.pool.QueryRow(ctx, `
		SELECT id, slug, name, tagline, description, brand_prompt, logo_url, cover_url,
		       primary_color, accent_color, background_color, text_color,
		       font_heading, font_body, currency, contact_email, instagram, twitter,
		       is_published, ai_generated, created_at, updated_at
		FROM stores WHERE id = $1
	`, id).Scan(
		&st.ID, &st.Slug, &st.Name, &st.Tagline, &st.Description, &st.BrandPrompt,
		&st.LogoURL, &st.CoverURL, &st.PrimaryColor, &st.AccentColor,
		&st.BackgroundColor, &st.TextColor, &st.FontHeading, &st.FontBody,
		&st.Currency, &st.ContactEmail, &st.Instagram, &st.Twitter,
		&st.IsPublished, &st.AIGenerated, &st.CreatedAt, &st.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &st, nil
}

// Delete removes a store and cascades to products/orders.
func (s *Service) Delete(ctx context.Context, slug string) error {
	tag, err := s.pool.Exec(ctx, `DELETE FROM stores WHERE slug = $1`, slug)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Service) ensureUniqueSlug(ctx context.Context, base string) string {
	slug := base
	for i := 0; i < 5; i++ {
		var exists bool
		_ = s.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM stores WHERE slug = $1)`, slug).Scan(&exists)
		if !exists {
			return slug
		}
		slug = base + "-" + randomShort()
	}
	return base + "-" + randomShort()
}

// ErrNotFound is returned when a record does not exist.
var ErrNotFound = errors.New("not found")

// -- helpers shared with other services --

// RecordAIJob persists a queued AI job and returns its ID.
func (s *Service) RecordAIJob(ctx context.Context, t db.AIJobType, prompt string, storeID, productID *uuid.UUID) (uuid.UUID, error) {
	return s.recordAIJob(ctx, string(t), prompt, storeID, productID)
}

func (s *Service) recordAIJob(ctx context.Context, t, prompt string, storeID, productID *uuid.UUID) (uuid.UUID, error) {
	var id uuid.UUID
	err := s.pool.QueryRow(ctx, `
		INSERT INTO ai_jobs (store_id, product_id, type, status, prompt, model)
		VALUES ($1, $2, $3, 'running', $4, $5)
		RETURNING id
	`, storeID, productID, t, prompt, s.aiModel(),
	).Scan(&id)
	return id, err
}

func (s *Service) failAIJob(ctx context.Context, id uuid.UUID, err error) {
	_, _ = s.pool.Exec(ctx, `UPDATE ai_jobs SET status='failed', error=$1 WHERE id=$2`, err.Error(), id)
}

func (s *Service) completeAIJob(ctx context.Context, id uuid.UUID, text string, durMs int) {
	_, _ = s.pool.Exec(ctx, `UPDATE ai_jobs SET status='completed', output_text=$1, duration_ms=$2 WHERE id=$3`, text, durMs, id)
}

func (s *Service) aiModel() string { return "qwen/qwen3.5-122b-a10b" }

func slugify(s string) string {
	s = strings.ToLower(s)
	var b strings.Builder
	prevDash := false
	for _, r := range s {
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			b.WriteRune(r)
			prevDash = false
		default:
			if !prevDash && b.Len() > 0 {
				b.WriteRune('-')
				prevDash = true
			}
		}
	}
	out := strings.TrimRight(b.String(), "-")
	if len(out) > 60 {
		out = out[:60]
	}
	return out
}

func randomShort() string {
	const chars = "abcdefghijklmnopqrstuvwxyz0123456789"
	b := make([]byte, 5)
	for i := range b {
		b[i] = chars[time.Now().UnixNano()%int64(len(chars))]
		time.Sleep(time.Nanosecond)
	}
	return string(b)
}
