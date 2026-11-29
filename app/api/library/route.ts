import { NextRequest } from "next/server";
import { existsSync } from "node:fs";
import { dbKind, isValidClientId, listVideos } from "@/lib/db";
import { isAdmin } from "@/lib/admin";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const cid = sp.get("cid");
  const all = sp.get("all") === "1" && isAdmin(req);
  if (!all && !isValidClientId(cid)) return Response.json({ error: "Missing client id" }, { status: 400 });
  try {
    const { total, items } = await listVideos(all ? null : cid, sp.get("q") ?? "", Math.min(Number(sp.get("limit")) || 60, 200), Number(sp.get("offset")) || 0);
    return Response.json({
      db: dbKind(),
      total,
      items: items.map(({ filePath, ...v }) => ({ ...v, available: Boolean(filePath && existsSync(filePath)) })),
    });
  } catch (err) {
    return Response.json({ error: `Database error: ${(err as Error).message}` }, { status: 500 });
  }
}
