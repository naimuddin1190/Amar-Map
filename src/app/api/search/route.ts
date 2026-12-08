import { NextResponse, type NextRequest } from "next/server";
import { NOMINATIM_BASE, PHOTON_BASE, num, upstreamJSON } from "@/lib/server/upstream";
import { barikoiSearch } from "@/lib/server/barikoi";
import type { Place } from "@/lib/types";

// Same query, same answer for a day: the CDN keeps it so Barikoi calls aren't repeated.
const CACHE = { "cache-control": "public, s-maxage=86400, stale-while-revalidate=604800" };

const BBOX = "88.0,20.5,92.7,26.7";

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: Record<string, string | undefined> & { osm_id?: number; osm_type?: string };
}

function photonToPlace(f: PhotonFeature): Place | null {
  const p = f.properties;
  if (p.countrycode && p.countrycode !== "BD") return null;
  const name = p.name ?? [p.housenumber, p.street].filter(Boolean).join(" ");
  if (!name) return null;
  const parts = [p.street && p.name ? p.street : undefined, p.district, p.city ?? p.county, p.state]
    .filter((x): x is string => !!x && x !== name);
  const address = [...new Set(parts)].slice(0, 3).join(", ");
  const [lng, lat] = f.geometry.coordinates;
  return {
    id: `${p.osm_type ?? "X"}${p.osm_id ?? `${lng},${lat}`}`,
    name,
    address,
    lng,
    lat,
    category: p.osm_key && p.osm_value ? `${p.osm_key}:${p.osm_value}` : undefined,
  };
}

interface NominatimItem {
  osm_type: string;
  osm_id: number;
  lat: string;
  lon: string;
  name?: string;
  display_name: string;
  class?: string;
  type?: string;
}

function nominatimToPlace(n: NominatimItem): Place {
  const [first, ...rest] = n.display_name.split(", ");
  return {
    id: `${n.osm_type[0].toUpperCase()}${n.osm_id}`,
    name: n.name || first,
    address: rest.filter((x) => x !== "Bangladesh" && x !== "বাংলাদেশ").slice(0, 3).join(", "),
    lng: Number(n.lon),
    lat: Number(n.lat),
    category: n.class && n.type ? `${n.class}:${n.type}` : undefined,
  };
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = (sp.get("q") ?? "").trim().slice(0, 200);
  const lang = sp.get("lang") === "en" ? "en" : "bn";
  if (q.length < 2) return NextResponse.json({ places: [] });

  const lat = num(sp.get("lat"), -90, 90);
  const lng = num(sp.get("lng"), -180, 180);

  // Barikoi knows Bangladesh best (houses, shops, Bangla names), within its daily budget.
  try {
    const places = await barikoiSearch(q, lang);
    if (places?.length) return NextResponse.json({ places, source: "barikoi" }, { headers: CACHE });
  } catch {
    // fall through to the OSM geocoders
  }

  // Photon is built for type-ahead. It has no Bangla language option, so for
  // Bangla we ask for the "default" (local OSM name), which in Bangladesh is
  // usually Bangla.
  try {
    const p = new URLSearchParams({ q, limit: "8", bbox: BBOX });
    if (lang === "en") p.set("lang", "en");
    if (lat !== null && lng !== null) {
      p.set("lat", String(lat));
      p.set("lon", String(lng));
    }
    // Photon is sometimes very slow; give up quickly and use Nominatim instead.
    const data = await upstreamJSON<{ features: PhotonFeature[] }>(`${PHOTON_BASE}/api/?${p}`, { timeoutMs: 4000 });
    const places = data.features.map(photonToPlace).filter((x): x is Place => !!x);
    if (places.length) return NextResponse.json({ places }, { headers: CACHE });
  } catch {
    // fall through to Nominatim
  }

  try {
    const p = new URLSearchParams({
      q,
      format: "jsonv2",
      countrycodes: "bd",
      limit: "8",
      "accept-language": lang === "bn" ? "bn,en" : "en,bn",
    });
    const data = await upstreamJSON<NominatimItem[]>(`${NOMINATIM_BASE}/search?${p}`);
    return NextResponse.json({ places: data.map(nominatimToPlace) }, { headers: CACHE });
  } catch {
    return NextResponse.json({ places: [], error: "search_unavailable" }, { status: 502 });
  }
}
