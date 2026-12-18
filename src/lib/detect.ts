import { findSeedForProvider, resolveBaseUrl } from "./registry";
import type { ApiType, ModelMeta, ProviderConfig, ProviderStatus } from "./types";

export interface ProbeResult {
  status: ProviderStatus;
  message: string;
  models: string[];
  modelMeta: Record<string, ModelMeta>;
  apiType: ApiType;
  latencyMs: number;
}

function joinUrl(base: string, path: string): string {
  const cleanBase = base.replace(/\/+$/, "");
  const cleanPath = path.replace(/^\/+/, "");
  if (cleanBase.endsWith("/v1") && cleanPath.startsWith("v1/")) {
    return `${cleanBase}/${cleanPath.slice(3)}`;
  }
  return `${cleanBase}/${cleanPath}`;
}

export function buildProviderHeaders(provider: ProviderConfig, accept = "application/json"): Record<string, string> {
  const seed = findSeedForProvider(provider);
  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept,
    ...(seed?.extraHeaders ?? {}),
  };

  // Jarvis AI Codex Responses headers
  if (seed?.id === "jarvisai" || provider.baseUrl.includes("jarvisai.to")) {
    headers["User-Agent"] = "codex_cli_rs/0.177.0";
    headers["originator"] = "codex_cli_rs";
  }

  const key = provider.apiKey?.trim();
  if (!key) return headers;

  if (provider.apiType === "anthropic") {
    headers["x-api-key"] = key;
    headers["anthropic-version"] = "2023-06-01";
    headers["anthropic-dangerous-direct-browser-access"] = "true";
  } else if (provider.apiType === "gemini") {
    headers["x-goog-api-key"] = key;
  } else {
    headers.authorization = `Bearer ${key}`;
  }

  if (provider.apiType === "openai-responses") {
    headers["OpenAI-Beta"] = "responses=experimental";
  }
  return headers;
}

function extractModelsWithMeta(
  payload: unknown,
  seed?: ReturnType<typeof findSeedForProvider>,
): { models: string[]; meta: Record<string, ModelMeta> } {
  const models: string[] = [];
  const meta: Record<string, ModelMeta> = {};

  const pausedMap = seed?.pausedModels ?? {};

  const record = (raw: {
    id: string;
    name?: string;
    context?: number;
    output?: number;
    reasoningLevels?: string[];
    vision?: boolean;
    description?: string;
  }) => {
    let id = raw.id.trim();
    if (!id) return;
    if (id.startsWith("models/")) id = id.slice("models/".length);
    if (!models.includes(id)) models.push(id);
    const pausedInfo = pausedMap[id];
    meta[id] = {
      id,
      name: raw.name ?? id,
      context: raw.context,
      output: raw.output,
      reasoningLevels: raw.reasoningLevels,
      vision: raw.vision,
      description: raw.description,
      paused: Boolean(pausedInfo),
      pausedMessage: pausedInfo?.messageAr,
      suggestedAlternative: pausedInfo?.alternative,
    };
  };

  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;

    // Codex format (?format=codex from jarvisai.to & compatible servers)
    if (Array.isArray(obj.models) && obj.models.some((x) => x && typeof x === "object" && "slug" in (x as object))) {
      for (const item of obj.models) {
        if (!item || typeof item !== "object") continue;
        const m = item as Record<string, unknown>;
        const id = String(m.slug ?? m.id ?? "");
        const levels = Array.isArray(m.supported_reasoning_levels)
          ? m.supported_reasoning_levels
              .map((l) => (typeof l === "string" ? l : String((l as { effort?: string }).effort ?? "")))
              .filter(Boolean)
          : [];
        const modalities = Array.isArray(m.input_modalities) ? m.input_modalities : [];
        record({
          id,
          name: typeof m.display_name === "string" ? m.display_name : id,
          context: typeof m.context_window === "number" ? m.context_window : undefined,
          reasoningLevels: levels,
          vision: modalities.includes("image"),
          description: typeof m.description === "string" ? m.description : undefined,
        });
      }
      return { models, meta };
    }

    // Standard OpenAI { data: [...] }, Anthropic { data: [...] }, Gemini { models: [...] }, or { result: [...] }
    const list = Array.isArray(obj.data)
      ? obj.data
      : Array.isArray(obj.models)
      ? obj.models
      : Array.isArray(obj.result)
      ? obj.result
      : null;

    if (list) {
      for (const item of list) {
        if (typeof item === "string") {
          record({ id: item });
        } else if (item && typeof item === "object") {
          const m = item as Record<string, unknown>;
          const id = String(m.id ?? m.slug ?? m.name ?? m.model ?? "");
          const displayName =
            typeof m.display_name === "string"
              ? m.display_name
              : typeof m.displayName === "string"
              ? m.displayName
              : typeof m.name === "string" && m.name !== id
              ? m.name
              : id;
          const ctx =
            typeof m.context_length === "number"
              ? m.context_length
              : typeof m.inputTokenLimit === "number"
              ? m.inputTokenLimit
              : typeof m.context_window === "number"
              ? m.context_window
              : undefined;
          const out =
            typeof m.max_completion_tokens === "number"
              ? m.max_completion_tokens
              : typeof m.outputTokenLimit === "number"
              ? m.outputTokenLimit
              : undefined;
          record({
            id,
            name: displayName,
            context: ctx,
            output: out,
            description: typeof m.description === "string" ? m.description : undefined,
            vision:
              Array.isArray(m.input_modalities)
                ? m.input_modalities.includes("image")
                : typeof m.architecture === "object" && m.architecture !== null
                ? String((m.architecture as { modality?: string }).modality ?? "").includes("image")
                : undefined,
          });
        }
      }
      return { models, meta };
    }
  }

  if (Array.isArray(payload)) {
    for (const item of payload) {
      if (typeof item === "string") record({ id: item });
      else if (item && typeof item === "object") {
        const m = item as Record<string, unknown>;
        record({ id: String(m.id ?? m.name ?? m.model ?? "") });
      }
    }
  }

  return { models, meta };
}

