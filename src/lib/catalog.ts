import { db } from "@/db";
import { sql } from "drizzle-orm";
import { catalogCache } from "@/db/schema";
import { SEED_PROVIDERS, seedById } from "./registry";
import type { ApiType, CatalogModel, CatalogProvider } from "./types";

const CACHE_KEY = "catalog:v5";
const TTL_MS = 12 * 60 * 60 * 1000;

let memoryCache: { at: number; data: CatalogData } | null = null;
let building: Promise<CatalogData> | null = null;

export interface CatalogData {
  providers: CatalogProvider[];
  models: CatalogModel[];
  fetchedAt: number;
  complete: boolean;
  sources: { modelsdev: number; openrouter: number; litellm: number; seeds: number };
}

const MODELS_DEV = "https://models.dev/api.json";
const OPENROUTER_MODELS = "https://openrouter.ai/api/v1/models";
const OPENROUTER_PROVIDERS = "https://openrouter.ai/api/v1/providers";
const LITELLM =
  "https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json";

/** Documented LiteLLM provider ids -> base URL (used when models.dev has no entry). */
const LITELLM_BASE_URLS: Record<string, string> = {
  openai: "https://api.openai.com/v1",
  anthropic: "https://api.anthropic.com/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta",
  vertex_ai: "https://us-central1-aiplatform.googleapis.com/v1",
  bedrock: "https://bedrock-runtime.us-east-1.amazonaws.com",
  mistral: "https://api.mistral.ai/v1",
  groq: "https://api.groq.com/openai/v1",
  deepseek: "https://api.deepseek.com",
  xai: "https://api.x.ai/v1",
  cohere: "https://api.cohere.com/compatibility/v1",
  perplexity: "https://api.perplexity.ai",
  together_ai: "https://api.together.xyz/v1",
  fireworks_ai: "https://api.fireworks.ai/inference/v1",
  deepinfra: "https://api.deepinfra.com/v1/openai",
  nvidia_nim: "https://integrate.api.nvidia.com/v1",
  sambanova: "https://api.sambanova.ai/v1",
  ai21: "https://api.ai21.com/studio/v1",
  upstage: "https://api.upstage.ai/v1/solar",
  nscale: "https://api.nscale.com/v1",
  hyperbolic: "https://api.hyperbolic.xyz/v1",
  novita: "https://api.novita.ai/v3/openai",
  lambda_ai: "https://api.lambda.ai/v1",
  baseten: "https://inference.baseten.co/v1",
  replicate: "https://openai-proxy.replicate.com/v1",
  ollama: "http://localhost:11434/v1",
  huggingface: "https://router.huggingface.co/v1",
  openrouter: "https://openrouter.ai/api/v1",
  azure: "https://YOUR-RESOURCE.openai.azure.com/openai",
  databricks: "https://YOUR-HOST.cloud.databricks.com/ai-gateway/mlflow/v1",
  watsonx: "https://us-south.ml.cloud.ibm.com/ml/v1",
  morph: "https://api.morphllm.com/v1",
  featherless_ai: "https://api.featherless.ai/v1",
  moonshot: "https://api.moonshot.ai/v1",
  dashscope: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
  volcengine: "https://ark.cn-beijing.volces.com/api/v3",
  zai: "https://api.z.ai/api/paas/v4",
  qwen_ai_platform: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
  chutes: "https://llm.chutes.ai/v1",
  aihubmix: "https://aihubmix.com/v1",
  clarifai: "https://api.clarifai.com/v3",
  cloudflare: "https://api.cloudflare.com/client/v4/accounts/ACCOUNT_ID/ai/v1",
  github_copilot: "https://models.github.ai/inference",
  scaleway: "https://api.scaleway.ai/v1",
  nebius: "https://api.tokenfactory.nebius.com/v1",
  friendliai: "https://inference.friendli.ai/v1",
  opencode_go: "https://opencode.ai/inference/openai/v1",
  bigmodel: "https://open.bigmodel.cn/api/paas/v4",
  minimax: "https://api.minimax.io/v1",
  stepfun: "https://api.stepfun.com/v1",
  jina_ai: "https://api.jina.ai/v1",
  nanogpt: "https://nano-gpt.com/api/v1",
  vercel_ai_gateway: "https://ai-gateway.vercel.sh/v1",
  meta: "https://api.llama.com/compat/v1",
  sensenova: "https://token.sensenova.cn/v1",
  modelscope: "https://api-inference.modelscope.cn/v1",
  infiniai: "https://cloud.infini-ai.com/maas/v1",
};

