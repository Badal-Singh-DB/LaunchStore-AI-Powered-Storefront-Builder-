package seed

import (
	"context"
	"fmt"
	"math/rand"
	"time"

	"github.com/google/uuid"

	"github.com/launchstore/backend/internal/db"
)

// Service wipes and reseeds the database with demo data.
type Service struct {
	pool *db.Pool
}

func NewService(pool *db.Pool) *Service { return &Service{pool: pool} }

// Result is returned to the caller for visibility.
type Result struct {
	StoresCreated int `json:"storesCreated"`
}

// Run executes the full seed.
func (s *Service) Run(ctx context.Context) (Result, error) {
	if _, err := s.pool.Exec(ctx, `DELETE FROM order_items`); err != nil {
		return Result{}, err
	}
	if _, err := s.pool.Exec(ctx, `DELETE FROM orders`); err != nil {
		return Result{}, err
	}
	if _, err := s.pool.Exec(ctx, `DELETE FROM products`); err != nil {
		return Result{}, err
	}
	if _, err := s.pool.Exec(ctx, `DELETE FROM stores`); err != nil {
		return Result{}, err
	}

	storeIDs := make([]uuid.UUID, 0, len(seedStores))
	for _, sd := range seedStores {
		var id uuid.UUID
		err := s.pool.QueryRow(ctx, `
			INSERT INTO stores (slug, name, tagline, description, brand_prompt, primary_color, accent_color,
			                    background_color, text_color, font_heading, font_body,
			                    contact_email, instagram, is_published)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,TRUE)
			RETURNING id
		`, sd.Slug, sd.Name, sd.Tagline, sd.Description, "Seed: "+sd.Name,
			sd.PrimaryColor, sd.AccentColor, sd.BackgroundColor, sd.TextColor,
			sd.FontHeading, sd.FontBody, sd.ContactEmail, sd.Instagram,
		).Scan(&id)
		if err != nil {
			return Result{}, err
		}
		storeIDs = append(storeIDs, id)
		for i, p := range sd.Products {
			img := productImages[i%len(productImages)]
			_, err := s.pool.Exec(ctx, `
				INSERT INTO products (store_id, title, handle, description, price_cents,
				                      inventory, image_url, tags, status, is_featured)
				VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'active',$9)
			`, id, p.Title, slugify(p.Title)+fmt.Sprintf("-%d", i), p.Description, p.Price,
				50+rand.Intn(200), img, []string{p.Tag, firstWord(sd.Name)}, i < 2,
			)
			if err != nil {
				return Result{}, err
			}
		}
	}

	// seed 42 orders across 30 days
	rng := rand.New(rand.NewSource(time.Now().UnixNano()))
	for i := 0; i < 42; i++ {
		storeIdx := rng.Intn(len(storeIDs))
		storeID := storeIDs[storeIdx]
		first := firstNames[rng.Intn(len(firstNames))]
		last := lastNames[rng.Intn(len(lastNames))]
		email := fmt.Sprintf("%s.%s@example.com", lower(first), lower(last))
		addr := cities[rng.Intn(len(cities))]

		// pick products for this store
		prows, err := s.pool.Query(ctx, `SELECT id, title, image_url, price_cents FROM products WHERE store_id = $1`, storeID)
		if err != nil {
			return Result{}, err
		}
		var storeProds []struct {
			id    uuid.UUID
			title string
			img   *string
			price int
		}
		for prows.Next() {
			var p struct {
				id    uuid.UUID
				title string
				img   *string
				price int
			}
			_ = prows.Scan(&p.id, &p.title, &p.img, &p.price)
			storeProds = append(storeProds, p)
		}
		prows.Close()
		if len(storeProds) == 0 {
			continue
		}

		itemCount := 1 + rng.Intn(3)
		chosen := make([]db.OrderItem, 0, itemCount)
		subtotal := 0
		for j := 0; j < itemCount; j++ {
			p := storeProds[rng.Intn(len(storeProds))]
			q := 1 + rng.Intn(2)
			subtotal += p.price * q
			chosen = append(chosen, db.OrderItem{
				ProductID: p.id, ProductTitle: p.title, ProductImage: p.img,
				Quantity: q, PriceCents: p.price,
			})
		}
		shipping := 0
		if subtotal < 5000 {
			shipping = 999
		}
		tax := int(float64(subtotal) * 0.08)
		total := subtotal + shipping + tax
		daysAgo := rng.Intn(30)
		createdAt := time.Now().Add(-time.Duration(daysAgo)*24*time.Hour).Add(-time.Duration(rng.Intn(86400)) * time.Second)
		statuses := []db.OrderStatus{db.OrderStatusPaid, db.OrderStatusPaid, db.OrderStatusPaid, db.OrderStatusShipped, db.OrderStatusDelivered, db.OrderStatusProcessing}
		status := statuses[rng.Intn(len(statuses))]
		pay := []string{"card", "apple_pay", "google_pay"}[rng.Intn(3)]

		var orderID uuid.UUID
		err = s.pool.QueryRow(ctx, `
			INSERT INTO orders (order_number, store_id, customer_email, customer_name, shipping_address,
			                    subtotal_cents, shipping_cents, tax_cents, total_cents, status, payment_method, created_at, updated_at)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12)
			RETURNING id
		`, "LS-"+randString(rng, 6), storeID, email, first+" "+last, db.ShippingAddress{
			Line1: fmt.Sprintf("%d %s St", 100+rng.Intn(9000), streets[rng.Intn(len(streets))]),
			City: addr.City, State: addr.State, Postal: addr.Postal, Country: "US",
		}, subtotal, shipping, tax, total, status, pay, createdAt,
		).Scan(&orderID)
		if err != nil {
			return Result{}, err
		}
		for _, it := range chosen {
			_, _ = s.pool.Exec(ctx, `
				INSERT INTO order_items (order_id, product_id, product_title, product_image, quantity, price_cents)
				VALUES ($1,$2,$3,$4,$5,$6)
			`, orderID, it.ProductID, it.ProductTitle, it.ProductImage, it.Quantity, it.PriceCents)
		}
	}

	return Result{StoresCreated: len(storeIDs)}, nil
}

