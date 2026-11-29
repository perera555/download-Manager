import type { TranscriptLine } from "./types";

function toSeconds(ts: string): number {
  const parts = ts.trim().replace(",", ".").split(":").map(Number);
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

/** Parse WebVTT (incl. YouTube auto-captions with rolling duplicate lines). */
export function parseVtt(vtt: string): TranscriptLine[] {
  const blocks = vtt.replace(/\r/g, "").split(/\n\n+/);
  const out: TranscriptLine[] = [];
  let lastText = "";
  for (const block of blocks) {
    const lines = block.split("\n");
    const timeIdx = lines.findIndex((l) => l.includes("-->"));
    if (timeIdx === -1) continue;
    const [a, b] = lines[timeIdx].split("-->");
    const textLines = lines
      .slice(timeIdx + 1)
      .map((l) =>
        l
          .replace(/<[^>]+>/g, "")
          .replace(/&nbsp;/g, " ")
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&#39;/g, "'")
          .replace(/&quot;/g, '"')
          .trim(),
      )
      .filter(Boolean);
    if (!textLines.length) continue;
    // Auto-captions repeat the previous line on top; keep only new text.
    const fresh = textLines.filter((t) => t !== lastText && !lastText.endsWith(t));
    const text = fresh.join(" ").trim();
    lastText = textLines[textLines.length - 1];
    if (!text) continue;
    const start = toSeconds(a);
    const end = toSeconds(b.trim().split(" ")[0]);
    const prev = out[out.length - 1];
    if (prev && prev.text === text) {
      prev.end = end;
      continue;
    }
    out.push({ start, end, text });
  }
  return out;
}

export function fmtTime(sec: number, withMs = false): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.round((sec % 1) * 1000);
  const pad = (n: number, l = 2) => String(n).padStart(l, "0");
  if (withMs) return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function toSrt(lines: TranscriptLine[]): string {
  return lines
    .map((l, i) => `${i + 1}\n${fmtTime(l.start, true)} --> ${fmtTime(l.end, true)}\n${l.text}\n`)
    .join("\n");
}

export function toTxt(lines: TranscriptLine[], timestamps = true): string {
  return lines.map((l) => (timestamps ? `[${fmtTime(l.start)}] ${l.text}` : l.text)).join("\n");
}
