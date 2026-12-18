import { buildProviderHeaders } from "./detect";
import { findSeedForProvider, resolveBaseUrl } from "./registry";
import type {
  ApiType,
  AttachmentItem,
  ChatMessage,
  CitationItem,
  ProviderConfig,
  ToolCall,
  UsageInfo,
} from "./types";

export interface ToolSpec {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export type UpstreamEvent =
  | { type: "text"; content: string }
  | { type: "reasoning"; content: string }
  | { type: "tool_call"; call: ToolCall }
  | { type: "citations"; items: CitationItem[] }
  | { type: "usage"; usage: UsageInfo }
  | { type: "retry"; attempt: number; maxAttempts: number; reason: string; waitMs: number };

export interface UpstreamResult {
  text: string;
  reasoning: string;
  toolCalls: ToolCall[];
  citations: CitationItem[];
  usage: UsageInfo;
  finishReason?: string;
}

export interface UpstreamOptions {
  provider: ProviderConfig;
  model: string;
  system?: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  thinkingLevel?: string;
  tools?: ToolSpec[];
  nativeSearch?: boolean;
  signal?: AbortSignal;
}

export class UpstreamApiError extends Error {
  status?: number;
  code?: string;
  raw?: unknown;
  paused?: boolean;
  suggestedAlternative?: string;
  retryable?: boolean;

  constructor(
    message: string,
    opts: {
      status?: number;
      code?: string;
      raw?: unknown;
      paused?: boolean;
      suggestedAlternative?: string;
      retryable?: boolean;
    } = {},
  ) {
    super(message);
    this.name = "UpstreamApiError";
    this.status = opts.status;
    this.code = opts.code;
    this.raw = opts.raw;
    this.paused = opts.paused;
    this.suggestedAlternative = opts.suggestedAlternative;
    this.retryable = opts.retryable;
  }
}

const REASONING_EFFORT: Record<string, string> = {
  none: "none",
  low: "low",
  medium: "medium",
  high: "high",
  xhigh: "high",
  max: "high",
};

const ANTHROPIC_BUDGET: Record<string, number> = {
  none: 0,
  low: 2048,
  medium: 8192,
  high: 16384,
  max: 32000,
};

const GEMINI_BUDGET: Record<string, number> = {
  none: 0,
  low: 2048,
  medium: 8192,
  high: 16384,
  max: 24576,
};

const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504, 520, 521, 522, 524]);

function joinUrl(base: string, path: string): string {
  const cleanBase = base.replace(/\/+$/, "");
  const cleanPath = path.replace(/^\/+/, "");
  return `${cleanBase}/${cleanPath}`;
}

function parseErrorDetails(payload: unknown, status: number, model: string): UpstreamApiError {
  let rawMessage = `HTTP ${status}`;
  let code = "";

  if (typeof payload === "string" && payload.trim()) {
    rawMessage = payload.trim().slice(0, 400);
  } else if (payload && typeof payload === "object") {
    const p = payload as {
      error?: { message?: string; code?: string; type?: string } | string;
      message?: string;
      code?: string;
    };
    if (typeof p.error === "string") rawMessage = p.error;
    else if (p.error && typeof p.error === "object") {
      rawMessage = p.error.message ?? rawMessage;
      code = p.error.code ?? p.error.type ?? "";
    } else if (p.message) {
      rawMessage = p.message;
    }
    if (!code && p.code) code = p.code;
  }

  // Detect paused / deprecated models (e.g. JarvisAI gpt-6.3-astra)
  const lower = rawMessage.toLowerCase();
  const isPaused =
    /暂停供应|paused until|temporarily paused|model.*paused|no longer available|model_not_found|unsupported model/.test(
      rawMessage,
    ) || /paused/.test(lower);

  let suggestedAlternative: string | undefined;
  const switchMatch = rawMessage.match(/switch to\s+([a-zA-Z0-9._:/-]+)|切换到\s*([a-zA-Z0-9._:/-]+)/i);
  if (switchMatch) {
    suggestedAlternative = (switchMatch[1] ?? switchMatch[2] ?? "").replace(/[.,;)。！]+$/, "");
  } else if (isPaused && model === "gpt-6.3-astra") {
    suggestedAlternative = "gpt-6-astra";
  }

  // Friendly message for common transient errors
  let message = rawMessage;
  if (isPaused) {
    message = suggestedAlternative
      ? `النموذج ${model} موقوف مؤقتًا من قِبل المزود. يُرجى التبديل إلى ${suggestedAlternative}.`
      : `النموذج ${model} غير متاح حاليًا من قِبل المزود.`;
  } else if (status === 401 || status === 403) {
    message = `مفتاح API غير صالح أو لا يملك صلاحية الوصول لهذا النموذج (${rawMessage}).`;
  } else if (status === 429) {
    message = `تم تجاوز حد الطلبات مؤقتًا (429). حاول بعد لحظات أو بدّل النموذج.`;
  } else if (status === 502 || status === 503 || status === 504) {
    message = `خادم المزود مشغول أو متوقف مؤقتًا (${status}: ${rawMessage}).`;
  } else if (lower.includes("unsupported_endpoint") || lower.includes("wire_api")) {
    message = `هذا المزود يتطلب بروتوكول Responses API — يرجى تغيير نوع الواجهة في إعدادات المزود.`;
  }

  return new UpstreamApiError(message, {
    status,
    code,
    raw: payload,
    paused: isPaused,
    suggestedAlternative,
    retryable: RETRYABLE_STATUSES.has(status) && !isPaused,
  });
}

