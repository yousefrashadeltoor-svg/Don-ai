/**
 * Official Logo & Brand Resolution for Don AI.
 *
 * Every provider, model, and browsed web platform resolves to its official logo:
 *  1. Official favicon (for web platforms / Arena.ai / JarvisAI / custom relays)
 *  2. Simple Icons via Iconify (for exact AI lab marks)
 *  3. High-contrast monogram fallback
 */

const ICONIFY = "https://api.iconify.design/simple-icons";

export const BRAND_ICONS: Record<string, string> = {
  openai: "openai",
  anthropic: "anthropic",
  google: "google",
  "google-gemini": "googlegemini",
  gemini: "googlegemini",
  meta: "meta",
  llama: "meta",
  deepseek: "deepseek",
  mistral: "mistralai",
  "mistral-ai": "mistralai",
  xai: "x",
  grok: "x",
  cohere: "cohere",
  perplexity: "perplexity",
  alibaba: "alibabacloud",
  alibabacloud: "alibabacloud",
  qwen: "alibabacloud",
  dashscope: "alibabacloud",
  nvidia: "nvidia",
  microsoft: "microsoft",
  azure: "microsoft",
  huggingface: "huggingface",
  vercel: "vercel",
  github: "github",
  cloudflare: "cloudflare",
  together: "together",
  groq: "groq",
  cerebras: "cerebras",
  fireworks: "fireworks",
  sambanova: "sambanova",
  ai21: "ai21",
  upstage: "upstage",
  nscale: "nscale",
  hyperbolic: "hyperbolic",
  novita: "novita",
  lambda: "lambda",
  baseten: "baseten",
  replicate: "replicate",
  vllm: "vllm",
  ollama: "ollama",
  lmstudio: "lmstudio",
  openrouter: "openrouter",
  jina: "jina",
  elevenlabs: "elevenlabs",
  stability: "stabilityai",
  runway: "runwayml",
  bytedance: "bytedance",
  tencent: "tencentcloud",
  baidu: "baidu",
  zhipu: "zhipuai",
  zai: "zhipuai",
  minimax: "minimax",
  moonshot: "moonshotai",
  kimi: "moonshotai",
  stepfun: "stepfun",
  nous: "nousresearch",
  siliconflow: "siliconflow",
  featherless: "featherless",
  deepinfra: "deepinfra",
  clarifai: "clarifai",
  databricks: "databricks",
  ibm: "ibm",
  amazon: "amazon",
  bedrock: "amazonwebservices",
  snowflake: "snowflake",
  oracle: "oracle",
};