// -- demo data --

type seedStore struct {
	Slug, Name, Tagline, Description                     string
	PrimaryColor, AccentColor, BackgroundColor, TextColor string
	FontHeading, FontBody                                string
	ContactEmail, Instagram                              string
	Products                                             []seedProduct
}

type seedProduct struct {
	Title, Description, Tag string
	Price                   int
}

var productImages = []string{
	"https://images.unsplash.com/photo-1605100804763-247f67b3557e?w=800&q=80",
	"https://images.unsplash.com/photo-1599643477877-530eb83abc8e?w=800&q=80",
	"https://images.unsplash.com/photo-1611591437281-460bfbe1220a?w=800&q=80",
	"https://images.unsplash.com/photo-1602173574767-37ac01994b2a?w=800&q=80",
	"https://images.unsplash.com/photo-1617038260897-41a1f14a8ca0?w=800&q=80",
	"https://images.unsplash.com/photo-1603561591411-07134e71a2a9?w=800&q=80",
}

var seedStores = []seedStore{
	{
		Slug: "aether-stone", Name: "Aether & Stone",
		Tagline:     "Heirloom jewelry, modern craft",
		Description: "Hand-cut gemstones set in recycled metals. Each piece is designed in Brooklyn and made by master jewelers in Jaipur.",
		PrimaryColor: "#0B0B0F", AccentColor: "#C9A96E", BackgroundColor: "#FAF7F2", TextColor: "#0B0B0F",
		FontHeading: "Playfair Display", FontBody: "Inter",
		ContactEmail: "hello@aetherandstone.shop", Instagram: "@aetherandstone",
		Products: []seedProduct{
			{"Solstice Ring", "A 14k recycled gold band set with a 0.4ct salt-and-pepper diamond. One of one.", "rings", 12800},
			{"Moonveil Pendant", "Sterling silver crescent with raw moonstone. Adjustable 16–18\" chain.", "necklaces", 8900},
			{"Cinder Hoops", "Brushed brass hoops, 1.25\" diameter. Featherlight and architectural.", "earrings", 9800},
			{"Driftwood Cuff", "Solid 14k rose gold, hand-hammered finish. Substantial yet wearable.", "bracelets", 16500},
			{"Ember Studs", "Pavé-set champagne diamonds in 14k yellow gold. Sold as a pair.", "earrings", 4200},
			{"Verge Signet", "Onyx-faced signet in oxidized sterling. Engravable on the reverse.", "rings", 18900},
		},
	},
	{
		Slug: "field-notes-coffee", Name: "Field Notes Coffee",
		Tagline:     "Single-origin coffee, traceable to the farm",
		Description: "We source 25-lot micro-batches direct from farmers in Ethiopia, Colombia, and Sumatra. Roasted to order in Oakland, shipped within 48 hours.",
		PrimaryColor: "#1F1A17", AccentColor: "#D97757", BackgroundColor: "#F5EFE6", TextColor: "#1F1A17",
		FontHeading: "Fraunces", FontBody: "Inter",
		ContactEmail: "hello@fieldnotes.coffee", Instagram: "@fieldnotescoffee",
		Products: []seedProduct{
			{"Ethiopia Yirgacheffe", "Bright, floral, jasmine and bergamot. Washed process, 1750m altitude.", "single-origin", 2200},
			{"Colombia Huila", "Caramel, red apple, brown sugar. Honey process, 1850m altitude.", "single-origin", 1900},
			{"Sumatra Mandheling", "Earthy, dark chocolate, cedar. Wet-hulled, 1400m altitude.", "single-origin", 2400},
			{"The Roaster's Sampler", "Four 4oz bags of our current seasonal lineup. Whole bean or ground.", "bundles", 4800},
			{"Ceramic Pour-Over Kit", "Handmade stoneware dripper + carafe + 100 filters. Olive green glaze.", "gear", 8800},
			{"Field Notes Subscription", "A new 12oz bag every 2 weeks. Pause or cancel anytime.", "subscriptions", 5500},
		},
	},
	{
		Slug: "north-fold", Name: "North Fold",
		Tagline:     "Technical outerwear for restless people",
		Description: "Patagonia-made shells, merino base layers, and modular packs designed in Tromsø and tested in the Lyngen Alps.",
		PrimaryColor: "#0E2A3A", AccentColor: "#7FB069", BackgroundColor: "#F4F1EC", TextColor: "#0E2A3A",
		FontHeading: "Space Grotesk", FontBody: "Inter",
		ContactEmail: "hello@northfold.no", Instagram: "@northfold",
		Products: []seedProduct{
			{"Hardshell 3L Anorak", "3-layer Gore-Tex, fully taped seams, helmet-compatible hood. 420g.", "shells", 38000},
			{"Merino 250 Crew", "Australian merino wool, 250gsm. Naturally odor-resistant.", "baselayers", 9800},
			{"Traverse 32L Pack", "Robic ripstop, alpine harness belt, ice-axe loops. Built for multi-day.", "packs", 22000},
			{"Down Sweater", "800-fill responsibly sourced down. Packs into its own pocket.", "insulation", 24000},
			{"All-Weather Glove", "Waterproof leather, PrimaLoft insulation, touchscreen-compatible.", "accessories", 8900},
			{"Wool Beanie", "100% merino, double-layered, won't itch. Five colorways.", "accessories", 3200},
		},
	},
}

