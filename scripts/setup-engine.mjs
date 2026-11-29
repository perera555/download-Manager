// Downloads the yt-dlp standalone binary for the current OS into ./bin
// Runs automatically after `npm install` (failures are non-fatal).
import { createWriteStream, existsSync, mkdirSync, chmodSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const binDir = join(root, "bin");

const assets = {
  win32: "yt-dlp.exe",
  darwin: "yt-dlp_macos",
  linux: process.arch === "arm64" ? "yt-dlp_linux_aarch64" : "yt-dlp_linux",
};

const asset = assets[process.platform];
const target = join(binDir, process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp");

async function main() {
  if (!asset) {
    console.log(`[engine] Unsupported platform ${process.platform}; install yt-dlp manually and set YTDLP_PATH.`);
    return;
  }
  const force = process.argv.includes("--force");
  if (!force && existsSync(target) && statSync(target).size > 1_000_000) {
    console.log(`[engine] yt-dlp already present at ${target} (use --force to update)`);
    return;
  }
  mkdirSync(binDir, { recursive: true });
  const url = `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${asset}`;
  console.log(`[engine] Downloading ${url}`);
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(target));
  if (process.platform !== "win32") chmodSync(target, 0o755);
  console.log(`[engine] yt-dlp saved to ${target}`);
}

main().catch((err) => {
  console.warn(`[engine] Could not download yt-dlp: ${err.message}. It will be fetched on first use.`);
});
