"use client";

import type { TranscriptLine } from "./types";
import { fmtTime } from "./vtt";

const LATIN = /^[\u0000-ɏ -⁯\s]*$/;

interface PdfMeta {
  title: string;
  url: string;
  uploader?: string;
  lang: string;
}

/**
 * Builds a transcript PDF. Latin text is written as real (selectable) text;
 * other scripts (Sinhala, Tamil, Hindi, Arabic, CJK…) are rendered with the
 * device's fonts onto canvas pages so every language displays correctly.
 */
export async function buildTranscriptPdf(lines: TranscriptLine[], meta: PdfMeta): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 48;
  const allText = meta.title + lines.map((l) => l.text).join(" ");

  if (LATIN.test(allText)) {
    let y = M;
    const header = () => {
      doc.setFillColor(124, 58, 237);
      doc.rect(0, 0, W, 6, "F");
    };
    header();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    const tl = doc.splitTextToSize(meta.title, W - M * 2);
    doc.text(tl, M, (y += 10));
    y += tl.length * 20;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(110);
    doc.text(`${meta.uploader ? meta.uploader + "  ·  " : ""}Language: ${meta.lang}  ·  ${lines.length} lines`, M, y);
    y += 12;
    doc.text(meta.url, M, y);
    y += 22;
    doc.setFontSize(11);
    for (const l of lines) {
      const wrapped = doc.splitTextToSize(l.text, W - M * 2 - 52);
      const h = wrapped.length * 15 + 4;
      if (y + h > H - M) {
        doc.addPage();
        header();
        y = M;
      }
      doc.setTextColor(124, 58, 237);
      doc.setFont("courier", "bold");
      doc.text(fmtTime(l.start), M, y);
      doc.setTextColor(30);
      doc.setFont("helvetica", "normal");
      doc.text(wrapped, M + 52, y);
      y += h;
    }
    addPageNumbers(doc, W, H);
    return doc.output("blob");
  }

  // Canvas rendering path for non-Latin scripts.
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext("2d")!;
  const font = (size: number, bold = false) =>
    `${bold ? "700" : "400"} ${size * scale}px "Noto Sans Sinhala","Iskoola Pota","Nirmala UI","Noto Sans",system-ui,sans-serif`;

  const wrap = (text: string, maxW: number) => {
    const words = text.split(/\s+/);
    const out: string[] = [];
    let cur = "";
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width > maxW && cur) {
        out.push(cur);
        cur = w;
      } else cur = test;
    }
    if (cur) out.push(cur);
    return out;
  };

  let page = 0;
  let y = 0;
  const newPage = () => {
    if (page > 0) {
      doc.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, W, H);
      doc.addPage();
    }
    page++;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#7c3aed";
    ctx.fillRect(0, 0, canvas.width, 6 * scale);
    y = M * scale;
  };
  newPage();

  ctx.font = font(18, true);
  ctx.fillStyle = "#111";
  for (const t of wrap(meta.title, (W - M * 2) * scale)) {
    ctx.fillText(t, M * scale, y);
    y += 24 * scale;
  }
  ctx.font = font(9);
  ctx.fillStyle = "#666";
  ctx.fillText(`${meta.uploader ? meta.uploader + "  ·  " : ""}Language: ${meta.lang}  ·  ${lines.length} lines`, M * scale, y);
  y += 14 * scale;
  ctx.fillText(meta.url.slice(0, 110), M * scale, y);
  y += 26 * scale;

  for (const l of lines) {
    ctx.font = font(11);
    const wrapped = wrap(l.text, (W - M * 2 - 56) * scale);
    const h = (wrapped.length * 17 + 5) * scale;
    if (y + h > (H - M) * scale) newPage();
    ctx.font = `700 ${10 * scale}px ui-monospace,Consolas,monospace`;
    ctx.fillStyle = "#7c3aed";
    ctx.fillText(fmtTime(l.start), M * scale, y);
    ctx.font = font(11);
    ctx.fillStyle = "#1a1a1a";
    wrapped.forEach((t, i) => ctx.fillText(t, (M + 56) * scale, y + i * 17 * scale));
    y += h;
  }
  doc.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, W, H);
  addPageNumbers(doc, W, H);
  return doc.output("blob");
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function addPageNumbers(doc: any, W: number, H: number) {
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(150);
    doc.text(`Download Manager 3D  ·  Page ${i} of ${n}`, W / 2, H - 20, { align: "center" });
  }
}