async function toUpstreamError(response: Response, model: string): Promise<UpstreamApiError> {
  const text = await response.text().catch(() => "");
  let payload: unknown = text;
  try {
    payload = JSON.parse(text);
  } catch {
    /* keep raw text */
  }
  return parseErrorDetails(payload, response.status, model);
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(Object.assign(new Error("Aborted"), { name: "AbortError" }));
      },
      { once: true },
    );
  });
}

/**
 * Fetch wrapper with smart exponential backoff & Retry-After support so transient
 * 429 / 502 / 503 / 504 / socket resets recover automatically instead of failing immediately.
 */
async function fetchWithRetry(
  url: string,
  init: RequestInit,
  opts: {
    model: string;
    signal?: AbortSignal;
    onEvent?: (e: UpstreamEvent) => void;
    maxRetries?: number;
  },
): Promise<Response> {
  const maxRetries = opts.maxRetries ?? 2;
  let lastError: UpstreamApiError | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const res = await fetch(url, { ...init, signal: opts.signal });
      if (res.ok) return res;

      const err = await toUpstreamError(res, opts.model);
      lastError = err;

      if (!err.retryable || attempt === maxRetries || opts.signal?.aborted) {
        throw err;
      }

      const retryAfterHeader = res.headers.get("retry-after");
      const retryAfterSec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
      const waitMs = Number.isFinite(retryAfterSec) && retryAfterSec > 0
        ? Math.min(retryAfterSec * 1000, 6000)
        : Math.min(900 * Math.pow(2, attempt) + Math.floor(Math.random() * 400), 5000);

      opts.onEvent?.({
        type: "retry",
        attempt: attempt + 1,
        maxAttempts: maxRetries,
        reason: err.status === 429 ? "حد الطلبات مؤقتًا (429)" : `المزود مشغول (${err.status})`,
        waitMs,
      });

      await sleep(waitMs, opts.signal);
    } catch (error) {
      if ((error as Error)?.name === "AbortError") throw error;
      if (error instanceof UpstreamApiError) {
        if (!error.retryable || attempt === maxRetries) throw error;
        lastError = error;
      } else {
        const msg = error instanceof Error ? error.message : "Network error";
        lastError = new UpstreamApiError(`تعذّر الاتصال بالمزود: ${msg}`, {
          status: 0,
          retryable: true,
        });
        if (attempt === maxRetries) throw lastError;
        const waitMs = 800 * (attempt + 1);
        opts.onEvent?.({
          type: "retry",
          attempt: attempt + 1,
          maxAttempts: maxRetries,
          reason: "انقطع الاتصال — إعادة المحاولة",
          waitMs,
        });
        await sleep(waitMs, opts.signal);
      }
    }
  }
  throw lastError ?? new UpstreamApiError("Upstream request failed");
}

async function* sseLines(response: Response): AsyncGenerator<string> {
  const body = response.body;
  if (!body) return;
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split("\n");
      buffer = parts.pop() ?? "";
      for (const line of parts) yield line;
    }
    if (buffer.trim()) yield buffer;
  } finally {
    reader.releaseLock?.();
  }
}

