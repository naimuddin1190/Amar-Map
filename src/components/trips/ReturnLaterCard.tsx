"use client";

import { Undo2, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { placeLabel, tripTime } from "@/lib/trips";

/** "Your way back is ready": the trip home the user put off after arriving. */
export default function ReturnLaterCard() {
  const t = useT();
  const lang = useAppStore((s) => s.lang);
  const r = useAppStore((s) => s.returnLater);
  if (!r) return null;
  const s = useAppStore.getState();
  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#2f5ff0] to-[#7c4dff] p-3.5 text-white shadow-[0_14px_30px_-14px_rgba(47,95,240,.8)]">
      <div className="pointer-events-none absolute -right-8 -top-10 size-32 rounded-full bg-white/10" />
      <button
        onClick={() => s.setReturnLater(null)}
        className="absolute right-2 top-2 grid size-8 place-items-center rounded-full text-white/80 hover:bg-white/15"
        aria-label={t("dismiss")}
      >
        <X size={16} />
      </button>
      <div className="flex items-center gap-3 pr-8">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/20">
          <Undo2 size={20} />
        </span>
        <div className="min-w-0">
          <div className="text-[14.5px] font-bold">{t("returnLaterTitle")}</div>
          <div className="truncate text-[12.5px] text-white/85">
            {placeLabel(lang, r.from)} · {tripTime(lang, r.at)}
          </div>
        </div>
      </div>
      <button
        onClick={() => s.goBackTo(r.to)}
        className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-white text-[14px] font-semibold text-[#2f5ff0] hover:bg-white/90 active:scale-[.98]"
      >
        {t("returnLaterTo", { place: placeLabel(lang, r.to) })}
      </button>
    </div>
  );
}
