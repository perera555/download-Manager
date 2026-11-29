import { NextRequest } from "next/server";
import { deleteVideo, isValidClientId } from "@/lib/db";
import { isAdmin } from "@/lib/admin";

export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/library/[id]">) {
  const { id } = await ctx.params;
  const cid = req.nextUrl.searchParams.get("cid");
  const admin = isAdmin(req);
  if (!admin && !isValidClientId(cid)) return Response.json({ error: "Missing client id" }, { status: 400 });
  const ok = await deleteVideo(id, admin ? null : cid);
  return Response.json({ ok });
}
