"use client";

import clsx from "clsx";
import { useAppStore } from "@/lib/store";
import ExplorePanel from "./ExplorePanel";
import DirectionsPanel from "./DirectionsPanel";
import LayersPanel from "./LayersPanel";
import MeasurePanel from "./MeasurePanel";
import SavedPanel from "./SavedPanel";

/** Floating card on desktop, bottom sheet on phones. */
export default function PanelHost() {
  const panel = useAppStore((s) => s.panel);
  const open = useAppStore((s) => s.panelOpen);
  const navigating = useAppStore((s) => s.nav.active);
  if (!open || navigating) return null;

  return (
    <section
      className={clsx(
        "glass scroll-thin absolute z-20 overflow-y-auto",
        "inset-x-2 bottom-[76px] max-h-[48vh] rounded-2xl",
        "md:inset-x-auto md:bottom-auto md:left-[100px] md:top-[76px] md:max-h-[calc(100%-112px)] md:w-[400px]",
      )}
    >
      {panel === "explore" && <ExplorePanel />}
      {panel === "directions" && <DirectionsPanel />}
      {panel === "layers" && <LayersPanel />}
      {panel === "measure" && <MeasurePanel />}
      {panel === "saved" && <SavedPanel />}
    </section>
  );
}
