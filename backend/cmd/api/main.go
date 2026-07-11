// Package main is the LaunchStore API entry point.
//
// It wires the dependency graph (DB pool, AI client, realtime hub, services)
// and exposes the REST + SSE + WebSocket surface on the configured port.
//
// Usage:
//   DATABASE_URL=... NVIDIA_API_KEY=... go run ./cmd/api
package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"

	"github.com/launchstore/backend/internal/ai"
	"github.com/launchstore/backend/internal/analytics"
	"github.com/launchstore/backend/internal/config"
	"github.com/launchstore/backend/internal/db"
	"github.com/launchstore/backend/internal/handlers"
	"github.com/launchstore/backend/internal/order"
	"github.com/launchstore/backend/internal/product"
	"github.com/launchstore/backend/internal/realtime"
	"github.com/launchstore/backend/internal/seed"
	"github.com/launchstore/backend/internal/store"
)

func main() {
	cfg := config.Load()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	pool, err := db.New(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("db: %v", err)
	}
	defer pool.Close()

	hub := realtime.NewHub()
	aiClient := ai.NewClient(cfg.NVIDIAEndpoint, cfg.NVIDIAAPIKey, cfg.NVIDIAModel)

	storeSvc := store.NewService(pool, aiClient, hub)
	productSvc := product.NewService(pool, aiClient, hub, storeSvc)
	orderSvc := order.NewService(pool, hub)
	aiSvc := ai.NewService(pool, aiClient)
	analyticsSvc := analytics.NewService(pool)
	seedSvc := seed.NewService(pool)

	api := &handlers.API{
		Store:     storeSvc,
		Product:   productSvc,
		Order:     orderSvc,
		AI:        aiSvc,
		Analytics: analyticsSvc,
		Seed:      seedSvc,
		Hub:       hub,
		Pool:      pool,
	}

	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(60 * time.Second))
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{"*"},
		AllowedMethods:   []string{"GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type"},
		AllowCredentials: false,
		MaxAge:           300,
	}))
	r.Mount("/api", api.Routes())

	srv := &http.Server{
		Addr:              cfg.Addr(),
		Handler:           r,
		ReadHeaderTimeout: 10 * time.Second,
	}

	// Run the server in a goroutine so we can listen for shutdown signals.
	go func() {
		log.Printf("LaunchStore API listening on %s", cfg.Addr())
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("listen: %v", err)
		}
	}()

	// Graceful shutdown.
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)
	<-stop
	log.Println("shutting down…")
	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer shutdownCancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Printf("shutdown: %v", err)
	}
}
