package ai

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/launchstore/backend/internal/db"
)

// Service is the AI-domain business logic — it tracks jobs and proxies calls
// to the underlying client.
type Service struct {
	pool *db.Pool
	cli  *Client
}

func NewService(pool *db.Pool, cli *Client) *Service {
	return &Service{pool: pool, cli: cli}
}

// EnhanceInput is the payload for analyzing a product photo.
type EnhanceInput struct {
	StoreID   *string `json:"storeId,omitempty"`
	ProductID *string `json:"productId,omitempty"`
	ImageB64  string  `json:"imageBase64"`
}

// EnhanceResult wraps the model's analysis with the persisted job.
type EnhanceResult struct {
	Job    db.AIJob        `json:"job"`
	Result *ImageAnalysis  `json:"result"`
}

// Enhance analyzes a base64-encoded image, stores the job, and updates tags.
func (s *Service) Enhance(ctx context.Context, in EnhanceInput) (*EnhanceResult, error) {
	if in.ImageB64 == "" {
		return nil, errors.New("imageBase64 required")
	}
	var storePtr, prodPtr *uuid.UUID
	if in.StoreID != nil {
		id, err := uuid.Parse(*in.StoreID)
		if err == nil {
			storePtr = &id
		}
	}
	if in.ProductID != nil {
		id, err := uuid.Parse(*in.ProductID)
		if err == nil {
			prodPtr = &id
		}
	}
	job, err := s.createJob(ctx, db.AIJobImageEnhance, "", storePtr, prodPtr)
	if err != nil {
		return nil, err
	}
	start := time.Now()
	result, err := s.cli.AnalyzeProductImage(ctx, in.ImageB64)
	if err != nil {
		s.failJob(ctx, job.ID, err)
		return nil, err
	}
	durMs := int(time.Since(start).Milliseconds())
	raw, _ := json.Marshal(result)
	if _, err := s.pool.Exec(ctx, `
		UPDATE ai_jobs SET status='completed', output_json=$1, output_text=$2, duration_ms=$3 WHERE id=$4
	`, raw, result.Caption, durMs, job.ID); err != nil {
		return nil, err
	}
	// optionally merge tags into the product
	if prodPtr != nil {
		_, _ = s.pool.Exec(ctx, `
			UPDATE products SET tags = (
				SELECT to_jsonb(array_agg(DISTINCT t)) FROM (
					SELECT jsonb_array_elements_text(COALESCE(tags, '[]')) AS t
					UNION SELECT unnest($1::text[])
				) s
			) WHERE id = $2
		`, result.Tags, *prodPtr)
	}
	final, err := s.getJob(ctx, job.ID)
	if err != nil {
		return nil, err
	}
	return &EnhanceResult{Job: *final, Result: result}, nil
}

// DescribeInput is the payload for /api/ai/describe.
type DescribeInput struct {
	Title    string `json:"title"`
	Category string `json:"category"`
}

// DescribeResult is the model output + persisted job.
type DescribeResult struct {
	Job        db.AIJob              `json:"job"`
	EnhancedDescription *EnhancedDescription `json:"-"`
	Description string   `json:"description"`
	Tags        []string `json:"tags"`
}

// Describe writes a product description and tags.
func (s *Service) Describe(ctx context.Context, in DescribeInput) (*DescribeResult, error) {
	if in.Title == "" {
		return nil, errors.New("title required")
	}
	job, err := s.createJob(ctx, db.AIJobProductDescription, in.Title, nil, nil)
	if err != nil {
		return nil, err
	}
	start := time.Now()
	out, err := s.cli.EnhanceProductDescription(ctx, in.Title, in.Category)
	if err != nil {
		s.failJob(ctx, job.ID, err)
		return nil, err
	}
	durMs := int(time.Since(start).Milliseconds())
	if _, err := s.pool.Exec(ctx, `
		UPDATE ai_jobs SET status='completed', output_text=$1, duration_ms=$2 WHERE id=$3
	`, out.Description, durMs, job.ID); err != nil {
		return nil, err
	}
	final, err := s.getJob(ctx, job.ID)
	if err != nil {
		return nil, err
	}
	return &DescribeResult{Job: *final, Description: out.Description, Tags: out.Tags}, nil
}

// ListJobs returns the most recent AI jobs.
func (s *Service) ListJobs(ctx context.Context, storeID *uuid.UUID, limit int) ([]db.AIJob, error) {
	if limit <= 0 {
		limit = 100
	}
	var rows pgx.Rows
	var err error
	if storeID != nil {
		rows, err = s.pool.Query(ctx, `
			SELECT id, store_id, product_id, type, status, prompt, input_image, output_image,
			       output_text, output_json, model, error, duration_ms, created_at
			FROM ai_jobs WHERE store_id = $1 ORDER BY created_at DESC LIMIT $2
		`, *storeID, limit)
	} else {
		rows, err = s.pool.Query(ctx, `
			SELECT id, store_id, product_id, type, status, prompt, input_image, output_image,
			       output_text, output_json, model, error, duration_ms, created_at
			FROM ai_jobs ORDER BY created_at DESC LIMIT $1
		`, limit)
	}
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []db.AIJob
	for rows.Next() {
		var j db.AIJob
		if err := rows.Scan(
			&j.ID, &j.StoreID, &j.ProductID, &j.Type, &j.Status, &j.Prompt, &j.InputImage,
			&j.OutputImage, &j.OutputText, &j.OutputJSON, &j.Model, &j.Error, &j.DurationMs, &j.CreatedAt,
		); err != nil {
			return nil, err
		}
		out = append(out, j)
	}
	return out, rows.Err()
}

func (s *Service) createJob(ctx context.Context, t db.AIJobType, prompt string, storeID, productID *uuid.UUID) (*db.AIJob, error) {
	var j db.AIJob
	err := s.pool.QueryRow(ctx, `
		INSERT INTO ai_jobs (store_id, product_id, type, status, prompt, model)
		VALUES ($1, $2, $3, 'running', $4, $5)
		RETURNING id, store_id, product_id, type, status, prompt, input_image, output_image,
		          output_text, output_json, model, error, duration_ms, created_at
	`, storeID, productID, string(t), prompt, s.cli.model,
	).Scan(
		&j.ID, &j.StoreID, &j.ProductID, &j.Type, &j.Status, &j.Prompt, &j.InputImage,
		&j.OutputImage, &j.OutputText, &j.OutputJSON, &j.Model, &j.Error, &j.DurationMs, &j.CreatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &j, nil
}

func (s *Service) failJob(ctx context.Context, id uuid.UUID, err error) {
	_, _ = s.pool.Exec(ctx, `UPDATE ai_jobs SET status='failed', error=$1 WHERE id=$2`, err.Error(), id)
}

func (s *Service) getJob(ctx context.Context, id uuid.UUID) (*db.AIJob, error) {
	var j db.AIJob
	err := s.pool.QueryRow(ctx, `
		SELECT id, store_id, product_id, type, status, prompt, input_image, output_image,
		       output_text, output_json, model, error, duration_ms, created_at
		FROM ai_jobs WHERE id = $1
	`, id).Scan(
		&j.ID, &j.StoreID, &j.ProductID, &j.Type, &j.Status, &j.Prompt, &j.InputImage,
		&j.OutputImage, &j.OutputText, &j.OutputJSON, &j.Model, &j.Error, &j.DurationMs, &j.CreatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &j, nil
}
