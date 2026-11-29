"use client";

export interface Settings {
  engine: string; // "" = same origin
  browser: string; // "" = none
}

export const defaultSettings: Settings = { engine: "", browser: "" };

const KEY = "dlm.settings";
const HKEY = "dlm.history";

export function loadSettings(): Settings {
  if (typeof window === "undefined") return defaultSettings;
  try {
    return { ...defaultSettings, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return defaultSettings;
  }
}

export function saveSettings(s: Settings) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

export function apiUrl(s: Settings, path: string) {
  return `${s.engine.replace(/\/+$/, "")}${path}`;
}

export async function api<T>(s: Settings, path: string, body?: unknown): Promise<T> {
  const res = await fetch(apiUrl(s, path), {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({ error: `Engine returned HTTP ${res.status}` }));
  if (!res.ok || data.error) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data as T;
}

export interface HistoryItem {
  url: string;
  title: string;
  thumbnail?: string;
  platform: string;
  at: number;
}

export function loadHistory(): HistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(HKEY) ?? "[]");
  } catch {
    return [];
  }
}

export function pushHistory(item: HistoryItem): HistoryItem[] {
  const list = [item, ...loadHistory().filter((h) => h.url !== item.url)].slice(0, 12);
  localStorage.setItem(HKEY, JSON.stringify(list));
  return list;
}

export function clearHistory() {
  localStorage.removeItem(HKEY);
}

export function fmtBytes(n?: number) {
  if (!n) return "";
  const u = ["B", "KB", "MB", "GB"];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(i > 1 ? 1 : 0)} ${u[i]}`;
}

export function fmtDuration(sec?: number) {
  if (!sec) return "";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

export function fmtViews(n?: number) {
  if (!n) return "";
  return `${Intl.NumberFormat("en", { notation: "compact" }).format(n)} views`;
}

export function saveBlob(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export function safeName(s: string) {
  return s.replace(/[\\/:*?"<>|]+/g, "").slice(0, 80).trim() || "video";
}

/** Private per-device id: your saved-videos library is tied to it. */
export function getClientId(): string {
  const K = "dlm.cid";
  let id = localStorage.getItem(K);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(K, id);
  }
  return id;
}

export function extractUrl(text: string): string | null {
  const m = text.match(/https?:\/\/[^\s"'<>]+/);
  return m ? m[0] : null;
}
