package ai

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"
)

// Client talks to the NVIDIA Integrate chat completions API.
type Client struct {
	endpoint string
	apiKey   string
	model    string
	http     *http.Client
}

// NewClient constructs a Client with sensible defaults.
func NewClient(endpoint, apiKey, model string) *Client {
	return &Client{
		endpoint: endpoint,
		apiKey:   apiKey,
		model:    model,
		http:     &http.Client{Timeout: 60 * time.Second},
	}
}

// Message is a chat message in OpenAI-compatible shape.
type Message struct {
	Role    string        `json:"role"`
	Content []ContentPart `json:"content"`
}

// ContentPart supports text or image_url.
type ContentPart struct {
	Type     string  `json:"type"`
	Text     string  `json:"text,omitempty"`
	ImageURL *ImgURL `json:"image_url,omitempty"`
}

// ImgURL is the OpenAI-style image reference (data: URI allowed).
type ImgURL struct {
	URL string `json:"url"`
}

// TextMessage is a shorthand constructor for plain text.
func TextMessage(role, text string) Message {
	return Message{Role: role, Content: []ContentPart{{Type: "text", Text: text}}}
}

// ImageMessage builds a multimodal user message with a base64 image + text.
func ImageMessage(imageBase64, text string) Message {
	data := "data:image/png;base64," + imageBase64
	return Message{
		Role: "user",
		Content: []ContentPart{
			{Type: "image_url", ImageURL: &ImgURL{URL: data}},
			{Type: "text", Text: text},
		},
	}
}

// Request is the JSON body sent to the chat completions endpoint.
type Request struct {
	Model          string    `json:"model"`
	Messages       []Message `json:"messages"`
	MaxTokens      int       `json:"max_tokens,omitempty"`
	Temperature    float64   `json:"temperature,omitempty"`
	TopP           float64   `json:"top_p,omitempty"`
	Stream         bool      `json:"stream"`
	ResponseFormat *struct {
		Type string `json:"type"`
	} `json:"response_format,omitempty"`
}

// Choice is one assistant reply.
type Choice struct {
	Index   int     `json:"index"`
	Message Message `json:"message"`
}

// Response mirrors the OpenAI-compatible chat completion response.
type Response struct {
	ID      string   `json:"id"`
	Choices []Choice `json:"choices"`
}

// Complete sends a request and returns the assistant text reply.
func (c *Client) Complete(ctx context.Context, req Request) (string, error) {
	if req.Model == "" {
		req.Model = c.model
	}
	if req.MaxTokens == 0 {
		req.MaxTokens = 4096
	}
	if req.Temperature == 0 {
		req.Temperature = 0.6
	}
	if req.TopP == 0 {
		req.TopP = 0.95
	}
	req.Stream = false

	body, err := json.Marshal(req)
	if err != nil {
		return "", err
	}
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, c.endpoint, bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	httpReq.Header.Set("Authorization", "Bearer "+c.apiKey)
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Accept", "application/json")

	resp, err := c.http.Do(httpReq)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	if resp.StatusCode >= 300 {
		return "", fmt.Errorf("ai api %d: %s", resp.StatusCode, string(raw))
	}
	var out Response
	if err := json.Unmarshal(raw, &out); err != nil {
		return "", err
	}
	if len(out.Choices) == 0 {
		return "", errors.New("no choices returned")
	}
	// Reassemble the assistant text from the content parts.
	var sb strings.Builder
	for _, p := range out.Choices[0].Message.Content {
		if p.Type == "text" {
			sb.WriteString(p.Text)
		}
	}
	return sb.String(), nil
}

// CompleteJSON forces JSON-object output and unmarshals into the destination.
func (c *Client) CompleteJSON(ctx context.Context, req Request, dst interface{}) error {
	req.ResponseFormat = &struct {
		Type string `json:"type"`
	}{Type: "json_object"}
	text, err := c.Complete(ctx, req)
	if err != nil {
		return err
	}
	// strip any accidental code fences
	cleaned := strings.TrimSpace(text)
	cleaned = strings.TrimPrefix(cleaned, "```json")
	cleaned = strings.TrimPrefix(cleaned, "```")
	cleaned = strings.TrimSuffix(cleaned, "```")
	cleaned = strings.TrimSpace(cleaned)
	return json.Unmarshal([]byte(cleaned), dst)
}

// EncodeImageBase64 reads a file from disk and returns the base64 payload.
func EncodeImageBase64(path string) (string, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return "", err
	}
	return base64.StdEncoding.EncodeToString(data), nil
}
