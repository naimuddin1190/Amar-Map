import type { Lang, LngLat, NearbyCategory, Place, Route, TravelMode } from "@/lib/types";

/** Bangladesh bounding box [west, south, east, north]. */
export const BD_BBOX: [number, number, number, number] = [88.0, 20.5, 92.7, 26.7];
export const DHAKA: LngLat = [90.4125, 23.8103];
/** Bangladesh's outline bounds, for "show the whole country" views. */
export const BD_BOUNDS: [[number, number], [number, number]] = [
  [88.0, 20.37],
  [92.68, 26.64],
];

/** Accepts "23.78, 90.41" or "23.78 90.41" (lat first, as people usually type it). */
export function parseCoordinates(q: string): Place | null {
  const m = q.trim().match(/^(-?\d{1,2}(?:\.\d+)?)[,\s]+(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  let lat = parseFloat(m[1]);
  let lng = parseFloat(m[2]);
  // If the user typed lng first (e.g. 90.41, 23.78), swap.
  if (Math.abs(lat) > 90 || (lat > 80 && lng < 30)) [lat, lng] = [lng, lat];
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { id: `coord:${lat},${lng}`, name: `${lat.toFixed(5)}, ${lng.toFixed(5)}`, lat, lng };
}

async function getJSON<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json() as Promise<T>;
}

export async function searchPlaces(
  q: string,
  lang: Lang,
  near?: { lng: number; lat: number },
  signal?: AbortSignal,
): Promise<Place[]> {
  const coord = parseCoordinates(q);
  if (coord) return [coord];
  const p = new URLSearchParams({ q, lang });
  if (near) {
    // ~10 km is plenty for "near me" ranking and lets the CDN reuse answers.
    p.set("lat", near.lat.toFixed(1));
    p.set("lng", near.lng.toFixed(1));
  }
  const data = await getJSON<{ places: Place[] }>(`/api/search?${p}`, { signal });
  return data.places;
}

export async function reverseGeocode(lng: number, lat: number, lang: Lang): Promise<Place | null> {
  const p = new URLSearchParams({ lat: String(lat), lng: String(lng), lang });
  const data = await getJSON<{ place: Place | null }>(`/api/reverse?${p}`);
  return data.place;
}

export async function fetchNearby(
  category: NearbyCategory,
  lng: number,
  lat: number,
  lang: Lang,
): Promise<Place[]> {
  const p = new URLSearchParams({ category, lat: String(lat), lng: String(lng), lang });
  const data = await getJSON<{ places: Place[] }>(`/api/nearby?${p}`);
  return data.places;
}

export async function fetchRoutes(
  coords: LngLat[],
  mode: TravelMode,
  signal?: AbortSignal,
): Promise<Route[]> {
  const data = await getJSON<{ routes: Route[] }>(`/api/route`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ coords, mode }),
    signal,
  });
  return data.routes;
}

export async function fetchIsochrone(
  lng: number,
  lat: number,
  mode: TravelMode,
): Promise<{ data: GeoJSON.FeatureCollection; minutes: number[] }> {
  const p = new URLSearchParams({ lat: lat.toFixed(5), lng: lng.toFixed(5), mode });
  const d = await getJSON<GeoJSON.FeatureCollection & { minutes: number[] }>(`/api/isochrone?${p}`);
  // ring: 0 = closest, used for colouring
  const features = d.features.map((f) => ({
    ...f,
    properties: { ...f.properties, ring: d.minutes.indexOf(Number(f.properties?.minutes)) },
  }));
  return { data: { type: "FeatureCollection", features }, minutes: d.minutes };
}
