"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { JobState, VideoInfo } from "@/lib/types";
import {
  api,
  apiUrl,
  clearHistory,
  defaultSettings,
  extractUrl,
  fmtBytes,
  fmtDuration,
  fmtViews,
  getClientId,
  loadHistory,
  loadSettings,
  pushHistory,
  saveSettings,
  type HistoryItem,
  type Settings,
} from "@/lib/client";
import { Cube, Tilt, World } from "./Tilt";
import { Player, type PlayerHandle } from "./Player";
import { QualityModal } from "./QualityModal";
import { Transcript } from "./Transcript";
import { InstallButton } from "./InstallButton";
import { SettingsModal } from "./SettingsModal";
import { DownloadCard, type UiJob } from "./DownloadCard";

const PLATFORMS = [
  ["YouTube", "#ff0033"],
  ["Facebook", "#1877f2"],
  ["Instagram", "#e1306c"],
  ["TikTok", "#25f4ee"],
  ["X / Twitter", "#e7e9ea"],
  ["Vimeo", "#1ab7ea"],
  ["Reddit", "#ff4500"],
  ["Dailymotion", "#00aaff"],
  ["Twitch", "#9146ff"],
  ["SoundCloud", "#ff5500"],
  ["Pinterest", "#e60023"],
  ["+1000 sites", "#a78bfa"],
] as const;

