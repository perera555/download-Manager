import { cookiesAllowed, getFfmpeg, runYtDlp } from "@/lib/engine";

export async function GET() {
  try {
    const r = await runYtDlp(["--version"], { timeoutMs: 60_000 });
    return Response.json({
      ok: r.code === 0,
      ytdlp: r.stdout.trim(),
      ffmpeg: Boolean(getFfmpeg()),
      cookies: cookiesAllowed(),
    });
  } catch (err) {
    return Response.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
