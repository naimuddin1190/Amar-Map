import type { Lang } from "@/lib/types";
import { formatNumber } from "@/lib/i18n";

// Web Speech API wrapper. Bangla voices exist on most Android phones
// (Google TTS) and some desktops; when missing we fall back to English.

let voices: SpeechSynthesisVoice[] = [];

function loadVoices() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  voices = window.speechSynthesis.getVoices();
}

if (typeof window !== "undefined" && "speechSynthesis" in window) {
  loadVoices();
  window.speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
}

export function speechSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function findVoice(lang: Lang): SpeechSynthesisVoice | undefined {
  if (!voices.length) loadVoices();
  const prefix = lang === "bn" ? "bn" : "en";
  const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  // Prefer Bangladesh / India-English / natural-sounding voices.
  return (
    matching.find((v) => /bn-BD|en-IN/i.test(v.lang)) ??
    matching.find((v) => /natural|google|online/i.test(v.name)) ??
    matching[0]
  );
}

export function hasVoiceFor(lang: Lang): boolean {
  return !!findVoice(lang);
}

/** The language we can actually speak in: Bangla if a voice exists, else English. */
export function spokenLang(lang: Lang): Lang {
  return lang === "bn" && !hasVoiceFor("bn") ? "en" : lang;
}

export function speak(text: string, lang: Lang) {
  if (!speechSupported()) return;
  const synth = window.speechSynthesis;
  synth.cancel(); // newest instruction wins
  const u = new SpeechSynthesisUtterance(text);
  const v = findVoice(lang);
  if (v) u.voice = v;
  u.lang = v?.lang ?? (lang === "bn" ? "bn-BD" : "en-US");
  u.rate = lang === "bn" ? 0.95 : 1;
  synth.speak(u);
}

export function stopSpeaking() {
  if (speechSupported()) window.speechSynthesis.cancel();
}

/** Distance in words a voice reads well ("300 meters", "১.৫ কিলোমিটার"). */
export function spokenDistance(lang: Lang, metres: number): string {
  if (metres < 1000) {
    const v = metres >= 100 ? Math.round(metres / 50) * 50 : Math.max(10, Math.round(metres / 10) * 10);
    return lang === "bn" ? `${formatNumber("bn", v)} মিটার` : `${v} meters`;
  }
  const km = Math.round(metres / 100) / 10;
  return lang === "bn" ? `${formatNumber("bn", km)} কিলোমিটার` : `${km} kilometers`;
}
