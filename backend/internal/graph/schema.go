package graph

// Schema is the SDL definition for the LaunchStore GraphQL gateway.
// It mirrors the REST surface so a frontend can pick either transport.
//
// To regenerate the gqlgen artifacts, run from the backend/ dir:
//   go run github.com/99designs/gqlgen generate
const Schema = `
scalar Time
scalar UUID

enum OrderStatus {
  PENDING
  PAID
  PROCESSING
  SHIPPED
  DELIVERED
  CANCELLED
  REFUNDED
}

type Store {
  id: UUID!
  slug: String!
  name: String!
  tagline: String
  description: String
  primaryColor: String!
  accentColor: String!
  backgroundColor: String!
  textColor: String!
  fontHeading: String!
  fontBody: String!
  isPublished: Boolean!
  aiGenerated: Boolean!
  createdAt: Time!
  productCount: Int!
  orderCount: Int!
  revenueCents: Int!
  products: [Product!]!
}

type Product {
  id: UUID!
  storeId: UUID!
  title: String!
  handle: String!
  description: String
  priceCents: Int!
  compareAtCents: Int
  currency: String!
  inventory: Int!
  imageUrl: String
  tags: [String!]!
  status: String!
  isFeatured: Boolean!
  aiEnhanced: Boolean!
  createdAt: Time!
}

type Order {
  id: UUID!
  orderNumber: String!
  storeId: UUID!
  customerEmail: String!
  customerName: String
  totalCents: Int!
  status: OrderStatus!
  paymentMethod: String!
  createdAt: Time!
}

type AIJob {
  id: UUID!
  type: String!
  status: String!
  prompt: String
  outputText: String
  durationMs: Int
  createdAt: Time!
}

type GlobalStats {
  totalRevenueCents: Int!
  totalOrders: Int!
  totalStores: Int!
  totalProducts: Int!
}

type StoreAnalytics {
  totalRevenueCents: Int!
  totalOrders: Int!
  last7RevenueCents: Int!
  last7Orders: Int!
  last30RevenueCents: Int!
  last30Orders: Int!
  series: [AnalyticsPoint!]!
  topProducts: [TopProduct!]!
}

type AnalyticsPoint {
  day: String!
  revenue: Int!
  orders: Int!
}

type TopProduct {
  productId: String!
  title: String!
  units: Int!
  revenue: Int!
}

input CreateStoreInput {
  brandPrompt: String!
  useAI: Boolean!
}

input CreateProductInput {
  storeId: UUID!
  title: String!
  description: String
  priceCents: Int!
  inventory: Int!
  imageUrl: String
  tags: [String!]
  useAI: Boolean!
}

input CheckoutItemInput {
  productId: UUID!
  quantity: Int!
}

input ShippingAddressInput {
  line1: String!
  line2: String
  city: String!
  state: String!
  postal: String!
  country: String!
}

input CheckoutInput {
  storeId: UUID!
  customerEmail: String!
  customerName: String!
  shippingAddress: ShippingAddressInput!
  items: [CheckoutItemInput!]!
  paymentMethod: String!
}

type Query {
  stores: [Store!]!
  store(slug: String!): Store
  product(id: UUID!): Product
  orders(storeId: UUID!): [Order!]!
  analytics: GlobalStats!
  storeAnalytics(storeId: UUID!): StoreAnalytics!
  aiJobs(storeId: UUID): [AIJob!]!
}

type Mutation {
  createStore(input: CreateStoreInput!): Store!
  createProduct(input: CreateProductInput!): Product!
  checkout(input: CheckoutInput!): Order!
  enhanceImage(imageBase64: String!, productId: UUID): AIJob!
}
`
