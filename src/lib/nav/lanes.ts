import type { DictKey } from "@/lib/i18n";
import type { RouteStep } from "@/lib/types";

export interface LaneView {
  /** Direction shown on each lane, left to right ("left", "straight", "right", ...). */
  lanes: { dir: string; active: boolean }[];
  hint: DictKey;
  /** True when lanes come from map data; false for advice based on the turn. */
  fromData: boolean;
}

const LEFTISH = /left/;
const RIGHTISH = /right/;

function hintFor(active: boolean[]): DictKey {
  const n = active.length;
  const idx = active.map((a, i) => (a ? i : -1)).filter((i) => i >= 0);
  if (!idx.length || idx.length === n) return "lane_follow";
  if (idx.every((i) => i < n / 2)) return "lane_keepLeft";
  if (idx.every((i) => i >= n / 2)) return "lane_keepRight";
  return "lane_follow";
}

/**
 * Lane guidance for the upcoming maneuver. Uses real turn-lane data when OSM
 * has it; otherwise, close to a turn, gives simple lane advice. Bangladesh
 * drives on the left, so U-turns are taken from the right-hand lane.
 */
export function laneGuide(step: RouteStep | undefined, distToStep: number): LaneView | null {
  if (!step || step.type === "arrive" || step.type === "depart") return null;

  if (step.lanes?.length) {
    const lanes = step.lanes.map((l) => ({ dir: l.indications[0] ?? "straight", active: l.valid }));
    return { lanes, hint: hintFor(lanes.map((l) => l.active)), fromData: true };
  }

  if (distToStep > 400) return null;
  const m = step.modifier ?? "straight";
  if (m === "straight") return null;
  const turning = ["turn", "fork", "end of road", "on ramp", "off ramp", "merge", "continue", "new name"].includes(step.type);
  if (!turning) return null;
  const goLeft = LEFTISH.test(m);
  const goRight = RIGHTISH.test(m) || m === "uturn";
  const lanes = [
    { dir: goLeft ? m : "straight", active: goLeft },
    { dir: "straight", active: false },
    { dir: goRight ? m : "straight", active: goRight },
  ];
  if (!goLeft && !goRight) return null;
  return { lanes, hint: goLeft ? "lane_keepLeft" : "lane_keepRight", fromData: false };
}
