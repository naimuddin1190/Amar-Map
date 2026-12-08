import { NextResponse, type NextRequest } from "next/server";
import { OVERPASS_BASES, num, upstreamJSON } from "@/lib/server/upstream";

/** Traffic lights (OSM highway=traffic_signals) inside a box, for the navigation view. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const s = num(sp.get("s"), 20, 27.5);
  const w = num(sp.get("w"), 87.5, 93.5);
  const n = num(sp.get("n"), 20, 27.5);
  const e = num(sp.get("e"), 87.5, 93.5);
  if (s === null || w === null || n === null || e === null || n <= s || e <= w || (n - s) * (e - w) > 0.25) {
    return NextResponse.json({ points: [], error: "bad_request" }, { status: 400 });
  }
  const r = (v: number) => Math.round(v * 500) / 500; // ~200 m grid for the cache
  const box = `${r(s) - 0.002},${r(w) - 0.002},${r(n) + 0.002},${r(e) + 0.002}`;
  const query = `[out:json][timeout:15];node["highway"="traffic_signals"](${box});out 2000;`;
  try {
    const data = await Promise.any(
      OVERPASS_BASES.map(async (base) => {
        const d = await upstreamJSON<{ elements?: { lat: number; lon: number }[] }>(`${base}/interpreter`, {
          ttlMs: 24 * 60 * 60_000,
          timeoutMs: 20_000,
          init: {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ data: query }).toString(),
          },
        });
        if (!Array.isArray(d.elements)) throw new Error("bad overpass response");
        return d.elements;
      }),
    );
    const points = data.map((el) => [Math.round(el.lon * 1e6) / 1e6, Math.round(el.lat * 1e6) / 1e6]);
    return NextResponse.json({ points }, { headers: { "cache-control": "public, max-age=86400" } });
  } catch {
    return NextResponse.json({ points: [], error: "upstream" }, { status: 502 });
  }
}
