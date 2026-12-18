import { db } from "@/db";
import { sql } from "drizzle-orm";
import {
  conversations,
  messages,
  providers,
  settings,
  toolRuns,
} from "@/db/schema";
import type { ProviderConfig } from "./types";

let schemaReady: Promise<void> | null = null;

/**
 * Idempotent DDL bootstrap + non-destructive column migrations so the app
 * works seamlessly on both fresh and existing PostgreSQL databases.
 */
export function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS providers (
          id text PRIMARY KEY,
          name text NOT NULL,
          slug text NOT NULL,
          base_url text NOT NULL,
          api_key text NOT NULL DEFAULT '',
          api_type text NOT NULL DEFAULT 'openai-chat',
          env_vars jsonb NOT NULL DEFAULT '[]'::jsonb,
          extra_config jsonb NOT NULL DEFAULT '{}'::jsonb,
          logo text,
          domain text,
          doc text,
          source text NOT NULL DEFAULT 'custom',
          group_name text NOT NULL DEFAULT 'My providers',
          enabled boolean NOT NULL DEFAULT true,
          is_default boolean NOT NULL DEFAULT false,
          status text NOT NULL DEFAULT 'unknown',
          status_message text,
          live_models jsonb NOT NULL DEFAULT '[]'::jsonb,
          model_meta jsonb NOT NULL DEFAULT '{}'::jsonb,
          models_fetched_at timestamptz,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        )`);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS conversations (
          id text PRIMARY KEY,
          title text NOT NULL DEFAULT 'محادثة جديدة',
          provider_id text NOT NULL,
          model text NOT NULL DEFAULT '',
          system_prompt text NOT NULL DEFAULT '',
          temperature real,
          thinking_level text NOT NULL DEFAULT 'medium',
          web_search boolean NOT NULL DEFAULT false,
          deep_research boolean NOT NULL DEFAULT false,
          terminal boolean NOT NULL DEFAULT false,
          code_mode boolean NOT NULL DEFAULT false,
          token_saver boolean NOT NULL DEFAULT true,
          pinned boolean NOT NULL DEFAULT false,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        )`);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS messages (
          id text PRIMARY KEY,
          conversation_id text NOT NULL,
          role text NOT NULL,
          content text NOT NULL DEFAULT '',
          reasoning text NOT NULL DEFAULT '',
          model text NOT NULL DEFAULT '',
          provider_id text NOT NULL DEFAULT '',
          attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
          activities jsonb NOT NULL DEFAULT '[]'::jsonb,
          tool_calls jsonb NOT NULL DEFAULT '[]'::jsonb,
          citations jsonb NOT NULL DEFAULT '[]'::jsonb,
          usage jsonb NOT NULL DEFAULT '{}'::jsonb,
          plan jsonb NOT NULL DEFAULT '[]'::jsonb,
          reactions jsonb NOT NULL DEFAULT '[]'::jsonb,
          truncated boolean NOT NULL DEFAULT false,
          error text,
          created_at timestamptz NOT NULL DEFAULT now()
        )`);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS settings (
          key text PRIMARY KEY,
          value jsonb NOT NULL DEFAULT '{}'::jsonb,
          updated_at timestamptz NOT NULL DEFAULT now()
        )`);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS catalog_cache (
          key text PRIMARY KEY,
          payload jsonb NOT NULL,
          updated_at timestamptz NOT NULL DEFAULT now()
        )`);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS tool_runs (
          id text PRIMARY KEY,
          message_id text NOT NULL DEFAULT '',
          conversation_id text NOT NULL DEFAULT '',
          name text NOT NULL,
          args jsonb NOT NULL DEFAULT '{}'::jsonb,
          result jsonb NOT NULL DEFAULT '{}'::jsonb,
          error text,
          duration_ms integer NOT NULL DEFAULT 0,
          created_at timestamptz NOT NULL DEFAULT now()
        )`);

      // Non-destructive column upgrades for existing installations
      await db.execute(sql`ALTER TABLE providers ADD COLUMN IF NOT EXISTS extra_config jsonb NOT NULL DEFAULT '{}'::jsonb`);
      await db.execute(sql`ALTER TABLE providers ADD COLUMN IF NOT EXISTS model_meta jsonb NOT NULL DEFAULT '{}'::jsonb`);
      await db.execute(sql`ALTER TABLE conversations ADD COLUMN IF NOT EXISTS deep_research boolean NOT NULL DEFAULT false`);
      await db.execute(sql`ALTER TABLE conversations ADD COLUMN IF NOT EXISTS code_mode boolean NOT NULL DEFAULT false`);
      await db.execute(sql`ALTER TABLE conversations ADD COLUMN IF NOT EXISTS token_saver boolean NOT NULL DEFAULT true`);
      await db.execute(sql`ALTER TABLE messages ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb`);
      await db.execute(sql`ALTER TABLE messages ADD COLUMN IF NOT EXISTS activities jsonb NOT NULL DEFAULT '[]'::jsonb`);
      await db.execute(sql`ALTER TABLE messages ADD COLUMN IF NOT EXISTS plan jsonb NOT NULL DEFAULT '[]'::jsonb`);
      await db.execute(sql`ALTER TABLE messages ADD COLUMN IF NOT EXISTS reactions jsonb NOT NULL DEFAULT '[]'::jsonb`);
      await db.execute(sql`ALTER TABLE messages ADD COLUMN IF NOT EXISTS truncated boolean NOT NULL DEFAULT false`);

      await db.execute(
        sql`CREATE INDEX IF NOT EXISTS messages_conversation_idx ON messages (conversation_id)`,
      );
      await db.execute(
        sql`CREATE INDEX IF NOT EXISTS conversations_updated_idx ON conversations (updated_at DESC)`,
      );
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

