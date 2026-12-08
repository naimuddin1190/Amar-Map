"use client";

import { useSyncExternalStore } from "react";
import { Crosshair, Flag, Gauge, Volume2, VolumeX, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { formatDistance, formatDuration, useT } from "@/lib/i18n";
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
  const { prepared, progress, following, setFollowing, simSpeed, setSimSpeed } = useNavigation();
  const banglaVoiceMissing = useSyncExternalStore(
    noop,
    () => lang === "bn" && speechSupported() && !hasVoiceFor("bn"),
    () => false,
  );

  if (!nav.active || !prepared) return null;

  const step = progress ? prepared.route.steps[progress.stepIndex] : prepared.route.steps[0];
  const next = progress ? prepared.route.steps[progress.stepIndex + 1] : undefined;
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
      <div className="absolute inset-x-2 top-2 z-40 md:left-4 md:right-auto md:top-4 md:w-[420px]">
        <div className="glass overflow-hidden rounded-2xl">
          <div className="flex items-center gap-3 p-3">
            <div className="btn-primary grid size-16 shrink-0 place-items-center rounded-xl">
              {progress?.arrived ? <Flag size={30} /> : <StepIcon step={step} size={32} />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-2xl font-bold leading-tight">
                {progress?.arrived ? t("arrived") : progress ? formatDistance(lang, progress.distToStep) : "…"}
              </div>
              {!progress?.arrived && (
                <div className="line-clamp-2 text-[15px] leading-snug text-fg-2">
                  {instructionFor(lang, prepared, progress?.stepIndex ?? 1)}
                </div>
              )}
            </div>
          </div>
          {next && !progress?.arrived && (
            <div className="flex items-center gap-2 border-t border-line bg-surface-2 px-4 py-1.5 text-xs text-fg-2">
              <span className="font-semibold">{t("thenText")}</span>
              <StepIcon step={next} size={13} />
              <span className="truncate">{instructionFor(lang, prepared, (progress?.stepIndex ?? 1) + 1)}</span>
            </div>
          )}
        </div>
        {banglaVoiceMissing && voiceOn && (
          <div className="glass mt-2 rounded-xl px-3 py-2 text-[11px] text-fg-2">{t("noBanglaVoice")}</div>
        )}
      </div>

      {/* trip summary + controls */}
      <div className="absolute inset-x-2 bottom-2 z-40 pb-[env(safe-area-inset-bottom)] md:inset-x-auto md:bottom-6 md:left-1/2 md:w-[560px] md:-translate-x-1/2">
        <div className="glass flex items-center gap-3 rounded-2xl p-3">
          <div className="min-w-0 flex-1 pl-1">
            <div className="text-xl font-bold text-ok">
              {progress ? formatDuration(lang, progress.remainingS) : formatDuration(lang, prepared.route.duration)}
            </div>
            <div className="truncate text-xs text-fg-2">
              {formatDistance(lang, progress?.remainingM ?? prepared.route.distance)} {t("remaining")}
              {eta && ` · ${t("arrivalAt", { time: eta })}`}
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
            className="flex h-11 items-center gap-1.5 rounded-xl bg-danger px-4 text-sm font-semibold text-white hover:brightness-110"
          >
            <X size={16} /> {t("exitNav")}
          </button>
        </div>
      </div>
    </>
  );
}
