import { NextResponse, type NextRequest } from "next/server";
import { LOOKS, barikoiStyle, ofmStyle, type Look } from "@/lib/server/basemap";

export const dynamic = "force-dynamic";

/** The base map style: Barikoi's when the admin has it on, else OpenFreeMap's. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ look: string }> }) {
  const { look } = await ctx.params;
  if (!LOOKS.includes(look as Look)) return NextResponse.json({ error: "unknown_style" }, { status: 404 });
  // Short CDN cache so a switch on the admin page reaches everyone within a minute or two.
  const cache = { "cache-control": "public, s-maxage=60, stale-while-revalidate=600" };
  const style = await barikoiStyle(look as Look, req.nextUrl.origin).catch(() => null);
  if (style) return new NextResponse(style, { headers: { "content-type": "application/json", ...cache } });
  return NextResponse.redirect(ofmStyle(look as Look), { status: 307, headers: cache });
}