export const MODEL_BRANDS: {
  match: RegExp;
  icon: string;
  color: string;
  brand: string;
}[] = [
  { match: /(^|\/)(gpt|o[1-9]|chatgpt|codex|davinci|dall-e|whisper|text-embedding|sora|computer-use)/i, icon: "openai", color: "#111827", brand: "OpenAI" },
  { match: /(^|\/)claude/i, icon: "anthropic", color: "#c2613f", brand: "Anthropic" },
  { match: /(^|\/)(gemini|gemma|palm|veo|imagen|lyria)/i, icon: "googlegemini", color: "#2563eb", brand: "Google" },
  { match: /(^|\/)(llama|codellama|muse|scout|maverick)/i, icon: "meta", color: "#0866ff", brand: "Meta" },
  { match: /(^|\/)(deepseek|r1-)/i, icon: "deepseek", color: "#3b5bdb", brand: "DeepSeek" },
  { match: /(^|\/)(qwen|qwq|tongyi)/i, icon: "alibabacloud", color: "#ea580c", brand: "Alibaba" },
  { match: /(^|\/)(mistral|mixtral|magistral|codestral|devstral|pixtral|ministral|voxtral)/i, icon: "mistralai", color: "#ea580c", brand: "Mistral" },
  { match: /(^|\/)grok/i, icon: "x", color: "#111827", brand: "xAI" },
  { match: /(^|\/)(command|aya)/i, icon: "cohere", color: "#39594d", brand: "Cohere" },
  { match: /(^|\/)(kimi|moonshot)/i, icon: "moonshotai", color: "#5b21b6", brand: "Moonshot" },
  { match: /(^|\/)(glm|chatglm)/i, icon: "zhipuai", color: "#2563eb", brand: "Zhipu AI" },
  { match: /(^|\/)ernie/i, icon: "baidu", color: "#2932e1", brand: "Baidu" },
  { match: /(^|\/)(doubao|seed)/i, icon: "bytedance", color: "#1d4ed8", brand: "ByteDance" },
  { match: /(^|\/)hunyuan/i, icon: "tencentcloud", color: "#0284c7", brand: "Tencent" },
  { match: /(^|\/)(minimax|abab)/i, icon: "minimax", color: "#dc2626", brand: "MiniMax" },
  { match: /(^|\/)(phi-|wizardlm)/i, icon: "microsoft", color: "#0078d4", brand: "Microsoft" },
  { match: /(^|\/)(nemotron|nvidia)/i, icon: "nvidia", color: "#65a30d", brand: "NVIDIA" },
  { match: /(^|\/)jamba/i, icon: "ai21", color: "#18181b", brand: "AI21" },
  { match: /(^|\/)solar/i, icon: "upstage", color: "#18181b", brand: "Upstage" },
  { match: /(^|\/)dbrx/i, icon: "databricks", color: "#dc2626", brand: "Databricks" },
  { match: /(^|\/)(hermes|nous|openhermes)/i, icon: "nousresearch", color: "#b45309", brand: "Nous" },
  { match: /(^|\/)step/i, icon: "stepfun", color: "#334155", brand: "StepFun" },
  { match: /(^|\/)mimo/i, icon: "xiaomi", color: "#ea580c", brand: "Xiaomi" },
  { match: /(^|\/)(titan|nova)/i, icon: "amazon", color: "#d97706", brand: "Amazon" },
  { match: /(^|\/)granite/i, icon: "ibm", color: "#0f62fe", brand: "IBM" },
  { match: /(^|\/)(sonar|perplexity)/i, icon: "perplexity", color: "#0f766e", brand: "Perplexity" },
  { match: /(^|\/)arena/i, icon: "openai", color: "#111827", brand: "Arena" },
];

export interface LogoTarget {
  icon?: string | null;
  domain?: string | null;
  name?: string | null;
}

export function extractDomain(input: string): string {
  try {
    return new URL(input).hostname.replace(/^www\./, "");
  } catch {
    return input.replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
  }
}

export function siteFaviconUrl(urlOrDomain: string, size = 64): string {
  const host = extractDomain(urlOrDomain);
  if (!host) return "";
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=${size}`;
}

/** Ordered list of logo URLs for a provider (light-mode crisp marks). */
export function providerLogoCandidates(target: LogoTarget): string[] {
  const urls: string[] = [];
  const icon = target.icon ? BRAND_ICONS[target.icon] : null;
  if (icon) {
    urls.push(`${ICONIFY}/${icon}.svg?color=%2318181b&height=64`);
  }
  const domain = (target.domain ?? "").trim();
  if (domain) {
    const host = extractDomain(domain);
    if (host && host !== "localhost" && !host.startsWith("127.0.0.1")) {
      urls.push(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`);
      urls.push(`https://icons.duckduckgo.com/ip3/${encodeURIComponent(host)}.ico`);
    }
  }
  return urls;
}

export function modelBrand(modelId: string): { icon: string; color: string; brand: string } | null {
  const id = (modelId ?? "").toLowerCase();
  for (const entry of MODEL_BRANDS) {
    if (entry.match.test(id)) return { icon: entry.icon, color: entry.color, brand: entry.brand };
  }
  return null;
}

/** Logo candidates for a model: exact brand mark first, then provider logo. */
export function modelLogoCandidates(
  modelId: string,
  provider?: LogoTarget | null,
): { urls: string[]; color: string; brand?: string } {
  const brand = modelBrand(modelId);
  const urls: string[] = [];
  if (brand) {
    const slug = BRAND_ICONS[brand.icon] ?? brand.icon;
    urls.push(`${ICONIFY}/${slug}.svg?color=${encodeURIComponent(brand.color)}&height=64`);
  }
  urls.push(...providerLogoCandidates(provider ?? {}));
  return { urls, color: brand?.color ?? "#334155", brand: brand?.brand };
}

export function monogram(name: string): string {
  const clean = (name ?? "").trim();
  if (!clean) return "D";
  const parts = clean.split(/[\s\-_/]+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function neutralToneFor(seed: string): string {
  const tones = [
    "#18181b",
    "#27272a",
    "#334155",
    "#1e293b",
    "#374151",
    "#0f172a",
  ];
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return tones[hash % tones.length];
}
