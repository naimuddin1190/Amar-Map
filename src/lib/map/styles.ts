import type { Map as MLMap, ExpressionSpecification } from "maplibre-gl";
import type { Basemap, Lang, ThemeMode } from "@/lib/types";

const OFM = "https://tiles.openfreemap.org/styles";

export function styleUrl(basemap: Basemap, theme: ThemeMode): string {
  const b = basemap === "auto" ? (theme === "dark" ? "dark" : "streets") : basemap;
  switch (b) {
    case "dark":
      return `${OFM}/dark`;
    case "light":
      return `${OFM}/positron`;
    default:
      return `${OFM}/liberty`;
  }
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
  }
}

function firstSymbolLayer(map: MLMap): string | undefined {
  return map.getStyle().layers?.find((l) => l.type === "symbol")?.id;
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
          "fill-extrusion-color": dark
            ? ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 8], 0, "#1c2a44", 60, "#2b4470", 150, "#3b5d96"]
            : ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 8], 0, "#e6e9ef", 60, "#cdd5e3", 150, "#b4c2da"],
          "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 13, 0, 14.5, ["coalesce", ["get", "render_height"], 8]],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": dark ? 0.9 : 0.85,
        },
      },
      firstSymbolLayer(map),
    );
  }
  map.setLayoutProperty("am-buildings-3d", "visibility", on ? "visible" : "none");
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
