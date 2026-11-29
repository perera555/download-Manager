import { NextRequest } from "next/server";
import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { getJob } from "@/lib/jobs";

const mime: Record<string, string> = {
  mp4: "video/mp4",
  mkv: "video/x-matroska",
  webm: "video/webm",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  opus: "audio/ogg",
  ogg: "audio/ogg",
};

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/jobs/[id]/file">) {
  const { id } = await ctx.params;
  const job = getJob(id);
  if (!job?.filePath || job.status !== "done") return Response.json({ error: "File not ready" }, { status: 404 });

  const ext = job.filename!.split(".").pop()!.toLowerCase();
  const stream = Readable.toWeb(createReadStream(job.filePath)) as ReadableStream;
  return new Response(stream, {
    headers: {
      "Content-Type": mime[ext] ?? "application/octet-stream",
      "Content-Length": String(job.size),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(job.filename!)}`,
      "Cache-Control": "no-store",
    },
  });
}
