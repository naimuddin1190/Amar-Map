import type { Map as MLMap, ExpressionSpecification } from "maplibre-gl";
import type { Basemap, Lang, ThemeMode } from "@/lib/types";
import { NAV_MARK } from "./navStyle";

/** Our server picks the style: Barikoi's when the admin has it on, else OpenFreeMap's. */
const BASE = "/api/basemap";

/** The satellite map is the streets style with imagery underneath; the hash only marks it
 *  (it is never sent to the server) so switching to and from it reloads the style. */
const SAT_MARK = "#satellite";

export function styleUrl(basemap: Basemap, theme: ThemeMode, nav = false): string {
  // Driving always uses the navy navigation look, whatever the chosen map.
  if (nav) return `${BASE}/nav${NAV_MARK}`;
  const b = basemap === "auto" ? (theme === "dark" ? "dark" : "streets") : basemap;
  switch (b) {
    case "satellite":
      return `${BASE}/streets${SAT_MARK}`;
    case "dark":
      return `${BASE}/dark`;
    case "light":
      return `${BASE}/light`;
    default:
      return `${BASE}/streets`;
  }
}

/** True when the loaded style is OpenFreeMap's (not Barikoi's). */
export function isOpenFreeMap(map: MLMap) {
  const src = map.getStyle().sources?.openmaptiles as { url?: string } | undefined;
  return !!src?.url?.includes("openfreemap");
}

export const isSatelliteStyle = (url: string) => url.endsWith(SAT_MARK);

const SAT_HIDE_TYPES = new Set(["fill", "raster", "hillshade"]);

/**
 * Esri World Imagery under the streets style's roads and labels (a "hybrid" map).
 * Land, water and flat building fills are hidden so the photo shows through, roads
 * are softened, and 3D buildings turn translucent so rooftops stay visible.
 */
export function applySatellite(map: MLMap) {
  if (map.getSource("am-sat")) return;
  map.addSource("am-sat", {
    type: "raster",
    tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
    tileSize: 256,
    maxzoom: 19,
    attribution: "Imagery © Esri, Maxar, Earthstar Geographics",
  });
  const layers = map.getStyle().layers ?? [];
  const firstAbove = layers.find((l) => l.type !== "background")?.id;
  map.addLayer({ id: "am-sat", type: "raster", source: "am-sat", paint: { "raster-fade-duration": 150 } }, firstAbove);
  for (const l of layers) {
    if (l.id === "am-sat") continue;
    const srcLayer = (l as { "source-layer"?: string })["source-layer"];
    if (SAT_HIDE_TYPES.has(l.type) || (l.type === "line" && (srcLayer === "waterway" || srcLayer === "park"))) {
      map.setLayoutProperty(l.id, "visibility", "none");
    } else if (l.type === "line" && srcLayer === "transportation") {
      map.setPaintProperty(l.id, "line-opacity", l.id.includes("casing") ? 0.25 : 0.6);
    }
  }
}

/** Keeps 3D buildings see-through on the satellite map. */
export function tintBuildingsForSatellite(map: MLMap) {
  if (!map.getLayer("am-buildings-3d")) return;
  map.setPaintProperty("am-buildings-3d", "fill-extrusion-opacity", 0.55);
  map.setPaintProperty("am-buildings-3d", "fill-extrusion-color", "#f1ede4");
}

export function isDarkStyle(basemap: Basemap, theme: ThemeMode) {
  return basemap === "dark" || (basemap === "auto" && theme === "dark");
}

// AmarMap "midnight" palette layered over OpenFreeMap's neutral dark style,
// so the dark map has its own deep-navy look.
const MIDNIGHT: Record<string, [string, string]> = {
  background: ["background-color", "#070c18"],
  water: ["fill-color", "#0c2244"],
  waterway: ["line-color", "#12305c"],
  landuse_residential: ["fill-color", "#0a1222"],
  landcover_wood: ["fill-color", "#0b1d1c"],
  landuse_park: ["fill-color", "#0c1f1d"],
  building: ["fill-color", "#111b30"],
  "aeroway-area": ["fill-color", "#0b1426"],
  "aeroway-runway": ["line-color", "#1a2742"],
  "aeroway-taxiway": ["line-color", "#141f36"],
  highway_path: ["line-color", "#16223a"],
  highway_minor: ["line-color", "#1a2742"],
  highway_major_casing: ["line-color", "rgba(64,92,150,0.55)"],
  highway_major_inner: ["line-color", "#1d2c4b"],
  highway_major_subtle: ["line-color", "#24365a"],
  highway_motorway_casing: ["line-color", "rgba(80,120,200,0.6)"],
  highway_motorway_inner: ["line-color", "#263f6e"],
  highway_motorway_subtle: ["line-color", "#263f6e"],
  railway: ["line-color", "#24304a"],
  railway_minor: ["line-color", "#1d2840"],
  railway_transit: ["line-color", "#1d2840"],
  boundary_state: ["line-color", "#3a4a6c"],
  "boundary_country_z0-4": ["line-color", "#4a5f8c"],
  "boundary_country_z5-": ["line-color", "#4a5f8c"],
};

