"use client";

import { useEffect, useState } from "react";
import type { JobState } from "@/lib/types";
import { fmtBytes, fmtDuration } from "@/lib/client";
import type { SaveMeta } from "@/lib/offline";
import { KeepOfflineButton } from "./KeepOfflineButton";

export interface UiJob extends JobState {
  title: string;
  quality: string;
  thumbnail?: string;
  sourceUrl?: string;
  platform?: string;
  duration?: number;
  separate?: boolean;
  finishedAt?: number;
}

function Ring({ pct }: { pct: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 64 64" className="h-16 w-16 shrink-0 -rotate-90 drop-shadow-[0_0_10px_rgba(139,92,246,0.6)]">
      <defs>
        <linearGradient id="ring" x1="0" x2="1">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="0.5" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#ec4899" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r={r} fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="6" />
      <circle
        cx="32"
        cy="32"
        r={r}
        fill="none"
        stroke="url(#ring)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - Math.min(pct, 100) / 100)}
        style={{ transition: "stroke-dashoffset .3s" }}
      />
    </svg>
  );
}

export function DownloadCard({
  job,
  onSave,
  onCancel,
  offline,
}: {
  job: UiJob;
  onSave: () => void;
  onCancel: () => void;
  offline?: { fileUrl: string; meta: SaveMeta };
}) {
  const active = job.status === "queued" || job.status === "downloading" || job.status === "processing";
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);

  const start = job.startedAt ?? now;
  const elapsed = Math.max(0, ((job.finishedAt ?? now) - start) / 1000);
  // Overall % across the video + audio streams for separate-stream downloads.
  const overall =
    job.status === "done" || job.status === "processing"
      ? 100
      : job.separate && job.part
        ? Math.min(99.9, job.part === 1 ? job.percent * 0.9 : 90 + job.percent * 0.1)
        : job.percent;

  return (
    <div className="glass fade-in flex items-center gap-4 rounded-2xl p-3 sm:p-4">
      <div className="relative grid place-items-center">
        <Ring pct={overall} />
        <span className="absolute text-xs font-black tabular-nums">
          {job.status === "error" ? "✕" : job.status === "done" ? "✔" : `${Math.floor(overall)}%`}
        </span>
      </div>
      {job.thumbnail && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={job.thumbnail} alt="" className="hidden h-16 w-28 shrink-0 rounded-lg object-cover sm:block" referrerPolicy="no-referrer" />
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold">{job.title}</div>
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums text-white/60">
          <span className="rounded bg-white/10 px-1.5 text-white/80">{job.quality}</span>
          {job.status === "downloading" && (
            <>
              <span className="font-bold text-white">{job.percent.toFixed(1)}%</span>
              {job.separate && job.part ? <span>{job.part === 1 ? "🎬 video" : "🎵 audio"} ({job.part}/2)</span> : null}
              {job.downloaded && <span>{job.downloaded}{job.total ? ` / ${job.total}` : ""}</span>}
              {job.speed && <span>⚡ {job.speed}</span>}
              {job.eta && <span>⏳ {job.eta} left</span>}
            </>
          )}
          {job.status === "queued" && <span>Starting…</span>}
          {job.status === "processing" && <span>🔧 Merging video + audio…</span>}
          {job.status === "done" && <span className="text-emerald-300">✔ Saved · {fmtBytes(job.size)} · in library</span>}
          {job.status === "error" && <span className="text-red-300">{job.error}</span>}
          <span>⏱ {fmtDuration(elapsed) || "0:00"}</span>
        </div>
        {job.status !== "error" && (
          <div className="bar mt-2">
            <span style={{ width: `${overall}%` }} />
          </div>
        )}
      </div>
      {job.status === "done" ? (
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
          {offline && <KeepOfflineButton fileUrl={offline.fileUrl} meta={offline.meta} />}
          <button className="btn-ghost px-3 py-1.5 text-xs" onClick={onSave}>
            ⬇ Save
          </button>
        </div>
      ) : (
        <button className="btn-ghost h-9 w-9 text-sm" onClick={onCancel} aria-label="Cancel">
          ✕
        </button>
      )}
    </div>
  );
}
