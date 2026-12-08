"use client";

import { Bookmark, Navigation, Trash2, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { flyTo } from "@/lib/map/instance";

export default function SavedPanel() {
  const t = useT();
  const saved = useAppStore((s) => s.savedPlaces);
  const removeSaved = useAppStore((s) => s.removeSaved);
  const openPanel = useAppStore((s) => s.openPanel);
  const selectPlace = useAppStore((s) => s.selectPlace);
  const directionsTo = useAppStore((s) => s.directionsTo);
  const setPanelOpen = useAppStore((s) => s.setPanelOpen);

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Bookmark size={17} className="text-accent" /> {t("saved")}
        </h2>
        <button onClick={() => setPanelOpen(false)} className="text-fg-3 hover:text-fg" aria-label={t("close")}>
          <X size={18} />
        </button>
      </div>

      {saved.length === 0 && <p className="px-1 py-6 text-center text-sm text-fg-3">{t("savedEmpty")}</p>}

      <ul className="flex flex-col">
        {saved.map((p) => (
          <li key={p.id} className="group flex items-center gap-2 rounded-xl px-1 hover:bg-surface-3">
            <button
              onClick={() => {
                openPanel("explore");
                selectPlace(p);
                flyTo(p.lng, p.lat, 16);
              }}
              className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/12 text-accent">
                <Bookmark size={16} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{p.name || t("unnamed")}</span>
                {p.address && <span className="block truncate text-xs text-fg-3">{p.address}</span>}
              </span>
            </button>
            <button
              onClick={() => directionsTo(p)}
              className="grid size-8 shrink-0 place-items-center rounded-lg text-fg-3 hover:text-accent"
              title={t("directionsHere")}
              aria-label={t("directionsHere")}
            >
              <Navigation size={15} />
            </button>
            <button
              onClick={() => removeSaved(p.id)}
              className="grid size-8 shrink-0 place-items-center rounded-lg text-fg-3 hover:text-danger"
              title={t("remove")}
              aria-label={t("remove")}
            >
              <Trash2 size={15} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
