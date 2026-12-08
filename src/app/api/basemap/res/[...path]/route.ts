import { NextResponse, type NextRequest } from "next/server";
import { barikoiResource } from "@/lib/server/basemap";

export const dynamic = "force-dynamic";

/** Sprites and fonts of Barikoi's styles, fetched with the server's key. They never change, so the CDN keeps them. */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const res = await barikoiResource(path.join("/")).catch(() => null);
  if (!res) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return new NextResponse(res.body, {
    headers: {
      "content-type": res.type,
      "cache-control": "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=2592000",
      "access-control-allow-origin": "*",
    },
  });
}
