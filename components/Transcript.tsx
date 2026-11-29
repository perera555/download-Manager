"use client";

import { useMemo, useState } from "react";
import type { TranscriptLine, VideoInfo } from "@/lib/types";
import { api, safeName, saveBlob, type Settings } from "@/lib/client";
import { fmtTime, toSrt, toTxt } from "@/lib/vtt";
import { buildTranscriptPdf } from "@/lib/pdf";
import { saveTranscriptOffline } from "@/lib/offline";

export function Transcript({
  info,
  settings,
  onSeek,
}: {
  info: VideoInfo;
  settings: Settings;
  onSeek: (sec: number) => void;
}) {
  const first = info.captions.find((c) => !c.auto) ?? info.captions[0];
  const [track, setTrack] = useState(first ? `${first.lang}|${first.auto ? 1 : 0}` : "");
  const [lines, setLines] = useState<TranscriptLine[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [savedOffline, setSavedOffline] = useState(false);

  const filtered = useMemo(
    () => (lines && q ? lines.filter((l) => l.text.toLowerCase().includes(q.toLowerCase())) : lines),
    [lines, q],
  );

  const [lang, auto] = track.split("|");
  const base = safeName(info.title);

  async function load() {
    setLoading(true);
    setError("");
    setLines(null);
    try {
      const r = await api<{ lines: TranscriptLine[] }>(settings, "/api/transcript", {
        url: info.url,
        lang,
        auto: auto === "1",
        browser: settings.browser || undefined,
      });
      setLines(r.lines);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function makePdf() {
    if (!lines) return null;
    setPdfBusy(true);
    try {
      const blob = await buildTranscriptPdf(lines, { title: info.title, url: info.url, uploader: info.uploader, lang });
      setPdfBlob(blob);
      return blob;
    } finally {
      setPdfBusy(false);
    }
  }

  async function viewPdf() {
    const blob = pdfBlob ?? (await makePdf());
    if (blob) setPdfUrl(URL.createObjectURL(blob));
  }

  async function downloadPdf() {
    const blob = pdfBlob ?? (await makePdf());
    if (blob) saveBlob(blob, `${base} - transcript.pdf`);
  }

  if (!info.captions.length) {
    return (
      <div className="glass rounded-3xl p-6 text-sm text-white/60">
        📝 This video has no captions or transcript available on {info.platform}.
      </div>
    );
  }

  return (
    <div className="glass fade-in rounded-3xl p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="mr-auto text-lg font-bold">📝 Video Transcript</h3>
        <select
          value={track}
          onChange={(e) => {
            setTrack(e.target.value);
            setLines(null);
            setPdfBlob(null);
          }}
          className="btn-ghost max-w-[55vw] px-3 py-2 text-sm"
          aria-label="Transcript language"
        >
          {info.captions.map((c) => (
            <option key={`${c.lang}${c.auto}`} value={`${c.lang}|${c.auto ? 1 : 0}`} className="bg-neutral-900">
              {c.name}
            </option>
          ))}
        </select>
        <button className="btn3d cyan px-4 py-2 text-sm" onClick={load} disabled={loading}>
          {loading ? "Loading…" : lines ? "Reload" : "Get transcript"}
        </button>
      </div>

      {error && <p className="mt-4 rounded-xl bg-red-500/15 p-3 text-sm text-red-200">{error}</p>}

      {lines && (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search in transcript…"
              className="btn-ghost min-w-0 flex-1 px-3 py-2 text-sm outline-none"
            />
            <button className="btn-ghost px-3 py-2 text-sm" onClick={() => saveBlob(new Blob([toTxt(lines)], { type: "text/plain" }), `${base}.txt`)}>
              TXT
            </button>
            <button className="btn-ghost px-3 py-2 text-sm" onClick={() => saveBlob(new Blob([toSrt(lines)], { type: "text/plain" }), `${base}.srt`)}>
              SRT
            </button>
            <button className="btn-ghost px-3 py-2 text-sm" onClick={() => navigator.clipboard.writeText(toTxt(lines, false))}>
              Copy
            </button>
            <button
              className="btn-ghost px-3 py-2 text-sm"
              onClick={() => {
                saveTranscriptOffline({ title: info.title, url: info.url, lang, uploader: info.uploader, lines });
                setSavedOffline(true);
              }}
            >
              {savedOffline ? "✔ Offline" : "📥 Save offline"}
            </button>
            <button className="btn3d pink px-3 py-2 text-sm" onClick={viewPdf} disabled={pdfBusy}>
              👁 View PDF
            </button>
            <button className="btn3d px-3 py-2 text-sm" onClick={downloadPdf} disabled={pdfBusy}>
              ⬇ PDF
            </button>
          </div>
          <div className="scroll-thin mt-4 max-h-96 space-y-1 overflow-y-auto pr-2">
            {filtered!.map((l, i) => (
              <button
                key={i}
                onClick={() => onSeek(l.start)}
                className="flex w-full gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white/5"
              >
                <span className="w-14 shrink-0 font-mono text-xs leading-5 text-violet-300">{fmtTime(l.start)}</span>
                <span className="text-white/85">{l.text}</span>
              </button>
            ))}
            {!filtered!.length && <p className="text-sm text-white/50">No matches.</p>}
          </div>
          <p className="mt-2 text-xs text-white/40">Tip: tap any line to jump the player to that moment.</p>
        </>
      )}

      {pdfUrl && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/85 p-3 backdrop-blur sm:p-8" onClick={() => setPdfUrl(null)}>
          <div className="glass mx-auto flex h-full w-full max-w-4xl flex-col overflow-hidden rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 border-b border-white/10 p-3">
              <span className="mr-auto truncate font-semibold">📄 {base} — transcript.pdf</span>
              <a href={pdfUrl} target="_blank" rel="noreferrer" className="btn-ghost px-3 py-1.5 text-sm">
                Open
              </a>
              <button className="btn-ghost px-3 py-1.5 text-sm" onClick={downloadPdf}>
                Download
              </button>
              <button className="btn-ghost h-8 w-8" onClick={() => setPdfUrl(null)} aria-label="Close PDF">
                ✕
              </button>
            </div>
            <iframe src={pdfUrl} title="Transcript PDF" className="w-full flex-1 bg-white" />
          </div>
        </div>
      )}
    </div>
  );
}
