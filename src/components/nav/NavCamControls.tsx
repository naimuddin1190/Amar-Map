"use client";

import { Minus, Plus, RotateCcw, RotateCw } from "lucide-react";
import clsx from "clsx";
import { useAppStore } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { getMap } from "@/lib/map/instance";
import { haptic } from "@/lib/ui/viewport";

/** Chase-camera tilts the tilt button steps through: low behind the car, higher, straight down. */
const TILTS = [66, 45, 0];

/**
 * Zoom, tilt and turn buttons while navigating, for mice and for anyone who
 * would rather tap than pinch. Following the car, they change the chase
 * camera; once the map has been moved away, they work the map directly.
 */
export default function NavCamControls() {
  const t = useT();
  const following = useAppStore((s) => s.navFollow);
  const bn = useAppStore((s) => s.lang === "bn");
  const cam = useAppStore((s) => s.navCam);
  const setNavCam = useAppStore((s) => s.setNavCam);

  const zoom = (d: number) => {
    haptic(10);
    if (following) setNavCam({ dz: Math.max(-5, Math.min(2, cam.dz + d)) });
    else if (d > 0) getMap()?.zoomIn();
    else getMap()?.zoomOut();
  };
  const tilt = () => {
    haptic(10);
    const now = following ? cam.pitch : getMap()?.getPitch() ?? 0;
    // Next step down from the current angle, back to the top after straight down.
    const next = TILTS.find((p) => p < now - 2) ?? TILTS[0];
    if (following) setNavCam({ pitch: next });
    else getMap()?.easeTo({ pitch: next, duration: 400 });
  };
  const turn = (deg: number) => {
    const map = getMap();
    if (!map) return;
    haptic(10);
    map.easeTo({ bearing: map.getBearing() + deg, duration: 350 });
  };
  const flat = (following ? cam.pitch : 66) < 10;

  const btn =
    "grid size-12 place-items-center rounded-2xl bg-surface-solid/95 text-fg-2 shadow-lg ring-1 ring-line backdrop-blur transition hover:text-fg active:scale-95";
  return (
    <div className="absolute right-2.5 top-1/2 z-30 flex -translate-y-1/2 flex-col gap-2 md:right-4">
      <button onClick={() => zoom(0.7)} className={btn} title={t("zoomIn")} aria-label={t("zoomIn")}>
        <Plus size={20} />
      </button>
      <button onClick={() => zoom(-0.7)} className={btn} title={t("zoomOut")} aria-label={t("zoomOut")}>
        <Minus size={20} />
      </button>
      <button onClick={tilt} className={clsx(btn, "text-[13px] font-bold")} title={t("toggle3d")} aria-label={t("toggle3d")}>
        {flat ? "2D" : "3D"}
      </button>
      {/* Turning the map leaves the chase camera, which always faces the road. */}
      {!following && (
        <>
          <button onClick={() => turn(-30)} className={btn} title={bn ? "বাঁয়ে ঘোরান" : "Turn left"} aria-label={bn ? "বাঁয়ে ঘোরান" : "Turn left"}>
            <RotateCcw size={18} />
          </button>
          <button onClick={() => turn(30)} className={btn} title={bn ? "ডানে ঘোরান" : "Turn right"} aria-label={bn ? "ডানে ঘোরান" : "Turn right"}>
            <RotateCw size={18} />
          </button>
        </>
      )}
    </div>
  );
}