/* ───────────────────── attachment & message builders ───────────────────── */

function imageAttachmentsOf(m: ChatMessage): AttachmentItem[] {
  return (m.attachments ?? []).filter((a) => a.kind === "image" && Boolean(a.dataUrl));
}

function appendTextAttachments(content: string, attachments?: AttachmentItem[]): string {
  const notes: string[] = [];
  for (const a of attachments ?? []) {
    if (a.kind === "text" && a.excerpt) {
      notes.push(`\n\n--- مرفق: ${a.name}${a.workspacePath ? ` (محفوظ في ${a.workspacePath})` : ""} ---\n${a.excerpt}`);
    } else if (a.kind === "binary" && a.workspacePath) {
      notes.push(`\n\n[ملف مرفق محفوظ في مساحة العمل: ${a.workspacePath} (${a.mimeType}, ${a.size} bytes)]`);
    }
  }
  return notes.length ? content + notes.join("") : content;
}

function openaiMessages(system: string | undefined, messages: ChatMessage[]) {
  const out: Record<string, unknown>[] = [];
  if (system) out.push({ role: "system", content: system });
  for (const m of messages) {
    if (m.role === "tool") {
      out.push({ role: "tool", tool_call_id: m.toolCallId, content: m.content });
      continue;
    }
    if (m.role === "assistant" && m.toolCalls?.length) {
      out.push({
        role: "assistant",
        content: m.content || null,
        tool_calls: m.toolCalls.map((c) => ({
          id: c.id,
          type: "function",
          function: { name: c.name, arguments: JSON.stringify(c.args ?? {}) },
        })),
      });
      continue;
    }
    const imgs = imageAttachmentsOf(m);
    const text = appendTextAttachments(m.content, m.attachments);
    if (imgs.length && m.role === "user") {
      out.push({
        role: "user",
        content: [
          ...(text ? [{ type: "text", text }] : []),
          ...imgs.map((img) => ({ type: "image_url", image_url: { url: img.dataUrl } })),
        ],
      });
    } else {
      out.push({ role: m.role, content: text });
    }
  }
  return out;
}

function responsesInput(system: string | undefined, messages: ChatMessage[]) {
  const input: Record<string, unknown>[] = [];
  for (const m of messages) {
    if (m.role === "tool") {
      input.push({
        type: "function_call_output",
        call_id: m.toolCallId,
        output: m.content,
      });
      continue;
    }
    if (m.role === "assistant" && m.toolCalls?.length) {
      if (m.content) {
        input.push({
          role: "assistant",
          content: [{ type: "output_text", text: m.content }],
        });
      }
      for (const c of m.toolCalls) {
        input.push({
          type: "function_call",
          call_id: c.id,
          name: c.name,
          arguments: JSON.stringify(c.args ?? {}),
        });
      }
      continue;
    }
    if (m.role === "assistant") {
      input.push({
        role: "assistant",
        content: [{ type: "output_text", text: m.content }],
      });
      continue;
    }
    const imgs = imageAttachmentsOf(m);
    const text = appendTextAttachments(m.content, m.attachments);
    const contentParts: Record<string, unknown>[] = [];
    if (text) contentParts.push({ type: "input_text", text });
    for (const img of imgs) {
      contentParts.push({ type: "input_image", image_url: img.dataUrl });
    }
    input.push({ role: m.role, content: contentParts });
  }
  return { input, instructions: system };
}

