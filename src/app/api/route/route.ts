import { NextResponse, type NextRequest } from "next/server";
import { OSRM_BASE, upstreamJSON } from "@/lib/server/upstream";
import { barikoiRoute } from "@/lib/server/barikoi";
import { trainRoute } from "@/lib/server/rail";
import type { LngLat, Route, RouteStep, TravelMode } from "@/lib/types";

// The FOSSGIS server exposes one OSRM instance per profile. A self-hosted
// setup can mirror these paths, or set OSRM_BASE_URL to a single server and
// the "routed-*" prefix is still used.
/** CNGs and buses use car roads but are slower (traffic, stops). */
const SLOWER: Partial<Record<TravelMode, number>> = { cng: 1.15, bus: 1.4 };

const PROFILE_PATH: Record<TravelMode, string> = {
  car: "routed-car",
  motorcycle: "routed-car", // No public motorcycle profile yet; car roads are the closest fit.
  cng: "routed-car",
  bus: "routed-car",
  train: "routed-car", // trains are routed on the railway (see lib/server/rail)
  bike: "routed-bike",
  walk: "routed-foot",
};

interface OsrmStep {
  name: string;
  ref?: string;
  distance: number;
  duration: number;
  maneuver: { type: string; modifier?: string; exit?: number; location: LngLat };
  intersections?: { lanes?: { indications: string[]; valid: boolean }[] }[];
}
interface OsrmRoute {
  distance: number;
  duration: number;
  geometry: GeoJSON.LineString;
  legs: { summary: string; steps: OsrmStep[] }[];
}

function isLngLat(v: unknown): v is LngLat {
  return (
    Array.isArray(v) &&
    v.length === 2 &&
    typeof v[0] === "number" &&
    typeof v[1] === "number" &&
    Math.abs(v[0]) <= 180 &&
    Math.abs(v[1]) <= 90
  );
}

export async function POST(req: NextRequest) {
  let body: { coords?: unknown; mode?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }
  const coords = Array.isArray(body.coords) ? body.coords : [];
  const mode = (typeof body.mode === "string" && body.mode in PROFILE_PATH ? body.mode : "car") as TravelMode;
  if (coords.length < 2 || coords.length > 10 || !coords.every(isLngLat)) {
    return NextResponse.json({ error: "bad_coords" }, { status: 400 });
  }

  if (mode === "train") {
    const r = trainRoute(coords[0] as LngLat, coords[coords.length - 1] as LngLat);
    return r
      ? NextResponse.json({ routes: [r], source: "rail" })
      : NextResponse.json({ routes: [], error: "no_train" }, { status: 404 });
  }

  const path = coords.map(([x, y]) => `${x.toFixed(6)},${y.toFixed(6)}`).join(";");
  const params = new URLSearchParams({
    overview: "full",
    geometries: "geojson",
    steps: "true",
    alternatives: coords.length === 2 ? "3" : "false",
  });
  const url = `${OSRM_BASE}/${PROFILE_PATH[mode]}/route/v1/driving/${path}?${params}`;

  try {
    // Barikoi first (Bangladesh roads, motorcycle profile), the OSM router as a fallback.
    let data: { code: string; routes?: OsrmRoute[] } | null = null;
    let source = "osm";
    try {
      data = await barikoiRoute<{ code: string; routes?: OsrmRoute[] }>(coords as LngLat[], mode);
      if (data && (data.code !== "Ok" || !data.routes?.length)) data = null;
    } catch {
      data = null;
    }
    if (data) source = "barikoi";
    data ??= await upstreamJSON<{ code: string; routes?: OsrmRoute[] }>(url, { ttlMs: 5 * 60_000 });
    if (data.code !== "Ok" || !data.routes?.length) {
      return NextResponse.json({ routes: [], error: data.code }, { status: 404 });
    }
    const slow = SLOWER[mode] ?? 1;
    const routes: Route[] = data.routes.map((r) => {
      const steps: RouteStep[] = r.legs.flatMap((leg) =>
        leg.steps
          // OSRM may emit a separate "exit roundabout" step; the roundabout step already says which exit.
          .filter((s) => s.maneuver.type !== "exit roundabout" && s.maneuver.type !== "exit rotary")
          .map((s) => ({
          type: s.maneuver.type,
          modifier: s.maneuver.modifier,
          exit: s.maneuver.exit,
          location: s.maneuver.location,
          road: s.name || s.ref || "",
          lanes: s.intersections?.[0]?.lanes,
          distance: s.distance,
          duration: s.duration * slow,
        })),
      );
      const summary = r.legs.map((l) => l.summary).filter(Boolean).join(", ");
      return { distance: r.distance, duration: r.duration * slow, geometry: r.geometry, steps, summary };
    });
    return NextResponse.json({ routes, source });
  } catch {
    return NextResponse.json({ routes: [], error: "routing_unavailable" }, { status: 502 });
  }
}
