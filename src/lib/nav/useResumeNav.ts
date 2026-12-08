"use client";

import { useEffect } from "react";
import { myLocationPlace, useAppStore } from "@/lib/store";
import { locateMe } from "@/lib/hooks";
import { translate } from "@/lib/i18n";
import { clearNavSession, loadNavSession } from "./background";

/**
 * If the phone closed the page during a trip (it does that to background tabs),
 * opening the app again carries on navigating to the same place, from where you
 * are now. The notification's "End trip" button stops it from outside the app.
 */
export function useResumeNav() {
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if ((e.data as { type?: string } | null)?.type === "am-stop-nav") useAppStore.getState().stopNav();
    };
    navigator.serviceWorker?.addEventListener("message", onMessage);

    // Opened from the notification's End trip button.
    const params = new URLSearchParams(location.search);
    if (params.has("endtrip")) {
      clearNavSession();
      params.delete("endtrip");
      const q = params.toString();
      history.replaceState(history.state, "", `${location.pathname}${q ? `?${q}` : ""}${location.hash}`);
    }

    const session = loadNavSession();
    let unsub: (() => void) | undefined;
    let cancelled = false;
    if (session && !useAppStore.getState().nav.active) {
      locateMe({ fly: false, quiet: true }).then((u) => {
        if (cancelled || !u || useAppStore.getState().nav.active) return;
        const rest = session.waypoints.slice(1);
        useAppStore.setState({ mode: session.mode, waypoints: [myLocationPlace(u), ...rest], routes: [] });
        // Start as soon as the new route is in.
        const timeout = setTimeout(() => unsub?.(), 30_000);
        unsub = useAppStore.subscribe((s) => {
          if (!s.routes.length) return;
          unsub?.();
          clearTimeout(timeout);
          s.startNav(false);
          // Keep the trip's real start (where and when it began).
          if (session.trip) useAppStore.setState({ navTrip: session.trip });
          s.showToast(translate(s.lang, "navResumed"));
        });
      });
    }
    return () => {
      cancelled = true;
      unsub?.();
      navigator.serviceWorker?.removeEventListener("message", onMessage);
    };
  }, []);
}