/**
 * Accurate live model discovery for any provider (including JarvisAI codex format,
 * OpenRouter slash IDs, Gemini v1beta/models, Anthropic v1/models, Arena.ai, Ollama, etc.)
 */
export async function fetchLiveModels(
  provider: ProviderConfig,
): Promise<{
  models: string[];
  meta: Record<string, ModelMeta>;
  ok: boolean;
  status: number;
  errorMessage?: string;
}> {
  const seed = findSeedForProvider(provider);
  const baseUrl = resolveBaseUrl(seed, provider.baseUrl, provider.extraConfig);
  const headers = buildProviderHeaders(provider, "application/json");

  const candidates: string[] = [];
  if (seed?.id === "jarvisai" || baseUrl.includes("jarvisai.to")) {
    candidates.push(joinUrl(baseUrl, "models?format=codex"));
  }
  if (provider.apiType === "gemini") {
    const keyParam = provider.apiKey?.trim()
      ? `?key=${encodeURIComponent(provider.apiKey.trim())}`
      : "";
    candidates.push(joinUrl(baseUrl, `models${keyParam}`));
  }
  candidates.push(joinUrl(baseUrl, "models"));
  if (!baseUrl.endsWith("/v1") && provider.apiType !== "gemini") {
    candidates.push(joinUrl(baseUrl, "v1/models"));
  }

  let lastStatus = 0;
  let lastError = "";

  for (const url of [...new Set(candidates)]) {
    try {
      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(15000),
      });
      lastStatus = res.status;
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        try {
          const j = JSON.parse(text) as { error?: { message?: string } | string; message?: string };
          lastError =
            typeof j.error === "string"
              ? j.error
              : j.error?.message ?? j.message ?? `HTTP ${res.status}`;
        } catch {
          lastError = `HTTP ${res.status}`;
        }
        // Auth failure won't change across fallback URLs — return right away
        if (res.status === 401 || res.status === 403) {
          return { models: [], meta: {}, ok: false, status: res.status, errorMessage: lastError };
        }
        continue;
      }

      const payload = await res.json().catch(() => null);
      const { models, meta } = extractModelsWithMeta(payload, seed);
      if (models.length > 0) {
        // Put the provider's default model first so users never land on a paused model!
        if (seed?.defaultModel && models.includes(seed.defaultModel)) {
          models.sort((a, b) =>
            a === seed.defaultModel ? -1 : b === seed.defaultModel ? 1 : 0,
          );
        }
        return { models, meta, ok: true, status: res.status };
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Network error";
    }
  }

  // Fallback: if provider has curated suggestedModels and endpoint didn't expose /models
  if (lastStatus === 404 || lastStatus === 405) {
    const fallback = seed?.suggestedModels ?? [];
    const meta: Record<string, ModelMeta> = {};
    for (const id of fallback) {
      const p = seed?.pausedModels?.[id];
      meta[id] = { id, name: id, paused: Boolean(p), pausedMessage: p?.messageAr, suggestedAlternative: p?.alternative };
    }
    return { models: fallback, meta, ok: fallback.length > 0, status: lastStatus, errorMessage: lastError };
  }

  return { models: [], meta: {}, ok: false, status: lastStatus, errorMessage: lastError };
}

async function endpointProbe(
  provider: ProviderConfig,
  path: string,
): Promise<"yes" | "no" | "auth"> {
  const seed = findSeedForProvider(provider);
  const baseUrl = resolveBaseUrl(seed, provider.baseUrl, provider.extraConfig);
  try {
    const res = await fetch(joinUrl(baseUrl, path), {
      method: "POST",
      headers: buildProviderHeaders(provider),
      body: "{}",
      signal: AbortSignal.timeout(10000),
    });
    if (res.status === 404 || res.status === 405) return "no";
    if (res.status === 401 || res.status === 403) return "auth";
    const text = await res.text().catch(() => "");
    if (text.includes("unsupported_endpoint") || text.includes("wire_api")) return "no";
    return "yes";
  } catch {
    return "no";
  }
}

