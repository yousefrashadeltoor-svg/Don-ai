import fs from "node:fs/promises";
import path from "node:path";
import { resolveInSandbox, sandboxRoot } from "@/lib/terminal";
import { previewKind } from "@/lib/file-icons";

export const dynamic = "force-dynamic";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8", ".cjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".gif": "image/gif", ".webp": "image/webp", ".avif": "image/avif", ".ico": "image/x-icon",
  ".bmp": "image/bmp", ".tiff": "image/tiff", ".mp4": "video/mp4", ".webm": "video/webm",
  ".mov": "video/quicktime", ".m4v": "video/x-m4v", ".ogv": "video/ogg", ".mp3": "audio/mpeg",
  ".wav": "audio/wav", ".ogg": "audio/ogg", ".oga": "audio/ogg", ".flac": "audio/flac",
  ".m4a": "audio/mp4", ".aac": "audio/aac", ".opus": "audio/ogg", ".woff2": "font/woff2",
  ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf", ".eot": "application/vnd.ms-fontobject",
  ".txt": "text/plain; charset=utf-8", ".md": "text/markdown; charset=utf-8", ".csv": "text/csv; charset=utf-8",
  ".xml": "application/xml; charset=utf-8", ".pdf": "application/pdf", ".zip": "application/zip",
  ".wasm": "application/wasm", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json",
};

const RANGEABLE = new Set(["video", "audio", "pdf"]);

function contentTypeFor(file: string): string {
  return MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream";
}

/** Serve a workspace file: correct MIME, HTTP Range for video/audio, <base> injection for HTML. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path: segments } = await params;
  const rel = segments.map((s) => decodeURIComponent(s)).filter(Boolean).join("/");

  try {
    const root = sandboxRoot();
    let target = resolveInSandbox(rel || "index.html");
    let stat = await fs.stat(/*turbopackIgnore: true*/ target).catch(() => null);

    // Directory → index.html inside it, else a simple listing page
    if (stat?.isDirectory()) {
      const idx = path.join(target, "index.html");
      const idxStat = await fs.stat(/*turbopackIgnore: true*/ idx).catch(() => null);
      if (idxStat) {
        target = idx;
        stat = idxStat;
      } else {
        const entries = await fs.readdir(/*turbopackIgnore: true*/ target, { withFileTypes: true });
        const base = `/api/preview/${rel.replace(/\/+$/, "")}`;
        const items = entries
          .map((e) => `<li><a href="${base}/${encodeURIComponent(e.name)}${e.isDirectory() ? "/" : ""}">${e.isDirectory() ? "📁" : "📄"} ${e.name}</a></li>`)
          .join("");
        return new Response(
          `<!doctype html><html><head><meta charset="utf-8"><title>Workspace</title><style>body{font:15px system-ui;padding:24px;background:#fff;color:#111}h2{margin:0 0 12px}ul{list-style:none;padding:0}li{margin:6px 0}a{color:#0f172a;text-decoration:none}a:hover{text-decoration:underline}</style></head><body><h2>${rel || "workspace"}</h2><ul>${items}</ul></body></html>`,
          { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
        );
      }
    }

    if (!stat) return new Response("File not found in workspace", { status: 404 });

    const ext = path.extname(target).toLowerCase();
    const contentType = contentTypeFor(target);
    const kind = previewKind(path.basename(target));
    const baseHeaders: Record<string, string> = {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Accept-Ranges": RANGEABLE.has(kind) ? "bytes" : "none",
    };

    // HTML: inject <base> so relative css/js/images inside ANY subfolder resolve
    if (ext === ".html" || ext === ".htm") {
      const dir = path.dirname(target);
      const relDir = dir === root ? "" : path.relative(root, dir);
      const baseHref = `/api/preview/${relDir ? `${relDir.split(path.sep).map(encodeURIComponent).join("/")}/` : ""}`;
      let html = await fs.readFile(/*turbopackIgnore: true*/ target, "utf8");
      const inject = `<base href="${baseHref}">`;
      if (!/<base\s/i.test(html)) {
        html = /<head[^>]*>/i.test(html)
          ? html.replace(/<head([^>]*)>/i, `<head$1>\n${inject}`)
          : `${inject}\n${html}`;
      }
      const buf = Buffer.from(html, "utf8");
      return new Response(new Uint8Array(buf), {
        headers: { ...baseHeaders, "Content-Length": String(buf.length) },
      });
    }

    // Range requests for media so <video>/<audio> seeking works
    const rangeHeader = request.headers.get("range");
    if (rangeHeader && RANGEABLE.has(kind)) {
      const m = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
      if (m) {
        const size = Number(stat.size);
        let start = m[1] ? Number(m[1]) : 0;
        let end = m[2] ? Number(m[2]) : size - 1;
        if (!m[1] && m[2]) {
          start = Math.max(0, size - Number(m[2]));
          end = size - 1;
        }
        end = Math.min(end, size - 1);
        if (start > end) start = end;
        const fh = await fs.open(/*turbopackIgnore: true*/ target, "r");
        const chunk = Buffer.alloc(end - start + 1);
        await fh.read(chunk, 0, chunk.length, start);
        await fh.close();
        return new Response(new Uint8Array(chunk), {
          status: 206,
          headers: {
            ...baseHeaders,
            "Content-Range": `bytes ${start}-${end}/${size}`,
            "Content-Length": String(chunk.length),
          },
        });
      }
    }

    const data = await fs.readFile(/*turbopackIgnore: true*/ target);
    return new Response(new Uint8Array(data), {
      headers: { ...baseHeaders, "Content-Length": String(data.length) },
    });
  } catch (error) {
    return new Response(error instanceof Error ? error.message : "Preview error", { status: 400 });
  }
}
