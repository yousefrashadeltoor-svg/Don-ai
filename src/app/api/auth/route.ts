import { NextResponse } from "next/server";
import { constantTimeEqual, createDonSessionToken } from "@/lib/auth-token";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const password = process.env.DON_APP_PASSWORD;
  const required = Boolean(password) || process.env.NODE_ENV === "production";
  if (!required) return NextResponse.json({ required: false, authenticated: true, configured: true });
  if (!password) return NextResponse.json({ required: true, authenticated: false, configured: false });
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.match(/(?:^|;\s*)don_session=([^;]+)/);
  const expected = await createDonSessionToken(password);
  return NextResponse.json({ required: true, authenticated: Boolean(match && constantTimeEqual(match[1], expected)), configured: true });
}

export async function POST(request: Request) {
  const password = process.env.DON_APP_PASSWORD;
  if (!password) return NextResponse.json({ error: "Set DON_APP_PASSWORD in the deployment environment first." }, { status: 503 });
  const body = await request.json().catch(() => ({})) as { password?: unknown };
  const submitted = typeof body.password === "string" ? body.password : "";
  if (!submitted || !constantTimeEqual(submitted, password)) {
    return NextResponse.json({ error: "كلمة المرور غير صحيحة." }, { status: 401 });
  }
  const token = await createDonSessionToken(password);
  const response = NextResponse.json({ ok: true });
  response.cookies.set("don_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set("don_session", "", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 0 });
  return response;
}
