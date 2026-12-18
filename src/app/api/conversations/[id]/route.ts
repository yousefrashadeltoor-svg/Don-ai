import { NextResponse } from "next/server";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import {
  conversations as conversationsTable,
  messages as messagesTable,
} from "@/db/schema";
import { ensureSchema } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await ensureSchema();
  const { id } = await params;
  const conv = await db
    .select()
    .from(conversationsTable)
    .where(sql`${conversationsTable.id} = ${id}`)
    .limit(1);
  if (!conv.length) {
    return NextResponse.json({ error: "conversation not found" }, { status: 404 });
  }
  const msgs = await db
    .select()
    .from(messagesTable)
    .where(sql`${messagesTable.conversationId} = ${id}`)
    .orderBy(sql`${messagesTable.createdAt} asc`);
  return NextResponse.json({ conversation: conv[0], messages: msgs });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await ensureSchema();
  const { id } = await params;
  const body = (await request.json()) as Record<string, unknown>;
  const allowed = new Set([
    "title",
    "providerId",
    "model",
    "systemPrompt",
    "temperature",
    "thinkingLevel",
    "webSearch",
    "deepResearch",
    "terminal",
    "codeMode",
    "tokenSaver",
    "pinned",
  ]);
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  for (const [key, value] of Object.entries(body)) {
    if (allowed.has(key)) patch[key] = value;
  }
  await db
    .update(conversationsTable)
    .set(patch)
    .where(sql`${conversationsTable.id} = ${id}`);
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await ensureSchema();
  const { id } = await params;
  await db.delete(messagesTable).where(sql`${messagesTable.conversationId} = ${id}`);
  await db.delete(conversationsTable).where(sql`${conversationsTable.id} = ${id}`);
  return NextResponse.json({ ok: true });
}