function anthropicMessages(messages: ChatMessage[]) {
  const out: { role: string; content: unknown[] }[] = [];
  for (const m of messages) {
    if (m.role === "tool") {
      const last = out[out.length - 1];
      const block = { type: "tool_result", tool_use_id: m.toolCallId, content: m.content };
      if (last && last.role === "user" && Array.isArray(last.content)) last.content.push(block);
      else out.push({ role: "user", content: [block] });
      continue;
    }
    if (m.role === "assistant" && m.toolCalls?.length) {
      const content: unknown[] = [];
      if (m.content) content.push({ type: "text", text: m.content });
      for (const c of m.toolCalls) {
        content.push({ type: "tool_use", id: c.id, name: c.name, input: c.args ?? {} });
      }
      out.push({ role: "assistant", content });
      continue;
    }
    const blocks: unknown[] = [];
    const text = appendTextAttachments(m.content, m.attachments);
    if (text) blocks.push({ type: "text", text });
    for (const img of imageAttachmentsOf(m)) {
      const dataUrl = img.dataUrl ?? "";
      const comma = dataUrl.indexOf(",");
      if (comma > 0) {
        blocks.push({
          type: "image",
          source: {
            type: "base64",
            media_type: img.mimeType || "image/png",
            data: dataUrl.slice(comma + 1),
          },
        });
      }
    }
    const last = out[out.length - 1];
    if (last && last.role === m.role && Array.isArray(last.content)) {
      last.content.push(...blocks);
    } else {
      out.push({ role: m.role, content: blocks });
    }
  }
  return out;
}

function geminiContents(messages: ChatMessage[]) {
  const contents: { role: string; parts: unknown[] }[] = [];
  for (const m of messages) {
    if (m.role === "tool") {
      contents.push({
        role: "user",
        parts: [{ functionResponse: { name: m.name ?? m.toolCallId ?? "tool", response: { result: m.content } } }],
      });
      continue;
    }
    if (m.role === "assistant" && m.toolCalls?.length) {
      const parts: unknown[] = [];
      if (m.content) parts.push({ text: m.content });
      for (const c of m.toolCalls) parts.push({ functionCall: { name: c.name, args: c.args ?? {} } });
      contents.push({ role: "model", parts });
      continue;
    }
    const parts: unknown[] = [];
    const text = appendTextAttachments(m.content, m.attachments);
    if (text) parts.push({ text });
    for (const img of imageAttachmentsOf(m)) {
      const dataUrl = img.dataUrl ?? "";
      const comma = dataUrl.indexOf(",");
      if (comma > 0) {
        parts.push({
          inlineData: {
            mimeType: img.mimeType || "image/png",
            data: dataUrl.slice(comma + 1),
          },
        });
      }
    }
    contents.push({ role: m.role === "assistant" ? "model" : "user", parts });
  }
  return contents;
}

