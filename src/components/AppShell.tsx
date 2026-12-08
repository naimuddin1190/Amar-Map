"use client";

import { useEffect, useState } from "react";
import { useAppStore } from "@/lib/store";
import { useRouting } from "@/lib/hooks";
import { useT } from "@/lib/i18n";
import MapView from "./map/MapView";
import MapControls from "./map/MapControls";
import TopBar from "./TopBar";
import SideRail from "./SideRail";
import PanelHost from "./panels/PanelHost";
import Toast from "./Toast";
import NavigationHUD from "./nav/NavigationHUD";
import AccountSheet from "./account/AccountSheet";
import WatchCard from "./account/WatchCard";
import { initAuth } from "@/lib/firebase/auth";
import { watchShare } from "@/lib/firebase/live";
import { useResumeNav } from "@/lib/nav/useResumeNav";
import { watchFeatures } from "@/lib/features";
import ArrivalSheet from "./trips/ArrivalSheet";
import TripReceipt from "./trips/TripReceipt";

export default function AppShell() {
  const theme = useAppStore((s) => s.theme);
  const lang = useAppStore((s) => s.lang);
  const navigating = useAppStore((s) => s.nav.active);
  const t = useT();
  useRouting();
  useResumeNav();

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => initAuth(), []);
  useEffect(() => watchFeatures(), []);

  // A shared live-location link: /?live=<id>
  const [liveId, setLiveId] = useState(() => new URLSearchParams(location.search).get("live"));
  useEffect(() => {
    if (!liveId) return;
    return watchShare(liveId);
  }, [liveId]);
  const closeWatch = () => {
    const u = new URL(location.href);
    u.searchParams.delete("live");
    history.replaceState(null, "", u);
    setLiveId(null);
  };

  useEffect(() => {
    // Service worker only in production builds; in dev it would cache stale code.
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  return (
    <main className="fixed inset-0 overflow-hidden bg-bg text-fg">
      <MapView />
      {/* soft vignette so floating UI reads well on any basemap */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-bg/80 to-transparent" />
      {!navigating && <TopBar />}
      <SideRail />
      <PanelHost />
      {!navigating && <MapControls />}
      {!navigating && liveId && <WatchCard onClose={closeWatch} />}
      <NavigationHUD />
      <ArrivalSheet />
      <TripReceipt />
      <AccountSheet />
      <Toast />
      <footer className="pointer-events-none absolute bottom-0 left-0 right-0 hidden justify-between px-4 py-1.5 text-[11px] text-fg-3 md:flex">
        <span className="pointer-events-auto">
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="hover:text-fg">
            {t("attribution")}
          </a>
        </span>
        <span>AmarMap · MapLibre GL</span>
      </footer>
    </main>
  );
}
