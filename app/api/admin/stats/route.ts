import type { NextRequest } from "next/server";
import { isAdmin } from "@/lib/admin";
import { adminSnapshot, cancelJob, clearLog } from "@/lib/jobs";
import { dbKind } from "@/lib/db";
import { cookiesAllowed, getFfmpeg, getYtDlp, runYtDlp } from "@/lib/engine";

export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  let ytdlp = "";
  try {
    ytdlp = (await runYtDlp(["--version"], { timeoutMs: 20_000 })).stdout.trim();
  } catch {}
  return Response.json({
    ...adminSnapshot(),
    engine: {
      ytdlp,
      ffmpeg: Boolean(getFfmpeg()),
      cookies: cookiesAllowed(),
      db: dbKind(),
      platform: `${process.platform}/${process.arch}`,
      node: process.version,
      memoryMb: Math.round(process.memoryUsage().rss / 1048576),
    },
  });
}

export async function POST(req: NextRequest) {
  if (!isAdmin(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { action, id } = await req.json().catch(() => ({}));
  if (action === "cancel" && typeof id === "string") {
    cancelJob(id);
    return Response.json({ ok: true });
  }
  if (action === "clear") {
    clearLog();
    return Response.json({ ok: true });
  }
  if (action === "update") {
    await getYtDlp();
    const r = await runYtDlp(["-U"], { timeoutMs: 120_000 });
    return Response.json({ ok: r.code === 0, output: (r.stdout + r.stderr).trim().slice(-800) });
  }
  return Response.json({ error: "Unknown action" }, { status: 400 });
}