function buildRequestBody(opts: UpstreamOptions, apiType: ApiType): {
  url: string;
  body: Record<string, unknown>;
} {
  const { provider, model, system, messages, temperature, thinkingLevel, tools, nativeSearch } = opts;
  const seed = findSeedForProvider(provider);
  const baseUrl = resolveBaseUrl(seed, provider.baseUrl, provider.extraConfig);
  const maxTokens = opts.maxTokens ?? 4096;

  if (apiType === "anthropic") {
    const body: Record<string, unknown> = {
      model,
      messages: anthropicMessages(messages),
      stream: true,
      max_tokens: maxTokens,
    };
    if (system) body.system = system;
    if (typeof temperature === "number") body.temperature = temperature;
    const budget = ANTHROPIC_BUDGET[thinkingLevel ?? "medium"] ?? 0;
    if (thinkingLevel && thinkingLevel !== "none" && budget > 0) {
      body.thinking = { type: "enabled", budget_tokens: budget };
      body.max_tokens = Math.max(maxTokens, budget + 2048);
      delete body.temperature;
    }
    if (tools?.length) {
      body.tools = tools.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: t.parameters,
      }));
    }
    if (nativeSearch) {
      const list = (body.tools as unknown[] | undefined) ?? [];
      list.push({ type: "web_search_20250305", name: "web_search", max_uses: 5 });
      body.tools = list;
    }
    return { url: joinUrl(baseUrl, "messages"), body };
  }

  if (apiType === "gemini") {
    const body: Record<string, unknown> = { contents: geminiContents(messages) };
    const generationConfig: Record<string, unknown> = { maxOutputTokens: maxTokens };
    if (typeof temperature === "number") generationConfig.temperature = temperature;
    const budget = GEMINI_BUDGET[thinkingLevel ?? "medium"] ?? 0;
    if (thinkingLevel === "none") generationConfig.thinkingConfig = { thinkingBudget: 0 };
    else if (budget > 0) generationConfig.thinkingConfig = { thinkingBudget: budget };
    body.generationConfig = generationConfig;
    if (system) body.systemInstruction = { parts: [{ text: system }] };
    if (tools?.length) {
      body.tools = [
        {
          functionDeclarations: tools.map((t) => ({
            name: t.name,
            description: t.description,
            parameters: t.parameters,
          })),
        },
      ];
    }
    if (nativeSearch) {
      const list = (body.tools as unknown[] | undefined) ?? [];
      list.push({ google_search: {} });
      body.tools = list;
    }
    return { url: joinUrl(baseUrl, `models/${model}:streamGenerateContent?alt=sse`), body };
  }

  if (apiType === "openai-responses") {
    const { input, instructions } = responsesInput(system, messages);
    const body: Record<string, unknown> = {
      model,
      input,
      stream: true,
      store: false,
    };
    if (instructions) body.instructions = instructions;
    if (thinkingLevel && thinkingLevel !== "none") {
      body.reasoning = {
        effort: REASONING_EFFORT[thinkingLevel] ?? "medium",
        summary: "auto",
      };
    }
    const toolList: unknown[] = [];
    if (tools?.length) {
      for (const t of tools) {
        toolList.push({
          type: "function",
          name: t.name,
          description: t.description,
          parameters: t.parameters,
          strict: false,
        });
      }
    }
    if (nativeSearch) toolList.push({ type: "web_search_preview" });
    if (toolList.length) body.tools = toolList;
    return { url: joinUrl(baseUrl, "responses"), body };
  }

  // Azure OpenAI deployment path handling
  if (seed?.id === "azure-openai" && provider.extraConfig?.deployment) {
    const version = provider.extraConfig.apiVersion || "2024-10-21";
    const deploy = encodeURIComponent(provider.extraConfig.deployment);
    return {
      url: joinUrl(baseUrl, `deployments/${deploy}/chat/completions?api-version=${encodeURIComponent(version)}`),
      body: {
        messages: openaiMessages(system, messages),
        stream: true,
        ...(typeof temperature === "number" ? { temperature } : {}),
        max_tokens: maxTokens,
        ...(tools?.length
          ? {
              tools: tools.map((t) => ({
                type: "function",
                function: { name: t.name, description: t.description, parameters: t.parameters },
              })),
            }
          : {}),
      },
    };
  }

  // Standard OpenAI Chat Completions
  const body: Record<string, unknown> = {
    model,
    messages: openaiMessages(system, messages),
    stream: true,
    max_tokens: maxTokens,
  };
  if (typeof temperature === "number") body.temperature = temperature;
  if (thinkingLevel && thinkingLevel !== "none") {
    body.reasoning_effort = REASONING_EFFORT[thinkingLevel] ?? "medium";
  }
  if (tools?.length) {
    body.tools = tools.map((t) => ({
      type: "function",
      function: { name: t.name, description: t.description, parameters: t.parameters },
    }));
  }
  return { url: joinUrl(baseUrl, "chat/completions"), body };
}

/* ───────────────────────────── streaming parsers ───────────────────────── */

type ResponsesOutput = {
  content?: { annotations?: { type?: string; url?: string; title?: string }[] }[];
};

function safeJson(value: string): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value);
    return typeof parsed === "object" && parsed ? parsed : { value: parsed };
  } catch {
    return { _raw: value };
  }
}

