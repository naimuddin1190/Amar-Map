import { NextResponse, type NextRequest } from "next/server";
import { num, upstreamJSON } from "@/lib/server/upstream";
import type { TravelMode } from "@/lib/types";

// Valhalla computes "how far can I get in N minutes" areas. Defaults to the public
// FOSSGIS server (fine for development); self-host Valhalla before launch.
const VALHALLA_BASE = process.env.VALHALLA_BASE_URL ?? "https://valhalla1.openstreetmap.de";

const COSTING: Record<TravelMode, string> = {
  car: "auto",
  motorcycle: "motorcycle",
  cng: "motor_scooter",
  bus: "bus",
  train: "auto",
  bike: "bicycle",
  walk: "pedestrian",
};
/** Minutes for each ring, per mode. */
const REACH_MINUTES: Record<TravelMode, number[]> = {
  car: [10, 20, 30],
  motorcycle: [10, 20, 30],
  cng: [10, 20, 30],
  bus: [10, 20, 30],
  train: [10, 20, 30],
  bike: [10, 20, 30],
  walk: [5, 10, 15],
};

interface ValhallaIso {
  features?: { geometry: GeoJSON.Geometry; properties?: { contour?: number } }[];
  error?: string;
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const lat = num(sp.get("lat"), 20, 27.5);
  const lng = num(sp.get("lng"), 87.5, 93.5);
  const mode = sp.get("mode") as TravelMode | null;
  if (lat === null || lng === null || !mode || !(mode in COSTING)) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const minutes = REACH_MINUTES[mode];
  const body = {
    locations: [{ lat: Math.round(lat * 1e4) / 1e4, lon: Math.round(lng * 1e4) / 1e4 }],
    costing: COSTING[mode],
    contours: minutes.map((time) => ({ time })),
    polygons: true,
    denoise: 0.4,
    generalize: 30,
  };
  try {
    const d = await upstreamJSON<ValhallaIso>(
      `${VALHALLA_BASE}/isochrone?json=${encodeURIComponent(JSON.stringify(body))}`,
      { ttlMs: 60 * 60_000, timeoutMs: 20_000 },
    );
    if (!d.features?.length) return NextResponse.json({ error: "no_area" }, { status: 502 });
    const features = d.features
      .map((f) => ({ type: "Feature" as const, geometry: f.geometry, properties: { minutes: f.properties?.contour ?? 0 } }))
      // largest first, so the smaller rings are drawn on top
      .sort((a, b) => b.properties.minutes - a.properties.minutes);
    return NextResponse.json({ type: "FeatureCollection", features, minutes });
  } catch {
    return NextResponse.json({ error: "isochrone_unavailable" }, { status: 502 });
  }
}
