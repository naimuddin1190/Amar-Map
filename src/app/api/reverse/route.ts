import { NextResponse, type NextRequest } from "next/server";
import { NOMINATIM_BASE, num, upstreamJSON } from "@/lib/server/upstream";
import { barikoiReverse } from "@/lib/server/barikoi";
import type { Place } from "@/lib/types";

const CACHE = { "cache-control": "public, s-maxage=86400, stale-while-revalidate=604800" };

interface NominatimReverse {
  osm_type?: string;
  osm_id?: number;
  name?: string;
  display_name?: string;
  category?: string;
  type?: string;
  address?: Record<string, string>;
  error?: string;
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const lat = num(sp.get("lat"), -90, 90);
  const lng = num(sp.get("lng"), -180, 180);
  const lang = sp.get("lang") === "en" ? "en" : "bn";
  if (lat === null || lng === null) {
    return NextResponse.json({ error: "bad_coordinates" }, { status: 400 });
  }

  // Round to ~10 m so nearby clicks share the cache.
  const rLat = lat.toFixed(4);
  const rLng = lng.toFixed(4);
  try {
    const bk = await barikoiReverse(lat, lng, lang);
    if (bk && bk.name) return NextResponse.json({ place: bk, source: "barikoi" }, { headers: CACHE });
  } catch {
    // fall through to Nominatim
  }

  try {
    const p = new URLSearchParams({
      lat: rLat,
      lon: rLng,
      format: "jsonv2",
      zoom: "18",
      addressdetails: "1",
      "accept-language": lang === "bn" ? "bn,en" : "en,bn",
    });
    const d = await upstreamJSON<NominatimReverse>(`${NOMINATIM_BASE}/reverse?${p}`, {
      ttlMs: 60 * 60_000,
    });
    if (d.error || !d.display_name) return NextResponse.json({ place: null });
    const a = d.address ?? {};
    const road = a.road ?? a.pedestrian ?? a.footway;
    const area = a.neighbourhood ?? a.suburb ?? a.quarter ?? a.village;
    const city = a.city ?? a.town ?? a.city_district ?? a.county;
    const name = d.name || [a.house_number, road].filter(Boolean).join(" ") || area || city || "";
    const address = [...new Set([road, area, city, a.state].filter((x): x is string => !!x && x !== name))]
      .slice(0, 3)
      .join(", ");
    const place: Place = {
      id: d.osm_type && d.osm_id ? `${d.osm_type[0].toUpperCase()}${d.osm_id}` : `pin:${rLat},${rLng}`,
      name,
      address,
      lat,
      lng,
      category: d.category && d.type ? `${d.category}:${d.type}` : undefined,
    };
    return NextResponse.json({ place }, { headers: CACHE });
  } catch {
    return NextResponse.json({ place: null, error: "reverse_unavailable" }, { status: 502 });
  }
}
