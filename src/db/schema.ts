import {
  pgTable,
  text,
  varchar,
  integer,
  boolean,
  timestamp,
  jsonb,
  real,
  pgEnum,
  uuid,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// ============================================================
// ENUMS
// ============================================================
export const orderStatusEnum = pgEnum("order_status", [
  "pending",
  "paid",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
]);

export const aiJobTypeEnum = pgEnum("ai_job_type", [
  "store_generation",
  "product_description",
  "image_enhance",
  "background_removal",
  "lifestyle_mockup",
]);

export const aiJobStatusEnum = pgEnum("ai_job_status", [
  "queued",
  "running",
  "completed",
  "failed",
]);

// ============================================================
// STORES
// ============================================================
export const stores = pgTable(
  "stores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: varchar("slug", { length: 80 }).notNull().unique(),
    name: varchar("name", { length: 160 }).notNull(),
    tagline: text("tagline"),
    description: text("description"),
    brandPrompt: text("brand_prompt").notNull(),
    logoUrl: text("logo_url"),
    coverUrl: text("cover_url"),
    primaryColor: varchar("primary_color", { length: 16 }).default("#0F172A"),
    accentColor: varchar("accent_color", { length: 16 }).default("#6366F1"),
    backgroundColor: varchar("background_color", { length: 16 }).default("#FFFFFF"),
    textColor: varchar("text_color", { length: 16 }).default("#0F172A"),
    fontHeading: varchar("font_heading", { length: 80 }).default("Inter"),
    fontBody: varchar("font_body", { length: 80 }).default("Inter"),
    currency: varchar("currency", { length: 8 }).default("USD"),
    contactEmail: varchar("contact_email", { length: 160 }),
    instagram: varchar("instagram", { length: 80 }),
    twitter: varchar("twitter", { length: 80 }),
    isPublished: boolean("is_published").default(true),
    aiGenerated: boolean("ai_generated").default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (t) => ({
    slugIdx: index("stores_slug_idx").on(t.slug),
  })
);

// ============================================================
// PRODUCTS
// ============================================================
export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 200 }).notNull(),
    handle: varchar("handle", { length: 120 }).notNull(),
    description: text("description"),
    priceCents: integer("price_cents").notNull(),
    compareAtCents: integer("compare_at_cents"),
    currency: varchar("currency", { length: 8 }).default("USD"),
    sku: varchar("sku", { length: 80 }),
    inventory: integer("inventory").default(100),
    trackInventory: boolean("track_inventory").default(true),
    imageUrl: text("image_url"),
    galleryUrls: jsonb("gallery_urls").$type<string[]>().default([]),
    tags: jsonb("tags").$type<string[]>().default([]),
    variants: jsonb("variants").$type<{ name: string; values: string[] }[]>().default([]),
    status: varchar("status", { length: 24 }).default("active"),
    isFeatured: boolean("is_featured").default(false),
    aiEnhanced: boolean("ai_enhanced").default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (t) => ({
    storeIdx: index("products_store_idx").on(t.storeId),
    handleIdx: index("products_handle_idx").on(t.storeId, t.handle),
  })
);

// ============================================================
// ORDERS
// ============================================================
export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderNumber: varchar("order_number", { length: 32 }).notNull().unique(),
    storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
    customerEmail: varchar("customer_email", { length: 200 }).notNull(),
    customerName: varchar("customer_name", { length: 200 }),
    shippingAddress: jsonb("shipping_address").$type<{
      line1: string;
      line2?: string;
      city: string;
      state: string;
      postal: string;
      country: string;
    }>(),
    subtotalCents: integer("subtotal_cents").notNull(),
    shippingCents: integer("shipping_cents").default(0),
    taxCents: integer("tax_cents").default(0),
    totalCents: integer("total_cents").notNull(),
    currency: varchar("currency", { length: 8 }).default("USD"),
    status: orderStatusEnum("status").default("pending"),
    paymentMethod: varchar("payment_method", { length: 32 }).default("card"),
    paymentIntent: text("payment_intent"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (t) => ({
    storeIdx: index("orders_store_idx").on(t.storeId),
    statusIdx: index("orders_status_idx").on(t.status),
  })
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    productId: uuid("product_id").notNull().references(() => products.id),
    productTitle: varchar("product_title", { length: 200 }).notNull(),
    productImage: text("product_image"),
    quantity: integer("quantity").notNull(),
    priceCents: integer("price_cents").notNull(),
    variantLabel: varchar("variant_label", { length: 80 }),
  },
  (t) => ({
    orderIdx: index("order_items_order_idx").on(t.orderId),
  })
);

// ============================================================
// AI JOBS
// ============================================================
export const aiJobs = pgTable(
  "ai_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    storeId: uuid("store_id").references(() => stores.id, { onDelete: "set null" }),
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    type: aiJobTypeEnum("type").notNull(),
    status: aiJobStatusEnum("status").default("queued"),
    prompt: text("prompt"),
    inputImage: text("input_image"),
    outputImage: text("output_image"),
    outputText: text("output_text"),
    outputJson: jsonb("output_json"),
    model: varchar("model", { length: 80 }),
    error: text("error"),
    durationMs: integer("duration_ms"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (t) => ({
    storeIdx: index("ai_jobs_store_idx").on(t.storeId),
    typeIdx: index("ai_jobs_type_idx").on(t.type),
  })
);

// ============================================================
// ANALYTICS EVENTS
// ============================================================
export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    type: varchar("type", { length: 32 }).notNull(),
    sessionId: varchar("session_id", { length: 80 }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (t) => ({
    storeIdx: index("events_store_idx").on(t.storeId),
    typeIdx: index("events_type_idx").on(t.type),
  })
);

// ============================================================
// RELATIONS
// ============================================================
export const storesRelations = relations(stores, ({ many }) => ({
  products: many(products),
  orders: many(orders),
  aiJobs: many(aiJobs),
  events: many(events),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  store: one(stores, { fields: [products.storeId], references: [stores.id] }),
  orderItems: many(orderItems),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  store: one(stores, { fields: [orders.storeId], references: [stores.id] }),
  items: many(orderItems),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
  product: one(products, { fields: [orderItems.productId], references: [products.id] }),
}));
