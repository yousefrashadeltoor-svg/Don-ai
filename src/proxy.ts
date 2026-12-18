import { NextResponse, type NextRequest } from "next/server";
import { constantTimeEqual, createDonSessionToken } from "@/lib/auth-token";

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/api/auth") return NextResponse.next();

  const password = process.env.DON_APP_PASSWORD;
  const production = process.env.NODE_ENV === "production";
  if (!password) {
    if (production) {
      return NextResponse.json(
        { error: "DON_APP_PASSWORD is required before exposing Don AI in production." },
        { status: 503 },
      );
    }
    return NextResponse.next();
  }

  const provided = request.cookies.get("don_session")?.value ?? "";
  const expected = await createDonSessionToken(password);
  if (!provided || !constantTimeEqual(provided, expected)) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  return NextResponse.next();
}

export const config = { matcher: ["/api/:path*"] };
