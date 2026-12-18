import type {
  ActivityItem,
  AttachmentItem,
  CitationItem,
  ModelMeta,
  PlanStep,
  UsageInfo,
} from "./types";

export interface ProviderLite {
  id: string;
  name: string;
  slug: string;
  baseUrl: string;
  apiKey: string;
  hasApiKey?: boolean;
  apiType: string;
  logo?: string | null;
  domain?: string | null;
  doc?: string | null;
  envVars?: string[];
  extraConfig?: Record<string, string>;
  groupName?: string;
  enabled?: boolean;
  isDefault?: boolean;
  status?: string;
  statusMessage?: string | null;
  liveModels?: string[];
  modelMeta?: Record<string, ModelMeta>;
}

export interface CatalogProviderLite {
  id: string;
  name: string;
  slug: string;
  baseUrl: string;
  apiType: string;
  env: string[];
  doc?: string;
  keyUrl?: string;
  domain?: string;
  logo?: string;
  group?: string;
  freeTier?: boolean;
  needsBaseUrl?: boolean;
  source: string;
  verified: boolean;
  modelCount: number;
}

export interface ModelLite {
  id: string;
  name: string;
  providerId: string;
  providerName: string;
  context?: number;
  output?: number;
  inputCost?: number;
  outputCost?: number;
  pricing?: "free" | "paid" | "unknown";
  reasoning?: boolean;
  reasoningLevels?: string[];
  toolCall?: boolean;
  attachment?: boolean;
  description?: string;
  source?: string;
  paused?: boolean;
  pausedMessage?: string;
  suggestedAlternative?: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  providerId: string;
  model: string;
  systemPrompt: string;
  temperature: number | null;
  thinkingLevel: string;
  webSearch: boolean;
  deepResearch?: boolean;
  terminal: boolean;
  codeMode?: boolean;
  tokenSaver?: boolean;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ToolCallView {
  id: string;
  name: string;
  args: Record<string, unknown>;
  status: string;
  result?: unknown;
  error?: string;
  durationMs?: number;
  meta?: Record<string, unknown>;
}

export interface Reaction {
  emoji: string;
  by: "user" | "assistant";
  at: number;
}

export interface ChatMessageView {
  id: string;
  role: "user" | "assistant";
  content: string;
  reasoning: string;
  attachments?: AttachmentItem[];
  activities?: ActivityItem[];
  toolCalls: ToolCallView[];
  citations: CitationItem[];
  usage: UsageInfo;
  plan?: PlanStep[];
  reactions?: Reaction[];
  truncated?: boolean;
  statusLabel?: string;
  error?: string;
  errorPaused?: boolean;
  suggestedAlternative?: string;
  pending?: boolean;
  startedAt?: number;
  model?: string;
  providerId?: string;
  providerName?: string;
  providerLogo?: string | null;
  providerDomain?: string | null;
}

export function maskApiKey(key: string): string {
  const clean = (key ?? "").trim();
  if (!clean) return "";
  if (clean.length <= 10) return "••••";
  return `${clean.slice(0, 6)}…${clean.slice(-4)}`;
}
