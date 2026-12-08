"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useT } from "@/lib/i18n";
import Logo from "../Logo";
import TripDetails from "./TripDetails";
import TripActions from "./TripActions";

/** A saved trip as a clean card that can be printed or shared. */
export default function TripReceipt() {
  const t = useT();
  const trip = useAppStore((s) => s.tripView);
  const close = () => useAppStore.getState().setTripView(null);

  useEffect(() => {
    if (!trip) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [trip]);

  if (!trip) return null;
  return (
    <div className="fixed inset-0 z-[58] flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={t("tripReceipt")}>
      <button className="no-print absolute inset-0 bg-black/50 backdrop-blur-[3px]" aria-label={t("close")} onClick={close} />
      <div className="am-print scroll-thin relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] bg-surface-solid pb-[max(1rem,env(safe-area-inset-bottom))] shadow-panel animate-[am-sheet-in_.28s_cubic-bezier(.2,.9,.25,1)] md:w-[460px] md:rounded-[28px] md:pb-5">
        <div className="relative overflow-hidden bg-gradient-to-br from-[#2f5ff0] via-[#4f5cf0] to-[#7c4dff] px-5 pb-5 pt-4 text-white">
          <div className="pointer-events-none absolute -right-10 -top-12 size-44 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -bottom-16 right-16 size-32 rounded-full bg-white/10" />
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-semibold">
              <Logo size={26} /> AmarMap
            </span>
            <button onClick={close} className="no-print grid size-9 place-items-center rounded-full bg-white/15 hover:bg-white/25" aria-label={t("close")}>
              <X size={18} />
            </button>
          </div>
          <h2 className="mt-4 text-xl font-bold">{t("tripReceipt")}</h2>
        </div>
        <div className="flex flex-col gap-4 p-4">
          <TripDetails trip={trip} />
          <div className="no-print">
            <TripActions trip={trip} view={false} />
          </div>
        </div>
      </div>
    </div>
  );
}
