"use client";

import { useEffect, useMemo, useState } from "react";
import { useAppStore } from "./store";
import { fetchRoutes, parseCoordinates, searchPlaces } from "./geo/client";
import { loadPlaceIndex, placeIndexReady, searchLocal } from "./geo/localSearch";
import { flyTo, mapCenter } from "./map/instance";
import { translate } from "./i18n";
import type { LngLat, Place } from "./types";

/** Re-routes whenever the waypoints or travel mode change. */
export function useRouting() {
  const waypoints = useAppStore((s) => s.waypoints);
  const mode = useAppStore((s) => s.mode);

  useEffect(() => {
    const { setRoutes, setRouteStatus } = useAppStore.getState();
    const first = waypoints[0];
    const last = waypoints[waypoints.length - 1];
    if (!first || !last) {
      setRoutes([]);
      setRouteStatus("idle");
      return;
    }
    const coords: LngLat[] = (waypoints.filter(Boolean) as Place[]).map((p) => [p.lng, p.lat]);
    const ctrl = new AbortController();
    setRouteStatus("loading");
    const timer = setTimeout(() => {
      fetchRoutes(coords, mode, ctrl.signal)
        .then((r) => {
          setRoutes(r);
          setRouteStatus(r.length ? "idle" : "error");
        })
        .catch((e: unknown) => {
          if ((e as Error).name === "AbortError") return;
          setRoutes([]);
          setRouteStatus("error");
        });
    }, 150);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [waypoints, mode]);
}

let watchId: number | null = null;

const LAST_FIX_KEY = "am-last-fix";

/** The last GPS fix from an earlier visit, so the map can open near the user straight away. */
export function lastKnownLocation(): { lng: number; lat: number } | null {
  try {
    const v = JSON.parse(localStorage.getItem(LAST_FIX_KEY) || "null");
    return v && Number.isFinite(v.lng) && Number.isFinite(v.lat) ? { lng: v.lng, lat: v.lat } : null;
  } catch {
    return null;
  }
}

/** Starts live GPS (once) and flies to the first fix. `quiet` skips the error toast. */
export function locateMe(
  opts: { fly?: boolean; quiet?: boolean } = { fly: true },
): Promise<{ lng: number; lat: number } | null> {
  const s = useAppStore.getState();
  if (!("geolocation" in navigator)) {
    if (!opts.quiet) s.showToast(translate(s.lang, "locationUnavailable"));
    return Promise.resolve(null);
  }
  if (s.userLocation && watchId !== null) {
    if (opts.fly) flyTo(s.userLocation.lng, s.userLocation.lat, 16);
    return Promise.resolve(s.userLocation);
  }
  s.setLocating(true);
  return new Promise((resolve) => {
    let first = true;
    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const u = {
          lng: pos.coords.longitude,
          lat: pos.coords.latitude,
          accuracy: pos.coords.accuracy,
          heading: pos.coords.heading !== null && !Number.isNaN(pos.coords.heading) ? pos.coords.heading : null,
          time: pos.timestamp,
          speed: pos.coords.speed,
        };
        const st = useAppStore.getState();
        st.setUserLocation(u);
        if (first) {
          first = false;
          st.setLocating(false);
          try {
            localStorage.setItem(LAST_FIX_KEY, JSON.stringify({ lng: u.lng, lat: u.lat }));
          } catch {}
          if (opts.fly) flyTo(u.lng, u.lat, 16);
          resolve(u);
        }
      },
      (err) => {
        const st = useAppStore.getState();
        st.setLocating(false);
        if (!opts.quiet)
          st.showToast(translate(st.lang, err.code === err.PERMISSION_DENIED ? "locationDenied" : "locationUnavailable"));
        if (watchId !== null) navigator.geolocation.clearWatch(watchId);
        watchId = null;
        resolve(null);
      },
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 },
    );
  });
}

/** Starts the GPS watch again. Phones pause it while the app is in the background
 *  and Chrome does not always resume it on its own. */
export function restartLocationWatch() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  return locateMe({ fly: false, quiet: true });
}

const remoteCache = new Map<string, Place[]>();

/** "Built-in list first" setting from the admin dashboard (on until we hear otherwise). */
let localFirst = true;
let configLoad: Promise<void> | null = null;
function loadSearchConfig() {
  configLoad ??= fetch("/api/config")
    .then((r) => (r.ok ? r.json() : null))
    .then((c: { localFirst?: boolean } | null) => {
      if (c && typeof c.localFirst === "boolean") localFirst = c.localFirst;
    })
    .catch(() => {});
  return configLoad;
}
/** With this many matches in the built-in list, the online search is skipped. */
const LOCAL_ENOUGH = 4;

/** Two results that are the same place (same name, within ~300 m). */
function samePlace(a: Place, b: Place) {
  return a.name.trim().toLowerCase() === b.name.trim().toLowerCase() && Math.abs(a.lat - b.lat) + Math.abs(a.lng - b.lng) < 0.004;
}

/**
 * Place search used by every search box. Matches from the built-in Bangladesh
 * list show instantly; the online geocoder's results (streets, shops, …) are
 * added below as soon as they arrive, and are remembered per query.
 */
export function usePlaceSearch(query: string) {
  const lang = useAppStore((s) => s.lang);
  const [state, setState] = useState<{ key: string; results: Place[] }>({ key: "", results: [] });
  const [indexReady, setIndexReady] = useState(placeIndexReady());
  const q = query.trim();
  const key = `${lang}|${q}`;

  useEffect(() => {
    if (indexReady) return;
    let alive = true;
    loadPlaceIndex().then(() => alive && setIndexReady(true));
    return () => {
      alive = false;
    };
  }, [indexReady]);

  const local = useMemo(
    () => (indexReady && q.length >= 2 && !parseCoordinates(q) ? searchLocal(q, lang, mapCenter()) : []),
    [indexReady, q, lang],
  );
  // Online search costs calls: only when the built-in list has little for this
  // text, and only once typing pauses.
  const [, setConfigTick] = useState(0);
  useEffect(() => {
    let alive = true;
    loadSearchConfig().then(() => alive && setConfigTick(1));
    return () => {
      alive = false;
    };
  }, []);
  const enoughLocal = localFirst && local.length >= LOCAL_ENOUGH;

  useEffect(() => {
    if (q.length < 3 || enoughLocal || remoteCache.has(key)) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      searchPlaces(q, lang, mapCenter(), ctrl.signal)
        .then((results) => {
          remoteCache.set(key, results);
          if (remoteCache.size > 200) remoteCache.delete(remoteCache.keys().next().value as string);
          setState({ key, results });
        })
        .catch((e: unknown) => {
          if ((e as Error).name !== "AbortError") setState({ key, results: [] });
        });
    }, 450);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, lang, key, enoughLocal]);

  if (q.length < 2) return { results: [] as Place[], loading: false };
  const remote = enoughLocal ? [] : (remoteCache.get(key) ?? (state.key === key ? state.results : null));
  const merged = [...local, ...(remote ?? []).filter((r) => !local.some((l) => samePlace(l, r)))].slice(0, 10);
  return { results: merged, loading: remote === null && local.length === 0 && q.length >= 3 };
}