var firstNames = []string{"Avery", "Casey", "Jordan", "Riley", "Sasha", "Quinn", "Reese", "Skyler", "Drew", "Kai", "Sage", "Rowan"}
var lastNames = []string{"Chen", "Patel", "Nakamura", "Okafor", "Rivera", "Cohen", "Sato", "Lopez", "Khan", "Müller"}
var cities = []db.ShippingAddress{
	{City: "Brooklyn", State: "NY", Postal: "11201", Country: "US"},
	{City: "Austin", State: "TX", Postal: "78701", Country: "US"},
	{City: "Portland", State: "OR", Postal: "97201", Country: "US"},
	{City: "Berlin", State: "BE", Postal: "10115", Country: "DE"},
	{City: "San Francisco", State: "CA", Postal: "94110", Country: "US"},
}
var streets = []string{"Maple", "Oak", "Pine", "Cedar", "Elm"}

func slugify(s string) string {
	out := []rune{}
	prevDash := false
	for _, r := range []rune(s) {
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			out = append(out, r)
			prevDash = false
		case r >= 'A' && r <= 'Z':
			out = append(out, r+('a'-'A'))
			prevDash = false
		default:
			if !prevDash && len(out) > 0 {
				out = append(out, '-')
				prevDash = true
			}
		}
	}
	if len(out) > 0 && out[len(out)-1] == '-' {
		out = out[:len(out)-1]
	}
	return string(out)
}

func firstWord(s string) string {
	for i, r := range s {
		if r == ' ' {
			return lower(s[:i])
		}
	}
	return lower(s)
}

func lower(s string) string {
	out := []rune(s)
	for i, r := range out {
		if r >= 'A' && r <= 'Z' {
			out[i] = r + ('a' - 'A')
		}
	}
	return string(out)
}

func randString(rng *rand.Rand, n int) string {
	const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
	b := make([]byte, n)
	for i := range b {
		b[i] = chars[rng.Intn(len(chars))]
	}
	return string(b)
}
