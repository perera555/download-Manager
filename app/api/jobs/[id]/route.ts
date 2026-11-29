import { NextRequest } from "next/server";
import { cancelJob, getJob, publicState } from "@/lib/jobs";
import type { JobState } from "@/lib/types";

/** Server-Sent Events stream of job progress. */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/jobs/[id]">) {
  const { id } = await ctx.params;
  const job = getJob(id);
  if (!job) return Response.json({ error: "Job not found (engine restarted?)" }, { status: 404 });

  const enc = new TextEncoder();
  let unsub = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const send = (s: JobState) => {
        try {
          controller.enqueue(enc.encode(`data: ${JSON.stringify(s)}\n\n`));
          if (s.status === "done" || s.status === "error") {
            unsub();
            controller.close();
          }
        } catch {
          unsub();
        }
      };
      job.listeners.add(send);
      unsub = () => job.listeners.delete(send);
      send(publicState(job));
      req.signal.addEventListener("abort", () => unsub());
    },
    cancel() {
      unsub();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/jobs/[id]">) {
  const { id } = await ctx.params;
  cancelJob(id);
  return Response.json({ ok: true });
}
