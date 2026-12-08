"use client";

import { useEffect, useState } from "react";
import { Compass, Loader2, LocateFixed, Maximize, Minus, Plus, RotateCcw, RotateCw } from "lucide-react";
import clsx from "clsx";
import { useAppStore } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { getMap } from "@/lib/map/instance";
import { locateMe } from "@/lib/hooks";

function Btn(props: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  const { active, className, ...rest } = props;
  return (
    <button
      {...rest}
      className={clsx(
        "grid size-11 place-items-center rounded-xl transition active:scale-95",
        active ? "chip-active" : "glass text-fg-2 hover:text-fg",
        className,
      )}
    />
  );
}

export default function MapControls() {
  const t = useT();
  const buildings3d = useAppStore((s) => s.buildings3d);
  const setBuildings3d = useAppStore((s) => s.setBuildings3d);
  const locating = useAppStore((s) => s.locating);
  const hasFix = useAppStore((s) => !!s.userLocation);
  const [bearing, setBearing] = useState(0);
  const sheetFull = useAppStore((s) => s.sheetFull);
  const watchingCard = useAppStore((s) => !!s.watchingId);
  const bn = useAppStore((s) => s.lang === "bn");
  const turn = (deg: number) => {
    const map = getMap();
    map?.easeTo({ bearing: map.getBearing() + deg, duration: 350 });
  };

  useEffect(() => {
    const map = getMap();
    if (!map) return;
    const on = () => setBearing(map.getBearing());
    map.on("rotate", on);
    return () => {
      map.off("rotate", on);
    };
  }, []);

  return (
    <div
      className={clsx(
        "absolute right-2.5 top-[calc(max(0.625rem,env(safe-area-inset-top))+60px)] z-20 flex flex-col gap-2 md:right-3 md:top-1/2 md:-translate-y-1/2",
        "transition-opacity duration-200",
        // phones: make room for the live-location card
        watchingCard && "max-md:top-[calc(max(0.625rem,env(safe-area-inset-top))+136px)]",
        sheetFull && "pointer-events-none opacity-0",
      )}
    >
      <Btn active={buildings3d} onClick={() => setBuildings3d(!buildings3d)} title={t("toggle3d")} aria-label={t("toggle3d")}>
        <span className="text-[13px] font-bold">{buildings3d ? "3D" : "2D"}</span>
      </Btn>
      <div className="hidden flex-col gap-2 md:flex">
        <Btn onClick={() => getMap()?.zoomIn()} title={t("zoomIn")} aria-label={t("zoomIn")}>
          <Plus size={18} />
        </Btn>
        <Btn onClick={() => getMap()?.zoomOut()} title={t("zoomOut")} aria-label={t("zoomOut")}>
          <Minus size={18} />
        </Btn>
        {/* Mouse users: turn the map without a right-button drag. */}
        <Btn onClick={() => turn(-30)} title={bn ? "বাঁয়ে ঘোরান" : "Turn left"} aria-label={bn ? "বাঁয়ে ঘোরান" : "Turn left"}>
          <RotateCcw size={17} />
        </Btn>
        <Btn onClick={() => turn(30)} title={bn ? "ডানে ঘোরান" : "Turn right"} aria-label={bn ? "ডানে ঘোরান" : "Turn right"}>
          <RotateCw size={17} />
        </Btn>
      </div>
      <Btn
        onClick={() => getMap()?.easeTo({ bearing: 0, pitch: buildings3d ? 55 : 0 })}
        title={t("resetNorth")}
        aria-label={t("resetNorth")}
      >
        <Compass size={18} style={{ transform: `rotate(${-bearing - 45}deg)` }} />
      </Btn>
      <Btn onClick={() => locateMe()} title={t("myLocation")} aria-label={t("myLocation")} active={hasFix}>
        {locating ? <Loader2 size={18} className="animate-spin" /> : <LocateFixed size={18} />}
      </Btn>
      <Btn
        className="hidden md:grid"
        onClick={() =>
          document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
        }
        title={t("fullscreen")}
        aria-label={t("fullscreen")}
      >
        <Maximize size={17} />
      </Btn>
    </div>
  );
}
