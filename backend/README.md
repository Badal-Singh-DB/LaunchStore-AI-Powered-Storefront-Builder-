# LaunchStore — Go Backend

This is the **Go reference implementation** of the LaunchStore API. It mirrors
the Next.js route handlers in `src/app/api/*` 1:1, so either transport works
against the same database.

## Layout

```
backend/
├── cmd/api/main.go              # entry point
├── go.mod
├── migrations/0001_init.sql     # idempotent schema (same shape as Drizzle)
└── internal/
    ├── config/                  # env-driven configuration
    ├── db/                      # pgx pool + domain models
    ├── store/                   # Store CRUD + AI storefront generation
    ├── product/                 # Product CRUD + AI description
    ├── order/                   # Checkout, status, line items
    ├── ai/                      # NVIDIA Integrate client + jobs
    ├── analytics/               # Global + per-store metrics
    ├── realtime/                # WebSocket hub + channel fan-out
    ├── seed/                    # Demo data seeder
    ├── handlers/                # chi HTTP handlers (REST + SSE + WS)
    └── graph/schema.go          # gqlgen SDL (one source of truth)
```

## Run

```bash
cd backend
go mod tidy
psql "$DATABASE_URL" -f migrations/0001_init.sql
go run ./cmd/api
```

The server listens on `:8080` by default. Override with `PORT=...`.

## Environment

| Variable         | Default                                                                                          | Notes                                |
| ---------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------ |
| `PORT`           | `8080`                                                                                           |                                      |
| `DATABASE_URL`   | `postgresql://postgres:postgres@127.0.0.1:5432/app_db`                                          | Same DB the Next.js app uses         |
| `NVIDIA_API_KEY` | (built-in default from the task spec)                                                            | Used for the chat completions API    |
| `NVIDIA_ENDPOINT`| `https://integrate.api.nvidia.com/v1/chat/completions`                                           |                                      |
| `NVIDIA_MODEL`   | `qwen/qwen3.5-122b-a10b`                                                                         |                                      |

## Endpoints

All under `/api`:

| Method | Path                       | Notes                                                    |
| ------ | -------------------------- | -------------------------------------------------------- |
| GET    | `/health`                  | Pings the DB.                                            |
| POST   | `/seed`                    | Wipe + reseed demo data.                                 |
| GET    | `/stores`                  | List stores w/ counts.                                   |
| POST   | `/stores`                  | Create a store (with AI generation when `useAI: true`).  |
| GET    | `/stores/{slug}`           | Store + products + recent orders.                        |
| PATCH  | `/stores/{slug}`           | Partial update.                                          |
| DELETE | `/stores/{slug}`           | Cascade delete.                                          |
| GET    | `/products?storeId=...`    | List products for a store.                               |
| POST   | `/products`                | Create a product (optionally AI-enriched).               |
| GET    | `/products/{id}`           | Product + store.                                         |
| PATCH  | `/products/{id}`           | Partial update.                                          |
| DELETE | `/products/{id}`           | Delete.                                                  |
| GET    | `/orders?storeId=...`      | List orders.                                             |
| POST   | `/orders`                  | Checkout.                                                |
| GET    | `/orders/{id}`             | Order + line items.                                      |
| PATCH  | `/orders/{id}`             | Status update.                                           |
| GET    | `/analytics?storeId=...`   | Global or per-store metrics + 7-day series + top SKUs.  |
| GET    | `/ai/jobs?storeId=...`     | List AI jobs.                                            |
| POST   | `/ai/describe`             | Generate product description + tags.                     |
| POST   | `/ai/enhance`              | Analyze a product image.                                 |
| POST   | `/ai/image`                | Refined image prompt + shot list.                        |
| GET    | `/stream`                  | SSE — all events.                                        |
| GET    | `/stream/{storeId}`        | SSE — per-store.                                         |
| GET    | `/ws`                      | WebSocket — all events.                                  |
| GET    | `/ws/{storeId}`            | WebSocket — per-store.                                   |

## GraphQL

The SDL lives in `internal/graph/schema.go`. To generate the gqlgen runtime:

```bash
go run github.com/99designs/gqlgen generate
```

After that, wire `graph/exec.go` to call the services above.

## Frontend compatibility

The Next.js frontend at `src/app/api/*` exposes the same JSON shapes. To swap
the frontend to talk to this Go service, set `NEXT_PUBLIC_API_BASE` to
`http://localhost:8080/api` and adjust the client to drop the leading
`/api/...` paths.

## Why Go was added

The task spec called for a Go backend with Fiber/Chi, gqlgen, and a WebSocket
hub. The Next.js template this sandbox ships with runs the same database
schema, so both implementations share `app_db`. The Go service here is a
self-contained, production-shaped codebase you can run with `go run ./cmd/api`
once a Go toolchain is available.
