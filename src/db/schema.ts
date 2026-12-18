import {
  pgTable,
  text,
  boolean,
  integer,
  real,
  jsonb,
  timestamp,
  index,
} from "drizzle-orm/pg-core";

export interface StoredModelMeta {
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

export interface StoredAttachment {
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

export interface StoredActivity {
  id: string;
  type: "status" | "search" | "fetch" | "terminal" | "file" | "retry" | "think" | "download";
  label: string;
  detail?: string;
  status: "running" | "done" | "error";
  ts: number;
  durationMs?: number;
  meta?: Record<string, unknown>;
}

export interface StoredCitation {
  title?: string;
  url: string;
  snippet?: string;
  content?: string;
  image?: string;
  domain?: string;
  favicon?: string;
  engine?: string;
}

export interface StoredToolCall {
  id: string;
  name: string;
  args: unknown;
  status: string;
  result?: unknown;
  error?: string;
  durationMs?: number;
  meta?: Record<string, unknown>;
}

export interface StoredUsage {
  prompt?: number;
  completion?: number;
  total?: number;
  saved?: number;
}

export interface StoredPlanStep {
  id: string;
  title: string;
  status: "pending" | "active" | "done" | "error";
}

export interface StoredReaction {
  emoji: string;
  by: "user" | "assistant";
  at: number;
}

export const providers = pgTable("providers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  baseUrl: text("base_url").notNull(),
  apiKey: text("api_key").notNull().default(""),
  apiType: text("api_type").notNull().default("openai-chat"),
  envVars: jsonb("env_vars").$type<string[]>().notNull().default([]),
  extraConfig: jsonb("extra_config").$type<Record<string, string>>().notNull().default({}),
  logo: text("logo"),
  domain: text("domain"),
  doc: text("doc"),
  source: text("source").notNull().default("custom"),
  groupName: text("group_name").notNull().default("My providers"),
  enabled: boolean("enabled").notNull().default(true),
  isDefault: boolean("is_default").notNull().default(false),
  status: text("status").notNull().default("unknown"),
  statusMessage: text("status_message"),
  liveModels: jsonb("live_models").$type<string[]>().notNull().default([]),
  modelMeta: jsonb("model_meta").$type<Record<string, StoredModelMeta>>().notNull().default({}),
  modelsFetchedAt: timestamp("models_fetched_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const conversations = pgTable(
  "conversations",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull().default("محادثة جديدة"),
    providerId: text("provider_id").notNull(),
    model: text("model").notNull().default(""),
    systemPrompt: text("system_prompt").notNull().default(""),
    temperature: real("temperature"),
    thinkingLevel: text("thinking_level").notNull().default("medium"),
    webSearch: boolean("web_search").notNull().default(false),
    deepResearch: boolean("deep_research").notNull().default(false),
    terminal: boolean("terminal").notNull().default(false),
    codeMode: boolean("code_mode").notNull().default(false),
    tokenSaver: boolean("token_saver").notNull().default(true),
    pinned: boolean("pinned").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("conversations_updated_idx").on(t.updatedAt)],
);

export const messages = pgTable(
  "messages",
  {
    id: text("id").primaryKey(),
    conversationId: text("conversation_id").notNull(),
    role: text("role").notNull(),
    content: text("content").notNull().default(""),
    reasoning: text("reasoning").notNull().default(""),
    model: text("model").notNull().default(""),
    providerId: text("provider_id").notNull().default(""),
    attachments: jsonb("attachments").$type<StoredAttachment[]>().notNull().default([]),
    activities: jsonb("activities").$type<StoredActivity[]>().notNull().default([]),
    toolCalls: jsonb("tool_calls").$type<StoredToolCall[]>().notNull().default([]),
    citations: jsonb("citations").$type<StoredCitation[]>().notNull().default([]),
    usage: jsonb("usage").$type<StoredUsage>().notNull().default({}),
    plan: jsonb("plan").$type<StoredPlanStep[]>().notNull().default([]),
    reactions: jsonb("reactions").$type<StoredReaction[]>().notNull().default([]),
    truncated: boolean("truncated").notNull().default(false),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("messages_conversation_idx").on(t.conversationId)],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const catalogCache = pgTable("catalog_cache", {
  key: text("key").primaryKey(),
  payload: jsonb("payload").$type<unknown>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const toolRuns = pgTable("tool_runs", {
  id: text("id").primaryKey(),
  messageId: text("message_id").notNull().default(""),
  conversationId: text("conversation_id").notNull().default(""),
  name: text("name").notNull(),
  args: jsonb("args").$type<unknown>().notNull().default({}),
  result: jsonb("result").$type<unknown>().notNull().default({}),
  error: text("error"),
  durationMs: integer("duration_ms").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type ProviderRow = typeof providers.$inferSelect;
export type ConversationRow = typeof conversations.$inferSelect;
export type MessageRow = typeof messages.$inferSelect;
