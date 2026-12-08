"use client";

import { useState } from "react";
import clsx from "clsx";
import { Bookmark, ChevronRight, Navigation, Route as RouteIcon, Trash2, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { formatDistance, formatDuration, useT } from "@/lib/i18n";
import { flyTo } from "@/lib/map/instance";
import { placeLabel, tripTime } from "@/lib/trips";
import { shareOnWhatsApp } from "@/lib/tripImage";
import WhatsAppIcon from "../trips/WhatsAppIcon";
import { useFeatures } from "@/lib/features";

export default function SavedPanel() {
  const t = useT();
  const lang = useAppStore((s) => s.lang);
  const saved = useAppStore((s) => s.savedPlaces);
  const trips = useAppStore((s) => s.trips);
  const user = useAppStore((s) => s.user);
  const removeSaved = useAppStore((s) => s.removeSaved);
  const openPanel = useAppStore((s) => s.openPanel);
  const selectPlace = useAppStore((s) => s.selectPlace);
  const directionsTo = useAppStore((s) => s.directionsTo);
  const setPanelOpen = useAppStore((s) => s.setPanelOpen);
  const [tabState, setTab] = useState<"places" | "trips">("places");
  const tripsOn = useFeatures((f) => f.trips);
  const tab = tripsOn ? tabState : "places";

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

      {tripsOn && <div className="grid grid-cols-2 gap-1 rounded-2xl bg-surface-3 p-1" role="tablist">
        {(["places", "trips"] as const).map((id) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={clsx(
              "flex h-9 items-center justify-center gap-1.5 rounded-xl text-[13.5px] font-semibold transition",
              tab === id ? "bg-surface-solid text-fg shadow-sm" : "text-fg-3 hover:text-fg",
            )}
          >
            {id === "places" ? <Bookmark size={15} /> : <RouteIcon size={15} />}
            {t(id)}
            <span className="rounded-full bg-accent/12 px-1.5 text-[11px] text-accent">{id === "places" ? saved.length : trips.length}</span>
          </button>
        ))}
      </div>}

      {tab === "places" && (
        <>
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
        </>
      )}

      {tab === "trips" && (
        <>
          {!user && <p className="rounded-xl bg-accent/8 px-3 py-2 text-[12.5px] text-fg-2">{t("tripsLoginNote")}</p>}
          {trips.length === 0 && <p className="px-1 py-6 text-center text-sm text-fg-3">{t("tripsEmpty")}</p>}
          <ul className="flex flex-col gap-2">
            {trips.map((trip) => (
              <li key={trip.id} className="overflow-hidden rounded-2xl border border-line bg-surface-2">
                <button onClick={() => useAppStore.getState().setTripView(trip)} className="flex w-full items-center gap-3 p-3 text-left hover:bg-surface-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-emerald-500 to-sky-500 text-white">
                    <RouteIcon size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold">
                      {placeLabel(lang, trip.from)} → {placeLabel(lang, trip.to)}
                    </span>
                    <span className="block truncate text-[12px] text-fg-3">
                      {new Date(trip.arrivedAt).toLocaleDateString(lang === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "short" })} ·{" "}
                      {tripTime(lang, trip.startedAt)} · {formatDistance(lang, trip.distanceM)} · {formatDuration(lang, trip.durationS)}
                    </span>
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-fg-3" />
                </button>
                <div className="flex border-t border-line">
                  <button
                    onClick={() => shareOnWhatsApp(lang, trip, useAppStore.getState().showToast)}
                    className="flex h-9 flex-1 items-center justify-center gap-1.5 text-[12.5px] font-semibold text-[#1da851] hover:bg-surface-3"
                  >
                    <WhatsAppIcon size={15} /> {t("sendWhatsApp")}
                  </button>
                  <button
                    onClick={() => useAppStore.getState().removeTrip(trip.id)}
                    className="flex h-9 flex-1 items-center justify-center gap-1.5 border-l border-line text-[12.5px] font-semibold text-fg-3 hover:bg-surface-3 hover:text-danger"
                  >
                    <Trash2 size={14} /> {t("remove")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
