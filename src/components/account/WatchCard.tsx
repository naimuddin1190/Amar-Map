"use client";

import { useEffect, useState } from "react";
import { Crosshair, Flag, Radio, X } from "lucide-react";
import clsx from "clsx";
import { useAppStore } from "@/lib/store";
import { formatNumber, useT } from "@/lib/i18n";
import { flyTo, getMap } from "@/lib/map/instance";

/** Card for someone's shared live location, opened from a link. */
export default function WatchCard({ onClose }: { onClose: () => void }) {
  const t = useT();
  const lang = useAppStore((s) => s.lang);
  const w = useAppStore((s) => s.watching);
  const id = useAppStore((s) => s.watchingId);
  const navigating = useAppStore((s) => s.nav.active);
  const failed = useAppStore((s) => s.watchFailed);
  const [now, setNow] = useState(() => Date.now());
  const [follow, setFollow] = useState(true);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  // dragging the map yourself stops following
  useEffect(() => {
    const map = getMap();
    if (!map || !id) return;
    const h = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent) setFollow(false);
    };
    map.on("dragstart", h);
    return () => {
      map.off("dragstart", h);
    };
  }, [id]);

  // keep the friend in view while following
  useEffect(() => {
    if (w && follow) flyTo(w.lng, w.lat, 15.5);
  }, [w, follow]);

  if (!id || navigating) return null;
  const ended = !!w && (!w.active || w.expiresAt < now);
  const ago = w ? Math.max(0, Math.round((now - w.updatedAt) / 1000)) : 0;
  const agoText =
    ago < 15 ? t("justNow") : ago < 90 ? t("secAgo", { n: formatNumber(lang, ago) }) : t("minAgo", { n: formatNumber(lang, Math.round(ago / 60)) });
  const time = (ms: number) => new Date(ms).toLocaleTimeString(lang === "bn" ? "bn-BD" : "en-US", { hour: "numeric", minute: "2-digit" });

  return (
    <div className="glass absolute inset-x-2 top-[calc(max(0.625rem,env(safe-area-inset-top))+60px)] z-30 rounded-2xl p-3 md:left-auto md:right-20 md:top-[76px] md:w-[360px]">
      <div className="flex items-center gap-3">
        <span className={clsx("grid size-10 shrink-0 place-items-center rounded-full text-white", ended ? "bg-fg-3" : "bg-gradient-to-br from-emerald-500 to-teal-600")}>
          <Radio size={18} className={ended ? "" : "animate-pulse"} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{w ? t("watchingTitle", { name: w.name }) : failed ? t("liveShare") : "…"}</div>
          <div className={clsx("truncate text-xs", ended ? "text-danger" : "text-fg-3")}>
            {!w ? (failed ? <span className="text-danger">{t("shareNotFound")}</span> : "") : ended ? t("shareEnded") : t("updatedAgo", { t: agoText })}
          </div>
        </div>
        {w && (
        <button
          onClick={() => {
            setFollow(true);
            if (w) flyTo(w.lng, w.lat, 16);
          }}
          className={clsx("grid size-10 place-items-center rounded-xl", follow ? "chip-active" : "border border-line")}
          aria-label={t("follow")}
          title={t("follow")}
        >
          <Crosshair size={17} />
        </button>
        )}
        <button onClick={onClose} className="grid size-10 place-items-center rounded-xl text-fg-3 hover:text-fg" aria-label={t("stopWatching")}>
          <X size={18} />
        </button>
      </div>
      {w?.dest && !ended && (
        <div className="mt-2 flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-xs text-fg-2">
          <Flag size={14} className="shrink-0 text-accent" />
          <span className="truncate">{t("goingTo", { place: w.dest.name })}</span>
          {w.etaAt && <span className="ml-auto shrink-0 font-semibold text-ok">{t("arriveBy", { time: time(w.etaAt) })}</span>}
        </div>
      )}
    </div>
  );
}
