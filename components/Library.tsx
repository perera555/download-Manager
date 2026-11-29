"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Cube, Tilt, World } from "./Tilt";
import { KeepOfflineButton } from "./KeepOfflineButton";
import { apiUrl, defaultSettings, fmtBytes, fmtDuration, getClientId, loadSettings, type Settings } from "@/lib/client";

interface Item {
  id: string;
  url: string;
  title: string;
  uploader?: string | null;
  platform?: string | null;
  thumbnail?: string | null;
  duration?: number | null;
  quality: string;
  filename: string;
  sizeBytes: number;
  createdAt: string;
  available: boolean;
}

const PAGE = 48;

export function Library({ adminView = false }: { adminView?: boolean }) {
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [cid, setCid] = useState("");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [total, setTotal] = useState(0);
  const [db, setDb] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState<Item | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    setSettings(loadSettings());
    setCid(getClientId());
  }, []);

  const eng = adminView ? defaultSettings : settings;
  const fileUrl = (it: Item, dl = false) =>
    apiUrl(eng,`/api/library/${it.id}/file?cid=${encodeURIComponent(cid)}${dl ? "&dl=1" : ""}`);

  const load = useCallback(
    async (term: string, offset = 0) => {
      if (!cid) return;
      setLoading(true);
      setError("");
      try {
        const qs = new URLSearchParams({ q: term, offset: String(offset), limit: String(PAGE) });
        if (adminView) qs.set("all", "1");
        else qs.set("cid", cid);
        const r = await fetch(apiUrl(adminView ? defaultSettings : settings, `/api/library?${qs}`));
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        setDb(d.db);
        setTotal(d.total);
        setItems((prev) => (offset ? [...prev, ...d.items] : d.items));
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [cid, settings, adminView],
  );

  useEffect(() => {
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => void load(q), q ? 300 : 0);
    return () => clearTimeout(debounce.current);
  }, [q, load]);

  async function remove(it: Item) {
    if (!confirm(`Remove "${it.title}" from saved videos?`)) return;
    await fetch(apiUrl(eng, `/api/library/${it.id}?cid=${encodeURIComponent(cid)}`), { method: "DELETE" });
    setItems((l) => l.filter((x) => x.id !== it.id));
    setTotal((t) => t - 1);
  }

  const isAudio = (it: Item) => /\.(mp3|m4a|opus|ogg)$/i.test(it.filename);

  const body = (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="mr-auto">
          <h1 className="text-3xl font-black sm:text-4xl">
            {adminView ? "All saved videos" : <>Saved <span className="text-grad">videos</span></>}
          </h1>
          <p className="mt-1 text-sm text-white/50">
            {total} item{total === 1 ? "" : "s"} · stored in {db === "postgres" ? "PostgreSQL 🐘" : db ? "local database file" : "…"}
          </p>
        </div>
      </div>

      <Tilt className="glass mt-6 rounded-2xl p-2" max={3}>
        <div className="pop flex items-center gap-2 rounded-xl bg-black/40 px-4 ring-1 ring-white/10 focus-within:ring-violet-400">
          <span className="text-white/50">🔍</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search saved videos by title, channel, platform, quality…"
            className="h-12 min-w-0 flex-1 bg-transparent outline-none placeholder:text-white/30"
            aria-label="Search saved videos"
            autoFocus
          />
          {q && (
            <button onClick={() => setQ("")} className="text-white/40 hover:text-white" aria-label="Clear search">
              ✕
            </button>
          )}
        </div>
      </Tilt>

      {error && <p className="mt-6 rounded-xl bg-red-500/15 p-3 text-sm text-red-200">⚠ {error}</p>}

      <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((it) => (
          <Tilt key={it.id} className="glass overflow-hidden rounded-3xl" max={8}>
            <button className="group relative block w-full" onClick={() => (it.available ? setPlaying(it) : window.open(it.url, "_blank"))}>
              {it.thumbnail ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={it.thumbnail} alt="" className="aspect-video w-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                <div className="grid aspect-video place-items-center bg-white/5 text-4xl">{isAudio(it) ? "🎵" : "🎬"}</div>
              )}
              <span className="absolute inset-0 grid place-items-center bg-black/0 transition group-hover:bg-black/40">
                <span className="grid h-14 w-14 scale-75 place-items-center rounded-full bg-white/90 text-xl text-black opacity-0 transition group-hover:scale-100 group-hover:opacity-100">
                  ▶
                </span>
              </span>
              <span className="absolute left-2 top-2 rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-bold">{it.quality}</span>
              {it.duration ? (
                <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] tabular-nums">
                  {fmtDuration(it.duration)}
                </span>
              ) : null}
            </button>
            <div className="p-4">
              <div className="line-clamp-2 text-sm font-semibold">{it.title}</div>
              <div className="mt-1 text-xs text-white/50">
                {[it.uploader, it.platform, fmtBytes(it.sizeBytes), new Date(it.createdAt).toLocaleDateString()].filter(Boolean).join(" · ")}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {it.available ? (
                  <>
                    <button className="btn3d px-3 py-1.5 text-xs" onClick={() => setPlaying(it)}>
                      ▶ Play
                    </button>
                    <a className="btn-ghost px-3 py-1.5 text-xs" href={fileUrl(it, true)}>
                      ⬇ Save to device
                    </a>
                    <KeepOfflineButton
                      fileUrl={fileUrl(it, true)}
                      meta={{
                        title: it.title,
                        quality: it.quality,
                        platform: it.platform ?? undefined,
                        duration: it.duration ?? undefined,
                        sourceUrl: it.url,
                        thumbnail: it.thumbnail ?? undefined,
                      }}
                    />
                  </>
                ) : (
                  <a className="btn3d pink px-3 py-1.5 text-xs" href={`/?url=${encodeURIComponent(it.url)}`}>
                    ⟳ Re-download
                  </a>
                )}
                <a className="btn-ghost px-3 py-1.5 text-xs" href={it.url} target="_blank" rel="noreferrer">
                  Source ↗
                </a>
                <button className="btn-ghost ml-auto px-3 py-1.5 text-xs text-red-300" onClick={() => remove(it)}>
                  🗑
                </button>
              </div>
            </div>
          </Tilt>
        ))}
      </div>

      {!loading && !items.length && !error && (
        <div className="glass mt-6 rounded-3xl p-10 text-center text-white/60">
          {q ? (
            <>No saved videos match “{q}”.</>
          ) : (
            <>
              <div className="text-4xl">📚</div>
              <p className="mt-2">No saved videos yet. Every video you download is saved here automatically.</p>
              <a href="/" className="btn3d mt-4 inline-block px-5 py-2.5">
                Download a video
              </a>
            </>
          )}
        </div>
      )}
      {loading && <p className="mt-6 text-center text-sm text-white/50">Loading…</p>}
      {!loading && items.length < total && (
        <div className="mt-6 text-center">
          <button className="btn-ghost px-5 py-2" onClick={() => load(q, items.length)}>
            Load more
          </button>
        </div>
      )}

      {playing && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-3 backdrop-blur" onClick={() => setPlaying(null)}>
          <div className="w-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center gap-2">
              <span className="mr-auto truncate font-semibold">{playing.title}</span>
              <a className="btn-ghost px-3 py-1.5 text-sm" href={fileUrl(playing, true)}>
                ⬇ Save
              </a>
              <button className="btn-ghost h-8 w-8" onClick={() => setPlaying(null)} aria-label="Close player">
                ✕
              </button>
            </div>
            {isAudio(playing) ? (
              <div className="glass rounded-2xl p-6">
                <audio src={fileUrl(playing)} controls autoPlay className="w-full" />
              </div>
            ) : (
              <video
                src={fileUrl(playing)}
                controls
                autoPlay
                playsInline
                poster={playing.thumbnail ?? undefined}
                className="aspect-video w-full rounded-2xl bg-black shadow-[0_30px_80px_-20px_rgba(139,92,246,0.6)]"
              />
            )}
            {/\.mkv$/i.test(playing.filename) && (
              <p className="mt-2 text-xs text-white/50">MKV may not play in every browser — use “Save” and open it in VLC or your video player.</p>
            )}
          </div>
        </div>
      )}
    </>
  );

  if (adminView) return body;

  return (
    <>
      <World />
      <header className="sticky top-0 z-40 border-b border-white/5 bg-black/20 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Cube />
          <a href="/" className="mr-auto text-lg font-black">
            Download <span className="text-grad">Manager 3D</span>
          </a>
          <a href="/" className="btn3d px-4 py-2 text-sm">
            ⬇ <span className="hidden sm:inline">New download</span>
          </a>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">{body}</main>
    </>
  );
}
