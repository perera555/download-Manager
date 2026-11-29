import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, adminConfigured, checkPin, clientIp, isAdmin, makeToken } from "@/lib/admin";

export async function GET(req: NextRequest) {
  return Response.json({ admin: isAdmin(req), configured: adminConfigured() });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const result = checkPin(clientIp(req), String(body.pin ?? ""));
  if (!result.ok) return Response.json({ error: result.error }, { status: 401 });
  const { token, maxAge } = makeToken();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: req.nextUrl.protocol === "https:",
    path: "/",
    maxAge,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(ADMIN_COOKIE);
  return res;
}
