package analytics

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/launchstore/backend/internal/db"
)

// Service computes aggregate metrics.
type Service struct {
	pool *db.Pool
}

func NewService(pool *db.Pool) *Service { return &Service{pool: pool} }

// GlobalStats are platform-wide totals.
type GlobalStats struct {
	TotalRevenueCents int `json:"totalRevenueCents"`
	TotalOrders       int `json:"totalOrders"`
	TotalStores       int `json:"totalStores"`
	TotalProducts     int `json:"totalProducts"`
}

func (s *Service) Global(ctx context.Context) (GlobalStats, error) {
	var out GlobalStats
	row := s.pool.QueryRow(ctx, `SELECT COALESCE(SUM(total_cents), 0) FROM orders`)
	_ = row.Scan(&out.TotalRevenueCents)
	row = s.pool.QueryRow(ctx, `SELECT COUNT(*) FROM orders`)
	_ = row.Scan(&out.TotalOrders)
	row = s.pool.QueryRow(ctx, `SELECT COUNT(*) FROM stores`)
	_ = row.Scan(&out.TotalStores)
	row = s.pool.QueryRow(ctx, `SELECT COUNT(*) FROM products`)
	_ = row.Scan(&out.TotalProducts)
	return out, nil
}

// Point is a (day, revenue, orders) bucket.
type Point struct {
	Day     string `json:"day"`
	Revenue int    `json:"revenue"`
	Orders  int    `json:"orders"`
}

// TopProduct is one product's lifetime units + revenue inside a store.
type TopProduct struct {
	ProductID   string `json:"productId"`
	Title       string `json:"title"`
	Image       *string `json:"image"`
	Units       int    `json:"units"`
	RevenueCents int   `json:"revenue"`
}

// StoreAnalytics bundles every metric for a single store dashboard.
type StoreAnalytics struct {
	TotalRevenueCents  int        `json:"totalRevenueCents"`
	TotalOrders        int        `json:"totalOrders"`
	Last7RevenueCents  int        `json:"last7RevenueCents"`
	Last7Orders        int        `json:"last7Orders"`
	Last30RevenueCents int        `json:"last30RevenueCents"`
	Last30Orders       int        `json:"last30Orders"`
	Series             []Point    `json:"series"`
	TopProducts        []TopProduct `json:"topProducts"`
}

// Store computes all-time, 7d, 30d totals + a daily series for 7 days.
func (s *Service) Store(ctx context.Context, storeID uuid.UUID) (StoreAnalytics, error) {
	var out StoreAnalytics
	row := s.pool.QueryRow(ctx, `SELECT COALESCE(SUM(total_cents), 0), COUNT(*) FROM orders WHERE store_id = $1`, storeID)
	_ = row.Scan(&out.TotalRevenueCents, &out.TotalOrders)

	row = s.pool.QueryRow(ctx, `SELECT COALESCE(SUM(total_cents), 0), COUNT(*) FROM orders WHERE store_id = $1 AND created_at >= NOW() - INTERVAL '7 days'`, storeID)
	_ = row.Scan(&out.Last7RevenueCents, &out.Last7Orders)

	row = s.pool.QueryRow(ctx, `SELECT COALESCE(SUM(total_cents), 0), COUNT(*) FROM orders WHERE store_id = $1 AND created_at >= NOW() - INTERVAL '30 days'`, storeID)
	_ = row.Scan(&out.Last30RevenueCents, &out.Last30Orders)

	// 7-day series
	dayMs := int64(24 * 60 * 60 * 1000)
	now := time.Now()
	for i := 6; i >= 0; i-- {
		endMs := now.UnixMilli() - int64(i)*dayMs
		startMs := endMs - dayMs
		row = s.pool.QueryRow(ctx, `
			SELECT COALESCE(SUM(total_cents), 0), COUNT(*) FROM orders
			WHERE store_id = $1 AND created_at >= to_timestamp($2::double precision / 1000.0)
			  AND created_at < to_timestamp($3::double precision / 1000.0)
		`, storeID, startMs, endMs)
		var rev, count int
		_ = row.Scan(&rev, &count)
		day := time.UnixMilli(startMs).Format("01-02")
		out.Series = append(out.Series, Point{Day: day, Revenue: rev, Orders: count})
	}

	// Top products
	rows, err := s.pool.Query(ctx, `
		SELECT oi.product_id::text, oi.product_title, oi.product_image,
		       COALESCE(SUM(oi.quantity), 0)::int,
		       COALESCE(SUM(oi.price_cents * oi.quantity), 0)::int
		FROM order_items oi JOIN orders o ON o.id = oi.order_id
		WHERE o.store_id = $1
		GROUP BY oi.product_id, oi.product_title, oi.product_image
		ORDER BY SUM(oi.quantity) DESC LIMIT 5
	`, storeID)
	if err != nil {
		return out, err
	}
	defer rows.Close()
	for rows.Next() {
		var tp TopProduct
		if err := rows.Scan(&tp.ProductID, &tp.Title, &tp.Image, &tp.Units, &tp.RevenueCents); err != nil {
			return out, err
		}
		out.TopProducts = append(out.TopProducts, tp)
	}
	return out, nil
}