export function uid(prefix = ""): string {
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return prefix ? `${prefix}_${id}` : id;
}

function rowToProvider(r: typeof providers.$inferSelect): ProviderConfig {
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    baseUrl: r.baseUrl,
    apiKey: r.apiKey,
    apiType: r.apiType as ProviderConfig["apiType"],
    logo: r.logo,
    domain: r.domain,
    doc: r.doc,
    envVars: r.envVars ?? [],
    extraConfig: r.extraConfig ?? {},
    groupName: r.groupName,
    enabled: r.enabled,
    isDefault: r.isDefault,
    status: r.status as ProviderConfig["status"],
    statusMessage: r.statusMessage,
    liveModels: r.liveModels ?? [],
    modelMeta: r.modelMeta ?? {},
  };
}

export async function listProviders(): Promise<ProviderConfig[]> {
  await ensureSchema();
  const rows = await db
    .select()
    .from(providers)
    .orderBy(sql`${providers.isDefault} desc, ${providers.name} asc`);
  return rows.map(rowToProvider);
}

export async function getProvider(id: string): Promise<ProviderConfig | undefined> {
  await ensureSchema();
  const rows = await db.select().from(providers).where(sql`${providers.id} = ${id}`).limit(1);
  if (!rows.length) return undefined;
  return rowToProvider(rows[0]);
}

export async function getSettings<T extends Record<string, unknown>>(
  key = "app",
): Promise<T> {
  await ensureSchema();
  const rows = await db.select().from(settings).where(sql`${settings.key} = ${key}`).limit(1);
  return (rows[0]?.value ?? {}) as T;
}

export async function saveSettings(
  key: string,
  value: Record<string, unknown>,
): Promise<void> {
  await ensureSchema();
  await db
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value, updatedAt: new Date() },
    });
}

export async function touchConversation(id: string): Promise<void> {
  await ensureSchema();
  await db
    .update(conversations)
    .set({ updatedAt: new Date() })
    .where(sql`${conversations.id} = ${id}`);
}

export async function recordToolRun(entry: {
  messageId: string;
  conversationId: string;
  name: string;
  args: unknown;
  result: unknown;
  error?: string;
  durationMs: number;
}): Promise<void> {
  await ensureSchema();
  try {
    await db.insert(toolRuns).values({
      id: uid("tool"),
      messageId: entry.messageId,
      conversationId: entry.conversationId,
      name: entry.name,
      args: entry.args as never,
      result: entry.result as never,
      error: entry.error ?? null,
      durationMs: entry.durationMs,
    });
  } catch {
    /* best effort */
  }
}

export { conversations, messages, providers, settings, toolRuns };
