import { bbox } from "@turf/turf";
import { useAppStore } from "@/lib/store";
import { fetchIsochrone } from "@/lib/geo/client";
import { fitBounds } from "@/lib/map/instance";
import { mapPadding } from "@/lib/ui/viewport";
import type { Place, TravelMode } from "@/lib/types";

/** Ring colours, smallest (closest) first. */
export const REACH_COLORS = ["#10b981", "#f59e0b", "#ef4444"];

let seq = 0;

/** Loads and shows the "how far can I go" rings around a place. */
export async function showReach(center: Place, mode: TravelMode) {
  const id = ++seq;
  const { setReach } = useAppStore.getState();
  setReach({ center, mode, status: "loading", data: null, minutes: [] });
  try {
    const { data, minutes } = await fetchIsochrone(center.lng, center.lat, mode);
    if (id !== seq) return; // a newer request replaced this one
    setReach({ center, mode, status: "ready", data, minutes });
    const [w, s, e, n] = bbox(data);
    fitBounds(
      [
        [w, s],
        [e, n],
      ],
      { padding: mapPadding(), maxZoom: 15, duration: 900 },
    );
  } catch {
    if (id !== seq) return;
    setReach({ center, mode, status: "error", data: null, minutes: [] });
  }
}

export function clearReach() {
  seq++;
  useAppStore.getState().setReach(null);
}
