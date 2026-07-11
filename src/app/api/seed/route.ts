import { NextResponse } from "next/server";
import { db } from "@/db";
import { stores, products, orders, orderItems } from "@/db/schema";
import { generateOrderNumber } from "@/lib/utils";

export const dynamic = "force-dynamic";

const SEED_STORES = [
  {
    name: "Aether & Stone",
    slug: "aether-stone",
    tagline: "Heirloom jewelry, modern craft",
    description:
      "Hand-cut gemstones set in recycled metals. Each piece is designed in Brooklyn and made by master jewelers in Jaipur.",
    primaryColor: "#0B0B0F",
    accentColor: "#C9A96E",
    backgroundColor: "#FAF7F2",
    textColor: "#0B0B0F",
    fontHeading: "Playfair Display",
    fontBody: "Inter",
    contactEmail: "hello@aetherandstone.shop",
    instagram: "@aetherandstone",
    products: [
      { title: "Solstice Ring", price: 12800, desc: "A 14k recycled gold band set with a 0.4ct salt-and-pepper diamond. One of one.", tag: "rings" },
      { title: "Moonveil Pendant", price: 8900, desc: "Sterling silver crescent with raw moonstone. Adjustable 16–18\" chain.", tag: "necklaces" },
      { title: "Cinder Hoops", price: 9800, desc: "Brushed brass hoops, 1.25\" diameter. Featherlight and architectural.", tag: "earrings" },
      { title: "Driftwood Cuff", price: 16500, desc: "Solid 14k rose gold, hand-hammered finish. Substantial yet wearable.", tag: "bracelets" },
      { title: "Ember Studs", price: 4200, desc: "Pavé-set champagne diamonds in 14k yellow gold. Sold as a pair.", tag: "earrings" },
      { title: "Verge Signet", price: 18900, desc: "Onyx-faced signet in oxidized sterling. Engravable on the reverse.", tag: "rings" },
    ],
  },
  {
    name: "Field Notes Coffee",
    slug: "field-notes-coffee",
    tagline: "Single-origin coffee, traceable to the farm",
    description:
      "We source 25-lot micro-batches direct from farmers in Ethiopia, Colombia, and Sumatra. Roasted to order in Oakland, shipped within 48 hours.",
    primaryColor: "#1F1A17",
    accentColor: "#D97757",
    backgroundColor: "#F5EFE6",
    textColor: "#1F1A17",
    fontHeading: "Fraunces",
    fontBody: "Inter",
    contactEmail: "hello@fieldnotes.coffee",
    instagram: "@fieldnotescoffee",
    products: [
      { title: "Ethiopia Yirgacheffe", price: 2200, desc: "Bright, floral, jasmine and bergamot. Washed process, 1750m altitude.", tag: "single-origin" },
      { title: "Colombia Huila", price: 1900, desc: "Caramel, red apple, brown sugar. Honey process, 1850m altitude.", tag: "single-origin" },
      { title: "Sumatra Mandheling", price: 2400, desc: "Earthy, dark chocolate, cedar. Wet-hulled, 1400m altitude.", tag: "single-origin" },
      { title: "The Roaster's Sampler", price: 4800, desc: "Four 4oz bags of our current seasonal lineup. Whole bean or ground.", tag: "bundles" },
      { title: "Ceramic Pour-Over Kit", price: 8800, desc: "Handmade stoneware dripper + carafe + 100 filters. Olive green glaze.", tag: "gear" },
      { title: "Field Notes Subscription", price: 5500, desc: "A new 12oz bag every 2 weeks. Pause or cancel anytime.", tag: "subscriptions" },
    ],
  },
  {
    name: "North Fold",
    slug: "north-fold",
    tagline: "Technical outerwear for restless people",
    description:
      "Patagonia-made shells, merino base layers, and modular packs designed in Tromsø and tested in the Lyngen Alps.",
    primaryColor: "#0E2A3A",
    accentColor: "#7FB069",
    backgroundColor: "#F4F1EC",
    textColor: "#0E2A3A",
    fontHeading: "Space Grotesk",
    fontBody: "Inter",
    contactEmail: "hello@northfold.no",
    instagram: "@northfold",
    products: [
      { title: "Hardshell 3L Anorak", price: 38000, desc: "3-layer Gore-Tex, fully taped seams, helmet-compatible hood. 420g.", tag: "shells" },
      { title: "Merino 250 Crew", price: 9800, desc: "Australian merino wool, 250gsm. Naturally odor-resistant.", tag: "baselayers" },
      { title: "Traverse 32L Pack", price: 22000, desc: "Robic ripstop, alpine harness belt, ice-axe loops. Built for multi-day.", tag: "packs" },
      { title: "Down Sweater", price: 24000, desc: "800-fill responsibly sourced down. Packs into its own pocket.", tag: "insulation" },
      { title: "All-Weather Glove", price: 8900, desc: "Waterproof leather, PrimaLoft insulation, touchscreen-compatible.", tag: "accessories" },
      { title: "Wool Beanie", price: 3200, desc: "100% merino, double-layered, won't itch. Five colorways.", tag: "accessories" },
    ],
  },
];

const PRODUCT_IMAGES = [
  "https://images.unsplash.com/photo-1605100804763-247f67b3557e?w=800&q=80",
  "https://images.unsplash.com/photo-1599643477877-530eb83abc8e?w=800&q=80",
  "https://images.unsplash.com/photo-1611591437281-460bfbe1220a?w=800&q=80",
  "https://images.unsplash.com/photo-1602173574767-37ac01994b2a?w=800&q=80",
  "https://images.unsplash.com/photo-1617038260897-41a1f14a8ca0?w=800&q=80",
  "https://images.unsplash.com/photo-1603561591411-07134e71a2a9?w=800&q=80",
];

