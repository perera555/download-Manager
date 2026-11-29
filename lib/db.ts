import "server-only";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";

export interface SavedVideo {
  id: string;
  clientId: string;
  url: string;
  title: string;
  uploader?: string | null;
  platform?: string | null;
  thumbnail?: string | null;
  duration?: number | null;
  quality: string;
  filename: string;
  sizeBytes: number;
  filePath?: string | null;
  createdAt: string;
}

export type NewVideo = Omit<SavedVideo, "id" | "createdAt">;

/* ---------------- PostgreSQL ---------------- */

const g = globalThis as unknown as { __dlmPool?: Pool; __dlmPoolReady?: Promise<void> };

async function pool(): Promise<Pool | null> {
  if (!process.env.DATABASE_URL) return null;
  if (!g.__dlmPool) {
    const { Pool } = await import("pg");
    const url = process.env.DATABASE_URL;
    g.__dlmPool = new Pool({
      connectionString: url,
      max: 5,
      ssl: /localhost|127\.0\.0\.1/.test(url) || /sslmode=disable/.test(url) ? undefined : { rejectUnauthorized: false },
    });
    g.__dlmPoolReady = g.__dlmPool
      .query(
        `CREATE TABLE IF NOT EXISTS saved_videos (
          id UUID PRIMARY KEY,
          client_id TEXT NOT NULL,
          url TEXT NOT NULL,
          title TEXT NOT NULL,
          uploader TEXT,
          platform TEXT,
          thumbnail TEXT,
          duration INTEGER,
          quality TEXT NOT NULL,
          filename TEXT NOT NULL,
          size_bytes BIGINT NOT NULL DEFAULT 0,
          file_path TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS saved_videos_client_idx ON saved_videos (client_id, created_at DESC);`,
      )
      .then(() => undefined);
  }
  await g.__dlmPoolReady;
  return g.__dlmPool;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const fromRow = (r: any): SavedVideo => ({
  id: r.id,
  clientId: r.client_id,
  url: r.url,
  title: r.title,
  uploader: r.uploader,
  platform: r.platform,
  thumbnail: r.thumbnail,
  duration: r.duration,
  quality: r.quality,
  filename: r.filename,
  sizeBytes: Number(r.size_bytes),
  filePath: r.file_path,
  createdAt: new Date(r.created_at).toISOString(),
});

/* ---------------- JSON file fallback ---------------- */

function jsonPath() {
  const dir = process.env.SAVE_DIR || (process.env.VERCEL ? join(tmpdir(), "dlm-data") : join(process.cwd(), ".data"));
  mkdirSync(dir, { recursive: true });
  return join(dir, "library.json");
}
function readJson(): SavedVideo[] {
  const p = jsonPath();
  if (!existsSync(p)) return [];
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch {
    return [];
  }
}
function writeJson(list: SavedVideo[]) {
  writeFileSync(jsonPath(), JSON.stringify(list, null, 1));
}

/* ---------------- Public API ---------------- */

export function dbKind() {
  return process.env.DATABASE_URL ? "postgres" : "file";
}

export async function saveVideo(v: NewVideo): Promise<SavedVideo> {
  const id = randomUUID();
  const p = await pool();
  if (p) {
    const r = await p.query(
      `INSERT INTO saved_videos (id, client_id, url, title, uploader, platform, thumbnail, duration, quality, filename, size_bytes, file_path)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [id, v.clientId, v.url, v.title, v.uploader, v.platform, v.thumbnail, v.duration ? Math.round(v.duration) : null, v.quality, v.filename, v.sizeBytes, v.filePath],
    );
    return fromRow(r.rows[0]);
  }
  const item: SavedVideo = { ...v, id, createdAt: new Date().toISOString() };
  writeJson([item, ...readJson()].slice(0, 5000));
  return item;
}

/** clientId = null → all clients (admin). */
export async function listVideos(clientId: string | null, q = "", limit = 60, offset = 0) {
  const p = await pool();
  const term = q.trim();
  if (p) {
    const params: unknown[] = [];
    const where: string[] = [];
    if (clientId) {
      params.push(clientId);
      where.push(`client_id = $${params.length}`);
    }
    if (term) {
      params.push(`%${term}%`);
      const i = params.length;
      where.push(`(title ILIKE $${i} OR uploader ILIKE $${i} OR platform ILIKE $${i} OR url ILIKE $${i} OR quality ILIKE $${i})`);
    }
    const w = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const total = await p.query(`SELECT count(*)::int AS n FROM saved_videos ${w}`, params);
    params.push(limit, offset);
    const rows = await p.query(
      `SELECT * FROM saved_videos ${w} ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    return { total: total.rows[0].n as number, items: rows.rows.map(fromRow) };
  }
  const t = term.toLowerCase();
  const all = readJson().filter(
    (v) =>
      (!clientId || v.clientId === clientId) &&
      (!t || [v.title, v.uploader, v.platform, v.url, v.quality].some((x) => x?.toLowerCase().includes(t))),
  );
  return { total: all.length, items: all.slice(offset, offset + limit) };
}

export async function getVideo(id: string): Promise<SavedVideo | null> {
  const p = await pool();
  if (p) {
    const r = await p.query(`SELECT * FROM saved_videos WHERE id = $1`, [id]);
    return r.rows[0] ? fromRow(r.rows[0]) : null;
  }
  return readJson().find((v) => v.id === id) ?? null;
}

export async function deleteVideo(id: string, clientId: string | null): Promise<boolean> {
  const p = await pool();
  if (p) {
    const r = clientId
      ? await p.query(`DELETE FROM saved_videos WHERE id = $1 AND client_id = $2`, [id, clientId])
      : await p.query(`DELETE FROM saved_videos WHERE id = $1`, [id]);
    return (r.rowCount ?? 0) > 0;
  }
  const list = readJson();
  const next = list.filter((v) => !(v.id === id && (!clientId || v.clientId === clientId)));
  writeJson(next);
  return next.length !== list.length;
}

export function isValidClientId(id: unknown): id is string {
  return typeof id === "string" && /^[a-zA-Z0-9-]{16,64}$/.test(id);
}
