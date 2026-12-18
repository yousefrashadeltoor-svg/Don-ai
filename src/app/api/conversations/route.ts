import { NextResponse } from "next/server";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { conversations as conversationsTable } from "@/db/schema";
import { ensureSchema, uid } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSchema();
  const rows = await db
    .select()
    .from(conversationsTable)
    .orderBy(sql`${conversationsTable.pinned} desc, ${conversationsTable.updatedAt} desc`)
    .limit(300);
  return NextResponse.json({ conversations: rows });
}

export async function POST(request: Request) {
  await ensureSchema();
  const body = (await request.json().catch(() => ({}))) as {
    title?: string;
    providerId?: string;
    model?: string;
    systemPrompt?: string;
    temperature?: number;
    thinkingLevel?: string;
    webSearch?: boolean;
    deepResearch?: boolean;
    terminal?: boolean;
    codeMode?: boolean;
    tokenSaver?: boolean;
  };
  const id = uid("conv");
  const row = {
    id,
    title: body.title?.trim() || "محادثة جديدة",
    providerId: body.providerId ?? "",
    model: body.model ?? "",
    systemPrompt: body.systemPrompt ?? "",
    temperature: body.temperature ?? null,
    thinkingLevel: body.thinkingLevel ?? "medium",
    webSearch: body.webSearch ?? false,
    deepResearch: body.deepResearch ?? false,
    terminal: body.terminal ?? false,
    codeMode: body.codeMode ?? false,
    tokenSaver: body.tokenSaver !== false,
    pinned: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  await db.insert(conversationsTable).values(row);
  return NextResponse.json({ conversation: row });
}
