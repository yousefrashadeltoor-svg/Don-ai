import { NextResponse } from "next/server";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { messages as messagesTable } from "@/db/schema";
import { ensureSchema } from "@/lib/store";

export const dynamic = "force-dynamic";

/** PATCH → edit a message body, toggle a user reaction, or clear an error. */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; messageId: string }> },
) {
  await ensureSchema();
  const { id, messageId } = await params;
  const body = (await request.json()) as {
    content?: string;
    reaction?: { emoji: string };
    error?: string | null;
    truncateAfter?: boolean;
  };

  const existing = await db
    .select({ id: messagesTable.id, createdAt: messagesTable.createdAt, reactions: messagesTable.reactions })
    .from(messagesTable)
    .where(sql`${messagesTable.conversationId} = ${id} AND ${messagesTable.id} = ${messageId}`)
    .limit(1);
  if (!existing.length) return NextResponse.json({ error: "message not found" }, { status: 404 });

  const patch: Record<string, unknown> = {};
  if (typeof body.content === "string") patch.content = body.content;
  if (body.error !== undefined) patch.error = body.error;
  if (body.reaction?.emoji) {
    const emoji = body.reaction.emoji;
    const allowed = new Set(["👍", "👎", "❤️", "🎉", "🤔", "👀"]);
    if (!allowed.has(emoji)) return NextResponse.json({ error: "unsupported reaction" }, { status: 400 });
    const current = ((existing[0].reactions ?? []) as { emoji: string; by: string; at: number }[]).slice();
    const idx = current.findIndex((r) => r.emoji === emoji && r.by === "user");
    if (idx >= 0) current.splice(idx, 1);
    else current.push({ emoji, by: "user", at: Date.now() });
    patch.reactions = current;
  }

  if (Object.keys(patch).length) {
    await db.update(messagesTable).set(patch).where(
      sql`${messagesTable.conversationId} = ${id} AND ${messagesTable.id} = ${messageId}`,
    );
  }

  // Keep the edited message, but discard later assistant/user turns so the new answer
  // starts from the edited prompt rather than leaving stale downstream context behind.
  if (body.truncateAfter) {
    await db.delete(messagesTable).where(sql`
      ${messagesTable.conversationId} = ${id}
      AND (${messagesTable.createdAt}, ${messagesTable.id}) > (${existing[0].createdAt}, ${messageId})
    `);
  }

  const rows = await db.select().from(messagesTable).where(
    sql`${messagesTable.conversationId} = ${id} AND ${messagesTable.id} = ${messageId}`,
  ).limit(1);
  return NextResponse.json({ ok: true, message: rows[0] ?? null });
}

/** DELETE → remove a message (and everything after it when after=1). */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; messageId: string }> },
) {
  await ensureSchema();
  const { id, messageId } = await params;
  const url = new URL(request.url);
  const truncate = url.searchParams.get("after") === "1";
  const rows = await db.select({ createdAt: messagesTable.createdAt })
    .from(messagesTable)
    .where(sql`${messagesTable.conversationId} = ${id} AND ${messagesTable.id} = ${messageId}`)
    .limit(1);
  if (!rows.length) return NextResponse.json({ error: "message not found" }, { status: 404 });
  if (truncate) {
    await db.delete(messagesTable).where(sql`
      ${messagesTable.conversationId} = ${id}
      AND (${messagesTable.createdAt}, ${messagesTable.id}) >= (${rows[0].createdAt}, ${messageId})
    `);
  } else {
    await db.delete(messagesTable).where(sql`${messagesTable.conversationId} = ${id} AND ${messagesTable.id} = ${messageId}`);
  }
  return NextResponse.json({ ok: true });
}
