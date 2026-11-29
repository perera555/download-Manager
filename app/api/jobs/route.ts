import { NextRequest } from "next/server";
import { cleanUrl } from "@/lib/engine";
import { formatArgs, publicState, startJob } from "@/lib/jobs";
import { isValidClientId } from "@/lib/db";

const str = (v: unknown, max = 500) => (typeof v === "string" ? v.slice(0, max) : undefined);

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const url = cleanUrl(body.url);
    const quality = String(body.quality ?? "original");
    formatArgs(quality); // validate
    const thumb = str(body.thumbnail, 2000);
    const job = await startJob(url, quality, body.browser, {
      title: str(body.title, 200),
      qualityLabel: str(body.qualityLabel, 40),
      uploader: str(body.uploader, 200),
      platform: str(body.platform, 60),
      thumbnail: thumb && /^https?:\/\//.test(thumb) ? thumb : undefined,
      duration: typeof body.duration === "number" ? body.duration : undefined,
      clientId: isValidClientId(body.clientId) ? body.clientId : undefined,
    });
    return Response.json(publicState(job));
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
}
