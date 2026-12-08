"use client";

import { useState } from "react";
import {
  BedDouble,
  Bookmark,
  Check,
  Copy,
  Fuel,
  GraduationCap,
  Hospital,
  Landmark,
  Loader2,
  MapPin,
  MoonStar,
  Navigation,
  Pill,
  Share2,
  Utensils,
  X,
} from "lucide-react";
import clsx from "clsx";
import { useAppStore } from "@/lib/store";
import { formatCoord, formatDistance, useT, type DictKey } from "@/lib/i18n";
import { fetchNearby } from "@/lib/geo/client";
import { flyTo, getMap, mapCenter } from "@/lib/map/instance";
import type { NearbyCategory, Place } from "@/lib/types";
import { distance } from "@turf/turf";
import { mapPadding } from "@/lib/ui/viewport";

const CATS: { id: NearbyCategory; icon: typeof Utensils; color: string }[] = [
  { id: "restaurant", icon: Utensils, color: "text-orange-400 bg-orange-500/12" },
  { id: "hospital", icon: Hospital, color: "text-red-400 bg-red-500/12" },
  { id: "pharmacy", icon: Pill, color: "text-emerald-400 bg-emerald-500/12" },
  { id: "atm", icon: Landmark, color: "text-teal-400 bg-teal-500/12" },
  { id: "fuel", icon: Fuel, color: "text-yellow-400 bg-yellow-500/12" },
  { id: "mosque", icon: MoonStar, color: "text-green-400 bg-green-500/12" },
  { id: "school", icon: GraduationCap, color: "text-violet-400 bg-violet-500/12" },
  { id: "hotel", icon: BedDouble, color: "text-fuchsia-400 bg-fuchsia-500/12" },
];

