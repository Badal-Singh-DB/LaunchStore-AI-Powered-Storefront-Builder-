-- 0001_init.sql
-- LaunchStore schema. Idempotent (CREATE IF NOT EXISTS) so the bootstrap
-- runner can apply this on a fresh database.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN
    CREATE TYPE order_status AS ENUM (
        'pending','paid','processing','shipped','delivered','cancelled','refunded'
    );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE ai_job_type AS ENUM (
        'store_generation','product_description','image_enhance','background_removal','lifestyle_mockup'
    );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE ai_job_status AS ENUM ('queued','running','completed','failed');
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS stores (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug            VARCHAR(80) NOT NULL UNIQUE,
    name            VARCHAR(160) NOT NULL,
    tagline         TEXT,
    description     TEXT,
    brand_prompt    TEXT NOT NULL,
    logo_url        TEXT,
    cover_url       TEXT,
    primary_color   VARCHAR(16) DEFAULT '#0F172A',
    accent_color    VARCHAR(16) DEFAULT '#6366F1',
    background_color VARCHAR(16) DEFAULT '#FFFFFF',
    text_color      VARCHAR(16) DEFAULT '#0F172A',
    font_heading    VARCHAR(80) DEFAULT 'Inter',
    font_body       VARCHAR(80) DEFAULT 'Inter',
    currency        VARCHAR(8)  DEFAULT 'USD',
    contact_email   VARCHAR(160),
    instagram       VARCHAR(80),
    twitter         VARCHAR(80),
    is_published    BOOLEAN DEFAULT TRUE,
    ai_generated    BOOLEAN DEFAULT FALSE,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS stores_slug_idx ON stores (slug);

CREATE TABLE IF NOT EXISTS products (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id        UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    title           VARCHAR(200) NOT NULL,
    handle          VARCHAR(120) NOT NULL,
    description     TEXT,
    price_cents     INTEGER NOT NULL,
    compare_at_cents INTEGER,
    currency        VARCHAR(8) DEFAULT 'USD',
    sku             VARCHAR(80),
    inventory       INTEGER DEFAULT 100,
    track_inventory BOOLEAN DEFAULT TRUE,
    image_url       TEXT,
    gallery_urls    JSONB DEFAULT '[]',
    tags            JSONB DEFAULT '[]',
    variants        JSONB DEFAULT '[]',
    status          VARCHAR(24) DEFAULT 'active',
    is_featured     BOOLEAN DEFAULT FALSE,
    ai_enhanced     BOOLEAN DEFAULT FALSE,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS products_store_idx ON products (store_id);
CREATE INDEX IF NOT EXISTS products_handle_idx ON products (store_id, handle);

CREATE TABLE IF NOT EXISTS orders (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number    VARCHAR(32) NOT NULL UNIQUE,
    store_id        UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    customer_email  VARCHAR(200) NOT NULL,
    customer_name   VARCHAR(200),
    shipping_address JSONB,
    subtotal_cents  INTEGER NOT NULL,
    shipping_cents  INTEGER DEFAULT 0,
    tax_cents       INTEGER DEFAULT 0,
    total_cents     INTEGER NOT NULL,
    currency        VARCHAR(8) DEFAULT 'USD',
    status          order_status DEFAULT 'pending',
    payment_method  VARCHAR(32) DEFAULT 'card',
    payment_intent  TEXT,
    notes           TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS orders_store_idx ON orders (store_id);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status);

CREATE TABLE IF NOT EXISTS order_items (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id      UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id    UUID NOT NULL REFERENCES products(id),
    product_title VARCHAR(200) NOT NULL,
    product_image TEXT,
    quantity      INTEGER NOT NULL,
    price_cents   INTEGER NOT NULL,
    variant_label VARCHAR(80)
);
CREATE INDEX IF NOT EXISTS order_items_order_idx ON order_items (order_id);

CREATE TABLE IF NOT EXISTS ai_jobs (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id     UUID REFERENCES stores(id) ON DELETE SET NULL,
    product_id   UUID REFERENCES products(id) ON DELETE SET NULL,
    type         ai_job_type NOT NULL,
    status       ai_job_status DEFAULT 'queued',
    prompt       TEXT,
    input_image  TEXT,
    output_image TEXT,
    output_text  TEXT,
    output_json  JSONB,
    model        VARCHAR(80),
    error        TEXT,
    duration_ms  INTEGER,
    created_at   TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ai_jobs_store_idx ON ai_jobs (store_id);
CREATE INDEX IF NOT EXISTS ai_jobs_type_idx ON ai_jobs (type);

CREATE TABLE IF NOT EXISTS events (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id   UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    product_id UUID REFERENCES products(id) ON DELETE SET NULL,
    type       VARCHAR(32) NOT NULL,
    session_id VARCHAR(80),
    metadata   JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS events_store_idx ON events (store_id);
CREATE INDEX IF NOT EXISTS events_type_idx ON events (type);