const SAMPLE_FIRST = ["Avery", "Casey", "Jordan", "Riley", "Sasha", "Quinn", "Reese", "Skyler", "Drew", "Kai", "Sage", "Rowan"];
const SAMPLE_LAST = ["Chen", "Patel", "Nakamura", "Okafor", "Rivera", "Cohen", "Sato", "Lopez", "Khan", "Müller"];
const CITIES = [
  { city: "Brooklyn", state: "NY", postal: "11201" },
  { city: "Austin", state: "TX", postal: "78701" },
  { city: "Portland", state: "OR", postal: "97201" },
  { city: "Berlin", state: "BE", postal: "10115" },
  { city: "San Francisco", state: "CA", postal: "94110" },
];

// POST /api/seed -> wipe + reseed demo data
export async function POST() {
  try {
    // wipe
    await db.delete(orderItems);
    await db.delete(orders);
    await db.delete(products);
    await db.delete(stores);

    const allStores = [] as Array<{ id: string; name: string; slug: string }>;
    for (const s of SEED_STORES) {
      const [store] = await db
        .insert(stores)
        .values({
          name: s.name,
          slug: s.slug,
          tagline: s.tagline,
          description: s.description,
          brandPrompt: `Seed store: ${s.name}`,
          primaryColor: s.primaryColor,
          accentColor: s.accentColor,
          backgroundColor: s.backgroundColor,
          textColor: s.textColor,
          fontHeading: s.fontHeading,
          fontBody: s.fontBody,
          contactEmail: s.contactEmail,
          instagram: s.instagram,
          isPublished: true,
          aiGenerated: false,
        })
        .returning();
      allStores.push({ id: store.id, name: store.name, slug: store.slug });

      for (let i = 0; i < s.products.length; i++) {
        const p = s.products[i];
        await db.insert(products).values({
          storeId: store.id,
          title: p.title,
          handle: p.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + i,
          description: p.desc,
          priceCents: p.price,
          currency: "USD",
          inventory: 50 + Math.floor(Math.random() * 200),
          imageUrl: PRODUCT_IMAGES[i % PRODUCT_IMAGES.length],
          tags: [p.tag, s.name.toLowerCase().split(" ")[0]],
          status: "active",
          isFeatured: i < 2,
        });
      }
    }

    // seed some orders across the last 30 days
    for (let i = 0; i < 42; i++) {
      const store = allStores[Math.floor(Math.random() * allStores.length)];
      const first = SAMPLE_FIRST[Math.floor(Math.random() * SAMPLE_FIRST.length)];
      const last = SAMPLE_LAST[Math.floor(Math.random() * SAMPLE_LAST.length)];
      const addr = CITIES[Math.floor(Math.random() * CITIES.length)];
      const email = `${first.toLowerCase()}.${last.toLowerCase()}@example.com`;

      // pick 1-3 products from this store
      const storeProducts = await db.select().from(products);
      const filtered = storeProducts.filter((p) => p.storeId === store.id);
      if (!filtered.length) continue;
      const itemCount = 1 + Math.floor(Math.random() * 3);
      const chosen = Array.from(
        { length: itemCount },
        () => filtered[Math.floor(Math.random() * filtered.length)]
      );
      let subtotal = 0;
      const itemRows = chosen.map((p) => {
        const qty = 1 + Math.floor(Math.random() * 2);
        subtotal += p.priceCents * qty;
        return {
          productId: p.id,
          productTitle: p.title,
          productImage: p.imageUrl,
          quantity: qty,
          priceCents: p.priceCents,
        };
      });
      const shipping = subtotal >= 5000 ? 0 : 999;
      const tax = Math.round(subtotal * 0.08);
      const total = subtotal + shipping + tax;
      const daysAgo = Math.floor(Math.random() * 30);
      const date = new Date(Date.now() - daysAgo * 86400000 - Math.random() * 86400000);
      const statuses = ["paid", "paid", "paid", "shipped", "delivered", "processing"] as const;
      const status = statuses[Math.floor(Math.random() * statuses.length)];

      const [order] = await db
        .insert(orders)
        .values({
          orderNumber: generateOrderNumber(),
          storeId: store.id,
          customerEmail: email,
          customerName: `${first} ${last}`,
          shippingAddress: {
            line1: `${100 + Math.floor(Math.random() * 9000)} ${["Maple","Oak","Pine","Cedar","Elm"][Math.floor(Math.random()*5)]} St`,
            city: addr.city,
            state: addr.state,
            postal: addr.postal,
            country: "US",
          },
          subtotalCents: subtotal,
          shippingCents: shipping,
          taxCents: tax,
          totalCents: total,
          currency: "USD",
          status,
          paymentMethod: ["card","apple_pay","google_pay"][Math.floor(Math.random()*3)],
          createdAt: date,
          updatedAt: date,
        })
        .returning();
      await db.insert(orderItems).values(
        itemRows.map((r) => ({ ...r, orderId: order.id }))
      );
    }

    return NextResponse.json({
      ok: true,
      storesCreated: allStores.length,
      message: "Demo data seeded successfully",
    });
  } catch (err) {
    console.error("POST /api/seed", err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
