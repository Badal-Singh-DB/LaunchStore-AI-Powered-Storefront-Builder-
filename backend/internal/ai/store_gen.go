package ai

import (
	"context"
	"strings"
)

// GeneratedStore is the structured response from the storefront generator.
type GeneratedStore struct {
	StoreName       string           `json:"storeName"`
	Slug            string           `json:"slug"`
	Tagline         string           `json:"tagline"`
	Description     string           `json:"description"`
	PrimaryColor    string           `json:"primaryColor"`
	AccentColor     string           `json:"accentColor"`
	BackgroundColor string           `json:"backgroundColor"`
	TextColor       string           `json:"textColor"`
	FontHeading     string           `json:"fontHeading"`
	FontBody        string           `json:"fontBody"`
	Hero            HeroBlock        `json:"hero"`
	About           AboutBlock       `json:"about"`
	Products        []GeneratedProd  `json:"products"`
}

type HeroBlock struct {
	Headline    string `json:"headline"`
	Subheadline string `json:"subheadline"`
	CTAText     string `json:"ctaText"`
}

type AboutBlock struct {
	Heading string `json:"heading"`
	Body    string `json:"body"`
}

type GeneratedProd struct {
	Title       string   `json:"title"`
	Handle      string   `json:"handle"`
	Description string   `json:"description"`
	PriceCents  int      `json:"priceCents"`
	Tags        []string `json:"tags"`
	ImagePrompt string   `json:"imagePrompt"`
}

const storeGenSystem = `You are a world-class brand strategist and e-commerce copywriter. You generate complete, premium-feeling storefronts from a single brand idea. You always return valid JSON that matches the requested schema exactly. You favor bold, modern, editorial copy that feels like a $10M DTC brand. You pick harmonious color palettes and font pairings. Prices are in cents (integer).`

// GenerateStore asks the model to design a complete storefront.
func (c *Client) GenerateStore(ctx context.Context, brandPrompt string) (*GeneratedStore, error) {
	schemaHint := `Return JSON with this exact shape:
{
  "storeName": "string (catchy, brandable, 2-3 words max)",
  "slug": "string (lowercase, hyphenated, derived from name)",
  "tagline": "string (max 60 chars, punchy)",
  "description": "string (2-3 sentences)",
  "primaryColor": "#hex",
  "accentColor": "#hex",
  "backgroundColor": "#hex",
  "textColor": "#hex",
  "fontHeading": "string (Google font name like 'Playfair Display' or 'Space Grotesk')",
  "fontBody": "string (Google font name)",
  "hero": { "headline": "string", "subheadline": "string", "ctaText": "string" },
  "about": { "heading": "string", "body": "string (2-3 sentences)" },
  "products": [
    {
      "title": "string",
      "handle": "string (kebab-case)",
      "description": "string (2-3 compelling sentences)",
      "priceCents": integer (reasonable for the category, 1500-25000),
      "tags": ["string"],
      "imagePrompt": "string (detailed prompt for AI image gen of a product photo on white background)"
    }
  ]
}
Generate exactly 6 products. Make them cohesive with the brand.`

	req := Request{
		Messages: []Message{
			TextMessage("system", storeGenSystem),
			TextMessage("user", "Brand idea: "+brandPrompt+"\n\n"+schemaHint),
		},
		MaxTokens:   6000,
		Temperature: 0.75,
	}
	var out GeneratedStore
	if err := c.CompleteJSON(ctx, req, &out); err != nil {
		return nil, err
	}
	out.StoreName = strings.TrimSpace(out.StoreName)
	return &out, nil
}

// EnhancedDescription is the response from EnhanceProductDescription.
type EnhancedDescription struct {
	Description string   `json:"description"`
	Tags        []string `json:"tags"`
}

// EnhanceProductDescription writes a premium product description and SEO tags.
func (c *Client) EnhanceProductDescription(ctx context.Context, title, category string) (*EnhancedDescription, error) {
	req := Request{
		Messages: []Message{
			TextMessage("system", "You write premium, editorial product descriptions for DTC brands. You return valid JSON only."),
			TextMessage("user", "Write a product description and 4-6 SEO tags for: \""+title+"\" in category \""+category+"\". Return JSON: { \"description\": \"string (3-4 sentences, sensory, benefit-led)\", \"tags\": [\"string\"] }"),
		},
		MaxTokens:   1200,
		Temperature: 0.7,
	}
	var out EnhancedDescription
	if err := c.CompleteJSON(ctx, req, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

// ImageAnalysis is the response from AnalyzeProductImage.
type ImageAnalysis struct {
	Caption            string   `json:"caption"`
	Tags               []string `json:"tags"`
	SuggestedBackground string  `json:"suggestedBackground"`
}

// AnalyzeProductImage inspects a base64 image and returns caption + tags.
func (c *Client) AnalyzeProductImage(ctx context.Context, imageBase64 string) (*ImageAnalysis, error) {
	req := Request{
		Messages: []Message{
			TextMessage("system", "You are a product photography director. Analyze the uploaded product image and return JSON describing it concisely."),
			ImageMessage(imageBase64, `Analyze this product image. Return JSON:
{
  "caption": "string (1-2 sentence editorial caption)",
  "tags": ["string", "string", "string"],
  "suggestedBackground": "string (describe an aspirational lifestyle scene to place this product in)"
}`),
		},
		MaxTokens:   800,
		Temperature: 0.5,
	}
	var out ImageAnalysis
	if err := c.CompleteJSON(ctx, req, &out); err != nil {
		return nil, err
	}
	return &out, nil
}
