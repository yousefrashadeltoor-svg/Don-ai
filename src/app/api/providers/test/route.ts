import { NextResponse } from "next/server";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { providers as providersTable } from "@/db/schema";
import { ensureSchema, getProvider } from "@/lib/store";
import { probeProvider } from "@/lib/detect";
import type { ApiType } from "@/lib/types";

export const dynamic = "force-dynamic";

interface TestPayload {
  id?: string;
  name?: string;
  baseUrl?: string;
  apiKey?: string;
  apiType?: ApiType;
  extraConfig?: Record<string, string>;
}

export async function POST(request: Request) {
  await ensureSchema();
  const payload = (await request.json()) as TestPayload;

  let provider = payload.id ? await getProvider(payload.id) : undefined;
  if (!provider && payload.baseUrl) {
    provider = {
      id: "probe",
      name: payload.name ?? "probe",
      slug: "probe",
      baseUrl: payload.baseUrl.replace(/\/+$/, ""),
      apiKey: payload.apiKey ?? "",
      apiType: payload.apiType ?? "openai-chat",
      extraConfig: payload.extraConfig ?? {},
    };
  }
  if (!provider) {
    return NextResponse.json({ error: "provider payload required" }, { status: 400 });
  }

  const result = await probeProvider(provider);

  if (payload.id) {
    await db
      .update(providersTable)
      .set({
        status: result.status,
        statusMessage: result.message,
        ...(result.models.length ? { liveModels: result.models, modelMeta: result.modelMeta } : {}),
        modelsFetchedAt: new Date(),
        apiType: result.apiType,
        updatedAt: new Date(),
      })
      .where(sql`${providersTable.id} = ${payload.id}`);
  }

  return NextResponse.json({
    status: result.status,
    message: result.message,
    models: result.models,
    modelMeta: result.modelMeta,
    modelCount: result.models.length,
    apiType: result.apiType,
    latencyMs: result.latencyMs,
  });
}
