"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Loader2, LocateFixed, MapPin, Search, X } from "lucide-react";
import clsx from "clsx";
import { usePlaceSearch } from "@/lib/hooks";
import { useT } from "@/lib/i18n";
import type { Place } from "@/lib/types";

interface Props {
  placeholder: string;
  onPick: (p: Place) => void;
  /** Shown in the box when a value is already chosen. */
  value?: string;
  variant?: "hero" | "field";
  shortcut?: boolean;
  /** Adds a "My location" choice at the top of the list. */
  onMyLocation?: () => void;
  leading?: React.ReactNode;
  autoFocus?: boolean;
}

export default function PlaceSearch({
  placeholder,
  onPick,
  value,
  variant = "field",
  shortcut,
  onMyLocation,
  leading,
  autoFocus,
}: Props) {
  const t = useT();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [hi, setHi] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const { results, loading } = usePlaceSearch(open ? q : "");

  // Ctrl/Cmd+K focuses the main search.
  useEffect(() => {
    if (!shortcut) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcut]);

  const items: ({ kind: "me" } | { kind: "place"; p: Place })[] = [
    ...(onMyLocation && q.trim().length < 2 ? [{ kind: "me" as const }] : []),
    ...results.map((p) => ({ kind: "place" as const, p })),
  ];

  const choose = (i: number) => {
    const it = items[i];
    if (!it) return;
    if (it.kind === "me") onMyLocation?.();
    else onPick(it.p);
    setQ("");
    setOpen(false);
    setEditing(false);
    input.current?.blur();
  };

  const shown = editing || !value ? q : value;
  const hero = variant === "hero";

  return (
    <div className="relative">
      <div
        className={clsx(
          "flex items-center gap-2.5 transition focus-within:ring-2 focus-within:ring-accent/60",
          hero ? "glass h-12 rounded-2xl px-4" : "h-11 rounded-xl border border-line bg-surface-2 px-3",
        )}
      >
        {leading ?? <Search size={hero ? 18 : 16} className="shrink-0 text-fg-3" />}
        <input
          ref={input}
          autoFocus={autoFocus}
          value={shown}
          placeholder={placeholder}
          onChange={(e) => {
            setQ(e.target.value);
            setEditing(true);
            setOpen(true);
            setHi(0);
          }}
          onFocus={() => {
            setOpen(true);
            if (value) {
              setEditing(true);
              setQ("");
            }
          }}
          onBlur={() =>
            setTimeout(() => {
              setOpen(false);
              setEditing(false);
            }, 150)
          }
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setHi((h) => Math.min(h + 1, items.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setHi((h) => Math.max(h - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              choose(hi);
            } else if (e.key === "Escape") {
              setOpen(false);
              input.current?.blur();
            }
          }}
          role="combobox"
          aria-expanded={open && items.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          className={clsx(
            "min-w-0 flex-1 bg-transparent outline-none placeholder:text-fg-3",
            // 16px on phones so iOS does not zoom into the field
            hero ? "text-base md:text-[15px]" : "text-base md:text-sm",
          )}
        />
        {loading && <Loader2 size={16} className="shrink-0 animate-spin text-fg-3" />}
        {!loading && q && (
          <button
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setQ("")}
            className="shrink-0 text-fg-3 hover:text-fg"
            aria-label={t("clear")}
          >
            <X size={16} />
          </button>
        )}
        {shortcut && !q && (
          <kbd className="hidden shrink-0 rounded-md border border-line px-1.5 py-0.5 text-[10px] text-fg-3 md:block">
            Ctrl K
          </kbd>
        )}
      </div>

      {open && (items.length > 0 || (q.trim().length >= 2 && !loading)) && (
        <ul
          id={listId}
          role="listbox"
          className={clsx(
            "glass scroll-thin absolute inset-x-0 top-full z-50 mt-2 max-h-[min(60vh,420px)] overflow-auto overscroll-contain rounded-2xl p-1.5",
            // phones: the main search's results use the full screen width
            hero && "max-md:fixed max-md:inset-x-2.5 max-md:top-[calc(max(0.625rem,env(safe-area-inset-top))+56px)] max-md:max-h-[62dvh]",
          )}
        >
          {items.length === 0 && <li className="px-3 py-3 text-sm text-fg-3">{t("noResults")}</li>}
          {items.map((it, i) => (
            <li
              key={it.kind === "me" ? "me" : it.p.id + i}
              role="option"
              aria-selected={i === hi}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setHi(i)}
              onClick={() => choose(i)}
              className={clsx(
                "flex cursor-pointer items-start gap-3 rounded-xl px-3 py-3 md:py-2.5",
                i === hi ? "bg-surface-3" : "",
              )}
            >
              {it.kind === "me" ? (
                <>
                  <LocateFixed size={17} className="mt-0.5 shrink-0 text-accent" />
                  <span className="text-sm font-medium">{t("myLocation")}</span>
                </>
              ) : (
                <>
                  <MapPin size={17} className="mt-0.5 shrink-0 text-fg-3" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{it.p.name}</span>
                    {it.p.address && <span className="block truncate text-xs text-fg-3">{it.p.address}</span>}
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