function inferApiType(npm: string | undefined, id: string): ApiType {
  const seed = seedById(id);
  if (seed) return seed.apiType;
  switch (npm) {
    case "@ai-sdk/anthropic":
      return "anthropic";
    case "@ai-sdk/google":
    case "@ai-sdk/google-vertex":
      return "gemini";
    default:
      return "openai-chat";
  }
}

function pricingFromCosts(
  inputCost: number | undefined,
  outputCost: number | undefined,
): "free" | "paid" | "unknown" {
  if ((inputCost ?? 0) > 0 || (outputCost ?? 0) > 0) return "paid";
  if (inputCost === 0 && outputCost === 0) return "free";
  return "unknown";
}

function domainOf(baseUrl: string): string {
  try {
    return new URL(baseUrl).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

async function fetchJson(url: string, timeoutMs = 20000): Promise<unknown | null> {
  try {
    const res = await fetch(url, {
      headers: { accept: "application/json", "user-agent": "DonAI/2.0 (+catalog)" },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

type DevModel = {
  id: string;
  name?: string;
  description?: string;
  type?: string;
  reasoning?: boolean;
  reasoning_options?: { type?: string; values?: string[] }[];
  tool_call?: boolean;
  attachment?: boolean;
  modalities?: { input?: string[]; output?: string[] };
  limit?: { context?: number; output?: number };
  cost?: { input?: number; output?: number; cache_read?: number };
};

type DevProvider = {
  id: string;
  name: string;
  api?: string;
  doc?: string;
  env?: string[];
  npm?: string;
  models?: Record<string, DevModel>;
};

function devProviderToCatalog(p: DevProvider): CatalogProvider | null {
  const rawUrl = p.api?.trim() ?? "";
  const usable = rawUrl && !rawUrl.includes("${") && !rawUrl.includes("YOUR");
  const baseUrl = usable ? rawUrl : "";
  if (!usable && !p.doc) return null;
  const models: CatalogModel[] = Object.values(p.models ?? {})
    .filter((m) => m.type !== "embedding" && m.type !== "rerank" && m.type !== "tts" && m.type !== "stt")
    .map((m) => {
      const inCost = m.cost?.input ?? undefined;
      const outCost = m.cost?.output ?? undefined;
      return {
        id: m.id,
        name: m.name ?? m.id,
        providerId: p.id,
        providerName: p.name,
        context: m.limit?.context,
        output: m.limit?.output,
        inputCost: inCost,
        outputCost: outCost,
        pricing: pricingFromCosts(inCost, outCost),
        reasoning: Boolean(m.reasoning),
        reasoningLevels: m.reasoning_options?.flatMap((o) => o.values ?? []) ?? [],
        toolCall: Boolean(m.tool_call),
        attachment: Boolean(m.attachment),
        inputModalities: m.modalities?.input ?? ["text"],
        outputModalities: m.modalities?.output ?? ["text"],
        description: m.description,
        source: "models.dev",
      };
    });
  return {
    id: p.id,
    name: p.name,
    slug: p.id,
    baseUrl,
    apiType: inferApiType(p.npm, p.id),
    env: p.env ?? [],
    doc: p.doc,
    domain: usable ? domainOf(baseUrl) : "",
    needsBaseUrl: !usable,
    source: "models.dev",
    verified: Boolean(seedById(p.id)),
    models,
  };
}

function buildSeeds(): CatalogProvider[] {
  return SEED_PROVIDERS.map((s) => ({
    id: s.id,
    name: s.name,
    slug: s.id,
    baseUrl: s.baseUrl,
    apiType: s.apiType,
    env: s.env,
    doc: s.doc,
    keyUrl: s.keyUrl,
    domain: s.domain,
    logo: s.icon,
    group: s.group,
    freeTier: Boolean(s.freeTier),
    source: "curated",
    verified: Boolean(s.verified),
    models: (s.suggestedModels ?? []).map((id) => ({
      id,
      name: id,
      providerId: s.id,
      providerName: s.name,
      reasoning: false,
      toolCall: false,
      attachment: false,
      inputModalities: ["text"],
      outputModalities: ["text"],
      source: "curated",
      pricing: "unknown",
    })),
  }));
}

function humanize(name: string): string {
  return name
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bApi\b/g, "API")
    .replace(/\bLlm\b/g, "LLM")
    .replace(/\bAi\b/g, "AI")
    .trim();
}

async function buildOpenRouter(): Promise<{ providers: CatalogProvider[]; models: CatalogModel[] }> {
  const [modelsRaw, providersRaw] = await Promise.all([
    fetchJson(OPENROUTER_MODELS, 25000),
    fetchJson(OPENROUTER_PROVIDERS, 15000),
  ]);
  const providers: CatalogProvider[] = [];
  const models: CatalogModel[] = [];
  const vendorNames = new Map<string, string>();
  if (providersRaw && typeof providersRaw === "object" && "data" in providersRaw) {
    for (const item of (providersRaw as { data: { slug: string; name: string }[] }).data ?? []) {
      vendorNames.set(item.slug, item.name);
    }
  }
  const rows: {
    id: string;
    name: string;
    description?: string;
    context_length?: number;
    top_provider?: { max_completion_tokens?: number };
    pricing?: { prompt?: string; completion?: string };
    supported_parameters?: string[];
    architecture?: { input_modalities?: string[]; output_modalities?: string[] };
  }[] =
    modelsRaw && typeof modelsRaw === "object" && "data" in modelsRaw
      ? ((modelsRaw as { data: unknown[] }).data as never[])
      : [];

  const grouped = new Map<string, CatalogModel[]>();
  for (const row of rows) {
    const vendor = row.id.split("/")[0] ?? "openrouter";
    const inCost = row.pricing?.prompt ? Number(row.pricing.prompt) * 1_000_000 : undefined;
    const outCost = row.pricing?.completion ? Number(row.pricing.completion) * 1_000_000 : undefined;
    const model: CatalogModel = {
      id: row.id,
      name: row.name ?? row.id,
      providerId: `openrouter-${vendor}`,
      providerName: vendorNames.get(vendor) ?? humanize(vendor),
      context: row.context_length,
      output: row.top_provider?.max_completion_tokens,
      inputCost: inCost,
      outputCost: outCost,
      pricing: pricingFromCosts(inCost, outCost),
      reasoning: (row.supported_parameters ?? []).includes("reasoning"),
      reasoningLevels: (row.supported_parameters ?? []).includes("reasoning") ? ["low", "medium", "high"] : [],
      toolCall: (row.supported_parameters ?? []).includes("tools"),
      attachment: (row.architecture?.input_modalities ?? []).includes("image"),
      inputModalities: row.architecture?.input_modalities ?? ["text"],
      outputModalities: row.architecture?.output_modalities ?? ["text"],
      description: row.description,
      source: "openrouter",
    };
    const list = grouped.get(vendor) ?? [];
    list.push(model);
    grouped.set(vendor, list);
    models.push(model);
  }

  for (const [vendor, list] of grouped) {
    providers.push({
      id: `openrouter-${vendor}`,
      name: `${vendorNames.get(vendor) ?? humanize(vendor)} (OpenRouter)`,
      slug: `openrouter-${vendor}`,
      baseUrl: "https://openrouter.ai/api/v1",
      apiType: "openai-chat",
      env: ["OPENROUTER_API_KEY"],
      doc: "https://openrouter.ai/docs",
      keyUrl: "https://openrouter.ai/keys",
      domain: "openrouter.ai",
      source: "openrouter",
      verified: false,
      models: list,
    });
  }
  return { providers, models };
}

async function buildLiteLLM(): Promise<{ providers: CatalogProvider[]; models: CatalogModel[] }> {
  const raw = await fetchJson(LITELLM, 60000);
  if (!raw || typeof raw !== "object") return { providers: [], models: [] };
  const entries = raw as Record<
    string,
    {
      litellm_provider?: string;
      mode?: string;
      max_input_tokens?: number;
      max_output_tokens?: number;
      input_cost_per_token?: number;
      output_cost_per_token?: number;
      supports_function_calling?: boolean;
      supports_vision?: boolean;
      supports_reasoning?: boolean;
      deprecated?: boolean;
      source?: string;
    }
  >;
  const providers: CatalogProvider[] = [];
  const models: CatalogModel[] = [];
  const grouped = new Map<string, CatalogModel[]>();
  const docsByProv = new Map<string, string>();

  for (const [id, meta] of Object.entries(entries)) {
    if (!meta?.litellm_provider) continue;
    if (meta.source && !docsByProv.has(meta.litellm_provider)) {
      docsByProv.set(meta.litellm_provider, meta.source);
    }
    if (meta.mode && !["chat", "responses"].includes(meta.mode)) continue;
    if (meta.deprecated) continue;
    const prov = meta.litellm_provider;
    const inCost = meta.input_cost_per_token != null ? meta.input_cost_per_token * 1_000_000 : undefined;
    const outCost = meta.output_cost_per_token != null ? meta.output_cost_per_token * 1_000_000 : undefined;
    const model: CatalogModel = {
      id,
      name: id,
      providerId: `litellm-${prov}`,
      providerName: humanize(prov),
      context: meta.max_input_tokens,
      output: meta.max_output_tokens,
      inputCost: inCost,
      outputCost: outCost,
      pricing: pricingFromCosts(inCost, outCost),
      reasoning: Boolean(meta.supports_reasoning),
      reasoningLevels: meta.supports_reasoning ? ["low", "medium", "high"] : [],
      toolCall: Boolean(meta.supports_function_calling),
      attachment: Boolean(meta.supports_vision),
      inputModalities: meta.supports_vision ? ["text", "image"] : ["text"],
      outputModalities: ["text"],
      source: "litellm",
    };
    const list = grouped.get(prov) ?? [];
    list.push(model);
    grouped.set(prov, list);
    models.push(model);
  }

  for (const [prov, list] of grouped) {
    const rawUrl = LITELLM_BASE_URLS[prov] ?? "";
    const usable = Boolean(rawUrl) && !rawUrl.includes("YOUR");
    if (!usable && !docsByProv.has(prov)) continue;
    providers.push({
      id: `litellm-${prov}`,
      name: humanize(prov),
      slug: `litellm-${prov}`,
      baseUrl: usable ? rawUrl : "",
      apiType: "openai-chat",
      env: [],
      doc: usable ? undefined : docsByProv.get(prov),
      domain: usable ? domainOf(rawUrl) : "",
      needsBaseUrl: !usable,
      source: "litellm",
      verified: false,
      models: list,
    });
  }
  return { providers, models };
}

function mergeCatalog(
  devProviders: CatalogProvider[],
  openRouter: { providers: CatalogProvider[]; models: CatalogModel[] },
  litellm: { providers: CatalogProvider[]; models: CatalogModel[] },
  complete: boolean,
): CatalogData {
  const seeds = buildSeeds();
  const byId = new Map<string, CatalogProvider>();

  // Order matters: dynamic sources first so curated seeds can override identity fields.
  for (const raw of [...devProviders, ...openRouter.providers, ...litellm.providers, ...seeds]) {
    const existing = byId.get(raw.id);
    if (!existing) {
      byId.set(raw.id, { ...raw });
      continue;
    }
    if (raw.models.length) existing.models = [...existing.models, ...raw.models];
    // A documented base URL always wins over an empty placeholder entry
    const p: CatalogProvider =
      !raw.baseUrl && existing.baseUrl
        ? { ...raw, baseUrl: existing.baseUrl, domain: existing.domain, needsBaseUrl: false }
        : raw;
    if (p.source === "curated") {
      existing.source = "curated";
      existing.verified = p.verified || existing.verified;
      existing.name = p.name;
      existing.apiType = p.apiType;
      existing.group = p.group;
      existing.logo = p.logo ?? existing.logo;
      existing.keyUrl = p.keyUrl ?? existing.keyUrl;
      existing.doc = p.doc ?? existing.doc;
      existing.freeTier = p.freeTier || existing.freeTier;
      existing.domain = p.domain ?? existing.domain;
      const seed = seedById(p.id);
      // Only override the base URL when the curated entry is documented as authoritative
      if (seed?.authoritativeUrl || !existing.baseUrl) existing.baseUrl = p.baseUrl;
    } else if (!existing.baseUrl) {
      existing.baseUrl = p.baseUrl;
    }
  }

  const providers = [...byId.values()];
  const models: CatalogModel[] = [];
  for (const p of providers) models.push(...p.models);

  const seen = new Set<string>();
  const uniqueModels = models.filter((m) => {
    const key = `${m.providerId}::${m.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return {
    providers: providers.sort((a, b) => a.name.localeCompare(b.name)),
    models: uniqueModels,
    fetchedAt: Date.now(),
    complete,
    sources: {
      modelsdev: devProviders.length,
      openrouter: openRouter.providers.length,
      litellm: litellm.providers.length,
      seeds: seeds.length,
    },
  };
}

async function readCache(): Promise<CatalogData | null> {
  try {
    const rows = await db
      .select()
      .from(catalogCache)
      .where(sql`${catalogCache.key} = ${CACHE_KEY}`)
      .limit(1);
    if (!rows.length) return null;
    return rows[0].payload as CatalogData;
  } catch {
    return null;
  }
}

async function writeCache(data: CatalogData): Promise<void> {
  try {
    await db
      .insert(catalogCache)
      .values({ key: CACHE_KEY, payload: data, updatedAt: new Date() })
      .onConflictDoUpdate({ target: catalogCache.key, set: { payload: data, updatedAt: new Date() } });
  } catch {
    /* best effort */
  }
}

/** Instant catalog: curated seeds (+ DB cache when warm). Never blocks the UI. */
export async function getCatalogFast(): Promise<CatalogData> {
  if (memoryCache) return memoryCache.data;
  const cached = await readCache();
  if (cached && cached.providers.length > SEED_PROVIDERS.length) {
    memoryCache = { at: Date.now(), data: cached };
    return cached;
  }
  const seedsOnly = mergeCatalog([], { providers: [], models: [] }, { providers: [], models: [] }, false);
  return { ...seedsOnly, ...(cached ? { fetchedAt: cached.fetchedAt } : {}) };
}

async function buildFull(): Promise<CatalogData> {
  const [devRaw, openRouter, litellm] = await Promise.all([
    fetchJson(MODELS_DEV, 25000),
    buildOpenRouter(),
    buildLiteLLM(),
  ]);
  const devProviders: CatalogProvider[] = [];
  if (devRaw && typeof devRaw === "object") {
    for (const raw of Object.values(devRaw as Record<string, DevProvider>)) {
      const converted = devProviderToCatalog(raw);
      if (converted) devProviders.push(converted);
    }
  }
  const data = mergeCatalog(devProviders, openRouter, litellm, true);
  await writeCache(data);
  memoryCache = { at: Date.now(), data };
  return data;
}

/** Full catalog (500+ providers / 11k+ models). Builds once, then cached in memory + DB. */
export async function getCatalog(force = false): Promise<CatalogData> {
  if (!force && memoryCache && memoryCache.data.complete && Date.now() - memoryCache.at < TTL_MS) {
    return memoryCache.data;
  }
  if (!force && building) return building;
  if (!force && memoryCache?.data.complete) return memoryCache.data;

  building = buildFull()
    .catch(async () => {
      const cached = await readCache();
      return (
        cached ??
        mergeCatalog([], { providers: [], models: [] }, { providers: [], models: [] }, false)
      );
    })
    .finally(() => {
      building = null;
    });
  return building;
}

/** Kick off a background refresh without awaiting it. */
export function warmCatalog(force = false): void {
  if (building) return;
  if (!force && memoryCache?.data.complete && Date.now() - memoryCache.at < TTL_MS) return;
  void getCatalog(force).catch(() => undefined);
}

export async function getCatalogProvider(id: string): Promise<CatalogProvider | undefined> {
  const catalog = await getCatalog();
  return catalog.providers.find((p) => p.id === id);
}
