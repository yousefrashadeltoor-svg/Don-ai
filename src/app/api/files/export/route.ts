import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { bundleSingleHtml, resolveInSandbox, uploadToCloud, zipWorkspace } from "@/lib/terminal";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

/** GET ?format=zip|html&path=...  → download project as zip / standalone html, or publish to cloud */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const format = url.searchParams.get("format") ?? "zip";
  const target = url.searchParams.get("path") ?? "";

  try {
    if (format === "html") {
      const entry = target || "index.html";
      const bundled = await bundleSingleHtml(entry);
      const name = `${path.basename(entry, path.extname(entry))}-standalone.html`;
      return new Response(bundled.html, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Disposition": `attachment; filename="${name}"`,
          "Content-Length": String(bundled.size),
        },
      });
    }

    if (format === "cloud") {
      if (!target) return NextResponse.json({ ok: false, error: "path is required" }, { status: 400 });
      const res = await uploadToCloud(target);
      return NextResponse.json({ ok: true, ...res });
    }

    // zip
    const zipped = await zipWorkspace(target);
    const file = resolveInSandbox(zipped.path);
    const data = await fs.readFile(file);
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${zipped.fileName}"`,
        "Content-Length": String(data.length),
      },
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Export failed" },
      { status: 400 },
    );
  }
}
