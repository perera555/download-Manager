"use client";

import { useEffect, useMemo, useState } from "react";
import { Cube, Tilt, World } from "./Tilt";
import { fmtBytes, fmtDuration, safeName, saveBlob } from "@/lib/client";
import {
  getOfflineBlob,
  listOfflineTranscripts,
  listOfflineVideos,
  removeOfflineTranscript,
  removeOfflineVideo,
  storageInfo,
  type OfflineTranscript,
  type OfflineVideo,
} from "@/lib/offline";
import { buildTranscriptPdf } from "@/lib/pdf";
import { fmtTime } from "@/lib/vtt";

export function Offline() {
  const [videos, setVideos] = useState<OfflineVideo[]>([]);
  const [transcripts, setTranscripts] = useState<OfflineTranscript[]>([]);
  const [q, setQ] = useState("");
  const [online, setOnline] = useState(true);
  const [store, setStore] = useState({ used: 0, quota: 0, persisted: false });
  const [playing, setPlaying] = useState<{ v: OfflineVideo; url: string } | null>(null);
  const [reading, setReading] = useState<OfflineTranscript | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  const refresh = () => {
    setVideos(listOfflineVideos());
    setTranscripts(listOfflineTranscripts());
    void storageInfo().then(setStore);
  };

  useEffect(() => {
    refresh();
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  const term = q.toLowerCase();
  const fv = useMemo(() => videos.filter((v) => !term || `${v.title} ${v.platform} ${v.quality}`.toLowerCase().includes(term)), [videos, term]);
  const ft = useMemo(
    () => transcripts.filter((t) => !term || t.title.toLowerCase().includes(term) || t.lines.some((l) => l.text.toLowerCase().includes(term))),
    [transcripts, term],
  );

  async function play(v: OfflineVideo) {
    const blob = await getOfflineBlob(v);
    if (!blob) return alert("This file is missing from device storage. It may have been cleared by the browser.");
    setPlaying({ v, url: URL.createObjectURL(blob) });
  }

  async function exportFile(v: OfflineVideo) {
    const blob = await getOfflineBlob(v);
    if (blob) saveBlob(blob, v.filename);
  }

  function closePlayer() {
    if (playing) URL.revokeObjectURL(playing.url);
    setPlaying(null);
  }

  async function openPdf(t: OfflineTranscript) {
    const blob = await buildTranscriptPdf(t.lines, { title: t.title, url: t.url, uploader: t.uploader, lang: t.lang });
    setPdfUrl(URL.createObjectURL(blob));
  }

  const pctUsed = store.quota ? (store.used / store.quota) * 100 : 0;

  return (
    <>
      <World />
      <header className="sticky top-0 z-40 border-b border-white/5 bg-black/20 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Cube />
          <a href="/" className="mr-auto text-lg font-black">
            Download <span className="text-grad">Manager 3D</span>
          </a>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${online ? "bg-emerald-500/20 text-emerald-200" : "bg-amber-500/20 text-amber-200"}`}>
            {online ? "● Online" : "● Offline"}
          </span>
          <a href="/library" className="btn-ghost px-3 py-2 text-sm">
            📚 <span className="hidden sm:inline">Saved</span>
          </a>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
        <h1 className="text-3xl font-black sm:text-4xl">
          📥 Offline <span className="text-grad">vault</span>
        </h1>
        <p className="mt-1 text-sm text-white/50">Stored on this device — plays with no internet, even in airplane mode.</p>

        <div className="glass mt-5 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>
              Storage: <b>{fmtBytes(store.used) || "0 B"}</b> used of {fmtBytes(store.quota) || "?"} available
            </span>
            <span className={store.persisted ? "text-emerald-300" : "text-white/50"}>
              {store.persisted ? "🔒 Protected from automatic cleanup" : "Browser may clear storage if the device runs low"}
            </span>
          </div>
          <div className="bar mt-2">
            <span style={{ width: `${Math.max(1, pctUsed)}%` }} />
          </div>
        </div>

        <Tilt className="glass mt-5 rounded-2xl p-2" max={3}>
          <div className="pop flex items-center gap-2 rounded-xl bg-black/40 px-4 ring-1 ring-white/10 focus-within:ring-violet-400">
            <span className="text-white/50">🔍</span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search offline videos and transcripts…"
              className="h-12 min-w-0 flex-1 bg-transparent outline-none placeholder:text-white/30"
              aria-label="Search offline content"
            />
          </div>
        </Tilt>

        <h2 className="mt-8 text-lg font-bold">Videos ({fv.length})</h2>
        <div className="mt-3 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {fv.map((v) => (
            <Tilt key={v.id} className="glass overflow-hidden rounded-3xl" max={8}>
              <button className="group relative block w-full" onClick={() => play(v)}>
                {v.thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={v.thumb} alt="" className="aspect-video w-full object-cover" />
                ) : (
                  <div className="grid aspect-video place-items-center bg-gradient-to-br from-violet-900/60 to-pink-900/40 text-5xl">
                    {v.mime.startsWith("audio") ? "🎵" : "🎬"}
                  </div>
                )}
                <span className="absolute inset-0 grid place-items-center transition group-hover:bg-black/40">
                  <span className="grid h-14 w-14 place-items-center rounded-full bg-white/90 text-xl text-black opacity-80 transition group-hover:scale-110">▶</span>
                </span>
                <span className="absolute left-2 top-2 rounded-md bg-emerald-600/90 px-2 py-0.5 text-[11px] font-bold">OFFLINE · {v.quality}</span>
                {v.duration ? (
                  <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px]">{fmtDuration(v.duration)}</span>
                ) : null}
              </button>
              <div className="p-4">
                <div className="line-clamp-2 text-sm font-semibold">{v.title}</div>
                <div className="mt-1 text-xs text-white/50">
                  {[v.platform, fmtBytes(v.size), new Date(v.savedAt).toLocaleDateString()].filter(Boolean).join(" · ")}
                </div>
                <div className="mt-3 flex gap-2">
                  <button className="btn3d px-3 py-1.5 text-xs" onClick={() => play(v)}>
                    ▶ Play
                  </button>
                  <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => exportFile(v)}>
                    ⬇ Export file
                  </button>
                  <button
                    className="btn-ghost ml-auto px-3 py-1.5 text-xs text-red-300"
                    onClick={async () => {
                      if (!confirm(`Delete "${v.title}" from this device?`)) return;
                      await removeOfflineVideo(v);
                      refresh();
                    }}
                  >
                    🗑
                  </button>
                </div>
              </div>
            </Tilt>
          ))}
        </div>
        {!fv.length && (
          <div className="glass mt-3 rounded-3xl p-8 text-center text-sm text-white/60">
            {q ? "No offline videos match." : (
              <>No offline videos yet. After a download finishes, tap <b>📥 Keep offline</b> — or use it on any video in 📚 Saved videos.</>
            )}
          </div>
        )}

        <h2 className="mt-10 text-lg font-bold">Transcripts ({ft.length})</h2>
        <div className="mt-3 space-y-3">
          {ft.map((t) => (
            <div key={t.id} className="glass flex flex-wrap items-center gap-3 rounded-2xl p-4">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">📝 {t.title}</div>
                <div className="text-xs text-white/50">
                  {t.lang} · {t.lines.length} lines · {new Date(t.savedAt).toLocaleDateString()}
                </div>
              </div>
              <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setReading(t)}>
                Read
              </button>
              <button className="btn3d pink px-3 py-1.5 text-xs" onClick={() => openPdf(t)}>
                👁 PDF
              </button>
              <button
                className="btn-ghost px-3 py-1.5 text-xs"
                onClick={async () =>
                  saveBlob(await buildTranscriptPdf(t.lines, { title: t.title, url: t.url, uploader: t.uploader, lang: t.lang }), `${safeName(t.title)} - transcript.pdf`)
                }
              >
                ⬇ PDF
              </button>
              <button
                className="btn-ghost px-3 py-1.5 text-xs text-red-300"
                onClick={() => {
                  removeOfflineTranscript(t.id);
                  refresh();
                }}
              >
                🗑
              </button>
            </div>
          ))}
          {!ft.length && (
            <div className="glass rounded-3xl p-6 text-center text-sm text-white/60">
              {q ? "No transcripts match." : <>Open a video&apos;s transcript and tap <b>📥 Save offline</b>.</>}
            </div>
          )}
        </div>
      </main>

      {playing && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-3" onClick={closePlayer}>
          <div className="w-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center gap-2">
              <span className="mr-auto truncate font-semibold">{playing.v.title}</span>
              <button className="btn-ghost h-8 w-8" onClick={closePlayer} aria-label="Close">
                ✕
              </button>
            </div>
            {playing.v.mime.startsWith("audio") ? (
              <div className="glass rounded-2xl p-6">
                <audio src={playing.url} controls autoPlay className="w-full" />
              </div>
            ) : (
              <video src={playing.url} controls autoPlay playsInline className="aspect-video w-full rounded-2xl bg-black" />
            )}
          </div>
        </div>
      )}

      {reading && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-3" onClick={() => setReading(null)}>
          <div className="glass flex max-h-[90vh] w-full max-w-2xl flex-col rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 border-b border-white/10 p-4">
              <span className="mr-auto truncate font-semibold">📝 {reading.title}</span>
              <button className="btn-ghost h-8 w-8" onClick={() => setReading(null)} aria-label="Close">
                ✕
              </button>
            </div>
            <div className="scroll-thin space-y-1 overflow-y-auto p-4">
              {reading.lines.map((l, i) => (
                <div key={i} className="flex gap-3 text-sm">
                  <span className="w-14 shrink-0 font-mono text-xs leading-5 text-violet-300">{fmtTime(l.start)}</span>
                  <span className="text-white/85">{l.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {pdfUrl && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/85 p-3 sm:p-8" onClick={() => setPdfUrl(null)}>
          <div className="glass mx-auto flex h-full w-full max-w-4xl flex-col overflow-hidden rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 border-b border-white/10 p-3">
              <span className="mr-auto font-semibold">📄 Transcript PDF</span>
              <a href={pdfUrl} target="_blank" rel="noreferrer" className="btn-ghost px-3 py-1.5 text-sm">
                Open
              </a>
              <button className="btn-ghost h-8 w-8" onClick={() => setPdfUrl(null)} aria-label="Close">
                ✕
              </button>
            </div>
            <iframe src={pdfUrl} title="Transcript PDF" className="w-full flex-1 bg-white" />
          </div>
        </div>
      )}
    </>
  );
}
