"use client";

import { Bike, Bus, Car, Footprints, TrainFront, type LucideIcon } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { placeLabel, tripRows } from "@/lib/trips";
import type { TravelMode, TripRecord } from "@/lib/types";

const MODE_ICON: Record<TravelMode, LucideIcon> = {
  car: Car,
  motorcycle: Bike,
  cng: Car,
  bus: Bus,
  train: TrainFront,
  bike: Bike,
  walk: Footprints,
};

/** From → (stops) → to, then the trip's numbers in a tidy grid. */
export default function TripDetails({ trip }: { trip: TripRecord }) {
  const t = useT();
  const lang = useAppStore((s) => s.lang);
  const rows = tripRows(lang, trip);
  const [date, ...rest] = rows;
  const ModeIcon = MODE_ICON[trip.mode];
  const stop = (dot: string, label: string, name: string, last = false) => (
    <li className="relative flex gap-3 pb-3 last:pb-0">
      {!last && <span className="absolute left-[7px] top-5 h-[calc(100%-14px)] w-0.5 bg-gradient-to-b from-fg-3/40 to-fg-3/10" />}
      <span className={`mt-1 size-4 shrink-0 rounded-full border-[3px] ${dot}`} />
      <span className="min-w-0">
        <span className="block text-[11px] font-medium uppercase tracking-wide text-fg-3">{label}</span>
        <span className="block text-[15px] font-semibold leading-snug">{name}</span>
      </span>
    </li>
  );

  return (
    <div className="flex flex-col gap-3">
      <ul className="rounded-2xl border border-line bg-surface-2 p-3.5">
        {stop("border-emerald-500 bg-white", t("tripFrom"), placeLabel(lang, trip.from))}
        {trip.stops.map((s, i) => (
          <div key={i}>{stop("border-slate-400 bg-white", t("tripVia"), placeLabel(lang, s))}</div>
        ))}
        {stop("border-rose-500 bg-white", t("tripTo"), placeLabel(lang, trip.to), true)}
      </ul>

      <div className="flex items-center gap-2 rounded-xl bg-accent/10 px-3 py-2 text-[13px] font-medium text-accent">
        <ModeIcon size={16} className="shrink-0" />
        <span className="truncate">{date[1]}</span>
      </div>

      <dl className="grid grid-cols-2 gap-2">
        {rest.map(([k, v]) => (
          <div key={k} className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
            <dt className="text-[11px] font-medium text-fg-3">{k}</dt>
            <dd className="mt-0.5 text-[15px] font-bold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
