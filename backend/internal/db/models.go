package db

import (
	"time"

	"github.com/google/uuid"
)

// OrderStatus is a typed enum for the order lifecycle.
type OrderStatus string

const (
	OrderStatusPending   OrderStatus = "pending"
	OrderStatusPaid      OrderStatus = "paid"
	OrderStatusProcessing OrderStatus = "processing"
	OrderStatusShipped   OrderStatus = "shipped"
	OrderStatusDelivered OrderStatus = "delivered"
	OrderStatusCancelled OrderStatus = "cancelled"
	OrderStatusRefunded  OrderStatus = "refunded"
)

// AIJobType enumerates the kinds of AI jobs the platform can run.
type AIJobType string

const (
	AIJobStoreGeneration    AIJobType = "store_generation"
	AIJobProductDescription AIJobType = "product_description"
	AIJobImageEnhance       AIJobType = "image_enhance"
	AIJobBackgroundRemoval  AIJobType = "background_removal"
	AIJobLifestyleMockup    AIJobType = "lifestyle_mockup"
)

// AIJobStatus represents the lifecycle of an AI job.
type AIJobStatus string

const (
	AIJobQueued    AIJobStatus = "queued"
	AIJobRunning   AIJobStatus = "running"
	AIJobCompleted AIJobStatus = "completed"
	AIJobFailed    AIJobStatus = "failed"
)

// Store represents a merchant storefront.
type Store struct {
	ID              uuid.UUID `json:"id"`
	Slug            string    `json:"slug"`
	Name            string    `json:"name"`
	Tagline         *string   `json:"tagline,omitempty"`
	Description     *string   `json:"description,omitempty"`
	BrandPrompt     string    `json:"brandPrompt"`
	LogoURL         *string   `json:"logoUrl,omitempty"`
	CoverURL        *string   `json:"coverUrl,omitempty"`
	PrimaryColor    string    `json:"primaryColor"`
	AccentColor     string    `json:"accentColor"`
	BackgroundColor string    `json:"backgroundColor"`
	TextColor       string    `json:"textColor"`
	FontHeading     string    `json:"fontHeading"`
	FontBody        string    `json:"fontBody"`
	Currency        string    `json:"currency"`
	ContactEmail    *string   `json:"contactEmail,omitempty"`
	Instagram       *string   `json:"instagram,omitempty"`
	Twitter         *string   `json:"twitter,omitempty"`
	IsPublished     bool      `json:"isPublished"`
	AIGenerated     bool      `json:"aiGenerated"`
	CreatedAt       time.Time `json:"createdAt"`
	UpdatedAt       time.Time `json:"updatedAt"`
}

// Product is a SKU sold by a store.
type Product struct {
	ID              uuid.UUID `json:"id"`
	StoreID         uuid.UUID `json:"storeId"`
	Title           string    `json:"title"`
	Handle          string    `json:"handle"`
	Description     *string   `json:"description,omitempty"`
	PriceCents      int       `json:"priceCents"`
	CompareAtCents  *int      `json:"compareAtCents,omitempty"`
	Currency        string    `json:"currency"`
	SKU             *string   `json:"sku,omitempty"`
	Inventory       int       `json:"inventory"`
	TrackInventory  bool      `json:"trackInventory"`
	ImageURL        *string   `json:"imageUrl,omitempty"`
	GalleryURLs     []string  `json:"galleryUrls"`
	Tags            []string  `json:"tags"`
	Variants        []Variant `json:"variants"`
	Status          string    `json:"status"`
	IsFeatured      bool      `json:"isFeatured"`
	AIEnhanced      bool      `json:"aiEnhanced"`
	CreatedAt       time.Time `json:"createdAt"`
	UpdatedAt       time.Time `json:"updatedAt"`
}

// Variant is a single axis of variation (e.g. Size: S, M, L).
type Variant struct {
	Name   string   `json:"name"`
	Values []string `json:"values"`
}

// ShippingAddress is the postal address for an order.
type ShippingAddress struct {
	Line1   string  `json:"line1"`
	Line2   *string `json:"line2,omitempty"`
	City    string  `json:"city"`
	State   string  `json:"state"`
	Postal  string  `json:"postal"`
	Country string  `json:"country"`
}

// Order is a customer purchase.
type Order struct {
	ID              uuid.UUID       `json:"id"`
	OrderNumber     string          `json:"orderNumber"`
	StoreID         uuid.UUID       `json:"storeId"`
	CustomerEmail   string          `json:"customerEmail"`
	CustomerName    *string         `json:"customerName,omitempty"`
	ShippingAddress *ShippingAddress `json:"shippingAddress,omitempty"`
	SubtotalCents   int             `json:"subtotalCents"`
	ShippingCents   int             `json:"shippingCents"`
	TaxCents        int             `json:"taxCents"`
	TotalCents      int             `json:"totalCents"`
	Currency        string          `json:"currency"`
	Status          OrderStatus     `json:"status"`
	PaymentMethod   string          `json:"paymentMethod"`
	PaymentIntent   *string         `json:"paymentIntent,omitempty"`
	Notes           *string         `json:"notes,omitempty"`
	CreatedAt       time.Time       `json:"createdAt"`
	UpdatedAt       time.Time       `json:"updatedAt"`
}

// OrderItem is a single line on an order.
type OrderItem struct {
	ID            uuid.UUID `json:"id"`
	OrderID       uuid.UUID `json:"orderId"`
	ProductID     uuid.UUID `json:"productId"`
	ProductTitle  string    `json:"productTitle"`
	ProductImage  *string   `json:"productImage,omitempty"`
	Quantity      int       `json:"quantity"`
	PriceCents    int       `json:"priceCents"`
	VariantLabel  *string   `json:"variantLabel,omitempty"`
}

// AIJob is a record of an AI invocation.
type AIJob struct {
	ID          uuid.UUID   `json:"id"`
	StoreID     *uuid.UUID  `json:"storeId,omitempty"`
	ProductID   *uuid.UUID  `json:"productId,omitempty"`
	Type        AIJobType   `json:"type"`
	Status      AIJobStatus `json:"status"`
	Prompt      *string     `json:"prompt,omitempty"`
	InputImage  *string     `json:"inputImage,omitempty"`
	OutputImage *string     `json:"outputImage,omitempty"`
	OutputText  *string     `json:"outputText,omitempty"`
	OutputJSON  []byte      `json:"outputJson,omitempty"`
	Model       *string     `json:"model,omitempty"`
	Error       *string     `json:"error,omitempty"`
	DurationMs  *int        `json:"durationMs,omitempty"`
	CreatedAt   time.Time   `json:"createdAt"`
}

// Event is an analytics event recorded for a store.
type Event struct {
	ID        uuid.UUID              `json:"id"`
	StoreID   uuid.UUID              `json:"storeId"`
	ProductID *uuid.UUID             `json:"productId,omitempty"`
	Type      string                 `json:"type"`
	SessionID *string                `json:"sessionId,omitempty"`
	Metadata  map[string]interface{} `json:"metadata"`
	CreatedAt time.Time              `json:"createdAt"`
}
