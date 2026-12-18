import { NextResponse } from "next/server";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { providers as providersTable } from "@/db/schema";
import { ensureSchema, listProviders, uid } from "@/lib/store";
import { seedProviders } from "@/lib/seed";
import { getCatalog } from "@/lib/catalog";
import { findSeedForProvider, resolveBaseUrl } from "@/lib/registry";
import type { ApiType, ModelMeta, ProviderConfig } from "@/lib/types";


function publicProvider(provider: ProviderConfig) {
  const { apiKey, ...safe } = provider;
  return { ...safe, apiKey: "", hasApiKey: Boolean(apiKey) };
}

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSchema();
  await seedProviders();
  const list = await listProviders();
  // Warm the 500+ global catalog asynchronously so responses stay instant
  void getCatalog().catch(() => undefined);
  return NextResponse.json({ providers: list.map(publicProvider) });
}

interface ProviderPayload {
  id?: string;
  presetId?: string;
  name?: string;
  baseUrl?: string;
  apiKey?: string;
  apiType?: ApiType;
  logo?: string | null;
  domain?: string | null;
  envVars?: string[];
  extraConfig?: Record<string, string>;
  groupName?: string;
  isDefault?: boolean;
  enabled?: boolean;
  doc?: string;
  status?: string;
  statusMessage?: string;
  liveModels?: string[];
  modelMeta?: Record<string, ModelMeta>;
}

export async function POST(request: Request) {
  await ensureSchema();
  const payload = (await request.json()) as ProviderPayload;
  const seed = findSeedForProvider({
    id: payload.presetId ?? payload.id,
    baseUrl: payload.baseUrl,
    domain: payload.domain,
  });

  const name = (payload.name ?? seed?.name ?? "").trim();
  const rawBaseUrl = resolveBaseUrl(seed, payload.baseUrl ?? "", payload.extraConfig);

  if (!name || !rawBaseUrl) {
    return NextResponse.json({ error: "اسم المزود ورابط الـ API مطلوبان" }, { status: 400 });
  }
  try {
    new URL(rawBaseUrl);
  } catch {
    return NextResponse.json({ error: "رابط الـ API غير صالح" }, { status: 400 });
  }

  const id = payload.id?.trim() || (seed && !payload.id ? `${seed.id}` : uid("prv"));
  const existing = await db
    .select()
    .from(providersTable)
    .where(sql`${providersTable.id} = ${id}`)
    .limit(1);

  const modelMeta: Record<string, ModelMeta> = payload.modelMeta ?? existing[0]?.modelMeta ?? {};
  for (const [mId, pInfo] of Object.entries(seed?.pausedModels ?? {})) {
    modelMeta[mId] = {
      ...(modelMeta[mId] ?? { id: mId }),
      paused: true,
      pausedMessage: pInfo.messageAr,
      suggestedAlternative: pInfo.alternative,
    };
  }

  const apiKey =
    payload.apiKey !== undefined
      ? payload.apiKey
      : existing[0]?.apiKey ?? "";

  const values = {
    name,
    slug: seed?.id ?? id.replace(/^prv_/, ""),
    baseUrl: rawBaseUrl,
    apiKey,
    apiType: (payload.apiType ?? seed?.apiType ?? "openai-chat") as ApiType,
    envVars: payload.envVars ?? seed?.env ?? [],
    extraConfig: payload.extraConfig ?? existing[0]?.extraConfig ?? {},
    logo: payload.logo !== undefined ? payload.logo : seed?.icon ?? existing[0]?.logo ?? null,
    domain:
      payload.domain ??
      seed?.domain ??
      rawBaseUrl.replace(/^https?:\/\//, "").split("/")[0],
    doc: payload.doc ?? seed?.doc ?? existing[0]?.doc ?? null,
    source: seed ? "curated" : "custom",
    groupName: payload.groupName ?? seed?.group ?? "My providers",
    enabled: payload.enabled ?? true,
    isDefault: payload.isDefault ?? existing[0]?.isDefault ?? false,
    status: payload.status ?? existing[0]?.status ?? "unknown",
    statusMessage: payload.statusMessage ?? existing[0]?.statusMessage ?? null,
    liveModels: payload.liveModels ?? existing[0]?.liveModels ?? seed?.suggestedModels ?? [],
    modelMeta,
    updatedAt: new Date(),
  };

  if (existing.length) {
    await db
      .update(providersTable)
      .set(values)
      .where(sql`${providersTable.id} = ${id}`);
  } else {
    await db.insert(providersTable).values({ id, ...values, createdAt: new Date() });
  }

  if (payload.isDefault) {
    await db
      .update(providersTable)
      .set({ isDefault: false })
      .where(sql`${providersTable.id} <> ${id}`);
  }

  const list = await listProviders();
  const saved = list.find((p) => p.id === id);
  return NextResponse.json({ provider: saved ? publicProvider(saved) : null });
}

export async function DELETE(request: Request) {
  await ensureSchema();
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  await db.delete(providersTable).where(sql`${providersTable.id} = ${id}`);
  return NextResponse.json({ ok: true });
}

export async function PATCH(request: Request) {
  await ensureSchema();
  const payload = (await request.json()) as {
    id: string;
    status?: string;
    statusMessage?: string;
    liveModels?: string[];
    isDefault?: boolean;
  };
  if (!payload.id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  if (payload.isDefault) {
    await db.update(providersTable).set({ isDefault: false });
  }
  await db
    .update(providersTable)
    .set({
      ...(payload.status !== undefined ? { status: payload.status } : {}),
      ...(payload.statusMessage !== undefined ? { statusMessage: payload.statusMessage } : {}),
      ...(payload.liveModels !== undefined ? { liveModels: payload.liveModels } : {}),
      ...(payload.isDefault !== undefined ? { isDefault: payload.isDefault } : {}),
      updatedAt: new Date(),
    })
    .where(sql`${providersTable.id} = ${payload.id}`);
  return NextResponse.json({ ok: true });
}
