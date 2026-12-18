export type ApiType =
  | "openai-chat"
  | "openai-responses"
  | "anthropic"
  | "gemini"
  | "custom";

export type ProviderStatus =
  | "unknown"
  | "ok"
  | "ok_no_list"
  | "invalid_key"
  | "rate_limited"
  | "server_busy"
  | "no_access"
  | "network_error"
  | "unsupported";

export interface ModelMeta {
  id: string;
  name?: string;
  context?: number;
  output?: number;
  reasoningLevels?: string[];
  vision?: boolean;
  description?: string;
  paused?: boolean;
  pausedMessage?: string;
  suggestedAlternative?: string;
}

export interface CatalogModel {
  id: string;
  name: string;
  providerId: string;
  providerName: string;
  context?: number;
  output?: number;
  inputCost?: number;
  outputCost?: number;
  pricing?: "free" | "paid" | "unknown";
  reasoning: boolean;
  reasoningLevels?: string[];
  toolCall: boolean;
  attachment: boolean;
  inputModalities: string[];
  outputModalities: string[];
  description?: string;
  source: string;
  brand?: string;
  paused?: boolean;
}

export interface CatalogProvider {
  id: string;
  name: string;
  slug: string;
  baseUrl: string;
  apiType: ApiType;
  env: string[];
  doc?: string;
  keyUrl?: string;
  logo?: string;
  domain?: string;
  group?: string;
  freeTier?: boolean;
  needsBaseUrl?: boolean;
  source: string;
  verified: boolean;
  models: CatalogModel[];
}

export interface PlanStep {
  id: string;
  title: string;
  status: "pending" | "active" | "done" | "error";
}

export interface ProviderConfig {
  id: string;
  name: string;
  slug: string;
  baseUrl: string;
  apiKey: string;
  apiType: ApiType;
  logo?: string | null;
  domain?: string | null;
  doc?: string | null;
  envVars?: string[];
  extraConfig?: Record<string, string>;
  groupName?: string;
  enabled?: boolean;
  isDefault?: boolean;
  status?: ProviderStatus;
  statusMessage?: string | null;
  liveModels?: string[];
  modelMeta?: Record<string, ModelMeta>;
}

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: "image" | "text" | "binary";
  url?: string;
  workspacePath?: string;
  dataUrl?: string;
  excerpt?: string;
}

export interface ChatMessage {
  role: "user" | "assistant" | "system" | "tool";
  content: string;
  reasoning?: string;
  toolCallId?: string;
  name?: string;
  toolCalls?: ToolCall[];
  attachments?: AttachmentItem[];
  reactions?: { emoji: string; by: "user" | "assistant"; at: number }[];
}

export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
  status: "pending" | "running" | "done" | "error";
  result?: unknown;
  error?: string;
  durationMs?: number;
  meta?: Record<string, unknown>;
}

export interface CitationItem {
  title?: string;
  url: string;
  snippet?: string;
  content?: string;
  image?: string;
  domain?: string;
  favicon?: string;
  engine?: string;
}

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  domain?: string;
  favicon?: string;
  image?: string;
  content?: string;
  engine?: string;
}

export interface ActivityItem {
  id: string;
  type: "status" | "search" | "fetch" | "terminal" | "file" | "retry" | "think" | "download";
  label: string;
  detail?: string;
  status: "running" | "done" | "error";
  ts: number;
  durationMs?: number;
  meta?: Record<string, unknown>;
}

export interface UsageInfo {
  prompt?: number;
  completion?: number;
  total?: number;
  saved?: number;
}

export interface StreamEvent {
  type:
    | "start"
    | "status"
    | "activity"
    | "text"
    | "reasoning"
    | "tool"
    | "citations"
    | "usage"
    | "done"
    | "error"
    | "title";
  [key: string]: unknown;
}

export interface ModelOption {
  id: string;
  name: string;
  providerId: string;
  providerName: string;
  logo?: string;
  domain?: string;
  context?: number;
  reasoning?: boolean;
  reasoningLevels?: string[];
  toolCall?: boolean;
  attachment?: boolean;
  source?: string;
  paused?: boolean;
  pausedMessage?: string;
  suggestedAlternative?: string;
}
