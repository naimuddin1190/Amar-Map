"use client";

import { useSyncExternalStore } from "react";
import { Clock, Crosshair, Flag, Gauge, Volume2, VolumeX, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import clsx from "clsx";
import { formatDistance, formatDuration, formatNumber, useT } from "@/lib/i18n";
import { laneGuide } from "@/lib/nav/lanes";
import { instructionFor, useNavigation } from "@/lib/nav/useNavigation";
import { hasVoiceFor, speechSupported, stopSpeaking } from "@/lib/nav/voice";
import { StepIcon } from "../panels/DirectionsPanel";

const noop = () => () => {};

export default function NavigationHUD() {
  const t = useT();
  const lang = useAppStore((s) => s.lang);
  const nav = useAppStore((s) => s.nav);
  const voiceOn = useAppStore((s) => s.voiceOn);
  const setVoiceOn = useAppStore((s) => s.setVoiceOn);
  const stopNav = useAppStore((s) => s.stopNav);
  const { prepared, progress, following, setFollowing, simSpeed, setSimSpeed, speedKmh } = useNavigation();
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
        <div className="glass relative flex items-center gap-2 overflow-hidden rounded-[22px] p-3 pb-3.5">
          <div className="absolute inset-x-0 bottom-0 h-1 bg-surface-3">
            <div
              className="h-full bg-gradient-to-r from-accent to-cyan-400 transition-[width] duration-500"
              style={{ width: `${Math.round(done * 1000) / 10}%` }}
            />
          </div>
          <div className="min-w-0 flex-1 pl-1">
            <div className="text-[22px] font-bold leading-tight text-ok">
              {progress ? formatDuration(lang, progress.remainingS) : formatDuration(lang, prepared.route.duration)}
            </div>
            <div className="flex items-center gap-1.5 truncate text-[13px] font-medium text-fg-2">
              <span>{formatDistance(lang, progress?.remainingM ?? prepared.route.distance)}</span>
              {eta && (
                <>
                  <span className="size-1 rounded-full bg-fg-3" />
                  <Clock size={13} className="shrink-0" />
                  <span className="tabular-nums">{eta}</span>
                </>
              )}
            </div>
          </div>

          {!following && (
            <button
              onClick={() => setFollowing(true)}
              className="flex h-11 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-medium hover:bg-surface-3"
            >
              <Crosshair size={16} /> <span className="hidden sm:inline">{t("recenter")}</span>
            </button>
          )}
          {nav.simulate && (
            <button
              onClick={() => setSimSpeed(simSpeed === 1 ? 4 : simSpeed === 4 ? 10 : 1)}
              className="flex h-11 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-semibold hover:bg-surface-3"
              title={t("speedUp")}
            >
              <Gauge size={16} /> {simSpeed}×
            </button>
          )}
          <button
            onClick={() => {
              if (voiceOn) stopSpeaking();
              setVoiceOn(!voiceOn);
            }}
            className="grid size-11 place-items-center rounded-xl border border-line hover:bg-surface-3"
            title={voiceOn ? t("voiceOn") : t("voiceOff")}
            aria-label={voiceOn ? t("voiceOn") : t("voiceOff")}
            aria-pressed={voiceOn}
          >
            {voiceOn ? <Volume2 size={18} /> : <VolumeX size={18} className="text-fg-3" />}
          </button>
          <button
            onClick={exit}
            className="flex h-11 items-center gap-1.5 rounded-xl bg-danger px-3.5 text-sm font-semibold text-white hover:brightness-110 active:scale-95"
            aria-label={t("exitNav")}
          >
            <X size={18} /> <span className="hidden min-[400px]:inline md:inline">{t("exitNav")}</span>
          </button>
        </div>
      </div>
    </>
  );
}