/** Detect the API dialect accurately (chat completions vs responses vs anthropic vs gemini). */
export async function detectApiType(
  provider: ProviderConfig,
): Promise<{ apiType: ApiType; confident: boolean }> {
  const seed = findSeedForProvider(provider);
  if (seed?.id === "jarvisai" || provider.baseUrl.includes("jarvisai.to")) {
    return { apiType: "openai-responses", confident: true };
  }
  if (provider.apiType === "anthropic" || provider.apiType === "gemini") {
    return { apiType: provider.apiType, confident: true };
  }
  if (provider.apiType === "openai-responses") {
    return { apiType: "openai-responses", confident: true };
  }
  const [chat, responses] = await Promise.all([
    endpointProbe(provider, "chat/completions"),
    endpointProbe(provider, "responses"),
  ]);
  if (responses === "yes" && chat !== "yes") {
    return { apiType: "openai-responses", confident: true };
  }
  if (chat === "yes") return { apiType: "openai-chat", confident: true };
  if (responses === "yes") return { apiType: "openai-responses", confident: true };
  return { apiType: provider.apiType ?? "openai-chat", confident: false };
}

/** Full accurate provider probe — avoids false negatives on valid keys. */
export async function probeProvider(provider: ProviderConfig): Promise<ProbeResult> {
  const started = Date.now();
  const seed = findSeedForProvider(provider);

  if (!provider.apiKey?.trim() && !seed?.apiKeyOptional) {
    return {
      status: "invalid_key",
      message: "أضف مفتاح API أولاً لاختبار الاتصال.",
      models: [],
      modelMeta: {},
      apiType: provider.apiType,
      latencyMs: Date.now() - started,
    };
  }

  const models = await fetchLiveModels(provider);
  const detected = await detectApiType(provider);

  if (models.ok && models.models.length > 0) {
    const activeCount = models.models.filter((m) => !models.meta[m]?.paused).length;
    const pausedCount = models.models.length - activeCount;
    return {
      status: "ok",
      message:
        pausedCount > 0
          ? `متصل · ${activeCount} نموذج متاح (${pausedCount} موقوف مؤقتًا)`
          : `متصل · تم اكتشاف ${models.models.length} نموذج`,
      models: models.models,
      modelMeta: models.meta,
      apiType: detected.apiType,
      latencyMs: Date.now() - started,
    };
  }

  if (models.status === 401 || models.status === 403) {
    return {
      status: "invalid_key",
      message: models.errorMessage
        ? `مفتاح API غير صالح أو مرفوض: ${models.errorMessage}`
        : "مفتاح API غير صالح أو مرفوض (401/403).",
      models: [],
      modelMeta: {},
      apiType: detected.apiType,
      latencyMs: Date.now() - started,
    };
  }

  if (models.status === 429) {
    return {
      status: "rate_limited",
      message: "المزود مشغول حاليًا (429 Rate Limit) — المفتاح غالبًا صالح، جرّب بعد لحظات.",
      models: seed?.suggestedModels ?? [],
      modelMeta: models.meta,
      apiType: detected.apiType,
      latencyMs: Date.now() - started,
    };
  }

  if (models.status === 502 || models.status === 503 || models.status === 504) {
    return {
      status: "server_busy",
      message: `خادم المزود غير متاح مؤقتًا (${models.status}) — سيتم إعادة المحاولة تلقائيًا عند الدردشة.`,
      models: seed?.suggestedModels ?? [],
      modelMeta: models.meta,
      apiType: detected.apiType,
      latencyMs: Date.now() - started,
    };
  }

  if (models.status === 404 || models.status === 405) {
    return {
      status: "ok_no_list",
      message: "النقطة متصلة لكنها لا تعرض قائمة /models. أضف اسم النموذج يدويًا أو استخدم النماذج المقترحة.",
      models: models.models,
      modelMeta: models.meta,
      apiType: detected.apiType,
      latencyMs: Date.now() - started,
    };
  }

  if (models.status === 0) {
    return {
      status: "network_error",
      message: `تعذّر الوصول للرابط ${provider.baseUrl}. تأكد من الرابط أو الاتصال بالإنترنت.`,
      models: [],
      modelMeta: {},
      apiType: detected.apiType,
      latencyMs: Date.now() - started,
    };
  }

  return {
    status: "no_access",
    message: models.errorMessage || `أعاد المزود حالة HTTP ${models.status}.`,
    models: [],
    modelMeta: {},
    apiType: detected.apiType,
    latencyMs: Date.now() - started,
  };
}
