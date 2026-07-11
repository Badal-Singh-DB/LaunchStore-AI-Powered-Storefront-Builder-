package order

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/launchstore/backend/internal/db"
	"github.com/launchstore/backend/internal/realtime"
)

// Service is the order-domain business logic.
type Service struct {
	pool *db.Pool
	hub  *realtime.Hub
}

func NewService(pool *db.Pool, hub *realtime.Hub) *Service {
	return &Service{pool: pool, hub: hub}
}

// ItemInput is a single line on a checkout.
type ItemInput struct {
	ProductID    string `json:"productId"`
	Quantity     int    `json:"quantity"`
	VariantLabel *string `json:"variantLabel,omitempty"`
}

// CreateInput is the full checkout payload.
type CreateInput struct {
	StoreID         string          `json:"storeId"`
	CustomerEmail   string          `json:"customerEmail"`
	CustomerName    string          `json:"customerName"`
	ShippingAddress db.ShippingAddress `json:"shippingAddress"`
	Items           []ItemInput     `json:"items"`
	PaymentMethod   string          `json:"paymentMethod"`
	Notes           *string         `json:"notes,omitempty"`
}

// Create builds an order, decrements inventory, and emits realtime events.
func (s *Service) Create(ctx context.Context, in CreateInput) (*db.Order, error) {
	storeID, err := uuid.Parse(in.StoreID)
	if err != nil {
		return nil, errors.New("invalid storeId")
	}
	if len(in.Items) == 0 {
		return nil, errors.New("cart is empty")
	}

	productIDs := make([]uuid.UUID, 0, len(in.Items))
	for _, it := range in.Items {
		id, err := uuid.Parse(it.ProductID)
		if err != nil {
			return nil, errors.New("invalid productId: " + it.ProductID)
		}
		productIDs = append(productIDs, id)
	}

	rows, err := s.pool.Query(ctx, `
		SELECT id, store_id, title, handle, description, price_cents, compare_at_cents, currency,
		       sku, inventory, track_inventory, image_url, gallery_urls, tags, variants,
		       status, is_featured, ai_enhanced, created_at, updated_at
		FROM products WHERE id = ANY($1)
	`, productIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	products := map[uuid.UUID]db.Product{}
	for rows.Next() {
		var p db.Product
		if err := rows.Scan(
			&p.ID, &p.StoreID, &p.Title, &p.Handle, &p.Description, &p.PriceCents, &p.CompareAtCents, &p.Currency,
			&p.SKU, &p.Inventory, &p.TrackInventory, &p.ImageURL, &p.GalleryURLs, &p.Tags, &p.Variants,
			&p.Status, &p.IsFeatured, &p.AIEnhanced, &p.CreatedAt, &p.UpdatedAt,
		); err != nil {
			return nil, err
		}
		products[p.ID] = p
	}
	if len(products) != len(productIDs) {
		return nil, errors.New("one or more products not found")
	}

	var subtotal int
	items := make([]db.OrderItem, 0, len(in.Items))
	for _, it := range in.Items {
		pid, _ := uuid.Parse(it.ProductID)
		p := products[pid]
		subtotal += p.PriceCents * it.Quantity
		items = append(items, db.OrderItem{
			ProductID:    p.ID,
			ProductTitle: p.Title,
			ProductImage: p.ImageURL,
			Quantity:     it.Quantity,
			PriceCents:   p.PriceCents,
			VariantLabel: it.VariantLabel,
		})
	}
	shipping := 0
	if subtotal < 5000 {
		shipping = 999
	}
	tax := int(float64(subtotal) * 0.08)
	total := subtotal + shipping + tax

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var order db.Order
	err = tx.QueryRow(ctx, `
		INSERT INTO orders (order_number, store_id, customer_email, customer_name, shipping_address,
		                    subtotal_cents, shipping_cents, tax_cents, total_cents, currency,
		                    status, payment_method, notes)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'USD','paid',$10,$11)
		RETURNING id, order_number, store_id, customer_email, customer_name, shipping_address,
		          subtotal_cents, shipping_cents, tax_cents, total_cents, currency, status,
		          payment_method, payment_intent, notes, created_at, updated_at
	`, generateOrderNumber(), storeID, in.CustomerEmail, in.CustomerName, in.ShippingAddress,
		subtotal, shipping, tax, total, in.PaymentMethod, in.Notes,
	).Scan(
		&order.ID, &order.OrderNumber, &order.StoreID, &order.CustomerEmail, &order.CustomerName,
		&order.ShippingAddress, &order.SubtotalCents, &order.ShippingCents, &order.TaxCents,
		&order.TotalCents, &order.Currency, &order.Status, &order.PaymentMethod, &order.PaymentIntent,
		&order.Notes, &order.CreatedAt, &order.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	for _, it := range items {
		_, err := tx.Exec(ctx, `
			INSERT INTO order_items (order_id, product_id, product_title, product_image, quantity, price_cents, variant_label)
			VALUES ($1,$2,$3,$4,$5,$6,$7)
		`, order.ID, it.ProductID, it.ProductTitle, it.ProductImage, it.Quantity, it.PriceCents, it.VariantLabel)
		if err != nil {
			return nil, err
		}
	}
	for _, it := range in.Items {
		pid, _ := uuid.Parse(it.ProductID)
		_, _ = tx.Exec(ctx, `UPDATE products SET inventory = GREATEST(inventory - $1, 0) WHERE id = $2`, it.Quantity, pid)
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	s.hub.PublishStore(realtime.Event{
		Type:    "order.created",
		StoreID: storeID.String(),
		Payload: map[string]interface{}{
			"id":            order.ID.String(),
			"orderNumber":   order.OrderNumber,
			"totalCents":    order.TotalCents,
			"customerEmail": order.CustomerEmail,
		},
	})
	s.hub.PublishStore(realtime.Event{
		Type:    "order.paid",
		StoreID: storeID.String(),
		Payload: map[string]interface{}{"id": order.ID.String(), "totalCents": order.TotalCents},
	})
	return &order, nil
}

// ListByStore returns the most recent orders for a store.
func (s *Service) ListByStore(ctx context.Context, storeID uuid.UUID, limit int) ([]db.Order, error) {
	if limit <= 0 {
		limit = 200
	}
	rows, err := s.pool.Query(ctx, `
		SELECT id, order_number, store_id, customer_email, customer_name, shipping_address,
		       subtotal_cents, shipping_cents, tax_cents, total_cents, currency, status,
		       payment_method, payment_intent, notes, created_at, updated_at
		FROM orders WHERE store_id = $1 ORDER BY created_at DESC LIMIT $2
	`, storeID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []db.Order
	for rows.Next() {
		var o db.Order
		if err := rows.Scan(
			&o.ID, &o.OrderNumber, &o.StoreID, &o.CustomerEmail, &o.CustomerName, &o.ShippingAddress,
			&o.SubtotalCents, &o.ShippingCents, &o.TaxCents, &o.TotalCents, &o.Currency, &o.Status,
			&o.PaymentMethod, &o.PaymentIntent, &o.Notes, &o.CreatedAt, &o.UpdatedAt,
		); err != nil {
			return nil, err
		}
		out = append(out, o)
	}
	return out, rows.Err()
}

// GetByID returns a single order and its line items.
type OrderDetail struct {
	Order db.Order     `json:"order"`
	Items []db.OrderItem `json:"items"`
}

func (s *Service) GetByID(ctx context.Context, id uuid.UUID) (*OrderDetail, error) {
	var o db.Order
	err := s.pool.QueryRow(ctx, `
		SELECT id, order_number, store_id, customer_email, customer_name, shipping_address,
		       subtotal_cents, shipping_cents, tax_cents, total_cents, currency, status,
		       payment_method, payment_intent, notes, created_at, updated_at
		FROM orders WHERE id = $1
	`, id).Scan(
		&o.ID, &o.OrderNumber, &o.StoreID, &o.CustomerEmail, &o.CustomerName, &o.ShippingAddress,
		&o.SubtotalCents, &o.ShippingCents, &o.TaxCents, &o.TotalCents, &o.Currency, &o.Status,
		&o.PaymentMethod, &o.PaymentIntent, &o.Notes, &o.CreatedAt, &o.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("order not found")
		}
		return nil, err
	}
	rows, err := s.pool.Query(ctx, `
		SELECT id, order_id, product_id, product_title, product_image, quantity, price_cents, variant_label
		FROM order_items WHERE order_id = $1
	`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var items []db.OrderItem
	for rows.Next() {
		var it db.OrderItem
		if err := rows.Scan(&it.ID, &it.OrderID, &it.ProductID, &it.ProductTitle, &it.ProductImage, &it.Quantity, &it.PriceCents, &it.VariantLabel); err != nil {
			return nil, err
		}
		items = append(items, it)
	}
	return &OrderDetail{Order: o, Items: items}, nil
}

// UpdateStatus changes an order's status and broadcasts the change.
func (s *Service) UpdateStatus(ctx context.Context, id uuid.UUID, status db.OrderStatus) (*db.Order, error) {
	tag, err := s.pool.Exec(ctx, `UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2`, status, id)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() == 0 {
		return nil, errors.New("order not found")
	}
	var o db.Order
	err = s.pool.QueryRow(ctx, `
		SELECT id, order_number, store_id, customer_email, customer_name, shipping_address,
		       subtotal_cents, shipping_cents, tax_cents, total_cents, currency, status,
		       payment_method, payment_intent, notes, created_at, updated_at
		FROM orders WHERE id = $1
	`, id).Scan(
		&o.ID, &o.OrderNumber, &o.StoreID, &o.CustomerEmail, &o.CustomerName, &o.ShippingAddress,
		&o.SubtotalCents, &o.ShippingCents, &o.TaxCents, &o.TotalCents, &o.Currency, &o.Status,
		&o.PaymentMethod, &o.PaymentIntent, &o.Notes, &o.CreatedAt, &o.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	s.hub.PublishStore(realtime.Event{
		Type:    "order.updated",
		StoreID: o.StoreID.String(),
		Payload: map[string]interface{}{"id": id.String(), "status": string(status)},
	})
	return &o, nil
}

func generateOrderNumber() string {
	b := make([]byte, 4)
	_, _ = rand.Read(b)
	return "LS-" + strings.ToUpper(hex.EncodeToString(b)) + "-" + time.Now().Format("20060102150405")
}
