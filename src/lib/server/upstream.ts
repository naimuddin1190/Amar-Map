import "server-only";

export const OSRM_BASE = process.env.OSRM_BASE_URL ?? "https://routing.openstreetmap.de";
export const PHOTON_BASE = process.env.PHOTON_BASE_URL ?? "https://photon.komoot.io";
export const NOMINATIM_BASE = process.env.NOMINATIM_BASE_URL ?? "https://nominatim.openstreetmap.org";
// Public Overpass mirrors go down often, so we try several in order.
// OVERPASS_BASE_URL may be a comma-separated list.
export const OVERPASS_BASES = (
  process.env.OVERPASS_BASE_URL ??
  "https://overpass-api.de/api,https://maps.mail.ru/osm/tools/overpass/api,https://overpass.private.coffee/api,https://overpass.kumi.systems/api"
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

// Public OSM services require an identifying User-Agent.
const UA = "AmarMap/0.1 (+https://github.com/naimuddin1190/Amar-Map)";

/** Tiny in-memory LRU-ish cache so repeated lookups don't hit public servers. */
const cache = new Map<string, { at: number; value: unknown }>();
const MAX_ENTRIES = 500;

export async function upstreamJSON<T>(
  url: string,
  opts: { ttlMs?: number; timeoutMs?: number; init?: RequestInit } = {},
): Promise<T> {
  const { ttlMs = 10 * 60_000, timeoutMs = 12_000, init } = opts;
  const key = `${init?.method ?? "GET"} ${url} ${init?.body ?? ""}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;

  const res = await fetch(url, {
    ...init,
    headers: { "user-agent": UA, accept: "application/json", ...(init?.headers ?? {}) },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Upstream ${res.status} for ${new URL(url).host}`);
  const value = (await res.json()) as T;

  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value!);
  cache.set(key, { at: Date.now(), value });
  return value;
}

export function num(v: string | null, min: number, max: number): number | null {
  if (v === null) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}
