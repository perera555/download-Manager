import "server-only";
import { spawn, type ChildProcess } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { baseArgs, cookieArgs, friendlyError, getYtDlp } from "./engine";
import type { JobState } from "./types";
import { saveVideo } from "./db";

interface Job extends Omit<JobState, "startedAt"> {
  dir: string;
  filePath?: string;
  child?: ChildProcess;
  listeners: Set<(s: JobState) => void>;
  createdAt: number;
  url: string;
  title: string;
  quality: string;
}

export interface JobLog {
  id: string;
  url: string;
  title: string;
  quality: string;
  status: JobState["status"];
  percent: number;
  size?: number;
  error?: string;
  createdAt: number;
}

const g = globalThis as unknown as { __dlmJobs?: Map<string, Job>; __dlmLog?: JobLog[]; __dlmStarted?: number };
const jobs = (g.__dlmJobs ??= new Map());
const log = (g.__dlmLog ??= []);
const startedAt = (g.__dlmStarted ??= Date.now());

export function adminSnapshot() {
  const live = new Map([...jobs.values()].map((j) => [j.id, j]));
  const entries: JobLog[] = log.map((l) => {
    const j = live.get(l.id);
    return j ? { ...l, status: j.status, percent: j.percent, size: j.size, error: j.error } : l;
  });
  const done = entries.filter((e) => e.status === "done");
  return {
    startedAt,
    total: entries.length,
    active: entries.filter((e) => e.status === "downloading" || e.status === "processing" || e.status === "queued").length,
    done: done.length,
    failed: entries.filter((e) => e.status === "error").length,
    bytes: done.reduce((a, e) => a + (e.size ?? 0), 0),
    jobs: entries.slice(0, 200),
  };
}

export function clearLog() {
  log.length = 0;
}

function record(j: Job) {
  const idx = log.findIndex((l) => l.id === j.id);
  const entry: JobLog = {
    id: j.id,
    url: j.url,
    title: j.title,
    quality: j.quality,
    status: j.status,
    percent: j.percent,
    size: j.size,
    error: j.error,
    createdAt: j.createdAt,
  };
  if (idx >= 0) log[idx] = entry;
  else {
    log.unshift(entry);
    if (log.length > 500) log.pop();
  }
}

const TTL = 30 * 60 * 1000;

function cleanup() {
  const now = Date.now();
  for (const [id, job] of jobs) {
    if (now - job.createdAt > TTL) {
      job.child?.kill();
      rmSync(job.dir, { recursive: true, force: true });
      jobs.delete(id);
    }
  }
}

export function publicState(j: Job): JobState {
  const { id, status, percent, speed, eta, filename, size, error, downloaded, total, part } = j;
  return { id, status, percent, speed, eta, filename, size, error, downloaded, total, part, startedAt: j.createdAt };
}

function emit(j: Job) {
  if (j.status === "done" || j.status === "error") record(j);
  const s = publicState(j);
  for (const l of j.listeners) l(s);
}

export function formatArgs(quality: string): string[] {
  if (quality === "mp3") return ["-f", "ba/b", "-x", "--audio-format", "mp3", "--audio-quality", "0"];
  if (quality === "m4a") return ["-f", "ba[ext=m4a]/ba/b", "-x"];
  if (quality === "original") return ["-f", "bv*+ba/b", "--merge-output-format", "mp4/mkv"];
  const m = /^h(\d{2,4})$/.exec(quality);
  if (!m) throw new Error("Unknown quality");
  const h = m[1];
  // Prefer an exact height; MP4 container for maximum device compatibility.
  return [
    "-f",
    `bv*[height=${h}]+ba/bv*[height<=${h}]+ba/b[height<=${h}]/b`,
    "--merge-output-format",
    "mp4",
  ];
}

export interface JobMeta {
  title?: string;
  qualityLabel?: string;
  uploader?: string;
  platform?: string;
  thumbnail?: string;
  duration?: number;
  clientId?: string;
}

