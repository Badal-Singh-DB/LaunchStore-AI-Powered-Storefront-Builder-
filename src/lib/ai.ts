// ============================================================
// AI Service Layer
// Mirrors a Go service module structure (ai/service.go style)
// Uses NVIDIA Integrate API for text + multimodal generation
// ============================================================

const INVOKE_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const DEFAULT_MODEL = "qwen/qwen3.5-122b-a10b";

type AIMessage =
  | { role: "system" | "user" | "assistant"; content: string }
  | {
      role: "user";
      content: Array<
        | { type: "text"; text: string }
        | { type: "image_url"; image_url: { url: string } }
      >;
    };

interface ChatPayload {
  model?: string;
  messages: AIMessage[];
  max_tokens?: number;
  temperature?: number;
  top_p?: number;
  stream?: boolean;
  response_format?: { type: "json_object" };
}

export interface AICompletionOptions {
  prompt: string;
  system?: string;
  model?: string;
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  jsonMode?: boolean;
  imageBase64?: string;
}

function getApiKey(): string {
  const key =
    process.env.NVIDIA_API_KEY ||
    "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";
  return key;
}

export async function aiComplete(
  opts: AICompletionOptions
): Promise<string> {
  const apiKey = getApiKey();
  const messages: AIMessage[] = [];

  if (opts.system) {
    messages.push({ role: "system", content: opts.system });
  }

  if (opts.imageBase64) {
    messages.push({
      role: "user",
      content: [
        {
          type: "image_url",
          image_url: { url: `data:image/png;base64,${opts.imageBase64}` },
        },
        { type: "text", text: opts.prompt },
      ],
    });
  } else {
    messages.push({ role: "user", content: opts.prompt });
  }

  const payload: ChatPayload = {
    model: opts.model || DEFAULT_MODEL,
    messages,
    max_tokens: opts.maxTokens ?? 4096,
    temperature: opts.temperature ?? 0.6,
    top_p: opts.topP ?? 0.95,
    stream: false,
  };

  if (opts.jsonMode) {
    payload.response_format = { type: "json_object" };
  }

  const res = await fetch(INVOKE_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`AI API error ${res.status}: ${errText.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content || "";
  return text;
}

// ============================================================
// Storefront generation
// Takes a brand description and returns structured store data
// ============================================================
export interface GeneratedStore {
  storeName: string;
  slug: string;
  tagline: string;
  description: string;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  fontHeading: string;
  fontBody: string;
  products: Array<{
    title: string;
    handle: string;
    description: string;
    priceCents: number;
    tags: string[];
    imagePrompt: string;
  }>;
  hero: {
    headline: string;
    subheadline: string;
    ctaText: string;
  };
  about: {
    heading: string;
    body: string;
  };
}

const STORE_GEN_SYSTEM = `You are a world-class brand strategist and e-commerce copywriter. You generate complete, premium-feeling storefronts from a single brand idea. You always return valid JSON that matches the requested schema exactly. You favor bold, modern, editorial copy that feels like a $10M DTC brand. You pick harmonious color palettes and font pairings. Prices are in cents (integer).`;

export async function generateStore(brandPrompt: string): Promise<GeneratedStore> {
  const schemaHint = `Return JSON with this exact shape:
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
Generate exactly 6 products. Make them cohesive with the brand.`;

  const text = await aiComplete({
    system: STORE_GEN_SYSTEM,
    prompt: `Brand idea: ${brandPrompt}\n\n${schemaHint}`,
    jsonMode: true,
    maxTokens: 6000,
    temperature: 0.75,
  });

  const cleaned = text.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
  const parsed = JSON.parse(cleaned) as GeneratedStore;

  // Sanity fallback
  if (!parsed.storeName) {
    throw new Error("AI did not return valid store JSON");
  }

  return parsed;
}

// ============================================================
// Product description enhancer
// ============================================================
export async function enhanceProductDescription(
  title: string,
  category: string
): Promise<{ description: string; tags: string[] }> {
  const text = await aiComplete({
    system:
      "You write premium, editorial product descriptions for DTC brands. You return valid JSON only.",
    prompt: `Write a product description and 4-6 SEO tags for: "${title}" in category "${category}". Return JSON: { "description": "string (3-4 sentences, sensory, benefit-led)", "tags": ["string"] }`,
    jsonMode: true,
    maxTokens: 1200,
    temperature: 0.7,
  });
  const cleaned = text.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
  return JSON.parse(cleaned);
}

// ============================================================
// Image enhancement prompt generator
// Produces a copy that goes alongside an uploaded image
// ============================================================
export async function analyzeProductImage(
  imageBase64: string
): Promise<{ caption: string; tags: string[]; suggestedBackground: string }> {
  const text = await aiComplete({
    system:
      "You are a product photography director. Analyze the uploaded product image and return JSON describing it concisely.",
    prompt: `Analyze this product image. Return JSON:
{
  "caption": "string (1-2 sentence editorial caption)",
  "tags": ["string", "string", "string"],
  "suggestedBackground": "string (describe an aspirational lifestyle scene to place this product in)"
}`,
    imageBase64,
    jsonMode: true,
    maxTokens: 800,
    temperature: 0.5,
  });
  const cleaned = text.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
  return JSON.parse(cleaned);
}