export function applyMidnightTint(map: MLMap) {
  for (const [id, [prop, color]] of Object.entries(MIDNIGHT)) {
    if (map.getLayer(id)) map.setPaintProperty(id, prop, color);
  }
  for (const l of map.getStyle().layers ?? []) {
    if (l.type === "symbol" && !l.id.startsWith("am-")) {
      map.setPaintProperty(l.id, "text-color", "#9fb0d3");
      map.setPaintProperty(l.id, "text-halo-color", "rgba(7,12,24,0.9)");
    }
  }
}

/** Rewrites every label layer to show Bangla or English names. */
export function applyLabelLanguage(map: MLMap, lang: Lang) {
  const expr: ExpressionSpecification =
    lang === "bn"
      ? ["coalesce", ["get", "name:bn"], ["get", "name"], ["get", "name:en"]]
      : ["coalesce", ["get", "name:en"], ["get", "name:latin"], ["get", "name"]];
  for (const layer of map.getStyle().layers ?? []) {
    if (layer.type !== "symbol" || layer.id.startsWith("am-")) continue;
    const tf = map.getLayoutProperty(layer.id, "text-field");
    if (tf === undefined) continue;
    // Only touch layers that show a place name (skip road-number shields etc.).
    if (!JSON.stringify(tf).includes("name")) continue;
    map.setLayoutProperty(layer.id, "text-field", expr);
    // Letter spacing breaks up Bangla words (vowel signs drift apart).
    if (lang === "bn" && map.getLayoutProperty(layer.id, "text-letter-spacing")) {
      map.setLayoutProperty(layer.id, "text-letter-spacing", 0);
    }
  }
}

function firstSymbolLayer(map: MLMap): string | undefined {
  return map.getStyle().layers?.find((l) => l.type === "symbol")?.id;
}

const BUILDING_HEIGHT: ExpressionSpecification = ["interpolate", ["linear"], ["zoom"], 13, 0, 14.5, ["coalesce", ["get", "render_height"], 8]];
/** While driving, buildings shrink to low blocks so they never hide the route or the car. */
// Most Bangladesh buildings have no height in OSM, and tall blocks hide the
// narrow lanes, so while driving they are thin slabs a few metres high.
const BUILDING_HEIGHT_NAV: ExpressionSpecification = ["min", 4, ["*", 0.12, ["coalesce", ["get", "render_height"], 9]]];
const BUILDING_COLOR_NAV: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["coalesce", ["get", "render_height"], 9],
  0,
  "#2c3760",
  30,
  "#34416f",
  80,
  "#3d4c82",
];

/** While driving, buildings become low muted-blue blocks that never hide the route or the car. */
export function setBuildingsNavMode(map: MLMap, nav: boolean, dark: boolean) {
  if (!map.getLayer("am-buildings-3d")) return;
  map.setPaintProperty("am-buildings-3d", "fill-extrusion-height", nav ? BUILDING_HEIGHT_NAV : BUILDING_HEIGHT);
  const idle = map.getSource("am-sat") ? 0.55 : dark ? 0.94 : 0.96;
  map.setPaintProperty("am-buildings-3d", "fill-extrusion-opacity", nav ? 0.92 : idle);
  if (nav) {
    map.setPaintProperty("am-buildings-3d", "fill-extrusion-color", BUILDING_COLOR_NAV);
    map.setLayoutProperty("am-buildings-3d", "visibility", "visible");
  }
}

/**
 * Building colour by height (taller is deeper), with a slight shade change from
 * one building to the next so rows of same-height blocks don't melt together.
 */
