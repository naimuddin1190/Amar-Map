"use client";

import { useState, useSyncExternalStore } from "react";
import { Clock, Crosshair, Flag, Gauge, LayoutList, Volume2, VolumeX, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import clsx from "clsx";
import { formatDistance, formatDuration, formatNumber, useT } from "@/lib/i18n";
import { laneGuide } from "@/lib/nav/lanes";
import { instructionFor, useNavigation } from "@/lib/nav/useNavigation";
import { hasVoiceFor, speechSupported, stopSpeaking } from "@/lib/nav/voice";
import { StepIcon } from "../panels/DirectionsPanel";
import NavCamControls from "./NavCamControls";
import NavExtras from "./NavExtras";

const noop = () => () => {};

export default function NavigationHUD() {
  const t = useT();
  const lang = useAppStore((s) => s.lang);
  const nav = useAppStore((s) => s.nav);
  const voiceOn = useAppStore((s) => s.voiceOn);
  const setVoiceOn = useAppStore((s) => s.setVoiceOn);
  const stopNav = useAppStore((s) => s.stopNav);
  const destName = useAppStore((s) => {
    const d = s.waypoints[s.waypoints.length - 1];
    return d && !d.isMyLocation ? d.name : "";
  });
  const { prepared, progress, following, setFollowing, simSpeed, setSimSpeed, speedKmh } = useNavigation();
  // Zoomed, tilted or turned by hand: Re-centre also puts the usual view back.
  const camMoved = useAppStore((s) => s.navCam.dz !== 0 || s.navCam.pitch !== 66 || s.navCam.rot !== 0);
  const [more, setMore] = useState(false);
  const banglaVoiceMissing = useSyncExternalStore(
    noop,
    () => lang === "bn" && speechSupported() && !hasVoiceFor("bn"),
    () => false,
  );

  if (!nav.active || !prepared) return null;

  const step = progress ? prepared.route.steps[progress.stepIndex] : prepared.route.steps[0];
  const next = progress ? prepared.route.steps[progress.stepIndex + 1] : undefined;
  const lanes = progress ? laneGuide(step, progress.distToStep) : null;
  const done = progress ? 1 - progress.remainingM / Math.max(1, prepared.route.distance) : 0;
  const eta = progress
    ? new Date(progress.etaMs).toLocaleTimeString(lang === "bn" ? "bn-BD" : "en-US", {
        hour: "numeric",
        minute: "2-digit",
      })
    : "";

  const exit = () => {
    stopSpeaking();
    stopNav();
  };

  return (
    <>
      <NavCamControls />
      {prepared && <NavExtras open={more} onClose={() => setMore(false)} prepared={prepared} progress={progress} />}
      {/* next maneuver */}
      <div className="absolute inset-x-2 top-[max(0.5rem,env(safe-area-inset-top))] z-40 md:left-4 md:right-auto md:top-4 md:w-[420px]">
        <div className="overflow-hidden rounded-[22px] bg-gradient-to-br from-[#2f5ff0] to-[#5b4ff0] text-white shadow-[0_18px_40px_-14px_rgba(47,95,240,.75)] ring-1 ring-white/10">
          <div className="flex items-center gap-3 px-4 py-3.5">
            <div className="grid size-14 shrink-0 place-items-center">
              {progress?.arrived ? <Flag size={40} strokeWidth={2.4} /> : <StepIcon step={step} size={46} />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[30px] font-bold leading-none tracking-tight">
                {progress?.arrived ? t("arrived") : progress ? formatDistance(lang, progress.distToStep) : "…"}
              </div>
              {!progress?.arrived && (
                <div className="mt-1.5 line-clamp-2 text-[15.5px] font-medium leading-snug text-white/90">
                  {instructionFor(lang, prepared, progress?.stepIndex ?? 1)}
                </div>
              )}
            </div>
          </div>
          {lanes && !progress?.arrived && (
            <div className="flex items-center gap-1.5 bg-black/15 px-4 py-2">
              {lanes.lanes.map((l, i) => (
                <span
                  key={i}
                  className={clsx(
                    "grid h-9 w-9 place-items-center rounded-lg transition",
                    l.active ? "bg-white text-[#2f5ff0] shadow-[0_0_14px_rgba(255,255,255,.55)]" : "bg-white/12 text-white/55",
                  )}
                >
                  <StepIcon step={{ ...step, type: "turn", modifier: l.dir === "none" ? "straight" : l.dir }} size={19} />
                </span>
              ))}
              <span className="ml-1.5 truncate text-[13px] font-semibold text-white/95">{t(lanes.hint)}</span>
            </div>
          )}
          {next && !progress?.arrived && (
            <div className="flex items-center gap-2 bg-black/25 px-4 py-2 text-[13px] text-white/85">
              <span className="font-semibold text-white">{t("thenText")}</span>
              <StepIcon step={next} size={15} />
              <span className="truncate">{instructionFor(lang, prepared, (progress?.stepIndex ?? 1) + 1)}</span>
            </div>
          )}
        </div>
        {banglaVoiceMissing && voiceOn && (
          <div className="glass mt-2 rounded-xl px-3 py-2 text-[11px] text-fg-2">{t("noBanglaVoice")}</div>
        )}
      </div>

      {/* current speed */}
      {speedKmh !== null && (
        <div className="absolute bottom-[calc(6.25rem+env(safe-area-inset-bottom))] left-3 z-40 grid size-[62px] place-items-center rounded-full border-[3px] border-[#2f5ff0] bg-surface-solid shadow-panel md:bottom-8 md:left-6 md:size-[72px]">
          <div className="text-center leading-none">
            <div className="text-[22px] font-bold tabular-nums">{formatNumber(lang, speedKmh, 0)}</div>
            <div className="mt-0.5 text-[9.5px] font-medium text-fg-3">{t("kmh")}</div>
          </div>
        </div>
      )}

      {/* trip summary + controls */}
      <div className="absolute inset-x-2 bottom-2 z-40 pb-[env(safe-area-inset-bottom)] md:inset-x-auto md:bottom-6 md:left-1/2 md:w-[560px] md:-translate-x-1/2">
        <div className="relative overflow-hidden rounded-[24px] border border-line bg-surface-solid/95 shadow-[0_20px_50px_-18px_rgba(15,23,42,.55)] backdrop-blur-xl">
          <div className="absolute inset-x-0 top-0 h-[5px] bg-surface-3">
            <div
              className="h-full rounded-r-full bg-gradient-to-r from-emerald-400 via-sky-400 to-accent transition-[width] duration-500"
              style={{ width: `${Math.round(done * 1000) / 10}%` }}
            />
          </div>
          <div className="flex items-center gap-1.5 p-2.5 pt-3.5 md:gap-2 md:p-3 md:pt-4">
            <div className="min-w-0 flex-1 pl-1">
              <div className="whitespace-nowrap text-[22px] font-extrabold leading-tight tracking-tight text-emerald-600 dark:text-emerald-400 md:text-[24px]">
                {progress ? formatDuration(lang, progress.remainingS) : formatDuration(lang, prepared.route.duration)}
              </div>
              <div className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-medium text-fg-2 md:text-[13px]">
                {eta && (
                  <span className="flex shrink-0 items-center gap-1 font-semibold">
                    <Clock size={12} className="shrink-0" />
                    <span className="tabular-nums">{eta}</span>
                  </span>
                )}
                <span className="size-1 shrink-0 rounded-full bg-fg-3" />
                <span className="shrink-0">{formatDistance(lang, progress?.remainingM ?? prepared.route.distance)}</span>
                {destName && (
                  <>
                    <span className="hidden size-1 shrink-0 rounded-full bg-fg-3 sm:block" />
                    <Flag size={12} className="hidden shrink-0 text-rose-500 sm:block" />
                    <span className="hidden truncate sm:block">{destName}</span>
                  </>
                )}
              </div>
            </div>

            {(!following || camMoved) && (
              <button
                onClick={() => setFollowing(true)}
                className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-accent/12 px-3 md:h-12 md:px-3.5 text-sm font-semibold text-accent hover:bg-accent/20 active:scale-95"
              >
                <Crosshair size={17} /> <span className="hidden sm:inline">{t("recenter")}</span>
              </button>
            )}
            {nav.simulate && (
              <button
                onClick={() => setSimSpeed(simSpeed === 1 ? 4 : simSpeed === 4 ? 10 : 1)}
                className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-surface-3 px-3 md:h-12 md:px-3.5 text-sm font-bold hover:brightness-95 active:scale-95"
                title={t("speedUp")}
              >
                <Gauge size={16} /> {simSpeed}×
              </button>
            )}
            <button
              onClick={() => setMore(!more)}
              className={clsx(
                "grid size-11 shrink-0 place-items-center rounded-full md:size-12 transition active:scale-95",
                more ? "bg-accent text-white" : "bg-surface-3 text-fg-2 hover:brightness-95",
              )}
              title={lang === "bn" ? "আরও" : "More"}
              aria-label={lang === "bn" ? "আরও" : "More"}
              aria-expanded={more}
            >
              <LayoutList size={19} />
            </button>
            <button
              onClick={() => {
                if (voiceOn) stopSpeaking();
                setVoiceOn(!voiceOn);
              }}
              className={clsx(
                "grid size-11 shrink-0 place-items-center rounded-full md:size-12 transition active:scale-95",
                voiceOn ? "bg-accent/12 text-accent hover:bg-accent/20" : "bg-surface-3 text-fg-3 hover:brightness-95",
              )}
              title={voiceOn ? t("voiceOn") : t("voiceOff")}
              aria-label={voiceOn ? t("voiceOn") : t("voiceOff")}
              aria-pressed={voiceOn}
            >
              {voiceOn ? <Volume2 size={19} /> : <VolumeX size={19} />}
            </button>
            <button
              onClick={exit}
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-br from-rose-500 to-red-600 px-3.5 md:h-12 md:px-4 text-sm font-bold text-white shadow-[0_8px_20px_-8px_rgba(225,29,72,.8)] hover:brightness-110 active:scale-95"
              aria-label={t("exitNav")}
            >
              <X size={19} strokeWidth={2.6} /> <span className="hidden sm:inline">{t("exitNav")}</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
