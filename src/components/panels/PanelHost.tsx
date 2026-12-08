"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { useAppStore } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { haptic, setBottomInset, useIsMobile } from "@/lib/ui/viewport";
import ExplorePanel from "./ExplorePanel";
import DirectionsPanel from "./DirectionsPanel";
import LayersPanel from "./LayersPanel";
import MeasurePanel from "./MeasurePanel";
import SavedPanel from "./SavedPanel";

type Snap = "peek" | "half" | "full";
const ORDER: Snap[] = ["peek", "half", "full"];
/** Space the bottom bar takes (bar + gaps), not counting the safe area. */
const BAR = 78;
const PEEK = 148;

function useViewportHeight() {
  const [h, setH] = useState(() => window.innerHeight);
  useEffect(() => {
    const on = () => setH(window.visualViewport?.height ?? window.innerHeight);
    window.addEventListener("resize", on);
    window.visualViewport?.addEventListener("resize", on);
    return () => {
      window.removeEventListener("resize", on);
      window.visualViewport?.removeEventListener("resize", on);
    };
  }, []);
  return h;
}

/** Floating card on desktop; a draggable bottom sheet on phones. */
export default function PanelHost() {
  const mobile = useIsMobile();
  const panel = useAppStore((s) => s.panel);
  const open = useAppStore((s) => s.panelOpen);
  const navigating = useAppStore((s) => s.nav.active);
  const placeId = useAppStore((s) => s.selectedPlace?.id ?? "");
  const setPanelOpen = useAppStore((s) => s.setPanelOpen);
  const t = useT();
  const vh = useViewportHeight();

  // The sheet goes back to half height whenever its content changes.
  // Fresh "how far" rings: drop to peek so the map shows them.
  const reachReady = useAppStore((s) => (s.reach?.status === "ready" ? s.reach.mode : ""));
  const contentKey = `${panel}|${placeId}|${reachReady}`;
  const defaultSnap: Snap = reachReady && panel === "explore" ? "peek" : "half";
  const [snapState, setSnapState] = useState<{ key: string; snap: Snap }>({ key: contentKey, snap: defaultSnap });
  const snap = snapState.key === contentKey ? snapState.snap : defaultSnap;
  const setSnap = (s: Snap) => setSnapState({ key: contentKey, snap: s });

  const [dragH, setDragH] = useState<number | null>(null);
  const drag = useRef<{ y: number; h: number; t: number; lastY: number; lastT: number; moved: boolean } | null>(null);

  // Room between the top bar and the bottom bar.
  const avail = Math.max(PEEK + 40, vh - BAR - 84);
  const heights: Record<Snap, number> = {
    peek: PEEK,
    half: Math.min(avail, Math.max(300, Math.round(vh * 0.48))),
    full: avail,
  };
  const height = dragH ?? heights[snap];
  const shown = open && !navigating;

  useEffect(() => {
    if (!mobile) {
      setBottomInset(0);
      return;
    }
    setBottomInset(shown ? heights[snap] + BAR : BAR);
  }, [mobile, shown, snap, heights[snap]]); // eslint-disable-line react-hooks/exhaustive-deps

  const setSheetFull = useAppStore((s) => s.setSheetFull);
  const isFull = mobile && shown && snap === "full";
  useEffect(() => {
    setSheetFull(isFull);
  }, [isFull, setSheetFull]);

  if (!shown) return null;

  const content = (
    <>
      {panel === "explore" && <ExplorePanel />}
      {panel === "directions" && <DirectionsPanel />}
      {panel === "layers" && <LayersPanel />}
      {panel === "measure" && <MeasurePanel />}
      {panel === "saved" && <SavedPanel />}
    </>
  );

  if (!mobile) {
    return (
      <section className="glass scroll-thin absolute left-[100px] top-[76px] z-20 max-h-[calc(100%-112px)] w-[400px] overflow-y-auto rounded-2xl">
        {content}
      </section>
    );
  }

  const onDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const now = performance.now();
    drag.current = { y: e.clientY, h: height, t: now, lastY: e.clientY, lastT: now, moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dy = d.y - e.clientY;
    if (Math.abs(dy) > 4) d.moved = true;
    if (!d.moved) return;
    d.lastY = e.clientY;
    d.lastT = performance.now();
    // Rubber-band a little past the ends.
    let h = d.h + dy;
    if (h > heights.full) h = heights.full + (h - heights.full) * 0.25;
    if (h < 60) h = 60 - (60 - h) * 0.25;
    setDragH(h);
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) {
      // Tap on the handle: step the sheet open, or back to half from full.
      setSnap(snap === "full" ? "half" : ORDER[ORDER.indexOf(snap) + 1]);
      haptic();
      return;
    }
    const h = dragH ?? d.h;
    const dt = Math.max(1, performance.now() - d.lastT);
    const v = (d.lastY - e.clientY) / dt; // px/ms, + means upward (mostly 0 at release)
    const total = (d.y - e.clientY) / Math.max(1, performance.now() - d.t);
    const flick = Math.abs(total) > 0.6 ? Math.sign(total) : Math.abs(v) > 0.6 ? Math.sign(v) : 0;
    setDragH(null);

    // Pulled well below the peek height: close the sheet.
    if (h < PEEK * 0.7 && flick <= 0) {
      setPanelOpen(false);
      haptic();
      return;
    }
    let next: Snap;
    if (flick !== 0) {
      const above = ORDER.filter((s) => heights[s] > h + 1);
      const below = ORDER.filter((s) => heights[s] < h - 1);
      if (flick > 0) next = above[0] ?? "full";
      else if (below.length) next = below[below.length - 1];
      else {
        setPanelOpen(false);
        haptic();
        return;
      }
    } else {
      next = ORDER.reduce((a, b) => (Math.abs(heights[b] - h) < Math.abs(heights[a] - h) ? b : a));
    }
    if (next !== snap) haptic();
    setSnap(next);
  };

  return (
    <section
      className={clsx(
        "glass absolute inset-x-2 z-[25] flex flex-col overflow-hidden rounded-[22px]",
        "bottom-[calc(78px+env(safe-area-inset-bottom))]",
        dragH === null && "transition-[height] duration-300 ease-[cubic-bezier(.2,.9,.25,1)]",
      )}
      style={{ height }}
      aria-label={t(panel)}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={t("resizePanel")}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") setSnap(ORDER[Math.min(2, ORDER.indexOf(snap) + 1)]);
          if (e.key === "ArrowDown") setSnap(ORDER[Math.max(0, ORDER.indexOf(snap) - 1)]);
        }}
        className="flex h-6 shrink-0 cursor-grab touch-none select-none items-center justify-center active:cursor-grabbing"
      >
        <span className="h-[5px] w-10 rounded-full bg-fg-3/50" />
      </div>
      <div className={clsx("scroll-thin min-h-0 flex-1 overscroll-contain -mt-2", snap === "peek" && dragH === null ? "overflow-hidden" : "overflow-y-auto")}>
        {content}
      </div>
    </section>
  );
}
