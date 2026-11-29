import "server-only";
import { spawn } from "node:child_process";
import { existsSync, createWriteStream, chmodSync, statSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const isWin = process.platform === "win32";
const exeName = isWin ? "yt-dlp.exe" : "yt-dlp";

const releaseAsset: Record<string, string> = {
  win32: "yt-dlp.exe",
  darwin: "yt-dlp_macos",
  linux: process.arch === "arm64" ? "yt-dlp_linux_aarch64" : "yt-dlp_linux",
};

let ytDlpPromise: Promise<string> | null = null;

/** Resolve the yt-dlp binary: env → ./bin → temp dir (downloaded on first use). */
export function getYtDlp(): Promise<string> {
  if (!ytDlpPromise) {
    ytDlpPromise = resolveYtDlp().catch((err) => {
      ytDlpPromise = null;
      throw err;
    });
  }
  return ytDlpPromise;
}

async function resolveYtDlp(): Promise<string> {
  if (process.env.YTDLP_PATH && existsSync(process.env.YTDLP_PATH)) return process.env.YTDLP_PATH;
  const local = join(process.cwd(), "bin", exeName);
  if (existsSync(local)) return local;

  const dir = join(tmpdir(), "dlm-bin");
  const target = join(dir, exeName);
  if (existsSync(target) && statSync(target).size > 1_000_000) return target;

  const asset = releaseAsset[process.platform];
  if (!asset) throw new Error("yt-dlp is not available for this platform. Set YTDLP_PATH.");
  mkdirSync(dir, { recursive: true });
  const res = await fetch(`https://github.com/yt-dlp/yt-dlp/releases/latest/download/${asset}`);
  if (!res.ok || !res.body) throw new Error(`Could not download yt-dlp (HTTP ${res.status})`);
  await pipeline(Readable.fromWeb(res.body as never), createWriteStream(target));
  if (!isWin) chmodSync(target, 0o755);
  return target;
}

export function getFfmpeg(): string | null {
  if (process.env.FFMPEG_PATH && existsSync(process.env.FFMPEG_PATH)) return process.env.FFMPEG_PATH;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const p = require("ffmpeg-static") as string | null;
    if (p && existsSync(p)) return p;
  } catch {}
  return null;
}

export const BROWSERS = ["chrome", "edge", "firefox", "brave", "opera", "safari", "chromium", "vivaldi"] as const;
export type Browser = (typeof BROWSERS)[number];

/** Browser-cookie login is only allowed when the engine owner opts in (local use). */
export function cookieArgs(browser?: string | null): string[] {
  if (!browser || process.env.ALLOW_BROWSER_COOKIES !== "1") return [];
  if (!(BROWSERS as readonly string[]).includes(browser)) return [];
  return ["--cookies-from-browser", browser];
}

export function cookiesAllowed() {
  return process.env.ALLOW_BROWSER_COOKIES === "1";
}

/** Validate a user-supplied URL (http/https only). */
export function cleanUrl(raw: unknown): string {
  if (typeof raw !== "string") throw new Error("Missing URL");
  const u = new URL(raw.trim());
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("Only http(s) links are supported");
  return u.toString();
}

export function baseArgs(): string[] {
  const args = ["--no-playlist", "--no-warnings", "--no-progress", "--ignore-config"];
  const ff = getFfmpeg();
  if (ff) args.push("--ffmpeg-location", ff);
  return args;
}

export interface RunResult {
  stdout: string;
  stderr: string;
  code: number | null;
}

export async function runYtDlp(args: string[], opts: { timeoutMs?: number; cwd?: string } = {}): Promise<RunResult> {
  const bin = await getYtDlp();
  return new Promise((resolve, reject) => {
    const child = spawn(/*turbopackIgnore: true*/ bin, args, { cwd: opts.cwd, windowsHide: true });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill(), opts.timeoutMs ?? 90_000);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, code });
    });
  });
}

export function friendlyError(stderr: string): string {
  const line = stderr.split("\n").reverse().find((l) => l.includes("ERROR")) ?? stderr.trim().split("\n").pop() ?? "";
  const msg = line.replace(/^ERROR:\s*/, "").trim();
  if (/sign in|login|cookies|private|authentication/i.test(msg))
    return `${msg || "This video needs a login."} — Turn on "Use my browser login" in Settings (local engine only) for videos your own account can view.`;
  if (/DRM/i.test(msg)) return "This video is DRM-protected and can't be downloaded.";
  return msg || "Download engine failed";
}