export default function ExplorePanel() {
  const t = useT();
  const lang = useAppStore((s) => s.lang);
  const selected = useAppStore((s) => s.selectedPlace);
  const results = useAppStore((s) => s.results);
  const category = useAppStore((s) => s.nearbyCategory);
  const setNearby = useAppStore((s) => s.setNearby);
  const selectPlace = useAppStore((s) => s.selectPlace);
  const [loadingCat, setLoadingCat] = useState<NearbyCategory | null>(null);

  const runNearby = async (c: NearbyCategory) => {
    if (category === c) {
      setNearby(null, []);
      return;
    }
    const center = mapCenter();
    if (!center) return;
    setLoadingCat(c);
    try {
      const places = await fetchNearby(c, center.lng, center.lat, lang);
      setNearby(c, places);
      if (places.length) {
        const map = getMap();
        const lngs = places.map((p) => p.lng);
        const lats = places.map((p) => p.lat);
        map?.fitBounds(
          [
            [Math.min(...lngs), Math.min(...lats)],
            [Math.max(...lngs), Math.max(...lats)],
          ],
          { padding: mapPadding(), maxZoom: 16 },
        );
      } else {
        useAppStore.getState().showToast(t("noResults"));
      }
    } catch {
      useAppStore.getState().showToast(t("noResults"));
    } finally {
      setLoadingCat(null);
    }
  };

  const center = mapCenter();

  return (
    <div className="flex flex-col gap-4 p-4">
      {selected ? (
        <PlaceCard place={selected} onClose={() => selectPlace(null)} />
      ) : (
        <div className="px-1 pt-1">
          <h2 className="text-lg font-semibold">{t("welcomeTitle")}</h2>
          <p className="mt-1 text-sm text-fg-2">{t("welcomeBody")}</p>
        </div>
      )}

      <div>
        <div className="mb-2 flex items-baseline justify-between px-1">
          <h3 className="text-sm font-semibold">{t("nearby")}</h3>
          <span className="text-[11px] text-fg-3">{t("nearbyHint")}</span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {CATS.map(({ id, icon: Icon, color }) => (
            <button
              key={id}
              onClick={() => runNearby(id)}
              className={clsx(
                "flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-[11px] font-medium transition",
                category === id ? "border-accent bg-accent/10" : "border-line bg-surface-2 hover:bg-surface-3",
              )}
            >
              <span className={clsx("grid size-8 place-items-center rounded-lg", color)}>
                {loadingCat === id ? <Loader2 size={16} className="animate-spin" /> : <Icon size={16} />}
              </span>
              <span className="w-full truncate text-center">{t(id as DictKey)}</span>
            </button>
          ))}
        </div>
      </div>

      {category && results.length > 0 && (
        <div>
          <div className="mb-1 flex items-center justify-between px-1">
            <h3 className="text-sm font-semibold">
              {t("results")} · {t(category as DictKey)}
            </h3>
            <button onClick={() => setNearby(null, [])} className="text-xs text-accent hover:underline">
              {t("clear")}
            </button>
          </div>
          <ul className="flex flex-col">
            {results.map((p) => (
              <li key={p.id}>
                <button
                  onClick={() => {
                    selectPlace(p);
                    flyTo(p.lng, p.lat, 17);
                  }}
                  className={clsx(
                    "flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-surface-3",
                    selected?.id === p.id && "bg-surface-3",
                  )}
                >
                  <span className={`am-poi am-poi-${p.category} shrink-0`} style={{ cursor: "inherit" }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{p.name}</span>
                    {p.address && <span className="block truncate text-xs text-fg-3">{p.address}</span>}
                  </span>
                  {center && (
                    <span className="shrink-0 text-xs text-fg-3">
                      {formatDistance(lang, distance([center.lng, center.lat], [p.lng, p.lat]) * 1000)}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function PlaceCard({ place, onClose }: { place: Place; onClose: () => void }) {
  const t = useT();
  const lang = useAppStore((s) => s.lang);
  const directionsTo = useAppStore((s) => s.directionsTo);
  const directionsFrom = useAppStore((s) => s.directionsFrom);
  const showToast = useAppStore((s) => s.showToast);
  const toggleSaved = useAppStore((s) => s.toggleSaved);
  const isSaved = useAppStore((s) => s.savedPlaces.some((x) => x.id === place.id));
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(`${place.lat.toFixed(6)}, ${place.lng.toFixed(6)}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const share = async () => {
    const url = `${location.origin}/#map=17/${place.lat.toFixed(5)}/${place.lng.toFixed(5)}`;
    if (navigator.share) {
      await navigator.share({ title: place.name, url }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(url);
      showToast(t("linkCopied"));
    }
  };

  return (
    <div className="rounded-2xl border border-line bg-surface-2 p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-rose-500 to-rose-700 text-white">
          <MapPin size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold leading-snug">{place.name || t("unnamed")}</h2>
          {place.address && <p className="text-sm text-fg-2">{place.address}</p>}
          <p className="mt-0.5 text-xs text-fg-3">{formatCoord(lang, place.lat, place.lng)}</p>
        </div>
        <button onClick={onClose} className="text-fg-3 hover:text-fg" aria-label={t("close")}>
          <X size={18} />
        </button>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          onClick={() => directionsTo(place)}
          className="btn-primary flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold md:h-10 md:w-auto md:flex-1"
        >
          <Navigation size={16} /> {t("directionsHere")}
        </button>
        <button
          onClick={() => directionsFrom(place)}
          className="h-11 flex-1 whitespace-nowrap rounded-xl border border-line px-3 text-sm font-medium hover:bg-surface-3 md:h-10 md:flex-none"
        >
          {t("fromHere")}
        </button>
        <button
          onClick={copy}
          className="grid size-11 place-items-center rounded-xl border border-line hover:bg-surface-3 md:size-10"
          title={t("copyCoords")}
          aria-label={t("copyCoords")}
        >
          {copied ? <Check size={16} className="text-ok" /> : <Copy size={16} />}
        </button>
        <button
          onClick={share}
          className="grid size-11 place-items-center rounded-xl border border-line hover:bg-surface-3 md:size-10"
          title={t("share")}
          aria-label={t("share")}
        >
          <Share2 size={16} />
        </button>
        <button
          onClick={() => showToast(t(toggleSaved(place) ? "savedDone" : "removedSaved"))}
          aria-pressed={isSaved}
          className={clsx(
            "grid size-11 place-items-center rounded-xl border border-line hover:bg-surface-3 md:size-10",
            isSaved && "text-accent",
          )}
          title={t("save")}
          aria-label={t("save")}
        >
          <Bookmark size={16} fill={isSaved ? "currentColor" : "none"} />
        </button>
      </div>
    </div>
  );
}
