import type { NavTrip, Place, TravelMode } from "@/lib/types";

/**
 * Navigation outside the app: a silent, ongoing notification with the next
 * turn (tap it to come back, or end the trip from it), and the trip saved so it
 * picks up again if the phone closes the page while it is in the background.
 *
 * A web page cannot get GPS while the phone's screen is off or the browser is in
 * the background (Android pauses it), so the notification shows the last known
 * step and the app catches up the moment it is opened again.
 */
const SESSION_KEY = "am-nav-session";
const SESSION_MAX_AGE = 4 * 3600_000;
const TAG = "am-nav";

export interface NavSession {
  waypoints: Place[];
  mode: TravelMode;
  at: number;
  trip?: NavTrip | null;
}

export function saveNavSession(waypoints: (Place | null)[], mode: TravelMode, trip?: NavTrip | null) {
  const wp = waypoints.filter(Boolean) as Place[];
  if (wp.length < 2) return;
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ waypoints: wp, mode, at: Date.now(), trip } satisfies NavSession));
  } catch {}
}

export function clearNavSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {}
}

export function loadNavSession(): NavSession | null {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null") as NavSession | null;
    if (!s || !Array.isArray(s.waypoints) || s.waypoints.length < 2 || Date.now() - s.at > SESSION_MAX_AGE) {
      clearNavSession();
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

const canNotify = () => typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator;

/** Ask once, from the tap that starts navigation (browsers want a user gesture). */
export function askNotificationPermission() {
  if (canNotify() && Notification.permission === "default") Notification.requestPermission().catch(() => {});
}

function registration(): Promise<ServiceWorkerRegistration | undefined> {
  return Promise.race([
    navigator.serviceWorker.getRegistration(),
    new Promise<undefined>((ok) => setTimeout(() => ok(undefined), 1500)),
  ]).catch(() => undefined);
}

export async function showNavNotification(title: string, body: string, stopLabel: string) {
  if (!canNotify() || Notification.permission !== "granted") return;
  const reg = await registration();
  if (!reg) return;
  await reg
    .showNotification(title, {
      body,
      tag: TAG,
      silent: true,
      requireInteraction: true,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: "/" },
      // Chrome on Android shows these as buttons under the notification.
      actions: [{ action: "stop-nav", title: stopLabel }],
    } as NotificationOptions)
    .catch(() => {});
}

export async function closeNavNotification() {
  if (!canNotify()) return;
  const reg = await registration();
  const list = (await reg?.getNotifications({ tag: TAG }).catch(() => [])) ?? [];
  for (const n of list) n.close();
}