async function streamOpenAiChat(
  opts: UpstreamOptions,
  onEvent: (e: UpstreamEvent) => void,
): Promise<UpstreamResult> {
  const { url, body } = buildRequestBody(opts, "openai-chat");
  const headers = buildProviderHeaders(opts.provider, "text/event-stream");
  if (opts.provider.baseUrl.includes("openai.azure.com") && opts.provider.apiKey) {
    headers["api-key"] = opts.provider.apiKey.trim();
  }
  const res = await fetchWithRetry(
    url,
    { method: "POST", headers, body: JSON.stringify(body) },
    { model: opts.model, signal: opts.signal, onEvent },
  );

  let text = "";
  let reasoning = "";
  let finishReason: string | undefined;
  const usage: UsageInfo = {};
  const toolAcc = new Map<string, { id: string; name: string; args: string }>();
  const lastKeyByIndex = new Map<number, string>();

  for await (const line of sseLines(res)) {
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") continue;
    let payload: {
      choices?: {
        delta?: {
          content?: string | null;
          reasoning_content?: string | null;
          reasoning?: string | null;
          tool_calls?: {
            index?: number;
            id?: string;
            function?: { name?: string; arguments?: string };
          }[];
        };
        finish_reason?: string | null;
      }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      error?: { message?: string };
    };
    try {
      payload = JSON.parse(data);
    } catch {
      continue;
    }
    if (payload.error?.message) throw parseErrorDetails(payload, 500, opts.model);
    if (payload.usage) {
      usage.prompt = payload.usage.prompt_tokens;
      usage.completion = payload.usage.completion_tokens;
      usage.total = payload.usage.total_tokens;
    }
    for (const choice of payload.choices ?? []) {
      if (choice.finish_reason) finishReason = choice.finish_reason;
      const delta = choice.delta;
      if (!delta) continue;
      if (typeof delta.content === "string" && delta.content) {
        text += delta.content;
        onEvent({ type: "text", content: delta.content });
      }
      const thinking = delta.reasoning_content ?? delta.reasoning;
      if (typeof thinking === "string" && thinking) {
        reasoning += thinking;
        onEvent({ type: "reasoning", content: thinking });
      }
      for (const call of delta.tool_calls ?? []) {
        const index = call.index ?? 0;
        // Key by tool-call id when present: some gateways reuse index 0 for
        // several parallel calls, which would otherwise merge their arguments.
        const key = call.id ?? lastKeyByIndex.get(index) ?? `idx_${index}`;
        lastKeyByIndex.set(index, key);
        const current = toolAcc.get(key) ?? { id: call.id ?? key, name: "", args: "" };
        if (call.id) current.id = call.id;
        if (call.function?.name) {
          if (current.name && current.name !== call.function.name) {
            // A different function on the same key → start a new accumulator entry
            const newKey = `${key}_${toolAcc.size}`;
            toolAcc.set(key, current);
            lastKeyByIndex.set(index, newKey);
            toolAcc.set(newKey, { id: call.id ?? newKey, name: call.function.name, args: call.function.arguments ?? "" });
            continue;
          }
          current.name = call.function.name;
        }
        if (call.function?.arguments) current.args += call.function.arguments;
        toolAcc.set(key, current);
      }
    }
  }

  const toolCalls: ToolCall[] = [...toolAcc.values()]
    .filter((c) => c.name)
    .map((c) => ({
      id: c.id,
      name: c.name,
      args: safeJson(c.args),
      status: "pending",
    }));
  return { text, reasoning, toolCalls, citations: [], usage, finishReason };
}

