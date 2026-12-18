import { NextResponse } from "next/server";
import {
  execCommand,
  listDirectory,
  runtimeInfo,
  runCode,
} from "@/lib/terminal";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const path = url.searchParams.get("path") ?? undefined;
  try {
    const entries = await listDirectory(path);
    return NextResponse.json({ ok: true, entries, runtime: runtimeInfo() });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "listing failed" },
      { status: 400 },
    );
  }
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    command?: string;
    cwd?: string;
    language?: string;
    code?: string;
    path?: string;
    timeoutMs?: number;
  };

  try {
    if (body.code != null && body.language) {
      const result = await runCode(body.language, body.code);
      return NextResponse.json({ ok: result.exitCode === 0, result });
    }
    if (body.path) {
      const entries = await listDirectory(body.path);
      return NextResponse.json({ ok: true, entries });
    }
    const command = (body.command ?? "").trim();
    if (!command) {
      return NextResponse.json({ error: "command is required" }, { status: 400 });
    }
    const result = await execCommand(command, {
      cwd: body.cwd,
      timeoutMs: Math.min(body.timeoutMs ?? 45000, 180000),
    });
    return NextResponse.json({ ok: result.exitCode === 0, result });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "execution failed" },
      { status: 400 },
    );
  }
}
