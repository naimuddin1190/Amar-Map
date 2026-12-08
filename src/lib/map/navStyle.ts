import type { Map as MLMap, ExpressionSpecification, GeoJSONSource } from "maplibre-gl";

/**
 * The navigation look: a deep navy map with wide grey roads, white edge lines,
 * lane dashes and a yellow centre line, dark green parks and low blue blocks,
 * like the driving view of big car-navigation apps. Built on OpenFreeMap's dark
 * style, whose own road lines are swapped for ours. OSM tiles carry no lane
 * counts, so lanes are drawn from the road class.
 */
export const NAV_MARK = "#nav";
export const isNavStyle = (url: string) => url.endsWith(NAV_MARK);

const C = {
  bg: "#1c2541",
  block: "#212b4b",
  water: "#1f3c6b",
  park: "#1d4a3e",
  road: "#59627a",
  minor: "#4d5670",
  edge: "#e8edf7",
  lane: "rgba(255,255,255,0.75)",
  center: "#f2c14e",
  label: "#c9d4ef",
};

const ROAD_CLASSES = ["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "service"];
const MAJOR = ["motorway", "trunk", "primary", "secondary"];

/** Real carriageway width in metres for each road class (a little generous, like the apps). */
const WIDTH_M: Record<string, number> = {
  motorway: 26,
  trunk: 24,
  primary: 20,
  secondary: 16,
  tertiary: 12,
  minor: 8,
  service: 5,
};

/** Pixels per metre at zoom 20 in Bangladesh (about 23.5°N). */
const PX_PER_M_Z20 = 1 / 0.0685;

/** Road width in px that matches the real road at every zoom (`scale` 1 = full width;
 *  a negative scale gives a left-hand line offset). */
export function width(scale = 1, add = 0): ExpressionSpecification {
  const metres = ["match", ["get", "class"], ...Object.entries(WIDTH_M).flat(), 6] as unknown as ExpressionSpecification;
  const at = (z: number, floor: number): ExpressionSpecification => {
    const px: ExpressionSpecification = ["+", add, ["*", scale * PX_PER_M_Z20 * 2 ** (z - 20), metres]];
    return scale >= 0 ? ["max", floor, px] : ["min", -floor, px];
  };
  return ["interpolate", ["exponential", 2], ["zoom"], 12, at(12, Math.abs(0.6 * scale) + add), 22, at(22, 0)];
}

const isRoad: ExpressionSpecification = [
  "all",
  ["==", ["geometry-type"], "LineString"],
  ["in", ["get", "class"], ["literal", ROAD_CLASSES]],
  // Tunnels are hidden; flyovers (bridges) get their own raised layers on top.
  ["!", ["in", ["get", "brunnel"], ["literal", ["tunnel", "bridge"]]]],
];
const isMajor: ExpressionSpecification = ["in", ["get", "class"], ["literal", MAJOR]];
const twoWay: ExpressionSpecification = ["!=", ["get", "oneway"], 1];

export function applyNavTheme(map: MLMap) {
  if (map.getLayer("am-nav-road")) return;
  const paint: [string, string, string | number][] = [
    ["background", "background-color", C.bg],
    ["water", "fill-color", C.water],
    ["waterway", "line-color", C.water],
    ["landuse_residential", "fill-color", C.block],
    ["landcover_wood", "fill-color", C.park],
    ["landuse_park", "fill-color", C.park],
    ["landuse_park", "fill-opacity", 1],
    ["landcover_wood", "fill-opacity", 1],
    ["aeroway-area", "fill-color", "#26305299"],
  ];
  for (const [id, prop, v] of paint) if (map.getLayer(id)) map.setPaintProperty(id, prop, v);

  const layers = map.getStyle().layers ?? [];
  for (const l of layers) {
    const src = (l as { "source-layer"?: string })["source-layer"];
    // Our roads replace the style's; flat buildings give way to the 3D blocks.
    if ((l.type === "line" && src === "transportation") || l.id === "building" || l.id.startsWith("road_oneway")) {
      map.setLayoutProperty(l.id, "visibility", "none");
    }
    if (l.type === "symbol") {
      map.setPaintProperty(l.id, "text-color", C.label);
      map.setPaintProperty(l.id, "text-halo-color", "rgba(20,27,50,0.95)");
    }
  }
  const before = layers.find((l) => l.type === "symbol")?.id;
  const road = (id: string, filter: ExpressionSpecification, p: Record<string, unknown>, minzoom = 0) =>
    map.addLayer(
      {
        id,
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter,
        minzoom,
        layout: { "line-cap": "butt", "line-join": "round" },
        paint: p,
      } as Parameters<MLMap["addLayer"]>[0],
      before,
    );

  // White edge lines: a slightly wider white line under the grey surface.
  road("am-nav-edge", isRoad, { "line-color": C.edge, "line-width": width(1, 2.5) });
  road("am-nav-road", isRoad, {
    "line-color": ["case", isMajor, C.road, C.minor],
    "line-width": width(1),
  });
  // Two-way major roads: double yellow centre line and a dashed lane line each side.
  road(
    "am-nav-center",
    ["all", isRoad, isMajor, twoWay],
    { "line-color": C.center, "line-width": ["interpolate", ["linear"], ["zoom"], 15, 1, 19, 2.6], "line-gap-width": ["interpolate", ["linear"], ["zoom"], 15, 0.5, 19, 2] },
    15,
  );
  for (const side of [1, -1]) {
    road(
      `am-nav-lane-${side > 0 ? "r" : "l"}`,
      ["all", isRoad, isMajor, twoWay],
      { "line-color": C.lane, "line-width": ["interpolate", ["linear"], ["zoom"], 15, 0.8, 19, 1.8], "line-dasharray": [5, 7], "line-offset": width(0.25 * side) },
      15.5,
    );
  }
  // One-way majors (dual carriageways): one dashed line splits the lanes.
  road(
    "am-nav-lane-oneway",
    ["all", isRoad, isMajor, ["!", twoWay]],
    { "line-color": C.lane, "line-width": ["interpolate", ["linear"], ["zoom"], 15, 0.8, 19, 1.8], "line-dasharray": [5, 7] },
    15.5,
  );
  // Smaller two-way roads: a dashed white centre line.
  road(
    "am-nav-minor-center",
    ["all", isRoad, ["in", ["get", "class"], ["literal", ["tertiary", "minor"]]], twoWay],
    { "line-color": "rgba(255,255,255,0.55)", "line-width": ["interpolate", ["linear"], ["zoom"], 16, 0.8, 19, 1.5], "line-dasharray": [4, 6] },
    16,
  );

  // Traffic lights at junctions along the route (filled in by the navigation hook).
  if (!map.hasImage("am-signal")) map.addImage("am-signal", signalImage(), { pixelRatio: 2 });
  map.addSource("am-signals", { type: "geojson", data: signalsData(lastSignals) });
  map.addLayer({
    id: "am-signals",
    type: "symbol",
    source: "am-signals",
    minzoom: 15.5,
    layout: {
      "icon-image": "am-signal",
      "icon-anchor": "bottom",
      "icon-size": ["interpolate", ["linear"], ["zoom"], 15.5, 0.45, 19, 0.85],
      "icon-pitch-alignment": "viewport",
      "icon-rotation-alignment": "viewport",
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
    },
  });
}

/** The ribbon of the route while navigating: driven part grey, green at the car fading to blue ahead. */
export function navRibbonGradient(done: number, totalKm: number): ExpressionSpecification {
  const p = Math.min(0.99, Math.max(0, done));
  const fade = Math.min(0.999, p + Math.max(0.002, 0.45 / Math.max(totalKm, 0.1)));
  const stops: (number | string)[] = [];
  if (p > 0.001) stops.push(0, "rgba(100,116,139,0.55)", p, "rgba(100,116,139,0.55)", Math.min(fade - 0.001, p + 0.002), "#34d399");
  else stops.push(0, "#34d399");
  stops.push(fade, "#3b82f6", 1, "#2563eb");
  return ["interpolate", ["linear"], ["line-progress"], ...stops] as ExpressionSpecification;
}

/** For the route's edge and glow: hidden on the part already driven. */
export function navRibbonMask(done: number, color: string): ExpressionSpecification {
  const p = Math.min(0.99, Math.max(0, done));
  if (p < 0.001) return ["interpolate", ["linear"], ["line-progress"], 0, color, 1, color];
  return ["interpolate", ["linear"], ["line-progress"], 0, "rgba(0,0,0,0)", p, "rgba(0,0,0,0)", p + 0.002, color, 1, color];
}

/** Layers for the big white arrow drawn over the next turn. */
export function ensureTurnArrow(map: MLMap) {
  if (map.getSource("am-turn")) return;
  if (!map.hasImage("am-arrowhead")) map.addImage("am-arrowhead", arrowheadImage(), { pixelRatio: 2 });
  map.addSource("am-turn", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  const w = (k: number): ExpressionSpecification => ["interpolate", ["exponential", 2], ["zoom"], 15, 3 * k, 19.5, 30 * k, 21, 85 * k];
  map.addLayer({
    id: "am-turn-casing",
    type: "line",
    source: "am-turn",
    filter: ["==", ["geometry-type"], "LineString"],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": "#1d4ed8", "line-width": w(1.5) },
  });
  map.addLayer({
    id: "am-turn-line",
    type: "line",
    source: "am-turn",
    filter: ["==", ["geometry-type"], "LineString"],
    layout: { "line-cap": "butt", "line-join": "round" },
    paint: { "line-color": "#ffffff", "line-width": w(0.95) },
  });
  map.addLayer({
    id: "am-turn-head",
    type: "symbol",
    source: "am-turn",
    filter: ["==", ["geometry-type"], "Point"],
    layout: {
      "icon-image": "am-arrowhead",
      "icon-rotate": ["get", "bearing"],
      "icon-rotation-alignment": "map",
      "icon-pitch-alignment": "map",
      "icon-size": ["interpolate", ["exponential", 2], ["zoom"], 15, 0.12, 19.5, 1.6, 21, 4.5],
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
    },
  });
}

/** Chevrons along the part of the route still ahead (the driven part shows none). */
export function ensureAheadChevrons(map: MLMap) {
  if (map.getSource("am-ahead")) return;
  map.addSource("am-ahead", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  map.addLayer({
    id: "am-ahead-arrows",
    type: "symbol",
    source: "am-ahead",
    layout: {
      "symbol-placement": "line",
      "symbol-spacing": ["interpolate", ["linear"], ["zoom"], 14, 60, 19, 110],
      "icon-image": "am-chevron",
      "icon-size": ["interpolate", ["exponential", 2], ["zoom"], 14, 0.3, 19.5, 1.3, 21, 3],
      "icon-rotation-alignment": "map",
      "icon-pitch-alignment": "map",
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
    },
    paint: { "icon-opacity": 0.9 },
  });
}

export function setRouteAhead(map: MLMap, line: GeoJSON.Feature<GeoJSON.LineString> | null) {
  (map.getSource("am-ahead") as GeoJSONSource | undefined)?.setData(line ?? { type: "FeatureCollection", features: [] });
}

export function setTurnArrow(map: MLMap, data: GeoJSON.FeatureCollection) {
  (map.getSource("am-turn") as GeoJSONSource | undefined)?.setData(data);
}

let lastSignals: [number, number][] = [];
const signalsData = (points: [number, number][]): GeoJSON.FeatureCollection => ({
  type: "FeatureCollection",
  features: points.map((c) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: c } })),
});