function buildingColor(dark: boolean): ExpressionSpecification {
  const h: ExpressionSpecification = ["coalesce", ["get", "render_height"], 8];
  const ramp: ExpressionSpecification = dark
    ? ["interpolate", ["linear"], h, 0, "#1f2b47", 15, "#26365a", 40, "#2f4470", 90, "#3a5590", 200, "#4a6ab0"]
    : ["interpolate", ["linear"], h, 0, "#f3f1ec", 15, "#e9e6df", 40, "#dfe3ea", 90, "#cbd5e6", 200, "#b3c3df"];
  const alt: ExpressionSpecification = dark
    ? ["interpolate", ["linear"], h, 0, "#243151", 15, "#2b3c63", 40, "#34497a", 90, "#3f5b98", 200, "#4f70b8"]
    : ["interpolate", ["linear"], h, 0, "#ece9e2", 15, "#e2ded6", 40, "#d6dce6", 90, "#c2cde2", 200, "#aabbd9"];
  return ["case", ["==", ["%", ["to-number", ["id"], 0], 3], 0], alt, ramp];
}

/** Sunlight from the south-east, a little low, so walls get clear light and shade. */
function setBuildingLight(map: MLMap, dark: boolean) {
  map.setLight({ anchor: "viewport", color: "#ffffff", intensity: dark ? 0.55 : 0.6, position: [1.3, 135, 45] });
}

/** Our own extruded buildings, tinted to fit the theme. */
export function applyBuildings3d(map: MLMap, on: boolean, dark: boolean) {
  // Hide any 3D building layer the base style ships with; ours replaces it.
  for (const l of map.getStyle().layers ?? []) {
    if (l.type === "fill-extrusion" && l.id !== "am-buildings-3d") {
      map.setLayoutProperty(l.id, "visibility", "none");
    }
  }
  if (!map.getSource("openmaptiles")) return;
  if (!map.getLayer("am-buildings-3d")) {
    map.addLayer(
      {
        id: "am-buildings-3d",
        type: "fill-extrusion",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 13,
        paint: {
          "fill-extrusion-color": buildingColor(dark),
          "fill-extrusion-height": BUILDING_HEIGHT,
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": dark ? 0.94 : 0.96,
          "fill-extrusion-vertical-gradient": true,
        },
      },
      firstSymbolLayer(map),
    );
  }
  map.setLayoutProperty("am-buildings-3d", "visibility", on ? "visible" : "none");
  if (on) setBuildingLight(map, dark);
}

/**
 * Bangladesh spotlight: the rest of the world is dimmed, the country gets a
 * soft green tint and a glowing border with a red pulse running along it
 * (the flag's colours). Fades away as you zoom into streets.
 */
export function applyCountryHighlight(
  map: MLMap,
  on: boolean,
  dark: boolean,
  country: GeoJSON.Feature<GeoJSON.MultiPolygon | GeoJSON.Polygon> | null,
) {
  const ids = ["am-bd-mask", "am-bd-fill", "am-bd-glow-wide", "am-bd-glow", "am-bd-line", "am-bd-pulse"];
  if (!country) return;
  if (!map.getSource("am-bd")) {
    const polys =
      country.geometry.type === "Polygon" ? [country.geometry.coordinates] : country.geometry.coordinates;
    const mask: GeoJSON.Feature<GeoJSON.Polygon> = {
      type: "Feature",
      properties: {},
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [-180, -85],
            [180, -85],
            [180, 85],
            [-180, 85],
            [-180, -85],
          ],
          ...polys.map((p) => p[0]),
        ],
      },
    };
    map.addSource("am-bd", { type: "geojson", data: country });
    map.addSource("am-bd-mask", { type: "geojson", data: mask });
    const before = firstSymbolLayer(map);
    const fade = (a: number, b: number, c: number): ExpressionSpecification => [
      "interpolate",
      ["linear"],
      ["zoom"],
      4,
      a,
      9,
      b,
      13,
      c,
    ];
    map.addLayer(
      {
        id: "am-bd-mask",
        type: "fill",
        source: "am-bd-mask",
        paint: { "fill-color": dark ? "#01030a" : "#334155", "fill-opacity": dark ? fade(0.6, 0.4, 0) : fade(0.35, 0.22, 0) },
      },
      before,
    );
    map.addLayer(
      {
        id: "am-bd-fill",
        type: "fill",
        source: "am-bd",
        paint: { "fill-color": "#10b981", "fill-opacity": fade(dark ? 0.1 : 0.08, 0.035, 0) },
      },
      before,
    );
    map.addLayer(
      {
        id: "am-bd-glow-wide",
        type: "line",
        source: "am-bd",
        layout: { "line-join": "round" },
        paint: {
          "line-color": "#10b981",
          "line-width": ["interpolate", ["linear"], ["zoom"], 4, 14, 10, 30],
          "line-blur": ["interpolate", ["linear"], ["zoom"], 4, 12, 10, 26],
          "line-opacity": fade(dark ? 0.45 : 0.3, 0.3, 0.08),
        },
      },
      before,
    );
    map.addLayer(
      {
        id: "am-bd-glow",
        type: "line",
        source: "am-bd",
        layout: { "line-join": "round" },
        paint: {
          "line-color": dark ? "#34d399" : "#059669",
          "line-width": ["interpolate", ["linear"], ["zoom"], 4, 4, 10, 8],
          "line-blur": 3,
          "line-opacity": fade(0.75, 0.5, 0.15),
        },
      },
      before,
    );
    map.addLayer(
      {
        id: "am-bd-line",
        type: "line",
        source: "am-bd",
        layout: { "line-join": "round" },
        paint: {
          "line-color": dark ? "#d1fae5" : "#065f46",
          "line-width": ["interpolate", ["linear"], ["zoom"], 4, 1.2, 10, 2],
          "line-opacity": fade(0.95, 0.8, 0.35),
        },
      },
      before,
    );
    map.addLayer(
      {
        id: "am-bd-pulse",
        type: "line",
        source: "am-bd",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#f43f5e",
          "line-width": ["interpolate", ["linear"], ["zoom"], 4, 2, 10, 3.5],
          "line-dasharray": [0, 4, 3],
          "line-opacity": fade(0.95, 0.7, 0),
        },
      },
      before,
    );
  }
  for (const id of ids) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
}