export function App() {
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [url, setUrl] = useState("");
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [picker, setPicker] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [jobs, setJobs] = useState<UiJob[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [tab, setTab] = useState<"details" | "transcript">("details");
  const player = useRef<PlayerHandle>(null);
  const [online, setOnline] = useState(true);

  useEffect(() => {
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

  useEffect(() => {
    const s = loadSettings();
    setSettings(s);
    setHistory(loadHistory());
    // Android share-target / deep link: /?url=... or /?text=...
    const p = new URLSearchParams(window.location.search);
    const shared = p.get("url") || extractUrl(p.get("text") ?? "") || extractUrl(p.get("title") ?? "");
    if (shared) {
      setUrl(shared);
      void fetchInfo(shared, s);
      window.history.replaceState(null, "", "/");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function fetchInfo(target: string, s = settings) {
    setLoading(true);
    setError("");
    setInfo(null);
    setTab("details");
    try {
      const data = await api<VideoInfo>(s, "/api/info", { url: target, browser: s.browser || undefined });
      setInfo(data);
      setHistory(pushHistory({ url: data.url, title: data.title, thumbnail: data.thumbnail, platform: data.platform, at: Date.now() }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const target = extractUrl(url) ?? url.trim();
    if (target) void fetchInfo(target);
  }

  async function paste() {
    try {
      const text = await navigator.clipboard.readText();
      const link = extractUrl(text) ?? text.trim();
      setUrl(link);
      if (extractUrl(link)) void fetchInfo(link);
    } catch {
      setError("Clipboard access was blocked — long-press the box and choose Paste.");
    }
  }

  async function startDownload(quality: string, label: string) {
    if (!info) return;
    setPicker(false);
    try {
      const job = await api<JobState>(settings, "/api/jobs", {
        url: info.url,
        quality,
        qualityLabel: label,
        title: info.title,
        uploader: info.uploader,
        platform: info.platform,
        thumbnail: info.thumbnail,
        duration: info.duration,
        clientId: getClientId(),
        browser: settings.browser || undefined,
      });
      const separate = info.qualities.find((q) => q.id === quality)?.separate;
      const ui: UiJob = {
        ...job,
        title: info.title,
        quality: label,
        thumbnail: info.thumbnail,
        separate,
        sourceUrl: info.url,
        platform: info.platform,
        duration: info.duration,
      };
      setJobs((j) => [ui, ...j]);
      track(job.id);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function track(id: string) {
    const es = new EventSource(apiUrl(settings, `/api/jobs/${id}`));
    es.onmessage = (ev) => {
      const s: JobState = JSON.parse(ev.data);
      const finished = s.status === "done" || s.status === "error";
      setJobs((list) =>
        list.map((j) => (j.id === id ? { ...j, ...s, finishedAt: finished ? (j.finishedAt ?? Date.now()) : undefined } : j)),
      );
      if (s.status === "done") {
        es.close();
        saveFile(id);
      } else if (s.status === "error") es.close();
    };
    es.onerror = () => {
      es.close();
      setJobs((list) =>
        list.map((j) =>
          j.id === id && j.status !== "done" && j.status !== "error" ? { ...j, status: "error", error: "Lost connection to engine" } : j,
        ),
      );
    };
  }

  function saveFile(id: string) {
    const a = document.createElement("a");
    a.href = apiUrl(settings, `/api/jobs/${id}/file`);
    a.download = "";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function cancel(id: string) {
    await fetch(apiUrl(settings, `/api/jobs/${id}`), { method: "DELETE" }).catch(() => {});
    setJobs((l) => l.filter((j) => j.id !== id));
  }

  return (
    <>
      <World />
      <header className="sticky top-0 z-40 border-b border-white/5 bg-black/20 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Cube />
          <div className="mr-auto leading-tight">
            <div className="text-lg font-black tracking-tight">
              Download <span className="text-grad">Manager 3D</span>
            </div>
            <div className="text-[11px] text-white/50">Any video · Original 4K/8K · Transcripts</div>
          </div>
          <a href="/offline" className="btn-ghost px-3 py-2 text-sm" title="Offline vault">
            📥 <span className="hidden md:inline">Offline</span>
          </a>
          <a href="/library" className="btn-ghost px-3 py-2 text-sm" title="Saved videos">
            📚 <span className="hidden sm:inline">Saved videos</span>
          </a>
          <a href="/admin" className="btn-ghost px-3 py-2 text-sm" title="Admin login">
            🔐 <span className="hidden sm:inline">Admin login</span>
          </a>
          <InstallButton />
          <button className="btn-ghost h-10 w-10" onClick={() => setShowSettings(true)} aria-label="Settings">
            ⚙
          </button>
        </div>
      </header>

      {!online && (
        <div className="sticky top-[65px] z-30 bg-amber-500/90 px-4 py-2 text-center text-sm font-semibold text-black">
          You&apos;re offline — new downloads need internet.{" "}
          <a href="/offline" className="underline">
            Open your 📥 offline videos & transcripts
          </a>
        </div>
      )}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-20">
        {/* Hero */}
        <section className="pt-10 text-center sm:pt-16">
          <h1 className="mx-auto max-w-3xl text-4xl font-black leading-[1.05] tracking-tight sm:text-6xl">
            Download any video in <span className="text-grad">original quality</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-white/60">
            Paste a link from YouTube, Facebook, Instagram Reels, TikTok and 1000+ sites. Watch it, choose your quality — up to
            4K &amp; 8K — and grab the transcript as PDF.
          </p>
        </section>

        <Tilt className="glass mx-auto mt-8 max-w-3xl rounded-3xl p-3 sm:p-4" max={4}>
          <form onSubmit={onSubmit} className="pop flex flex-col gap-3 sm:flex-row">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl bg-black/40 px-4 ring-1 ring-white/10 focus-within:ring-violet-400">
              <span className="text-white/40">🔗</span>
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Paste video link here…"
                inputMode="url"
                className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-white/30"
                aria-label="Video URL"
              />
              {url && (
                <button type="button" onClick={() => setUrl("")} className="text-white/40 hover:text-white" aria-label="Clear">
                  ✕
                </button>
              )}
            </div>
            <div className="flex gap-3">
              <button type="button" onClick={paste} className="btn3d cyan flex-1 px-5 py-4 sm:flex-none">
                📋 Paste
              </button>
              <button type="submit" disabled={loading || !url.trim()} className="btn3d flex-1 px-6 py-4 sm:flex-none">
                {loading ? "Fetching…" : "▶ Go"}
              </button>
            </div>
          </form>
        </Tilt>

        <div className="mx-auto mt-5 flex max-w-3xl flex-wrap justify-center gap-2">
          {PLATFORMS.map(([name, color]) => (
            <span key={name} className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/70">
              <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: color }} />
              {name}
            </span>
          ))}
        </div>

        {error && (
          <div className="fade-in mx-auto mt-6 max-w-3xl rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-200">
            ⚠ {error}
          </div>
        )}

        {loading && (
          <div className="mx-auto mt-10 grid max-w-5xl gap-6 lg:grid-cols-[1.6fr_1fr]">
            <div className="aspect-video animate-pulse rounded-2xl bg-white/5" />
            <div className="h-64 animate-pulse rounded-3xl bg-white/5" />
          </div>
        )}

        {info && (
          <section className="fade-in mx-auto mt-10 grid max-w-6xl gap-6 lg:grid-cols-[1.6fr_1fr]">
            <div>
              <Player ref={player} info={info} />
              <h2 className="mt-4 text-xl font-bold sm:text-2xl">{info.title}</h2>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/60">
                {info.uploader && <span className="font-semibold text-white/85">{info.uploader}</span>}
                <span className="rounded-md bg-white/10 px-2 py-0.5 text-xs">{info.platform}</span>
                {info.viewCount ? <span>{fmtViews(info.viewCount)}</span> : null}
                {info.duration ? <span>⏱ {fmtDuration(info.duration)}</span> : null}
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <button className="btn3d px-6 py-3" onClick={() => setPicker(true)}>
                  ⬇ Download
                </button>
                <button className="btn3d pink px-6 py-3" onClick={() => setTab("transcript")}>
                  📝 Transcript
                </button>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex gap-2">
                {(["details", "transcript"] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTab(t)}
                    className={`rounded-full px-4 py-1.5 text-sm font-semibold capitalize ${
                      tab === t ? "bg-white text-black" : "bg-white/5 text-white/70"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {tab === "details" ? (
                <Tilt className="glass rounded-3xl p-5" max={5}>
                  <h3 className="font-bold">Available qualities</h3>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {info.qualities
                      .filter((q) => q.kind === "video")
                      .map((q) => (
                        <button
                          key={q.id}
                          onClick={() => setPicker(true)}
                          className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold hover:bg-violet-500/40"
                        >
                          {q.id === "original" ? "★ Original" : q.label}
                          {q.sizeBytes ? <span className="ml-1 text-white/50">{fmtBytes(q.sizeBytes)}</span> : null}
                        </button>
                      ))}
                  </div>
                  {info.description && (
                    <p className="mt-4 line-clamp-6 whitespace-pre-line text-sm text-white/60">{info.description}</p>
                  )}
                  <p className="mt-4 text-xs text-white/40">
                    {info.captions.length ? `📝 ${info.captions.length} transcript language(s) available` : "No transcript available"}
                  </p>
                </Tilt>
              ) : (
                <Transcript key={info.url} info={info} settings={settings} onSeek={(s) => player.current?.seek(s)} />
              )}
            </div>
          </section>
        )}

        {jobs.length > 0 && (
          <section className="mx-auto mt-10 max-w-4xl">
            <h3 className="mb-3 text-lg font-bold">Downloads</h3>
            <div className="space-y-3">
              {jobs.map((j) => (
                <DownloadCard
                  key={j.id}
                  job={j}
                  onSave={() => saveFile(j.id)}
                  onCancel={() => cancel(j.id)}
                  offline={{
                    fileUrl: apiUrl(settings, `/api/jobs/${j.id}/file`),
                    meta: {
                      title: j.title,
                      quality: j.quality,
                      platform: j.platform,
                      duration: j.duration,
                      sourceUrl: j.sourceUrl ?? "",
                      thumbnail: j.thumbnail,
                    },
                  }}
                />
              ))}
            </div>
          </section>
        )}

        {!info && !loading && history.length > 0 && (
          <section className="mx-auto mt-14 max-w-5xl">
            <div className="mb-3 flex items-center">
              <h3 className="mr-auto text-lg font-bold">Recent</h3>
              <button
                className="text-xs text-white/40 hover:text-white"
                onClick={() => {
                  clearHistory();
                  setHistory([]);
                }}
              >
                Clear
              </button>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {history.map((h) => (
                <Tilt key={h.url} className="glass overflow-hidden rounded-2xl" max={10}>
                  <button
                    className="block w-full text-left"
                    onClick={() => {
                      setUrl(h.url);
                      void fetchInfo(h.url);
                    }}
                  >
                    {h.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={h.thumbnail} alt="" className="aspect-video w-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <div className="aspect-video bg-white/5" />
                    )}
                    <div className="p-3">
                      <div className="line-clamp-2 text-xs font-semibold">{h.title}</div>
                      <div className="mt-1 text-[10px] text-white/40">{h.platform}</div>
                    </div>
                  </button>
                </Tilt>
              ))}
            </div>
          </section>
        )}

        {!info && !loading && (
          <section className="mx-auto mt-16 grid max-w-5xl gap-4 sm:grid-cols-3">
            {[
              ["🎯", "Choose quality first", "Every download asks which quality you want — Original, 8K, 4K, 1080p, 720p or MP3."],
              ["📝", "Transcripts → PDF", "Get a timestamped transcript in any available language. View it as PDF, or save TXT/SRT."],
              ["📲", "Install everywhere", "Free installable app for Windows, Mac, Android and iPhone. Share links straight into it."],
            ].map(([icon, title, text]) => (
              <Tilt key={title} className="glass rounded-3xl p-6" max={12}>
                <div className="pop">
                  <div className="text-3xl">{icon}</div>
                  <div className="mt-3 font-bold">{title}</div>
                  <p className="mt-1 text-sm text-white/60">{text}</p>
                </div>
              </Tilt>
            ))}
          </section>
        )}
      </main>

      <footer className="border-t border-white/5 py-6 text-center text-xs text-white/40">
        Download only videos you own or have permission to save. Respect creators&apos; rights and each platform&apos;s terms.
        DRM-protected content is not supported. · <a href="/admin" className="underline hover:text-white">Admin login</a>
      </footer>

      {picker && info && <QualityModal info={info} onClose={() => setPicker(false)} onConfirm={startDownload} />}
      {showSettings && (
        <SettingsModal
          settings={settings}
          onClose={() => setShowSettings(false)}
          onSave={(s) => {
            setSettings(s);
            saveSettings(s);
          }}
        />
      )}
    </>
  );
}
