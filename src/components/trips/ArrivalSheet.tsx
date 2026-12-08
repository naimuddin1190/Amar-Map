"use client";

import { useEffect, useState } from "react";
import { BookmarkCheck, Check, Clock3, LogIn, Undo2, X } from "lucide-react";
import { distance } from "@turf/turf";
import { useAppStore } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { reverseGeocode } from "@/lib/geo/client";
import { placeLabel } from "@/lib/trips";
import TripDetails from "./TripDetails";
import TripActions from "./TripActions";
import { useFeatures } from "@/lib/features";

/** Shown when a trip ends: what the trip was, save it, and the way back. */
export default function ArrivalSheet() {
  const t = useT();
  const lang = useAppStore((s) => s.lang);
  const arrival = useAppStore((s) => s.arrival);
  const user = useAppStore((s) => s.user);
  const saved = useAppStore((s) => (arrival ? s.trips.some((x) => x.id === arrival.id) : false));
  const [backLater, setBackLater] = useState(false);
  const tripsOn = useFeatures((f) => f.trips);

  // "My location" has no name: look up the area where the trip began.
  const fromId = arrival?.id;
  const needName = !!arrival && !arrival.from.name;
  useEffect(() => {
    if (!needName || !fromId) return;
    const a = useAppStore.getState().arrival;
    if (!a) return;
    reverseGeocode(a.from.lng, a.from.lat, lang)
      .then((p) => {
        const cur = useAppStore.getState().arrival;
        if (!p?.name || cur?.id !== fromId) return;
        useAppStore.setState({ arrival: { ...cur, from: { ...cur.from, name: p.name, address: p.address } } });
      })
      .catch(() => {});
  }, [needName, fromId, lang]);

  if (!arrival) return null;
  const s = useAppStore.getState();
  const close = () => {
    setBackLater(false);
    s.setArrival(null);
  };
  const save = () => {
    s.saveTrip(arrival);
    s.showToast(t("tripSaved"));
  };
  // Way back only makes sense if the trip actually went somewhere.
  const canGoBack =
    distance([arrival.from.lng, arrival.from.lat], [arrival.to.lng, arrival.to.lat], { units: "meters" }) > 150;
  const back = { ...arrival.from, id: `back-${arrival.id}`, isMyLocation: undefined, name: placeLabel(lang, arrival.from) };

  return (
    <div className="fixed inset-0 z-[45] flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={t("arrivedTitle")}>
      <button className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" aria-label={t("close")} onClick={close} />
      <div className="scroll-thin relative max-h-[94dvh] w-full overflow-y-auto overscroll-contain rounded-t-[28px] bg-surface-solid pb-[max(1rem,env(safe-area-inset-bottom))] shadow-panel animate-[am-sheet-in_.32s_cubic-bezier(.2,.9,.25,1)] md:w-[460px] md:rounded-[28px] md:pb-5">
        {/* hero */}
        <div className="relative overflow-hidden bg-gradient-to-br from-emerald-500 via-teal-500 to-sky-500 px-5 pb-6 pt-5 text-white">
          <div className="pointer-events-none absolute -right-12 -top-14 size-48 rounded-full bg-white/12" />
          <div className="pointer-events-none absolute -bottom-20 -left-10 size-40 rounded-full bg-white/10" />
          <button onClick={close} className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-white/15 hover:bg-white/25" aria-label={t("close")}>
            <X size={18} />
          </button>
          <div className="relative flex items-center gap-4">
            <span className="grid size-16 shrink-0 place-items-center rounded-full bg-white text-emerald-600 shadow-[0_10px_30px_-8px_rgba(0,0,0,.35)] animate-[am-pop_.5s_cubic-bezier(.2,1.4,.4,1)]">
              <Check size={36} strokeWidth={3} />
            </span>
            <div className="min-w-0">
              <h2 className="text-[22px] font-bold leading-tight">{t("arrivedTitle")}</h2>
              <p className="mt-0.5 line-clamp-2 text-[14px] font-medium text-white/90">{placeLabel(lang, arrival.to)}</p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4 p-4">
          <TripDetails trip={arrival} />

          {/* save */}
          {!tripsOn ? (
            <button onClick={close} className="btn-primary h-12 rounded-2xl text-[15px] font-semibold">
              {t("done")}
            </button>
          ) : saved ? (
            <div className="flex flex-col gap-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/8 p-3">
              <span className="flex items-center gap-2 text-[14px] font-semibold text-emerald-600 dark:text-emerald-400">
                <BookmarkCheck size={18} /> {t("tripSaved")}
              </span>
              <TripActions trip={arrival} />
            </div>
          ) : (
            <div className="flex gap-2">
              {user ? (
                <button onClick={save} className="btn-primary flex h-12 flex-[1.4] items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold active:scale-[.98]">
                  <BookmarkCheck size={18} /> {t("saveTrip")}
                </button>
              ) : (
                <button
                  onClick={() => s.setAccountOpen(true)}
                  className="btn-primary flex h-12 flex-[1.4] items-center justify-center gap-2 rounded-2xl px-2 text-[14px] font-semibold active:scale-[.98]"
                >
                  <LogIn size={18} /> {t("loginToSave")}
                </button>
              )}
              <button onClick={close} className="h-12 flex-1 rounded-2xl border border-line text-[14.5px] font-semibold text-fg-2 hover:bg-surface-3 active:scale-[.98]">
                {t("noSaveTrip")}
              </button>
            </div>
          )}

          {/* the way back */}
          {canGoBack && (
            <div className="rounded-2xl border border-line bg-gradient-to-br from-accent/8 to-accent-2/8 p-3.5">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
                  <Undo2 size={20} />
                </span>
                <div className="min-w-0">
                  <div className="text-[15px] font-bold">{t("goBackQ")}</div>
                  <div className="text-[12.5px] text-fg-2">{t("goBackHint")}</div>
                </div>
              </div>
              {backLater ? (
                <p className="mt-3 flex items-center gap-2 rounded-xl bg-surface-solid px-3 py-2.5 text-[13px] font-medium text-fg-2">
                  <Clock3 size={16} className="shrink-0 text-accent" /> {t("returnLaterSaved")}
                </p>
              ) : (
                <div className="mt-3 flex gap-2">
                  <button
                    onClick={() => s.goBackTo(back)}
                    className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent text-[14px] font-semibold text-white hover:brightness-110 active:scale-[.98]"
                  >
                    <Undo2 size={16} /> {t("goBackNow")}
                  </button>
                  <button
                    onClick={() => {
                      s.setReturnLater({ from: arrival.to, to: back, at: Date.now() });
                      setBackLater(true);
                    }}
                    className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface-solid text-[14px] font-semibold hover:bg-surface-3 active:scale-[.98]"
                  >
                    <Clock3 size={16} /> {t("goBackLater")}
                  </button>
                </div>
              )}
            </div>
          )}

          {(saved || backLater) && (
            <button onClick={close} className="h-11 rounded-2xl bg-surface-3 text-[14.5px] font-semibold hover:brightness-95">
              {t("done")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
