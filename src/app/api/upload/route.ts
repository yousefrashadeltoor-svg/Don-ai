import { NextResponse } from "next/server";
import path from "node:path";
import { writeBinarySandboxFile } from "@/lib/terminal";
import { uid } from "@/lib/store";

export const dynamic = "force-dynamic";

const TEXT_EXTS = new Set([
  ".txt", ".md", ".json", ".csv", ".js", ".ts", ".jsx", ".tsx",
  ".html", ".css", ".scss", ".py", ".sh", ".yaml", ".yml", ".xml",
  ".sql", ".svg", ".toml", ".ini", ".env", ".log", ".c", ".cpp", ".go", ".rs", ".java",
]);

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "file is required" }, { status: 400 });
    }
    if (file.size > 15 * 1024 * 1024) {
      return NextResponse.json({ error: "File exceeds 15 MB limit" }, { status: 400 });
    }

    const safeName = path.basename(file.name).replace(/[^\w.\-\u0600-\u06FF]+/g, "_");
    const ext = path.extname(safeName).toLowerCase();
    const workspacePath = `uploads/${Date.now()}_${safeName}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    await writeBinarySandboxFile(workspacePath, buffer);

    const isImage = file.type.startsWith("image/") || [".png", ".jpg", ".jpeg", ".gif", ".webp"].includes(ext);
    const isText = file.type.startsWith("text/") || TEXT_EXTS.has(ext) || file.type === "application/json";

    const item = {
      id: uid("att"),
      name: file.name,
      mimeType: file.type || (isImage ? "image/png" : "application/octet-stream"),
      size: file.size,
      kind: (isImage ? "image" : isText ? "text" : "binary") as "image" | "text" | "binary",
      url: `/api/preview/${workspacePath}`,
      workspacePath,
      dataUrl: isImage && buffer.length <= 4 * 1024 * 1024
        ? `data:${file.type || "image/png"};base64,${buffer.toString("base64")}`
        : undefined,
      excerpt: isText ? buffer.toString("utf8").slice(0, 12000) : undefined,
    };

    return NextResponse.json({ ok: true, attachment: item });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Upload failed" },
      { status: 500 },
    );
  }
}
