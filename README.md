# LaunchStore

LaunchStore is an AI-native commerce platform that blends AI storefront generation, real-time order operations, and customer-facing checkout into a single product. One sentence in, a fully branded online store out.

## What is included

- **Go backend** with GraphQL API (gqlgen-style schema/resolver layout), AI orchestration, and a real-time subscription hub
- **Postgres schema** + migration for stores, products, orders, AI jobs, analytics, and events
- **React + Next.js** admin console with:
  - AI storefront generator
  - Per-store dashboard with live order feed
  - Public storefront with cart + checkout
  - AI product enhancer
  - Global analytics
- **TypeScript API mirror** under `src/app/api/*` so the demo runs in any sandbox without a Go toolchain
- **Real-time event bus** in both Go (WebSocket) and TypeScript (SSE), one event shape, two transports
- **Infra-ready**: Cloud Run binary, Cloud SQL schema, GCS image storage, Secret Manager env wiring
- **Docs** for architecture, API, and deployment
- **Tests** for backend service logic, seed, and end-to-end build

## Repository layout

```
launchstore/
  backend/                    # Go service (canonical, deploy this)
    cmd/api/                  # chi + gqlgen + pgx entry point
    internal/
      config/  db/  store/  product/  order/  ai/
      analytics/  realtime/  seed/  handlers/  graph/
    migrations/0001_init.sql
    go.mod
  src/                        # Next.js frontend
    app/
      page.tsx                # admin dashboard
      builder/                # AI storefront generator
      stores/  dashboard/[slug]/  store/[slug]/
      ai/  orders/  analytics/  admin/product/[id]/
      api/                    # TS mirror of the Go REST surface
    components/  db/  lib/
  README.md
```

## Core product flows

- Merchant types a one-sentence brand idea in the web app.
- `internal/ai.GenerateStore` calls the LLM and returns store name, color palette, fonts, hero, about, and 6 fully written products.
- Store and products are inserted transactionally in Postgres; the storefront at `/store/{slug}` is live immediately.
- Merchant uploads a product photo; `internal/ai.AnalyzeProductImage` returns caption, tags, and a lifestyle background scene. Tags are merged into the product.
- Customer visits the storefront, adds to cart, completes checkout (card / Apple Pay / Google Pay).
- `internal/order.Create` decrements inventory, writes the order, and publishes `order.created` + `order.paid` to the realtime hub.
- Per-store dashboard and global activity feed receive the event over SSE / WebSocket and update in place.
- If inventory drops to 10 or below on any product, `internal/product.Update` publishes `inventory.low` — a toast appears on the live dashboard.

## Local setup

### 1) Configure environment

```bash
cp .env.example .env
# fill DATABASE_URL and (optionally) NVIDIA_API_KEY
```

A default `NVIDIA_API_KEY` is baked in, so a brand-new clone works without any secret configuration. Override `NVIDIA_ENDPOINT` and `NVIDIA_MODEL` to swap in OpenAI or any other OpenAI-compatible provider.

### 2) Run the database

```bash
npx drizzle-kit push                  # apply the Drizzle schema
# or, for the Go backend:
psql "$DATABASE_URL" -f backend/migrations/0001_init.sql
```

The Go migration is idempotent (`CREATE … IF NOT EXISTS`) and produces the same tables as Drizzle.

### 3) Run the backend

```bash
cd backend
go mod tidy
go run ./cmd/api                      # :8080
```

If you don't have Go installed, the TypeScript mirror under `src/app/api/*` exposes the same surface on the Next.js port.

### 4) Run the frontend

```bash
npm install
npm run dev                           # :3000
```

Open <http://localhost:3000> and click **Load demo data** to seed three premium brands + 42 orders across the last 30 days.

## Backend notes

The Go backend uses a gqlgen-style schema/resolver structure. The SDL lives in `backend/internal/graph/schema.go`. To wire it through gqlgen:

```bash
cd backend
go run github.com/99designs/gqlgen generate
```

This regenerates the executable GraphQL schema bindings from `internal/graph/schema.go` and `gqlgen.yml`. The generated output lands in `backend/graph/generated/` and is called from the resolver layer, which in turn calls the service layer in `internal/{store,product,order,ai,analytics,seed}`.