/** Kept here too, so a style reload during the drive shows them again. */
export function setSignals(map: MLMap | null, points: [number, number][]) {
  lastSignals = points;
  (map?.getSource("am-signals") as GeoJSONSource | undefined)?.setData(signalsData(points));
}

/** A traffic light on a short pole (canvas, drawn once). */
function signalImage(): ImageData {
  const w = 44;
  const h = 96;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgba(15,23,42,0.9)";
  g.fillRect(w / 2 - 2, 62, 4, 34);
  const r = 9;
  g.beginPath();
  g.roundRect(4, 2, w - 8, 64, 12);
  g.fillStyle = "#1f2937";
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = "#e5e7eb";
  g.stroke();
  for (const [i, col] of ["#ef4444", "#f59e0b", "#22c55e"].entries()) {
    g.beginPath();
    g.arc(w / 2, 15 + i * 19, r - 1, 0, Math.PI * 2);
    g.fillStyle = col;
    g.fill();
  }
  return g.getImageData(0, 0, w, h);
}

/** A white arrowhead pointing up (north), rotated per feature. */
function arrowheadImage(): ImageData {
  const s = 96;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  g.beginPath();
  g.moveTo(s / 2, 4);
  g.lineTo(s - 6, s - 18);
  g.lineTo(s / 2, s - 34);
  g.lineTo(6, s - 18);
  g.closePath();
  g.fillStyle = "#ffffff";
  g.strokeStyle = "#1d4ed8";
  g.lineWidth = 6;
  g.lineJoin = "round";
  g.stroke();
  g.fill();
  return g.getImageData(0, 0, s, s);
}
