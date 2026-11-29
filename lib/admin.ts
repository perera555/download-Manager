import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

export const ADMIN_COOKIE = "dlm_admin";
const SESSION_MS = 12 * 60 * 60 * 1000;

const pin = () => process.env.ADMIN_PIN ?? "";
const secret = () => `${process.env.ADMIN_SECRET ?? "dlm"}:${pin()}`;

export const adminConfigured = () => /^\d{4,8}$/.test(pin());

function sign(value: string) {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/* Brute-force protection: 5 wrong PINs per IP → 10 minute lockout. */
const g = globalThis as unknown as { __dlmAttempts?: Map<string, { n: number; until: number }> };
const attempts = (g.__dlmAttempts ??= new Map());

export function clientIp(req: NextRequest) {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
}

export function checkPin(ip: string, input: string): { ok: boolean; error?: string } {
  if (!adminConfigured()) return { ok: false, error: "Admin PIN is not configured on the server (set ADMIN_PIN)." };
  const a = attempts.get(ip);
  if (a && a.until > Date.now()) {
    return { ok: false, error: `Too many attempts. Try again in ${Math.ceil((a.until - Date.now()) / 60000)} min.` };
  }
  if (safeEqual(input, pin())) {
    attempts.delete(ip);
    return { ok: true };
  }
  const n = (a && a.until <= Date.now() && a.until !== 0 ? 0 : a?.n ?? 0) + 1;
  attempts.set(ip, { n, until: n >= 5 ? Date.now() + 10 * 60 * 1000 : 0 });
  return { ok: false, error: n >= 5 ? "Too many attempts. Locked for 10 min." : `Wrong PIN (${5 - n} tries left)` };
}

export function makeToken() {
  const exp = String(Date.now() + SESSION_MS);
  return { token: `${exp}.${sign(exp)}`, maxAge: SESSION_MS / 1000 };
}

export function isAdmin(req: NextRequest) {
  if (!adminConfigured()) return false;
  const raw = req.cookies.get(ADMIN_COOKIE)?.value;
  if (!raw) return false;
  const [exp, sig] = raw.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return safeEqual(sig, sign(exp));
}
