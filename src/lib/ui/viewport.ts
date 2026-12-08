import { useSyncExternalStore } from "react";

/** Phones and small tablets get the bottom-sheet layout. */
const MOBILE_QUERY = "(max-width: 767px)";

export function isMobile(): boolean {
  return typeof window !== "undefined" && window.matchMedia(MOBILE_QUERY).matches;
}

function subscribe(cb: () => void) {
  const mq = window.matchMedia(MOBILE_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

export function useIsMobile(): boolean {
  return useSyncExternalStore(subscribe, isMobile, () => false);
}

// How much of the bottom of the screen the sheet (and bottom bar) covers right now,
// so the camera can keep places and routes in the part of the map you can see.
let bottomInset = 0;

export function setBottomInset(px: number) {
  bottomInset = px;
}

/** Camera padding that keeps content clear of the floating UI. */
export function mapPadding(extra = 0) {
  if (isMobile()) {
    return { top: 80 + extra, bottom: Math.max(90, bottomInset) + 16 + extra, left: 32 + extra, right: 64 + extra };
  }
  return { top: 110 + extra, bottom: 80 + extra, left: 540 + extra, right: 110 + extra };
}

/** Short vibration for touch feedback, where the device supports it. */
export function haptic(ms = 12) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // some browsers throw when not allowed; feedback is optional
  }
}
