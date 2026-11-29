import { NextRequest } from "next/server";
import { baseArgs, cleanUrl, cookieArgs, friendlyError, runYtDlp } from "@/lib/engine";
import type { CaptionTrack, QualityOption, VideoInfo } from "@/lib/types";

export const maxDuration = 60;

/* eslint-disable @typescript-eslint/no-explicit-any */
type Fmt = Record<string, any>;

const heightLabel = (h: number) =>
  h >= 4320 ? "8K" : h >= 2160 ? "4K Ultra HD" : h >= 1440 ? "2K QHD" : h >= 1080 ? "Full HD" : h >= 720 ? "HD" : "SD";

function buildQualities(info: Fmt): QualityOption[] {
  const formats: Fmt[] = info.formats ?? [];
  const fmtSize = (f?: Fmt): number =>
    f ? f.filesize ?? f.filesize_approx ?? (f.tbr && info.duration ? Math.round((f.tbr * 1000 * info.duration) / 8) : 0) : 0;
  const audio = formats
    .filter((f) => f.vcodec === "none" && f.acodec && f.acodec !== "none")
    .sort((a, b) => (b.abr ?? b.tbr ?? 0) - (a.abr ?? a.tbr ?? 0))[0];

  const byHeight = new Map<number, Fmt>();
  for (const f of formats) {
    if (!f.height || !f.vcodec || f.vcodec === "none") continue;
    if (f.protocol === "mhtml") continue;
    const cur = byHeight.get(f.height);
    if (!cur || (f.tbr ?? 0) > (cur.tbr ?? 0)) byHeight.set(f.height, f);
  }
  const heights = [...byHeight.keys()].sort((a, b) => b - a);
  const best = heights.length ? byHeight.get(heights[0]) : undefined;

  const out: QualityOption[] = [];
  const bestDetail = best
    ? `${best.width ?? "?"}×${best.height} · ${best.fps ? Math.round(best.fps) + "fps · " : ""}${String(best.vcodec).split(".")[0]} · untouched source`
    : "Best available stream, untouched";
  out.push({
    id: "original",
    label: "Original quality",
    detail: bestDetail,
    kind: "video",
    height: best?.height,
    sizeBytes: fmtSize(best) ? fmtSize(best) + (best?.acodec === "none" ? fmtSize(audio) : 0) : undefined,
    badge: best?.height ? heightLabel(best.height) : "BEST",
    separate: Boolean(best && best.acodec === "none" && audio),
  });

  for (const h of heights) {
    const f = byHeight.get(h)!;
    const needsAudio = f.acodec === "none" || !f.acodec;
    out.push({
      id: `h${h}`,
      label: `${h}p${f.fps && f.fps > 30 ? Math.round(f.fps) : ""}`,
      detail: `${heightLabel(h)} · MP4${f.fps ? ` · ${Math.round(f.fps)}fps` : ""}`,
      kind: "video",
      height: h,
      sizeBytes: fmtSize(f) ? fmtSize(f) + (needsAudio ? fmtSize(audio) : 0) : undefined,
      badge: h >= 2160 ? heightLabel(h).split(" ")[0] : h >= 1080 ? "HD" : undefined,
      separate: needsAudio && Boolean(audio),
    });
  }

  out.push({ id: "mp3", label: "MP3 audio", detail: "320 kbps · music & podcasts", kind: "audio", sizeBytes: fmtSize(audio) || undefined });
  out.push({ id: "m4a", label: "Original audio", detail: `${audio?.acodec?.split(".")[0] ?? "best"} · no re-encode`, kind: "audio", sizeBytes: fmtSize(audio) || undefined });
  return out;
}

function buildCaptions(info: Fmt): CaptionTrack[] {
  const tracks: CaptionTrack[] = [];
  const seen = new Set<string>();
  for (const [lang, list] of Object.entries<Fmt[]>(info.subtitles ?? {})) {
    if (lang === "live_chat" || seen.has(lang)) continue;
    seen.add(lang);
    tracks.push({ lang, name: list?.[0]?.name ?? lang, auto: false });
  }
  const original = String(info.language ?? "").split("-")[0];
  for (const [lang, list] of Object.entries<Fmt[]>(info.automatic_captions ?? {})) {
    const base = lang.replace(/-orig$/, "").split("-")[0];
    const keep = lang.endsWith("-orig") || (original && base === original) || base === "en" || base === "si" || base === "ta";
    if (!keep || seen.has(lang)) continue;
    seen.add(lang);
    tracks.push({ lang, name: `${list?.[0]?.name ?? lang} (auto)`, auto: true });
  }
  return tracks.slice(0, 40);
}

function embedFor(info: Fmt): string | undefined {
  const ex = String(info.extractor_key ?? "").toLowerCase();
  if (ex === "youtube") return `https://www.youtube-nocookie.com/embed/${info.id}?rel=0&modestbranding=1`;
  if (ex === "vimeo") return `https://player.vimeo.com/video/${info.id}`;
  if (ex === "dailymotion") return `https://www.dailymotion.com/embed/video/${info.id}`;
  return undefined;
}

function previewFor(info: Fmt): string | undefined {
  const prog = (info.formats ?? [])
    .filter(
      (f: Fmt) =>
        f.url &&
        f.vcodec && f.vcodec !== "none" &&
        f.acodec && f.acodec !== "none" &&
        /^https?/.test(f.protocol ?? "https") &&
        (f.ext === "mp4" || f.ext === "webm"),
    )
    .sort((a: Fmt, b: Fmt) => (b.height ?? 0) - (a.height ?? 0));
  return prog.find((f: Fmt) => (f.height ?? 0) <= 1080)?.url ?? prog[0]?.url ?? (info.ext === "mp4" ? info.url : undefined);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const url = cleanUrl(body.url);
    const res = await runYtDlp([...baseArgs(), ...cookieArgs(body.browser), "-J", "--", url], { timeoutMs: 55_000 });
    if (res.code !== 0 || !res.stdout) {
      return Response.json({ error: friendlyError(res.stderr) }, { status: 422 });
    }
    const info = JSON.parse(res.stdout);
    const data: VideoInfo = {
      id: String(info.id),
      url,
      title: info.title ?? "Untitled",
      uploader: info.uploader ?? info.channel ?? info.creator,
      platform: info.extractor_key ?? info.extractor ?? "Web",
      thumbnail: info.thumbnail ?? info.thumbnails?.at(-1)?.url,
      duration: info.duration,
      viewCount: info.view_count,
      description: typeof info.description === "string" ? info.description.slice(0, 600) : undefined,
      embedUrl: embedFor(info),
      previewUrl: previewFor(info),
      qualities: buildQualities(info),
      captions: buildCaptions(info),
    };
    return Response.json(data);
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
}
