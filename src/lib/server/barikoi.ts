import type { LngLat, Place, TravelMode } from "@/lib/types";
import { barikoiConfig, recordBarikoiCall, today } from "./config";

/**
 * Barikoi: Bangladesh's own maps API (search, addresses, routing). The free plan
 * is small, so answers are cached for a day, a daily budget (set in the admin
 * dashboard) keeps us inside it, and past the budget callers fall back to the
 * OSM services. The key only lives on the server.
 */
const BASE = "https://barikoi.xyz/v2/api";
const TTL = 24 * 3600_000;
const MAX_ENTRIES = 3000;

type Kind = "search" | "reverse" | "route";

const cache = new Map<string, { at: number; value: unknown }>();
let used = { day: "", count: 0 };

async function call<T>(kind: Kind, path: string, params: Record<string, string>, cacheKey: string): Promise<T | null> {
  const { config, usedToday } = await barikoiConfig();
  if (config.provider !== "barikoi" || !config.apiKey || !config[kind]) return null;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < TTL) return hit.value as T;

  const day = today();
  if (used.day !== day) used = { day, count: 0 };
  // Other server instances spend too: trust the shared daily count when it is higher.
  if (Math.max(used.count, usedToday) >= config.dailyLimit) return null;
  used.count++;
  void recordBarikoiCall(kind);

  const q = new URLSearchParams({ api_key: config.apiKey, ...params });
  const res = await fetch(`${BASE}${path}?${q}`, { signal: AbortSignal.timeout(6000), cache: "no-store" });
  if (!res.ok) throw new Error(`barikoi ${res.status}`);
  const value = (await res.json()) as T;
  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value!);
  cache.set(cacheKey, { at: Date.now(), value });
  return value;
}

interface BkPlace {
  id: number;
  longitude: string | number;
  latitude: string | number;
  address: string;
  address_bn?: string | null;
  pType?: string;
  subType?: string;
}

/** "Name, House 16, Road 27, Dhanmondi, Dhaka" → name + a short address. */
function split(full: string): [string, string] {
  const parts = full.split(",").map((s) => s.trim()).filter(Boolean);
  const [name = "", ...rest] = parts;
  return [name, [...new Set(rest)].slice(-3).join(", ")];
}

function toPlace(p: BkPlace, lang: "bn" | "en"): Place | null {
  const full = lang === "bn" && p.address_bn ? p.address_bn : p.address;
  const [name, address] = split(full ?? "");
  const lng = Number(p.longitude);
  const lat = Number(p.latitude);
  if (!name || !Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  return {
    id: `bk:${p.id}`,
    name,
    address,
    lng,
    lat,
    category: p.pType ? `barikoi:${(p.subType || p.pType).toLowerCase()}` : undefined,
  };
}

const norm = (q: string) => q.trim().toLowerCase().replace(/\s+/g, " ");

export async function barikoiSearch(q: string, lang: "bn" | "en"): Promise<Place[] | null> {
  const data = await call<{ places?: BkPlace[] }>("search", "/search/autocomplete/place", { q, bangla: "true" }, `s|${norm(q)}`);
  if (!data) return null;
  return (data.places ?? []).map((p) => toPlace(p, lang)).filter((x): x is Place => !!x).slice(0, 8);
}

interface BkReverse {
  place?: {
    id: number;
    address?: string;
    address_bn?: string | null;
    area?: string;
    area_bn?: string | null;
    city?: string;
    city_bn?: string | null;
  };
}

/** undefined: Barikoi not used (off, no key, over budget); null: nothing there. */
export async function barikoiReverse(lat: number, lng: number, lang: "bn" | "en"): Promise<Place | null | undefined> {
  // About 10 m: nearby taps share one call.
  const rLat = lat.toFixed(4);
  const rLng = lng.toFixed(4);
  const data = await call<BkReverse>(
    "reverse",
    "/search/reverse/geocode",
    { latitude: rLat, longitude: rLng, district: "true", bangla: "true", address: "true", area: "true" },
    `r|${rLat},${rLng}`,
  );
  if (!data) return undefined;
  const p = data.place;
  if (!p) return null;
  const full = (lang === "bn" && p.address_bn) || p.address || "";
  const [first, address] = split(full);
  const area = (lang === "bn" && p.area_bn) || p.area;
  const city = (lang === "bn" && p.city_bn) || p.city;
  return {
    id: `bk:${p.id}`,
    name: first || area || city || "",
    address: address || [area, city].filter(Boolean).join(", "),
    lat,
    lng,
  };
}

const PROFILE: Record<TravelMode, string> = {
  car: "car",
  motorcycle: "motorcycle",
  cng: "car",
  bus: "car",
  train: "car",
  bike: "bike",
  walk: "foot",
};

/** OSRM-style route response from Barikoi (same shape as OSRM's). */
export async function barikoiRoute<T>(coords: LngLat[], mode: TravelMode): Promise<T | null> {
  const path = coords.map(([x, y]) => `${x.toFixed(6)},${y.toFixed(6)}`).join(";");
  return call<T>(
    "route",
    `/route/${path}`,
    { geometries: "geojson", overview: "full", steps: "true", alternatives: coords.length === 2 ? "true" : "false", profile: PROFILE[mode] },
    `t|${mode}|${coords.map(([x, y]) => `${x.toFixed(5)},${y.toFixed(5)}`).join(";")}`,
  );
}
