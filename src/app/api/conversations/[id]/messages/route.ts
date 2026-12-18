import { NextResponse } from "next/server";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { messages as messagesTable } from "@/db/schema";
import { ensureSchema, uid } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await ensureSchema();
  const { id } = await params;
  const msgs = await db
    .select()
    .from(messagesTable)
    .where(sql`${messagesTable.conversationId} = ${id}`)
    .orderBy(sql`${messagesTable.createdAt} asc`);
  return NextResponse.json({ messages: msgs });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await ensureSchema();
  const { id } = await params;
  const body = (await request.json()) as {
    role?: string;
    content?: string;
    reasoning?: string;
    model?: string;
    providerId?: string;
    toolCalls?: unknown[];
    citations?: unknown[];
    usage?: Record<string, number>;
  };
  const row = {
    id: uid("msg"),
    conversationId: id,
    role: body.role ?? "user",
    content: body.content ?? "",
    reasoning: body.reasoning ?? "",
    model: body.model ?? "",
    providerId: body.providerId ?? "",
    toolCalls: (body.toolCalls ?? []) as never,
    citations: (body.citations ?? []) as never,
    usage: (body.usage ?? {}) as never,
    createdAt: new Date(),
  };
  await db.insert(messagesTable).values(row);
  return NextResponse.json({ message: row });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await ensureSchema();
  const { id } = await params;
  await db.delete(messagesTable).where(sql`${messagesTable.conversationId} = ${id}`);
  return NextResponse.json({ ok: true });
}
