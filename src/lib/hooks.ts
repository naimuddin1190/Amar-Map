"use client";

import { useEffect, useState } from "react";
import { useAppStore } from "./store";
import { fetchRoutes, searchPlaces } from "./geo/client";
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

/** Debounced place search used by every search box. */
export function usePlaceSearch(query: string) {
  const lang = useAppStore((s) => s.lang);
  // Results are stored with the query that produced them, so a stale or
  // too-short query simply shows nothing and "loading" is derived.
  const [state, setState] = useState<{ key: string; results: Place[] }>({ key: "", results: [] });
  const q = query.trim();
  const key = `${lang}|${q}`;

  useEffect(() => {
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      searchPlaces(q, lang, mapCenter(), ctrl.signal)
        .then((results) => setState({ key, results }))
        .catch((e: unknown) => {
          if ((e as Error).name !== "AbortError") setState({ key, results: [] });
        });
    }, 320);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, lang, key]);

  if (q.length < 2) return { results: [] as Place[], loading: false };
  return { results: state.key === key ? state.results : [], loading: state.key !== key };
}
