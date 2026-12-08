import maplibregl, { type RequestParameters, type ResourceType } from "maplibre-gl";

/**
 * Bangla (and other Indic) labels: MapLibre lays out glyphs one character at a
 * time, so conjuncts and vowel signs come out broken. maplibre-gl-complex-text
 * (MIT, Oliver Wipfli) shapes those labels with HarfBuzz through the RTL-plugin
 * hook and draws them from pre-positioned Noto Sans glyph ranges. Both the plugin
 * and the glyph ranges are served from /complex-text.
 */
const BASE = "/complex-text";

// Glyph ranges that hold the shaped (positioned) glyphs.
const SHAPED_RANGES = new Set([
  63488, 63232, 62976, 62720, 62464, 62208, 61952, 61696, 61440, 61184, 60928, 60672, 60416, 60160, 59904,
  59648, 59392, 59136, 58880, 58624, 58368, 58112, 57856, 57600, 3072, 2816, 2560, 2304, 10240, 10752,
]);

let started = false;

/** Call once, before the first map is created. */
export function installComplexText() {
  if (started || typeof window === "undefined") return;
  started = true;
  try {
    if (maplibregl.getRTLTextPluginStatus() === "unavailable") {
      void maplibregl.setRTLTextPlugin(`${BASE}/maplibre-gl-complex-text.js`, false).catch((e) => {
        console.warn("complex text plugin failed", e);
      });
    }
  } catch (e) {
    console.warn("complex text plugin failed", e);
  }
}

/** Send the shaped glyph ranges to our copy of the multiscript font. */
export function complexTextRequest(url: string, type?: ResourceType): RequestParameters | undefined {
  if (type !== "Glyphs") return undefined;
  // Barikoi's font server leaves off the .pbf.
  const m = url.match(/(\d+)-(\d+)(?:\.pbf)?(?:\?.*)?$/);
  if (!m) return undefined;
  const start = Number(m[1]);
  if (!SHAPED_RANGES.has(start)) return undefined;
  return { url: `${location.origin}${BASE}/glyphs/${start}-${m[2]}.pbf` };
}
