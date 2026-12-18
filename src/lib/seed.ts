import { db } from "@/db";
import { sql } from "drizzle-orm";
import { providers as providersTable } from "@/db/schema";
import { SEED_PROVIDERS } from "./registry";
import { ensureSchema } from "./store";

const DEMO_KEYS: Record<string, string> = {
  jarvisai:
    process.env.JARVIS_API_KEY ??
    "",
};

function resolveKey(seed: (typeof SEED_PROVIDERS)[number]): string {
  for (const env of seed.env) {
    const value = process.env[env];
    if (value && value.trim()) return value.trim();
  }
  return DEMO_KEYS[seed.id] ?? "";
}

export async function seedProviders(): Promise<void> {
  await ensureSchema();
  const existing = await db
    .select({ id: providersTable.id })
    .from(providersTable)
    .limit(1);
  if (existing.length) return;

  const rows = SEED_PROVIDERS.map((seed) => {
    const key = resolveKey(seed);
    const modelMeta: Record<
      string,
      {
        id: string;
        name?: string;
        paused?: boolean;
        pausedMessage?: string;
        suggestedAlternative?: string;
      }
    > = {};
    for (const [id, info] of Object.entries(seed.pausedModels ?? {})) {
      modelMeta[id] = {
        id,
        name: id,
        paused: true,
        pausedMessage: info.messageAr,
        suggestedAlternative: info.alternative,
      };
    }
    return {
      id: seed.id,
      name: seed.name,
      slug: seed.id,
      baseUrl: seed.baseUrl,
      apiKey: key,
      apiType: seed.apiType,
      envVars: seed.env,
      extraConfig: {},
      logo: seed.icon ?? null,
      domain: seed.domain,
      doc: seed.doc ?? null,
      source: "curated",
      groupName: seed.group,
      enabled: true,
      isDefault: seed.id === "jarvisai",
      status: key ? "unknown" : "unknown",
      statusMessage: null,
      liveModels: seed.suggestedModels ?? [],
      modelMeta,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }).filter((row) => row.apiKey || row.id === "jarvisai");

  if (!rows.length) return;
  await db.insert(providersTable).values(rows).onConflictDoNothing();
}

export async function providerCount(): Promise<number> {
  await ensureSchema();
  const rows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(providersTable);
  return rows[0]?.count ?? 0;
}
