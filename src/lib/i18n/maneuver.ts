import type { Lang, RouteStep } from "@/lib/types";
import { translate, type DictKey } from "./index";

function bearingToDir(step: RouteStep, lang: Lang, next?: RouteStep): string {
  // Approximate compass direction from this step's start to the next step's start.
  if (!next) return translate(lang, "dir_north");
  const [x1, y1] = step.location;
  const [x2, y2] = next.location;
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (Math.abs(dx) > Math.abs(dy)) return translate(lang, dx > 0 ? "dir_east" : "dir_west");
  return translate(lang, dy > 0 ? "dir_north" : "dir_south");
}

function mod(lang: Lang, m?: string): string {
  const key = `mod_${m ?? "straight"}` as DictKey;
  return translate(lang, key);
}

/** Human-readable instruction for an OSRM step, in Bangla or English. */
export function describeStep(
  lang: Lang,
  step: RouteStep,
  index: number,
  steps: RouteStep[],
  waypointIndex?: number,
): string {
  const road = step.road;
  const has = road.length > 0;
  switch (step.type) {
    case "depart":
      return has
        ? translate(lang, "m_depart", { road, dir: bearingToDir(step, lang, steps[index + 1]) })
        : translate(lang, "m_departNoRoad", { dir: bearingToDir(step, lang, steps[index + 1]) });
    case "arrive":
      return waypointIndex !== undefined
        ? translate(lang, "m_arriveWaypoint", { n: waypointIndex })
        : translate(lang, "m_arrive");
    case "roundabout":
    case "rotary":
    case "exit roundabout":
    case "exit rotary":
      return has
        ? translate(lang, "m_roundabout", { exit: step.exit ?? 1, road })
        : translate(lang, "m_roundaboutNoRoad", { exit: step.exit ?? 1 });
    case "merge":
      return translate(lang, "m_merge", { mod: mod(lang, step.modifier), road: road || "—" });
    case "on ramp":
    case "off ramp":
      return translate(lang, "m_ramp", { mod: mod(lang, step.modifier), road: road || "—" });
    case "fork":
      return translate(lang, "m_fork", { mod: mod(lang, step.modifier), road: road || "—" });
    case "end of road":
      return translate(lang, "m_endOfRoad", { mod: mod(lang, step.modifier), road: road || "—" });
    case "continue":
    case "new name":
    case "notification":
      if (step.modifier && step.modifier !== "straight") {
        return has
          ? translate(lang, "m_turn", { mod: mod(lang, step.modifier), road })
          : translate(lang, "m_turnNoRoad", { mod: mod(lang, step.modifier) });
      }
      return has ? translate(lang, "m_continue", { road }) : translate(lang, "m_continueNoRoad");
    default:
      if (step.modifier === "uturn") return translate(lang, "m_uturn", { road: road || "—" });
      return has
        ? translate(lang, "m_turn", { mod: mod(lang, step.modifier), road })
        : translate(lang, "m_turnNoRoad", { mod: mod(lang, step.modifier) });
  }
}
