import { useAppStore, type SharedLocation } from "@/lib/store";
import { locateMe } from "@/lib/hooks";
import { translate } from "@/lib/i18n";
import type { Place } from "@/lib/types";
import { fb } from "./index";

const UPDATE_EVERY_MS = 4000;

let stopUpdates: (() => void) | null = null;
let expiryTimer: ReturnType<typeof setTimeout> | null = null;

function randomId() {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
}

export function shareLink(id: string) {
  return `${location.origin}/?live=${id}`;
}

/** Destination and arrival time, when a route is set (trip share). */
function tripInfo(): Pick<SharedLocation, "dest" | "etaAt"> {
  const s = useAppStore.getState();
  const filled = s.waypoints.filter(Boolean) as Place[];
  const route = s.routes[s.activeRoute];
  if (filled.length < 2 || !route) return { dest: null, etaAt: null };
  const d = filled[filled.length - 1];
  return { dest: { name: d.name, lng: d.lng, lat: d.lat }, etaAt: Date.now() + route.duration * 1000 };
}

/**
 * Starts sharing my live location for `minutes`. Anyone with the link can see it
 * until it ends; only I can write it (see firestore.rules).
 */
export async function startLiveShare(minutes: number): Promise<string> {
  const s = useAppStore.getState();
  if (!s.user) throw new Error("not_signed_in");
  const here = await locateMe({ fly: false });
  if (!here) throw new Error("no_location");
  const { db, fs } = await fb();
  await stopLiveShare();

  const id = randomId();
  const ref = fs.doc(db, "shares", id);
  const expiresAt = Date.now() + minutes * 60_000;
  const loc = useAppStore.getState().userLocation;
  await fs.setDoc(ref, {
    owner: s.user.uid,
    name: s.user.name || s.user.phone || s.user.email?.split("@")[0] || translate(s.lang, "someone"),
    lng: here.lng,
    lat: here.lat,
    heading: loc?.heading ?? null,
    speed: loc?.speed ?? null,
    updatedAt: Date.now(),
    expiresAt,
    active: true,
    ...tripInfo(),
  });
  useAppStore.setState({ liveShare: { id, expiresAt } });

  let last = 0;
  let pending: ReturnType<typeof setTimeout> | null = null;
  const send = () => {
    pending = null;
    last = Date.now();
    const u = useAppStore.getState().userLocation;
    if (!u) return;
    fs.updateDoc(ref, {
      lng: u.lng,
      lat: u.lat,
      heading: u.heading ?? null,
      speed: u.speed ?? null,
      updatedAt: Date.now(),
      ...tripInfo(),
    }).catch(() => {});
  };
  const unsub = useAppStore.subscribe((st, prev) => {
    if (st.userLocation === prev.userLocation || pending) return;
    pending = setTimeout(send, Math.max(0, UPDATE_EVERY_MS - (Date.now() - last)));
  });
  stopUpdates = () => {
    unsub();
    if (pending) clearTimeout(pending);
  };
  expiryTimer = setTimeout(() => void stopLiveShare(), minutes * 60_000);
  return id;
}

export async function stopLiveShare() {
  stopUpdates?.();
  stopUpdates = null;
  if (expiryTimer) clearTimeout(expiryTimer);
  expiryTimer = null;
  const cur = useAppStore.getState().liveShare;
  if (!cur) return;
  useAppStore.setState({ liveShare: null });
  try {
    const { db, fs } = await fb();
    await fs.updateDoc(fs.doc(db, "shares", cur.id), { active: false, updatedAt: Date.now() });
  } catch {
    // already gone or offline
  }
}

/** Follows someone's shared location (link opened). Returns a stop function. */
export function watchShare(id: string): () => void {
  let unsub = () => {};
  let stopped = false;
  useAppStore.setState({ watchingId: id, watching: null, watchFailed: false });
  fb()
    .then(({ db, fs }) => {
      if (stopped) return;
      unsub = fs.onSnapshot(
        fs.doc(db, "shares", id),
        (d) => {
          if (!d.exists()) {
            useAppStore.setState({ watching: null, watchFailed: true });
            return;
          }
          const v = d.data() as Omit<SharedLocation, "id">;
          useAppStore.setState({ watching: { ...v, id } });
        },
        () => useAppStore.setState({ watching: null, watchFailed: true }),
      );
    })
    .catch(() => useAppStore.setState({ watchFailed: true }));
  return () => {
    stopped = true;
    unsub();
    useAppStore.setState({ watchingId: null, watching: null, watchFailed: false });
  };
}
