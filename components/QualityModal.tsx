"use client";

import { useState } from "react";
import type { VideoInfo } from "@/lib/types";
import { fmtBytes } from "@/lib/client";

export function QualityModal({
  info,
  onClose,
  onConfirm,
}: {
  info: VideoInfo;
  onClose: () => void;
  onConfirm: (qualityId: string, label: string) => void;
}) {
  const [tab, setTab] = useState<"video" | "audio">("video");
  const [sel, setSel] = useState("original");
  const list = info.qualities.filter((q) => q.kind === tab);
  const chosen = info.qualities.find((q) => q.id === sel);

  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-black/70 backdrop-blur-sm sm:place-items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choose download quality"
        className="glass fade-in max-h-[92vh] w-full overflow-hidden rounded-t-3xl sm:max-w-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-4 border-b border-white/10 p-5">
          {info.thumbnail && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={info.thumbnail} alt="" className="hidden h-16 w-28 rounded-lg object-cover sm:block" referrerPolicy="no-referrer" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-widest text-violet-300">Which quality do you need?</p>
            <h2 className="mt-1 line-clamp-2 text-lg font-bold">{info.title}</h2>
          </div>
          <button onClick={onClose} className="btn-ghost h-9 w-9 shrink-0" aria-label="Close">
            ✕
          </button>
        </div>

        <div className="flex gap-2 px-5 pt-4">
          {(["video", "audio"] as const).map((t) => (
            <button
              key={t}
              onClick={() => {
                setTab(t);
                setSel(t === "video" ? "original" : "mp3");
              }}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                tab === t ? "bg-white text-black" : "bg-white/5 text-white/70 hover:bg-white/10"
              }`}
            >
              {t === "video" ? "🎬 Video" : "🎵 Audio only"}
            </button>
          ))}
        </div>

        <div className="scroll-thin grid max-h-[50vh] grid-cols-1 gap-3 overflow-y-auto p-5 sm:grid-cols-2">
          {list.map((q) => (
            <button
              key={q.id}
              data-active={sel === q.id}
              onClick={() => setSel(q.id)}
              onDoubleClick={() => onConfirm(q.id, q.label)}
              className="qcard flex items-center gap-3 rounded-2xl p-4 text-left"
            >
              <div
                className={`grid h-12 w-14 shrink-0 place-items-center rounded-xl text-xs font-black ${
                  q.id === "original"
                    ? "bg-gradient-to-br from-amber-300 to-pink-500 text-black"
                    : (q.height ?? 0) >= 2160
                      ? "bg-gradient-to-br from-fuchsia-500 to-violet-600"
                      : "bg-white/10"
                }`}
              >
                {q.badge ?? (q.kind === "audio" ? "♪" : `${q.height}p`)}
              </div>
              <div className="min-w-0">
                <div className="font-bold">{q.label}</div>
                <div className="truncate text-xs text-white/60">{q.detail}</div>
                {q.sizeBytes ? <div className="mt-0.5 text-xs text-cyan-300">≈ {fmtBytes(q.sizeBytes)}</div> : null}
              </div>
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-3 border-t border-white/10 p-5 sm:flex-row sm:items-center">
          <p className="flex-1 text-xs text-white/50">
            {sel === "original"
              ? "Original keeps the exact source stream (up to 4K/8K, HDR, 60fps) — no re-encoding."
              : "Video is saved as MP4 for playback on any phone, PC or TV."}
          </p>
          <button className="btn3d px-6 py-3" onClick={() => chosen && onConfirm(chosen.id, chosen.label)}>
            ⬇ Download {chosen?.label}
          </button>
        </div>
      </div>
    </div>
  );
}