// Dash steps that make a dashed line look like it is flowing along the border.
const DASH_SEQUENCE: number[][] = [
  [0, 4, 3],
  [0.5, 4, 2.5],
  [1, 4, 2],
  [1.5, 4, 1.5],
  [2, 4, 1],
  [2.5, 4, 0.5],
  [3, 4, 0],
  [0, 0.5, 3, 3.5],
  [0, 1, 3, 3],
  [0, 1.5, 3, 2.5],
  [0, 2, 3, 2],
  [0, 2.5, 3, 1.5],
  [0, 3, 3, 1],
  [0, 3.5, 3, 0.5],
];

/** Animates the border pulse; returns a stop function. */
export function animateCountryPulse(map: MLMap): () => void {
  let step = -1;
  let raf = 0;
  let last = 0;
  const frame = (t: number) => {
    raf = requestAnimationFrame(frame);
    if (t - last < 70) return;
    last = t;
    // Skip work when the pulse can't be seen.
    if (!map.getLayer("am-bd-pulse") || map.getZoom() > 13) return;
    if (map.getLayoutProperty("am-bd-pulse", "visibility") === "none") return;
    step = (step + 1) % DASH_SEQUENCE.length;
    map.setPaintProperty("am-bd-pulse", "line-dasharray", DASH_SEQUENCE[step]);
  };
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}

// Free, open elevation tiles (Mapzen/Tilezen "terrarium" on AWS Open Data).
const DEM_TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";

export function applyTerrain(map: MLMap, on: boolean, dark: boolean) {
  if (!map.getSource("am-dem")) {
    map.addSource("am-dem", {
      type: "raster-dem",
      tiles: [DEM_TILES],
      tileSize: 256,
      maxzoom: 15,
      encoding: "terrarium",
      attribution: "Terrain: Mapzen / AWS Open Data",
    });
  }
  if (!map.getLayer("am-hillshade")) {
    map.addLayer(
      {
        id: "am-hillshade",
        type: "hillshade",
        source: "am-dem",
        paint: {
          "hillshade-exaggeration": 0.45,
          "hillshade-shadow-color": dark ? "#02060f" : "#5a6b80",
          "hillshade-highlight-color": dark ? "#2a3c5c" : "#ffffff",
          "hillshade-accent-color": dark ? "#0b1220" : "#8a9bb0",
        },
      },
      firstSymbolLayer(map),
    );
  }
  map.setLayoutProperty("am-hillshade", "visibility", on ? "visible" : "none");
  map.setTerrain(on ? { source: "am-dem", exaggeration: 1.5 } : null);
}

export const ROUTE_GRADIENT: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["line-progress"],
  0,
  "#10b981",
  0.5,
  "#3b82f6",
  1,
  "#6366f1",
];

/** Route colour while navigating: the part already driven turns grey. */
export function navGradient(done: number): ExpressionSpecification {
  const p = Math.min(0.995, Math.max(0, done));
  if (p < 0.001) return ["interpolate", ["linear"], ["line-progress"], 0, "#22d3ee", 1, "#6366f1"];
  return ["interpolate", ["linear"], ["line-progress"], 0, "#64748b", p, "#64748b", p + 0.004, "#22d3ee", 1, "#6366f1"];
}
