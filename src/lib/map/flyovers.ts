import type { Map as MLMap, ExpressionSpecification } from "maplibre-gl";
import { width as metreWidth } from "./navStyle";

/**
 * Flyovers (OSM bridges carrying roads) drawn as their own raised decks: a soft
 * shadow on the ground, an edge line and a lighter deck, stacked by their OSM
 * `layer` so a flyover always sits on top of the road it crosses (the base styles
 * draw them almost like ground roads, and on the satellite map they blend in).
 */
export type FlyoverLook = "light" | "dark" | "satellite" | "nav";

const LOOK: Record<FlyoverLook, { deck: string; edge: string; shadow: string; shadowOpacity: number }> = {
  light: { deck: "#fffdf5", edge: "#8d8270", shadow: "#3b3326", shadowOpacity: 0.35 },
  dark: { deck: "#3a5186", edge: "#9fb6ea", shadow: "#000000", shadowOpacity: 0.6 },
  satellite: { deck: "#f4f1e8", edge: "#3f4146", shadow: "#000000", shadowOpacity: 0.55 },
  nav: { deck: "#7d88a6", edge: "#ffffff", shadow: "#05080f", shadowOpacity: 0.7 },
};

const CLASSES = ["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "service"];
const isFlyover: ExpressionSpecification = [
  "all",
  ["==", ["geometry-type"], "LineString"],
  ["==", ["get", "brunnel"], "bridge"],
  ["in", ["get", "class"], ["literal", CLASSES]],
];
// Higher decks draw last.
const sortKey: ExpressionSpecification = ["coalesce", ["get", "layer"], 1];

/** Deck width in px on the ordinary maps: a touch wider than the base style's roads. */
function pxWidth(k: number, add = 0): ExpressionSpecification {
  const big = ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary"]]] as ExpressionSpecification;
  const at = (a: number, b: number): ExpressionSpecification => ["+", add, ["*", k, ["case", big, a, b]]];
  return ["interpolate", ["exponential", 1.6], ["zoom"], 13, at(2.2, 1.4), 16, at(9, 6), 18, at(22, 14), 20, at(56, 36)];
}

export const FLYOVER_LAYERS = ["am-fly-shadow", "am-fly-edge", "am-fly-deck", "am-fly-line"];

export function addFlyovers(map: MLMap, look: FlyoverLook) {
  if (map.getLayer("am-fly-deck") || !map.getSource("openmaptiles")) return;
  const c = LOOK[look];
  const nav = look === "nav";
  const deckW = nav ? metreWidth(1) : pxWidth(1);
  const edgeW = nav ? metreWidth(1, 3) : pxWidth(1, 2.5);
  const shadowW = nav ? metreWidth(1.25, 4) : pxWidth(1.3, 3);
  // Above every road line of the base style (its own bridges included), below the labels after them.
  const layers = map.getStyle().layers ?? [];
  let last = -1;
  layers.forEach((l, i) => {
    if (l.type === "line" && (l as { "source-layer"?: string })["source-layer"] === "transportation") last = i;
  });
  const before = layers.slice(last + 1).find((l) => l.type === "symbol")?.id;
  const add = (id: string, paint: Record<string, unknown>, minzoom = 13) =>
    map.addLayer(
      {
        id,
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: isFlyover,
        minzoom,
        layout: { "line-cap": "butt", "line-join": "round", "line-sort-key": sortKey },
        paint,
      } as Parameters<MLMap["addLayer"]>[0],
      before,
    );

  // The shadow falls a little to one side, as if the deck stood on pillars.
  add("am-fly-shadow", {
    "line-color": c.shadow,
    "line-opacity": c.shadowOpacity,
    "line-width": shadowW,
    "line-blur": ["interpolate", ["linear"], ["zoom"], 13, 2, 17, 8, 20, 20],
    "line-translate": ["interpolate", ["exponential", 1.6], ["zoom"], 13, ["literal", [1, 1.5]], 17, ["literal", [4, 6]], 20, ["literal", [14, 20]]],
    "line-translate-anchor": "map",
  });
  add("am-fly-edge", { "line-color": c.edge, "line-width": edgeW });
  add("am-fly-deck", { "line-color": c.deck, "line-width": deckW });
  // A dashed lane line down the middle of the deck.
  add(
    "am-fly-line",
    {
      "line-color": nav ? "rgba(255,255,255,0.8)" : look === "dark" ? "rgba(200,215,255,0.5)" : "rgba(120,110,90,0.55)",
      "line-width": ["interpolate", ["linear"], ["zoom"], 15, 0.8, 19, 1.8],
      "line-dasharray": [5, 7],
    },
    15.5,
  );
}
