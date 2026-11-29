import { ImageResponse } from "next/og";
import { IconArt } from "@/lib/iconArt";

const SIZES: Record<string, { px: number; padded: boolean }> = {
  "192": { px: 192, padded: false },
  "512": { px: 512, padded: false },
  "maskable-512": { px: 512, padded: true },
};

export function generateStaticParams() {
  return Object.keys(SIZES).map((size) => ({ size }));
}

export async function GET(_req: Request, ctx: RouteContext<"/pwa-icon/[size]">) {
  const { size } = await ctx.params;
  const cfg = SIZES[size.replace(/\.png$/, "")];
  if (!cfg) return new Response("Not found", { status: 404 });
  return new ImageResponse(<IconArt size={cfg.px} padded={cfg.padded} />, { width: cfg.px, height: cfg.px });
}
