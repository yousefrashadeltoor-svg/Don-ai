import { NextResponse } from "next/server";
import {
  createSandboxDir,
  deleteSandboxEntry,
  editSandboxFile,
  listTree,
  readSandboxFile,
  renameSandboxEntry,
  runtimeInfo,
  workspaceStats,
  writeSandboxFile,
} from "@/lib/terminal";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const filePath = url.searchParams.get("path");
  const wantStats = url.searchParams.get("stats") === "1";

  try {
    if (wantStats) {
      const stats = workspaceStats();
      return NextResponse.json({ ok: true, stats, runtime: runtimeInfo() });
    }
    if (filePath) {
      const content = await readSandboxFile(filePath);
      return NextResponse.json({ ok: true, path: filePath, content });
    }
    const tree = await listTree("", 5);
    return NextResponse.json({ ok: true, tree, stats: workspaceStats() });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Failed to read workspace" },
      { status: 400 },
    );
  }
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    action?: "write" | "edit" | "mkdir" | "rename" | "delete";
    path?: string;
    content?: string;
    oldText?: string;
    newText?: string;
    startLine?: number;
    endLine?: number;
    to?: string;
  };

  try {
    switch (body.action ?? "write") {
      case "mkdir": {
        const path = await createSandboxDir(body.path ?? "");
        return NextResponse.json({ ok: true, path });
      }
      case "rename": {
        const path = await renameSandboxEntry(body.path ?? "", body.to ?? "");
        return NextResponse.json({ ok: true, path });
      }
      case "delete": {
        const path = await deleteSandboxEntry(body.path ?? "");
        return NextResponse.json({ ok: true, path });
      }
      case "edit": {
        const result = await editSandboxFile(body.path ?? "", {
          oldText: body.oldText,
          newText: body.newText ?? "",
          startLine: body.startLine,
          endLine: body.endLine,
        });
        return NextResponse.json({ ok: true, result });
      }
      case "write":
      default: {
        const result = await writeSandboxFile(body.path ?? "", body.content ?? "");
        return NextResponse.json({ ok: true, result });
      }
    }
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Workspace operation failed" },
      { status: 400 },
    );
  }
}