async function streamOpenAiResponses(
  opts: UpstreamOptions,
  onEvent: (e: UpstreamEvent) => void,
): Promise<UpstreamResult> {
  const { url, body } = buildRequestBody(opts, "openai-responses");
  const res = await fetchWithRetry(
    url,
    {
      method: "POST",
      headers: buildProviderHeaders(opts.provider, "text/event-stream"),
      body: JSON.stringify(body),
    },
    { model: opts.model, signal: opts.signal, onEvent },
  );

  let text = "";
  let reasoning = "";
  let finishReason: string | undefined;
  const usage: UsageInfo = {};
  const citations: CitationItem[] = [];
  const toolAcc = new Map<string, { id: string; name: string; args: string }>();

  for await (const line of sseLines(res)) {
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") continue;
    let evt: {
      type?: string;
      delta?: string;
      item?: { type?: string; id?: string; call_id?: string; name?: string; arguments?: string };
      item_id?: string;
      response?: {
        usage?: { input_tokens?: number; output_tokens?: number; total_tokens?: number };
        output?: ResponsesOutput[];
        status?: string;
      };
      error?: { message?: string };
    };
    try {
      evt = JSON.parse(data);
    } catch {
      continue;
    }
    if (evt.error?.message) throw parseErrorDetails(evt, 500, opts.model);

    switch (evt.type) {
      case "response.output_text.delta":
        if (evt.delta) {
          text += evt.delta;
          onEvent({ type: "text", content: evt.delta });
        }
        break;
      case "response.reasoning_summary_text.delta":
      case "response.reasoning_text.delta":
        if (evt.delta) {
          reasoning += evt.delta;
          onEvent({ type: "reasoning", content: evt.delta });
        }
        break;
      case "response.output_item.added":
        if (evt.item?.type === "function_call") {
          const key = evt.item.id ?? evt.item.call_id ?? `fc_${toolAcc.size}`;
          toolAcc.set(key, {
            id: evt.item.call_id ?? key,
            name: evt.item.name ?? "",
            args: evt.item.arguments ?? "",
          });
        }
        break;
      case "response.function_call_arguments.delta":
        if (evt.item_id && evt.delta) {
          const current = toolAcc.get(evt.item_id);
          if (current) current.args += evt.delta;
        }
        break;
      case "response.output_item.done":
        if (evt.item?.type === "function_call") {
          const key = evt.item.id ?? evt.item.call_id ?? `fc_${toolAcc.size}`;
          const current = toolAcc.get(key) ?? {
            id: evt.item.call_id ?? key,
            name: evt.item.name ?? "",
            args: "",
          };
          if (evt.item.arguments) current.args = evt.item.arguments;
          if (evt.item.name) current.name = evt.item.name;
          toolAcc.set(key, current);
        }
        break;
      case "response.completed":
        if (evt.response?.usage) {
          usage.prompt = evt.response.usage.input_tokens;
          usage.completion = evt.response.usage.output_tokens;
          usage.total =
            evt.response.usage.total_tokens ??
            (evt.response.usage.input_tokens ?? 0) + (evt.response.usage.output_tokens ?? 0);
        }
        finishReason = evt.response?.status ?? finishReason;
        for (const item of evt.response?.output ?? []) {
          for (const content of item.content ?? []) {
            for (const annotation of content.annotations ?? []) {
              if (annotation.url) citations.push({ url: annotation.url, title: annotation.title });
            }
          }
        }
        break;
      default:
        break;
    }
  }

  if (citations.length) onEvent({ type: "citations", items: citations });
  const toolCalls: ToolCall[] = [...toolAcc.values()]
    .filter((c) => c.name)
    .map((c) => ({ id: c.id, name: c.name, args: safeJson(c.args), status: "pending" }));
  return { text, reasoning, toolCalls, citations, usage, finishReason };
}

async function streamAnthropic(
  opts: UpstreamOptions,
  onEvent: (e: UpstreamEvent) => void,
): Promise<UpstreamResult> {
  const { url, body } = buildRequestBody(opts, "anthropic");
  const res = await fetchWithRetry(
    url,
    {
      method: "POST",
      headers: buildProviderHeaders(opts.provider, "text/event-stream"),
      body: JSON.stringify(body),
    },
    { model: opts.model, signal: opts.signal, onEvent },
  );

  let text = "";
  let reasoning = "";
  let finishReason: string | undefined;
  const usage: UsageInfo = {};
  const citations: CitationItem[] = [];
  const blocks = new Map<number, { id: string; name: string; args: string; type: string }>();

  for await (const line of sseLines(res)) {
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (!data) continue;
    let evt: {
      type?: string;
      index?: number;
      content_block?: { type?: string; id?: string; name?: string };
      delta?: {
        type?: string;
        text?: string;
        thinking?: string;
        partial_json?: string;
        citation?: { url?: string; title?: string; cited_text?: string };
      };
      message?: { usage?: { input_tokens?: number; output_tokens?: number } };
      usage?: { output_tokens?: number };
      delta_stop_reason?: string;
      error?: { message?: string };
    };
    try {
      evt = JSON.parse(data);
    } catch {
      continue;
    }
    if (evt.error?.message) throw parseErrorDetails(evt, 500, opts.model);

    switch (evt.type) {
      case "message_start":
        if (evt.message?.usage) {
          usage.prompt = evt.message.usage.input_tokens;
          usage.completion = evt.message.usage.output_tokens;
        }
        break;
      case "content_block_start":
        if (evt.index != null && evt.content_block) {
          blocks.set(evt.index, {
            id: evt.content_block.id ?? `toolu_${evt.index}`,
            name: evt.content_block.name ?? "",
            args: "",
            type: evt.content_block.type ?? "text",
          });
        }
        break;
      case "content_block_delta": {
        const delta = evt.delta;
        if (!delta) break;
        if (delta.type === "text_delta" && delta.text) {
          text += delta.text;
          onEvent({ type: "text", content: delta.text });
        } else if (delta.type === "thinking_delta" && delta.thinking) {
          reasoning += delta.thinking;
          onEvent({ type: "reasoning", content: delta.thinking });
        } else if (delta.type === "input_json_delta" && delta.partial_json && evt.index != null) {
          const block = blocks.get(evt.index);
          if (block) block.args += delta.partial_json;
        } else if (delta.type === "citations_delta" && delta.citation?.url) {
          citations.push({
            url: delta.citation.url,
            title: delta.citation.title,
            snippet: delta.citation.cited_text,
          });
        }
        break;
      }
      case "message_delta":
        if (evt.usage?.output_tokens) usage.completion = evt.usage.output_tokens;
        if (evt.delta_stop_reason) finishReason = evt.delta_stop_reason;
        break;
      default:
        break;
    }
  }

  if (citations.length) onEvent({ type: "citations", items: citations });
  const toolCalls: ToolCall[] = [...blocks.values()]
    .filter((b) => b.type === "tool_use" && b.name)
    .map((b) => ({ id: b.id, name: b.name, args: safeJson(b.args), status: "pending" }));
  return { text, reasoning, toolCalls, citations, usage, finishReason };
}

