import { NextResponse } from "next/server";
import { webSearch, fetchPage } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    query?: string;
    count?: number;
    url?: string;
  };

  if (body.url) {
    try {
      const page = await fetchPage(body.url, 12000);
      return NextResponse.json({ ok: true, page });
    } catch (error) {
      return NextResponse.json(
        { ok: false, error: error instanceof Error ? error.message : "fetch failed" },
        { status: 400 },
      );
    }
  }

  const query = (body.query ?? "").trim();
  if (!query) {
    return NextResponse.json({ error: "query is required" }, { status: 400 });
  }
  const results = await webSearch(query, Math.min(body.count ?? 8, 12));
  return NextResponse.json({ ok: true, query, results });
}
