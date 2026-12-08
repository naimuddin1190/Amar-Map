"use client";

import { Moon, Sun } from "lucide-react";
import clsx from "clsx";
import { useAppStore } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { flyTo } from "@/lib/map/instance";
import Logo from "./Logo";
import PlaceSearch from "./PlaceSearch";

export default function TopBar() {
  const t = useT();
  const lang = useAppStore((s) => s.lang);
  const theme = useAppStore((s) => s.theme);
  const setLang = useAppStore((s) => s.setLang);
  const setTheme = useAppStore((s) => s.setTheme);
  const selectPlace = useAppStore((s) => s.selectPlace);
  const openPanel = useAppStore((s) => s.openPanel);

  return (
    <header className="absolute inset-x-0 top-0 z-30 flex items-center gap-3 px-3 pt-3 md:px-4">
      <div className="hidden shrink-0 items-center gap-2.5 md:flex md:w-[184px]">
        <Logo size={40} />
        <div className="leading-tight">
          <div className="text-[17px] font-bold tracking-tight">{t("appName")}</div>
          <div className="text-[11px] text-fg-3">{t("tagline")}</div>
        </div>
      </div>

      <div className="min-w-0 flex-1 md:mx-auto md:max-w-xl">
        <PlaceSearch
          variant="hero"
          shortcut
          placeholder={t("searchPlaceholder")}
          onPick={(p) => {
            openPanel("explore");
            selectPlace(p);
            flyTo(p.lng, p.lat, 16);
          }}
        />
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <div className="glass flex rounded-xl p-1 text-xs font-semibold" role="group" aria-label={t("language")}>
          {(["bn", "en"] as const).map((l) => (
            <button
              key={l}
              onClick={() => setLang(l)}
              aria-pressed={lang === l}
              className={clsx(
                "rounded-lg px-2.5 py-1.5 transition",
                lang === l ? "chip-active" : "text-fg-2 hover:text-fg",
              )}
            >
              {l === "bn" ? "বাংলা" : "EN"}
            </button>
          ))}
        </div>
        <button
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="glass grid size-10 place-items-center rounded-xl text-fg-2 transition hover:text-fg"
          aria-label={t("theme")}
          title={theme === "dark" ? t("light") : t("dark")}
        >
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>
    </header>
  );
}
