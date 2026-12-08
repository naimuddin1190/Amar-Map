"use client";

import { Building2, Mountain, X } from "lucide-react";
import clsx from "clsx";
import { useAppStore } from "@/lib/store";
import { useT, type DictKey } from "@/lib/i18n";
import { fitBounds, flyTo, getMap } from "@/lib/map/instance";
import type { Basemap } from "@/lib/types";
import { BD_BOUNDS } from "@/lib/geo/client";

const STYLES: { id: Basemap; label: DictKey; swatch: string }[] = [
  { id: "satellite", label: "styleSatellite", swatch: "linear-gradient(135deg,#2f4a2a,#5f6f3c 45%,#8a7f5c 70%,#3c5f7a)" },
  { id: "auto", label: "styleAuto", swatch: "linear-gradient(135deg,#0d1321 50%,#e9eef6 50%)" },
  { id: "streets", label: "styleStreets", swatch: "linear-gradient(135deg,#f6efe3,#cfe3c4 60%,#a7cbe8)" },
  { id: "light", label: "styleLight", swatch: "linear-gradient(135deg,#ffffff,#e5e7eb)" },
  { id: "dark", label: "styleDark", swatch: "linear-gradient(135deg,#0b1220,#1f2a44)" },
];

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={clsx("relative h-6 w-11 shrink-0 rounded-full transition", on ? "bg-accent" : "bg-surface-3")}
    >
      <span className={clsx("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", on ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}

export default function LayersPanel() {
  const t = useT();
  const basemap = useAppStore((s) => s.basemap);
  const setBasemap = useAppStore((s) => s.setBasemap);
  const buildings3d = useAppStore((s) => s.buildings3d);
  const setBuildings3d = useAppStore((s) => s.setBuildings3d);
  const terrain = useAppStore((s) => s.terrain);
  const setTerrain = useAppStore((s) => s.setTerrain);
  const satBuildings = useAppStore((s) => s.satBuildings);
  const setSatBuildings = useAppStore((s) => s.setSatBuildings);
  const setPanelOpen = useAppStore((s) => s.setPanelOpen);
  const bdHighlight = useAppStore((s) => s.bdHighlight);
  const setBdHighlight = useAppStore((s) => s.setBdHighlight);

  return (
    <div className="flex flex-col gap-5 p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">{t("layers")}</h2>
        <button onClick={() => setPanelOpen(false)} className="text-fg-3 hover:text-fg" aria-label={t("close")}>
          <X size={18} />
        </button>
      </div>

      <div>
        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-fg-3">{t("basemap")}</h3>
        <div className="grid grid-cols-3 gap-2">
          {STYLES.map((s) => (
            <button
              key={s.id}
              onClick={() => setBasemap(s.id)}
              className={clsx(
                "flex flex-col items-center gap-1.5 rounded-xl border p-2 text-xs font-medium transition",
                basemap === s.id ? "border-accent bg-accent/10" : "border-line hover:bg-surface-3",
              )}
            >
              <span className="h-10 w-full rounded-lg border border-line" style={{ background: s.swatch }} />
              {t(s.label)}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-fg-3">{t("satelliteNote")}</p>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-3">
          <span className="grid size-[18px] place-items-center">
            <span className="size-3 rounded-full bg-emerald-500 ring-2 ring-rose-500" />
          </span>
          <span className="flex-1">
            <span className="block text-sm font-medium">{t("bdHighlight")}</span>
            <button
              onClick={() => {
                setBdHighlight(true);
                fitBounds(BD_BOUNDS, { padding: 60, pitch: 0, bearing: 0, duration: 2200 });
              }}
              className="text-left text-[11px] text-accent hover:underline"
            >
              {t("showBangladesh")}
            </button>
          </span>
          <Toggle on={bdHighlight} onChange={setBdHighlight} label={t("bdHighlight")} />
        </div>
        <label className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-3">
          <Building2 size={18} className="text-accent" />
          <span className="flex-1 text-sm font-medium">{t("buildings3d")}</span>
          <Toggle on={buildings3d} onChange={setBuildings3d} label={t("buildings3d")} />
        </label>
        {basemap === "satellite" && buildings3d && (
          <label className="-mt-1 ml-6 flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-3">
            <span className="flex-1">
              <span className="block text-sm font-medium">{t("satBuildings")}</span>
              <span className="block text-[11px] text-fg-3">{t("satBuildingsHint")}</span>
            </span>
            <Toggle on={satBuildings} onChange={setSatBuildings} label={t("satBuildings")} />
          </label>
        )}
        <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-3">
          <Mountain size={18} className="text-emerald-400" />
          <span className="flex-1">
            <span className="block text-sm font-medium">{t("terrain")}</span>
            <button
              onClick={() => {
                setTerrain(true);
                flyTo(92.3, 21.98, 11.5);
                getMap()?.easeTo({ pitch: 65, bearing: 30 });
              }}
              className="text-left text-[11px] text-accent hover:underline"
            >
              {t("terrainHint")}
            </button>
          </span>
          <Toggle on={terrain} onChange={setTerrain} label={t("terrain")} />
        </div>
      </div>
    </div>
  );
}
