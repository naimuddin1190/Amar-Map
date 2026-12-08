"use client";

import { Bookmark, Compass, Layers, Navigation, Radar, Ruler } from "lucide-react";
import clsx from "clsx";
import { useAppStore } from "@/lib/store";
import { useT, type DictKey } from "@/lib/i18n";
import type { PanelId } from "@/lib/types";
import { haptic } from "@/lib/ui/viewport";
import { useFeatures } from "@/lib/features";

const ITEMS: { id: PanelId | "live"; icon: typeof Compass; label: DictKey; soon?: boolean }[] = [
  { id: "explore", icon: Compass, label: "explore" },
  { id: "directions", icon: Navigation, label: "directions" },
  { id: "measure", icon: Ruler, label: "measure" },
  { id: "saved", icon: Bookmark, label: "saved" },
  { id: "layers", icon: Layers, label: "layers" },
  { id: "live", icon: Radar, label: "liveTracking", soon: true },
];

export default function SideRail() {
  const t = useT();
  const panel = useAppStore((s) => s.panel);
  const panelOpen = useAppStore((s) => s.panelOpen);
  const openPanel = useAppStore((s) => s.openPanel);
  const setPanelOpen = useAppStore((s) => s.setPanelOpen);
  const navigating = useAppStore((s) => s.nav.active);
  const f = useFeatures();
  if (navigating) return null;
  const shown = (id: string) => (id === "explore" || id === "live" ? true : f[id as "directions" | "measure" | "saved" | "layers"]);

  return (
    <nav
      className={clsx(
        "glass absolute z-20 flex",
        // mobile: bottom bar · desktop: left rail
        "inset-x-2 bottom-2 justify-around rounded-2xl p-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]",
        "md:inset-x-auto md:bottom-auto md:left-3 md:top-[76px] md:w-[78px] md:flex-col md:justify-start md:gap-1 md:p-2",
      )}
    >
      {ITEMS.filter((i) => shown(i.id)).map(({ id, icon: Icon, label, soon }) => {
        const active = !soon && panel === id && panelOpen;
        return (
          <button
            key={id}
            disabled={soon}
            onClick={() => {
              if (soon) return;
              haptic(8);
              if (active) setPanelOpen(false);
              else openPanel(id as PanelId);
            }}
            title={soon ? `${t(label)} · ${t("soon")}` : t(label)}
            className={clsx(
              "relative flex min-h-12 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[11px] md:text-[10.5px] font-medium transition md:flex-none md:py-2.5",
              active ? "chip-active" : "text-fg-2 hover:bg-surface-3 hover:text-fg",
              soon && "hidden cursor-not-allowed opacity-45 hover:bg-transparent md:flex",
              "active:scale-95",
            )}
          >
            <Icon size={19} strokeWidth={2} />
            <span className="w-full truncate text-center leading-tight">{t(label)}</span>
            {soon && (
              <span className="absolute right-1 top-1 hidden rounded bg-surface-3 px-1 text-[8px] leading-3 text-fg-3 md:block">
                {t("soon")}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