async function streamGemini(
  opts: UpstreamOptions,
  onEvent: (e: UpstreamEvent) => void,
): Promise<UpstreamResult> {
  const { url, body } = buildRequestBody(opts, "gemini");
  const res = await fetchWithRetry(
    url,
    {
      method: "POST",
      headers: buildProviderHeaders(opts.provider, "text/event-stream"),
      body: JSON.stringify(body),
    },
    { model: opts.model, signal: opts.signal, onEvent },
  );

  let text = "";
  let reasoning = "";
  let finishReason: string | undefined;
  const usage: UsageInfo = {};
  const citations: CitationItem[] = [];
  const toolAcc = new Map<string, ToolCall>();

  for await (const line of sseLines(res)) {
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (!data) continue;
    let payload: {
      candidates?: {
        content?: {
          parts?: {
            text?: string;
            thought?: boolean;
            functionCall?: { name?: string; args?: Record<string, unknown> };
          }[];
        };
        finishReason?: string;
        groundingMetadata?: {
          groundingChunks?: { web?: { uri?: string; title?: string } }[];
        };
      }[];
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        totalTokenCount?: number;
      };
      error?: { message?: string };
    };
    try {
      payload = JSON.parse(data);
    } catch {
      continue;
    }
    if (payload.error?.message) throw parseErrorDetails(payload, 500, opts.model);
    if (payload.usageMetadata) {
      usage.prompt = payload.usageMetadata.promptTokenCount;
      usage.completion = payload.usageMetadata.candidatesTokenCount;
      usage.total = payload.usageMetadata.totalTokenCount;
    }
    for (const candidate of payload.candidates ?? []) {
      if (candidate.finishReason) finishReason = candidate.finishReason;
      for (const part of candidate.content?.parts ?? []) {
        if (part.functionCall?.name) {
          const id = `call_${toolAcc.size}_${part.functionCall.name}`;
          toolAcc.set(id, {
            id,
            name: part.functionCall.name,
            args: part.functionCall.args ?? {},
            status: "pending",
          });
          continue;
        }
        if (part.text) {
          if (part.thought) {
            reasoning += part.text;
            onEvent({ type: "reasoning", content: part.text });
          } else {
            text += part.text;
            onEvent({ type: "text", content: part.text });
          }
        }
      }
      for (const chunk of candidate.groundingMetadata?.groundingChunks ?? []) {
        if (chunk.web?.uri) citations.push({ url: chunk.web.uri, title: chunk.web.title });
      }
    }
  }

  if (citations.length) onEvent({ type: "citations", items: citations });
  return {
    text,
    reasoning,
    toolCalls: [...toolAcc.values()],
    citations,
    usage,
    finishReason,
  };
}

export async function streamUpstream(
  opts: UpstreamOptions,
  onEvent: (e: UpstreamEvent) => void,
): Promise<UpstreamResult> {
  const apiType = opts.provider.apiType ?? "openai-chat";
  if (apiType === "anthropic") return streamAnthropic(opts, onEvent);
  if (apiType === "gemini") return streamGemini(opts, onEvent);
  if (apiType === "openai-responses") return streamOpenAiResponses(opts, onEvent);
  return streamOpenAiChat(opts, onEvent);
}
