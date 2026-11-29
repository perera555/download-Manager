import { NextRequest } from "next/server";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { baseArgs, cleanUrl, cookieArgs, friendlyError, runYtDlp } from "@/lib/engine";
import { parseVtt } from "@/lib/vtt";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const dir = mkdtempSync(join(tmpdir(), "dlm-sub-"));
  try {
    const body = await req.json();
    const url = cleanUrl(body.url);
    const lang = String(body.lang ?? "en").replace(/[^\w.-]/g, "") || "en";
    const auto = Boolean(body.auto);
    const res = await runYtDlp(
      [
        ...baseArgs(),
        ...cookieArgs(body.browser),
        "--skip-download",
        auto ? "--write-auto-subs" : "--write-subs",
        "--sub-langs",
        lang,
        "--sub-format",
        "vtt/best",
        "-o",
        join(dir, "sub"),
        "--",
        url,
      ],
      { timeoutMs: 55_000 },
    );
    const file = readdirSync(dir).find((f) => f.endsWith(".vtt"));
    if (!file) {
      return Response.json(
        { error: res.code !== 0 ? friendlyError(res.stderr) : "No transcript available in this language." },
        { status: 404 },
      );
    }
    const lines = parseVtt(readFileSync(join(dir, file), "utf8"));
    return Response.json({ lang, lines });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
