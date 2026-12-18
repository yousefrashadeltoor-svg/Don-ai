import { db } from "@/db";
import { sql } from "drizzle-orm";
import { ensureSchema } from "@/lib/store";
import { runtimeInfo } from "@/lib/terminal";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureSchema();
    await db.execute(sql`select 1`);
    return Response.json({
      ok: true,
      service: "don-ai",
      runtime: runtimeInfo(),
      time: new Date().toISOString(),
    });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
