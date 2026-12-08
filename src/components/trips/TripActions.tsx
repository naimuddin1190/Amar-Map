"use client";

import { Eye, Printer } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { shareOnWhatsApp } from "@/lib/tripImage";
import type { TripRecord } from "@/lib/types";
import WhatsAppIcon from "./WhatsAppIcon";

/** View / Print / WhatsApp for a saved trip. */
export default function TripActions({ trip, view = true }: { trip: TripRecord; view?: boolean }) {
  const t = useT();
  const lang = useAppStore((s) => s.lang);
  const setTripView = useAppStore((s) => s.setTripView);
  const print = () => {
    setTripView(trip);
    // Let the receipt render before the print dialog takes a snapshot.
    setTimeout(() => window.print(), 250);
  };
  const btn =
    "flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface-solid text-[13.5px] font-semibold transition hover:bg-surface-3 active:scale-[.97]";
  return (
    <div className="flex gap-2">
      {view && (
        <button onClick={() => setTripView(trip)} className={btn}>
          <Eye size={16} className="text-accent" /> {t("viewTrip")}
        </button>
      )}
      <button onClick={print} className={btn}>
        <Printer size={16} className="text-fg-2" /> {t("printTrip")}
      </button>
      <button
        onClick={() => shareOnWhatsApp(lang, trip, useAppStore.getState().showToast)}
        className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#25D366] text-[13.5px] font-semibold text-white shadow-[0_8px_20px_-8px_rgba(37,211,102,.8)] transition hover:brightness-105 active:scale-[.97]"
        aria-label={t("sendWhatsApp")}
      >
        <WhatsAppIcon size={18} /> {t("sendWhatsApp")}
      </button>
    </div>
  );
}