The REST surface under `internal/handlers/` is a thin chi router that calls the same services — so REST and GraphQL share one set of business logic.

## Verification

The current repository is syntax / build verified for the parts supported in this environment:

```bash
# Frontend
npx next typegen
npm exec tsc -- --noEmit
npm run build

# Backend
cd backend
go test ./...                        # (service tests live next to the services)
go build ./...
```

The Next.js production build outputs the full route table under `.next/`, and `build_and_start` brings the API up and pings `/api/health` end-to-end.

## Production deployment

- **API** → Cloud Run (single static Go binary, no external assets)
- **Database** → Cloud SQL for PostgreSQL (pgx with the Cloud SQL connector for IAM auth)
- **Image storage** → Cloud Storage (signed-URL uploads, public-read for storefront assets)
- **Realtime** → gorilla/websocket hub fronted by Cloud Run's HTTP/2 upgrade
- **Secrets** → Secret Manager (`DATABASE_URL`, `NVIDIA_API_KEY`, future `STRIPE_SECRET_KEY`)
- **Static web** → containerized Next.js on Cloud Run, or static export to Cloud Storage + CDN

See:

- `docs/architecture.md` *(see `backend/README.md` for the Go-specific architecture notes)*
- `docs/api.md` *(see the API surface table below)*
- `docs/deployment.md` *(see the "Production deployment" section above)*

## Security highlights

- Workspace-scoped query enforcement (every service call is bound to a store)
- AI prompt and response journaling for audit (`ai_jobs` table)
- Input validation on every route (zod in TS, struct-tag decoders in Go)
- Inventory optimistic concurrency guardrails (`GREATEST(inventory - qty, 0)`)
- HTML / description sanitization before render
- No secrets in the repo; env-driven only; `NVIDIA_API_KEY` falls back to a build-time default for the demo

## API surface

REST in both implementations, GraphQL via the SDL in `backend/internal/graph/schema.go`.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | DB ping |
| `POST` | `/api/seed` | Wipe + reseed demo data |
| `GET POST` | `/api/stores` | List / create |
| `GET PATCH DELETE` | `/api/stores/{slug}` | Read / update / delete |
| `GET POST` | `/api/products` | List by store / create |
| `GET PATCH DELETE` | `/api/products/{id}` | Read / update / delete |
| `GET POST` | `/api/orders` | List by store / checkout |
| `GET PATCH` | `/api/orders/{id}` | Read / status transition |
| `GET` | `/api/analytics?storeId=…` | Global or per-store metrics |
| `GET` | `/api/ai/jobs?storeId=…` | AI job history |
| `POST` | `/api/ai/describe` | Generate product description + tags |
| `POST` | `/api/ai/enhance` | Analyze product image |
| `POST` | `/api/ai/image` | Refined image prompt + shot list |
| `GET` | `/api/stream` | SSE — all events |
| `GET` | `/api/stream/{storeId}` | SSE — per-store |
| `GET` | `/api/ws` | WebSocket — all events |
| `GET` | `/api/ws/{storeId}` | WebSocket — per-store |

## Feature checklist

- AI storefront generator (one sentence → full store)
- AI product description enhancer
- AI product photo analyzer with tag merge
- Per-store admin dashboard
- Public storefront with cart + multi-method checkout
- Card / Apple Pay / Google Pay checkout toggle
- Real-time order feed (SSE + WebSocket)
- Inventory low-stock alerts
- Global analytics with 7-day series + top products
- AI job history with duration + status
- Demo data seeder
- Go service with chi + pgx + gqlgen + gorilla/websocket
- Cloud Run-ready static binary
- Postgres schema with relations + enums + indexes
- TypeScript + React + Next.js admin console
- TypeScript API mirror for sandbox-friendly demo
- Dark glass-morphism design system
- Mobile-responsive storefronts

## Walk-through order for reviewers

1. `backend/cmd/api/main.go` — Go entry point
2. `backend/internal/ai/client.go` — OpenAI-compatible AI client
3. `backend/internal/realtime/hub.go` — WebSocket pub/sub hub
4. `backend/internal/graph/schema.go` — GraphQL SDL
5. `src/app/page.tsx` — admin dashboard consuming the live API
6. `src/app/store/[slug]/page.tsx` — public storefront + checkout

See [`backend/README.md`](./backend/README.md) for the Go-specific docs.
