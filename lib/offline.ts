"use client";

/**
 * Offline vault: stores downloaded videos ON THE DEVICE (Origin Private File System,
 * with an IndexedDB fallback) so they play with no internet connection.
 */

import type { TranscriptLine } from "./types";

export interface OfflineVideo {
  id: string;
  title: string;
  filename: string;
  mime: string;
  size: number;
  quality: string;
  platform?: string;
  duration?: number;
  sourceUrl: string;
  thumb?: string; // small data: URL so it shows offline
  savedAt: number;
  backend: "opfs" | "idb";
}

export interface OfflineTranscript {
  id: string;
  title: string;
  url: string;
  lang: string;
  uploader?: string;
  lines: TranscriptLine[];
  savedAt: number;
}

const VKEY = "dlm.offline.videos";
const TKEY = "dlm.offline.transcripts";
const DIR = "dlm-videos";

/* ---------- metadata (localStorage) ---------- */

function read<T>(key: string): T[] {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "[]");
  } catch {
    return [];
  }
}
function write<T>(key: string, list: T[]) {
  localStorage.setItem(key, JSON.stringify(list));
}

export const listOfflineVideos = () => read<OfflineVideo>(VKEY);
export const listOfflineTranscripts = () => read<OfflineTranscript>(TKEY);

/* ---------- IndexedDB fallback ---------- */

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("dlm-offline", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idbPut(id: string, blob: Blob) {
  const db = await idb();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction("files", "readwrite");
    tx.objectStore("files").put(blob, id);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}
async function idbGet(id: string): Promise<Blob | null> {
  const db = await idb();
  return new Promise((res, rej) => {
    const r = db.transaction("files").objectStore("files").get(id);
    r.onsuccess = () => res((r.result as Blob) ?? null);
    r.onerror = () => rej(r.error);
  });
}
async function idbDelete(id: string) {
  const db = await idb();
  db.transaction("files", "readwrite").objectStore("files").delete(id);
}

/* ---------- OPFS ---------- */

async function opfsDir(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(DIR, { create: true });
  } catch {
    return null;
  }
}

async function makeThumb(url?: string): Promise<string | undefined> {
  if (!url) return undefined;
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
    img.src = url;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = 320;
    c.height = Math.round((320 * img.naturalHeight) / img.naturalWidth) || 180;
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.7);
  } catch {
    return undefined; // CORS-blocked thumbnails are simply skipped
  }
}

export async function storageInfo() {
  const est = await navigator.storage?.estimate?.();
  const persisted = await navigator.storage?.persisted?.();
  return { used: est?.usage ?? 0, quota: est?.quota ?? 0, persisted: Boolean(persisted) };
}

export interface SaveMeta {
  title: string;
  quality: string;
  platform?: string;
  duration?: number;
  sourceUrl: string;
  thumbnail?: string;
}

/** Download `fileUrl` into on-device storage, streaming with progress. */
export async function saveOffline(fileUrl: string, meta: SaveMeta, onProgress?: (pct: number) => void): Promise<OfflineVideo> {
  // Ask the browser not to evict the vault under storage pressure.
  await navigator.storage?.persist?.().catch(() => false);

  const res = await fetch(fileUrl);
  if (!res.ok || !res.body) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error ?? `Could not fetch file (HTTP ${res.status})`);
  }
  const total = Number(res.headers.get("content-length")) || 0;
  const mime = res.headers.get("content-type") ?? "video/mp4";
  const cd = res.headers.get("content-disposition") ?? "";
  const filename = decodeURIComponent(/filename\*=UTF-8''([^;]+)/.exec(cd)?.[1] ?? `${meta.title}.mp4`);

  const est = await navigator.storage?.estimate?.();
  if (est?.quota && total && est.quota - (est.usage ?? 0) < total * 1.05) {
    throw new Error("Not enough free storage on this device for this video.");
  }

  const id = crypto.randomUUID();
  let loaded = 0;
  const progress = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, ctl) {
      loaded += chunk.byteLength;
      if (total) onProgress?.(Math.min(100, (loaded / total) * 100));
      ctl.enqueue(chunk);
    },
  });
  const stream = res.body.pipeThrough(progress);

  let backend: OfflineVideo["backend"] = "idb";
  const dir = await opfsDir();
  let wroteOpfs = false;
  if (dir) {
    try {
      const fh = await dir.getFileHandle(id, { create: true });
      // createWritable is missing on some older Safari versions → fallback below
      const writable = await (fh as FileSystemFileHandle & { createWritable?: () => Promise<FileSystemWritableFileStream> }).createWritable?.();
      if (writable) {
        await stream.pipeTo(writable);
        wroteOpfs = true;
        backend = "opfs";
      } else {
        await dir.removeEntry(id).catch(() => {});
      }
    } catch (e) {
      if (loaded > 0) throw e; // stream already consumed
    }
  }
  if (!wroteOpfs) {
    const blob = await new Response(stream).blob();
    await idbPut(id, new Blob([blob], { type: mime }));
    backend = "idb";
  }

  const item: OfflineVideo = {
    id,
    title: meta.title,
    filename,
    mime,
    size: loaded,
    quality: meta.quality,
    platform: meta.platform,
    duration: meta.duration,
    sourceUrl: meta.sourceUrl,
    thumb: await makeThumb(meta.thumbnail),
    savedAt: Date.now(),
    backend,
  };
  write(VKEY, [item, ...listOfflineVideos()]);
  onProgress?.(100);
  return item;
}

export async function getOfflineBlob(v: OfflineVideo): Promise<Blob | null> {
  if (v.backend === "opfs") {
    const dir = await opfsDir();
    if (!dir) return null;
    try {
      const file = await (await dir.getFileHandle(v.id)).getFile();
      return new Blob([file], { type: v.mime });
    } catch {
      return null;
    }
  }
  return idbGet(v.id);
}

export async function removeOfflineVideo(v: OfflineVideo) {
  if (v.backend === "opfs") {
    const dir = await opfsDir();
    await dir?.removeEntry(v.id).catch(() => {});
  } else await idbDelete(v.id);
  write(VKEY, listOfflineVideos().filter((x) => x.id !== v.id));
}

export function saveTranscriptOffline(t: Omit<OfflineTranscript, "id" | "savedAt">) {
  const list = listOfflineTranscripts().filter((x) => !(x.url === t.url && x.lang === t.lang));
  write(TKEY, [{ ...t, id: crypto.randomUUID(), savedAt: Date.now() }, ...list].slice(0, 200));
}

export function removeOfflineTranscript(id: string) {
  write(TKEY, listOfflineTranscripts().filter((x) => x.id !== id));
}
