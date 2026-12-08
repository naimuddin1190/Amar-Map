import { NextResponse, type NextRequest } from "next/server";
import { OVERPASS_BASES, num, upstreamJSON } from "@/lib/server/upstream";
import type { NearbyCategory, Place } from "@/lib/types";

const FILTERS: Record<NearbyCategory, string> = {
  restaurant: '["amenity"~"^(restaurant|fast_food|cafe)$"]',
  hospital: '["amenity"~"^(hospital|clinic)$"]',
  pharmacy: '["amenity"="pharmacy"]',
  atm: '["amenity"~"^(atm|bank)$"]',
  fuel: '["amenity"="fuel"]',
  mosque: '["amenity"="place_of_worship"]["religion"="muslim"]',
  school: '["amenity"~"^(school|college|university)$"]',
  hotel: '["tourism"~"^(hotel|guest_house|motel)$"]',
  parking: '["amenity"~"^(parking|motorcycle_parking)$"]',
  ev: '["amenity"="charging_station"]',
};

interface OverpassEl {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const category = sp.get("category") as NearbyCategory | null;
  const lat = num(sp.get("lat"), 20, 27.5);
  const lng = num(sp.get("lng"), 87.5, 93.5);
  const lang = sp.get("lang") === "en" ? "en" : "bn";
  if (!category || !(category in FILTERS) || lat === null || lng === null) {
    return NextResponse.json({ places: [], error: "bad_request" }, { status: 400 });
  }

  // ~100 m grid so panning a little reuses the cache.
  const cLat = Math.round(lat * 1000) / 1000;
  const cLng = Math.round(lng * 1000) / 1000;
  const f = FILTERS[category];
  const query = `[out:json][timeout:12];(nwr${f}(around:1500,${cLat},${cLng}););out center 60;`;

  try {
    // Ask every mirror at once and take the first good answer: public
    // mirrors are often down or slow, and waiting on each in turn is too slow.
    const data = await Promise.any(
      OVERPASS_BASES.map(async (base) => {
        const d = await upstreamJSON<{ elements?: OverpassEl[] }>(`${base}/interpreter`, {
          ttlMs: 30 * 60_000,
          timeoutMs: 20_000,
          init: {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ data: query }).toString(),
          },
        });
        if (!Array.isArray(d.elements)) throw new Error("bad overpass response");
        return { elements: d.elements };
      }),
    );
    const places: Place[] = [];
    for (const el of data.elements) {
      const pLat = el.lat ?? el.center?.lat;
      const pLng = el.lon ?? el.center?.lon;
      const t = el.tags ?? {};
      const name =
        (lang === "bn" ? t["name:bn"] ?? t.name ?? t["name:en"] : t["name:en"] ?? t.name ?? t["name:bn"]) ?? "";
      if (pLat === undefined || pLng === undefined || !name) continue;
      const address = [t["addr:street"], t["addr:city"]].filter(Boolean).join(", ");
      places.push({
        id: `${el.type[0].toUpperCase()}${el.id}`,
        name,
        address,
        lat: pLat,
        lng: pLng,
        category,
      });
    }
    // Closest first.
    const d = (p: Place) => (p.lat - lat) ** 2 + ((p.lng - lng) * Math.cos((lat * Math.PI) / 180)) ** 2;
    places.sort((a, b) => d(a) - d(b));
    return NextResponse.json({ places: places.slice(0, 40) });
  } catch {
    return NextResponse.json({ places: [], error: "nearby_unavailable" }, { status: 502 });
  }
}
