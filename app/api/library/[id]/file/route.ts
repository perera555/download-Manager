import { NextRequest } from "next/server";
import { createReadStream, existsSync, statSync } from "node:fs";
import { Readable } from "node:stream";
import { getVideo } from "@/lib/db";
import { isAdmin } from "@/lib/admin";

const mime: Record<string, string> = {
  mp4: "video/mp4",
  mkv: "video/x-matroska",
  webm: "video/webm",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  opus: "audio/ogg",
  ogg: "audio/ogg",
};

/** Streams a saved video (supports Range so it can be played & seeked in the browser). */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/library/[id]/file">) {
  const { id } = await ctx.params;
  const cid = req.nextUrl.searchParams.get("cid");
  const video = await getVideo(id);
  if (!video || (video.clientId !== cid && !isAdmin(req))) return Response.json({ error: "Not found" }, { status: 404 });
  if (!video.filePath || !existsSync(video.filePath)) {
    return Response.json({ error: "File is no longer on the server — use Re-download." }, { status: 410 });
  }

  const size = statSync(video.filePath).size;
  const ext = video.filename.split(".").pop()!.toLowerCase();
  const headers: Record<string, string> = {
    "Content-Type": mime[ext] ?? "application/octet-stream",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
  };
  if (req.nextUrl.searchParams.get("dl") === "1") {
    headers["Content-Disposition"] = `attachment; filename*=UTF-8''${encodeURIComponent(video.filename)}`;
  }

  const range = req.headers.get("range");
  const m = range && /bytes=(\d*)-(\d*)/.exec(range);
  if (m) {
    const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start >= size || start > end) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    const stream = Readable.toWeb(createReadStream(video.filePath, { start, end })) as ReadableStream;
    return new Response(stream, {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }
  const stream = Readable.toWeb(createReadStream(video.filePath)) as ReadableStream;
  return new Response(stream, { headers: { ...headers, "Content-Length": String(size) } });
}