export async function startJob(url: string, quality: string, browser?: string | null, meta: JobMeta = {}): Promise<Job> {
  cleanup();
  const title = meta.title ?? "";
  const id = randomUUID();
  const dir = mkdtempSync(join(tmpdir(), "dlm-"));
  const job: Job = {
    id,
    dir,
    status: "queued",
    percent: 0,
    listeners: new Set(),
    createdAt: Date.now(),
    url,
    title: title.slice(0, 200) || url,
    quality,
  };
  jobs.set(id, job);
  record(job);

  const bin = await getYtDlp();
  const args = [
    ...baseArgs().filter((a) => a !== "--no-progress"),
    ...cookieArgs(browser),
    ...formatArgs(quality),
    "--newline",
    "--restrict-filenames",
    "--trim-filenames",
    "120",
    "--progress-template",
    "download:DLM|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s|%(progress._downloaded_bytes_str)s|%(progress._total_bytes_str,progress._total_bytes_estimate_str)s",
    "-o",
    join(dir, "%(title)s [%(id)s].%(ext)s"),
    "--",
    url,
  ];

  const child = spawn(/*turbopackIgnore: true*/ bin, args, { windowsHide: true });
  job.child = child;
  job.status = "downloading";
  let stderr = "";

  const onLine = (line: string) => {
    if (line.startsWith("DLM|")) {
      const [, pct, speed, eta, done, total] = line.split("|");
      const p = parseFloat(pct);
      if (!Number.isNaN(p)) job.percent = p;
      const clean = (s?: string) => (s && !/NA|Unknown/i.test(s) ? s.trim() : undefined);
      job.speed = clean(speed);
      job.eta = clean(eta);
      job.downloaded = clean(done);
      job.total = clean(total);
      emit(job);
    } else if (line.includes("[download] Destination:")) {
      job.part = (job.part ?? 0) + 1;
      job.percent = 0;
      emit(job);
    } else if (/\[(Merger|ExtractAudio|VideoConvertor|FixupM3u8)\]/.test(line)) {
      job.status = "processing";
      emit(job);
    }
  };

  let buf = "";
  child.stdout.on("data", (d) => {
    buf += d;
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() ?? "";
    lines.forEach(onLine);
  });
  child.stderr.on("data", (d) => (stderr += d));
  child.on("close", (code) => {
    job.child = undefined;
    if (code !== 0) {
      job.status = "error";
      job.error = friendlyError(stderr);
      emit(job);
      return;
    }
    const files = readdirSync(dir).filter((f) => !/\.(part|ytdl|temp)$/.test(f));
    const file = files.map((f) => ({ f, s: statSync(join(dir, f)).size })).sort((a, b) => b.s - a.s)[0];
    if (!file) {
      job.status = "error";
      job.error = "No file produced";
    } else {
      job.status = "done";
      job.percent = 100;
      job.filePath = join(dir, file.f);
      job.filename = file.f;
      job.size = file.s;
      // Local engine: also keep a permanent copy in the user's save folder.
      let keptPath: string = job.filePath;
      if (process.env.SAVE_DIR) {
        try {
          mkdirSync(process.env.SAVE_DIR, { recursive: true });
          const dest = join(process.env.SAVE_DIR, file.f);
          copyFileSync(job.filePath, dest);
          keptPath = dest;
        } catch {}
      }
      // Save to the library (PostgreSQL or JSON fallback).
      if (meta.clientId) {
        saveVideo({
          clientId: meta.clientId,
          url,
          title: job.title,
          uploader: meta.uploader ?? null,
          platform: meta.platform ?? null,
          thumbnail: meta.thumbnail ?? null,
          duration: meta.duration ?? null,
          quality: meta.qualityLabel ?? quality,
          filename: file.f,
          sizeBytes: file.s,
          filePath: keptPath,
        }).catch((e) => console.error("[library] save failed:", e.message));
      }
    }
    emit(job);
  });
  child.on("error", (e) => {
    job.status = "error";
    job.error = e.message;
    emit(job);
  });
  return job;
}

export function getJob(id: string) {
  return jobs.get(id);
}

export function cancelJob(id: string) {
  const j = jobs.get(id);
  if (!j) return;
  if (j.status !== "done") {
    j.status = "error";
    j.error = "Cancelled";
    record(j);
  }
  j.child?.kill();
  rmSync(j.dir, { recursive: true, force: true });
  jobs.delete(id);
}
