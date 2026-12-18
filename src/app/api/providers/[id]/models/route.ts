import { NextResponse } from "next/server";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { providers as providersTable } from "@/db/schema";
import { ensureSchema, getProvider } from "@/lib/store";
import { detectApiType, fetchLiveModels } from "@/lib/detect";
import { findSeedForProvider } from "@/lib/registry";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await ensureSchema();
  const { id } = await params;
  const provider = await getProvider(id);
  if (!provider) {
    return NextResponse.json({ error: "provider not found" }, { status: 404 });
  }

  const url = new URL(request.url);
  const force = url.searchParams.get("refresh") === "1";

  // Return cached live models immediately unless refresh is requested (blazing fast UX!)
  if (!force && provider.liveModels && provider.liveModels.length > 0) {
    return NextResponse.json({
      models: provider.liveModels,
      modelMeta: provider.modelMeta ?? {},
      ok: true,
      cached: true,
      apiType: provider.apiType,
      status: 200,
    });
  }

  const seed = findSeedForProvider(provider);
  const [live, detected] = await Promise.all([
    fetchLiveModels(provider),
    detectApiType(provider),
  ]);

  if (live.ok && live.models.length > 0) {
    await db
      .update(providersTable)
      .set({
        liveModels: live.models,
        modelMeta: live.meta,
        modelsFetchedAt: new Date(),
        status: "ok",
        statusMessage: `متصل · ${live.models.length} نموذج`,
        apiType: detected.apiType,
        updatedAt: new Date(),
      })
      .where(sql`${providersTable.id} = ${id}`);

    return NextResponse.json({
      models: live.models,
      modelMeta: live.meta,
      ok: true,
      status: live.status,
      apiType: detected.apiType,
      confident: detected.confident,
    });
  }

  // Fallback to cached or suggested models so the picker never goes blank on transient 502/503/429
  const fallbackModels =
    provider.liveModels?.length
      ? provider.liveModels
      : seed?.suggestedModels ?? [];

  const nextStatus =
    live.status === 401 || live.status === 403
      ? "invalid_key"
      : live.status === 429
      ? "rate_limited"
      : live.status === 502 || live.status === 503 || live.status === 504
      ? "server_busy"
      : provider.status ?? "unknown";

  await db
    .update(providersTable)
    .set({
      status: nextStatus,
      statusMessage: live.errorMessage || `HTTP ${live.status}`,
      updatedAt: new Date(),
    })
    .where(sql`${providersTable.id} = ${id}`);

  return NextResponse.json({
    models: fallbackModels,
    modelMeta: provider.modelMeta ?? live.meta ?? {},
    ok: fallbackModels.length > 0,
    fallback: true,
    status: live.status,
    errorMessage: live.errorMessage,
    apiType: detected.apiType,
    confident: detected.confident,
  });
}
