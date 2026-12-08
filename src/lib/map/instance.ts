import type { FitBoundsOptions, LngLatBoundsLike, Map as MLMap } from "maplibre-gl";
import { mapPadding } from "@/lib/ui/viewport";

// One map per page. Components outside MapView use this to move the camera.
let instance: MLMap | null = null;

export function setMapInstance(m: MLMap | null) {
  instance = m;
}

export function getMap(): MLMap | null {
  return instance;
}

export function flyTo(lng: number, lat: number, zoom = 16) {
  instance?.flyTo({ center: [lng, lat], zoom: Math.max(instance.getZoom(), zoom), speed: 1.4, essential: true, padding: mapPadding() });
}

export function mapCenter(): { lng: number; lat: number } | undefined {
  if (!instance) return undefined;
  const c = instance.getCenter();
  return { lng: c.lng, lat: c.lat };
}

/**
 * fitBounds adds the map's current padding to the one you pass, and flyTo leaves
 * its padding behind; clear it first so a big bottom sheet isn't counted twice.
 */
export function fitBounds(bounds: LngLatBoundsLike, opts: FitBoundsOptions) {
  if (!instance) return;
  instance.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
  instance.fitBounds(bounds, opts);
}
