import { barikoiConfig, recordBarikoiCall, today } from "./config";

/**
 * The base map. With Barikoi switched on (admin page) the app shows Barikoi's own
 * styles: their Bangladesh vector tiles need no key, but the style, sprite and
 * fonts do, so those pass through this server and the key never reaches a
 * browser. Otherwise, or when Barikoi is unreachable or the day's budget is
 * spent, the OpenFreeMap styles are used.
 */
export type Look = "streets" | "light" | "dark" | "nav";
export const LOOKS: Look[] = ["streets", "light", "dark", "nav"];

const OFM = "https://tiles.openfreemap.org/styles";
const OFM_STYLE: Record<Look, string> = {
  streets: `${OFM}/liberty`,
  light: `${OFM}/positron`,
  dark: `${OFM}/dark`,
  nav: `${OFM}/dark`,
};

const BK = "https://map.barikoi.com";
const BK_STYLE: Record<Look, string> = {
  streets: "osm_barikoi_v2",
  light: "barikoi-light",
  dark: "barikoi-dark",
  nav: "barikoi-dark",
};

const DAY = 24 * 3600_000;
const styles = new Map<string, { at: number; json: string }>();
const resources = new Map<string, { at: number; body: ArrayBuffer; type: string }>();
let used = { day: "", count: 0 };

async function fetchStyle(name: string, key: string, limit: number, usedToday: number): Promise<string | null> {
  const hit = styles.get(name);
  if (hit && Date.now() - hit.at < DAY) return hit.json;
  const day = today();
  if (used.day !== day) used = { day, count: 0 };
  if (Math.max(used.count, usedToday) >= limit) return hit?.json ?? null;
  used.count++;
  void recordBarikoiCall("map");
  const res = await fetch(`${BK}/styles/${name}/style.json?key=${encodeURIComponent(key)}`, {
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`barikoi style ${res.status}`);
  const json = await res.text();
  JSON.parse(json); // must be a real style
  styles.set(name, { at: Date.now(), json });
  return json;
}

/** Barikoi's style with every keyed address sent through our proxy, or null to use OpenFreeMap. */
export async function barikoiStyle(look: Look, origin: string): Promise<string | null> {
  const { config, usedToday } = await barikoiConfig();
  if (config.provider !== "barikoi" || !config.map || !config.apiKey) return null;
  let json: string | null;
  try {
    json = await fetchStyle(BK_STYLE[look], config.apiKey, config.dailyLimit, usedToday);
  } catch {
    json = styles.get(BK_STYLE[look])?.json ?? null;
  }
  if (!json) return null;
  // https://map.barikoi.com/<path>?key=… → <origin>/api/basemap/res/<path>
  const keyed = /https:\/\/map\.barikoi\.com\/([^"?]+)\?key=[^"&]*/g;
  const style = JSON.parse(json.replace(keyed, (_m, path: string) => `${origin}/api/basemap/res/${path}`)) as {
    layers: { source?: string; "source-layer"?: string }[];
  };
  // Barikoi's dark style looks for city and country names in its "admin" tiles,
  // which do not have them; they live in the main tiles.
  for (const l of style.layers) if (l.source === "admin" && l["source-layer"] === "place") l.source = "openmaptiles";
  return JSON.stringify(style);
}

export const ofmStyle = (look: Look) => OFM_STYLE[look];

const RES_PATH = /^(styles\/[\w-]+\/sprite(@2x)?\.(json|png)|fonts\/[^/]+\/\d+-\d+\.pbf|data\/[\w-]+\.json)$/;

/** A sprite, font range or data file of a Barikoi style, fetched with the key. */
export async function barikoiResource(path: string): Promise<{ body: ArrayBuffer; type: string } | null> {
  if (!RES_PATH.test(path)) return null;
  const hit = resources.get(path);
  if (hit && Date.now() - hit.at < 7 * DAY) return hit;
  const { config } = await barikoiConfig();
  if (!config.apiKey) return null;
  void recordBarikoiCall("map");
  const url = `${BK}/${path.split("/").map(encodeURIComponent).join("/")}?key=${encodeURIComponent(config.apiKey)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000), cache: "no-store" });
  if (!res.ok) return null;
  const value = { at: Date.now(), body: await res.arrayBuffer(), type: res.headers.get("content-type") ?? "application/octet-stream" };
  if (resources.size > 400) resources.delete(resources.keys().next().value!);
  resources.set(path, value);
  return value;
}
