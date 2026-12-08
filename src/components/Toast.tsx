"use client";

import { useAppStore } from "@/lib/store";

export default function Toast() {
  const toast = useAppStore((s) => s.toast);
  if (!toast) return null;
  return (
    <div
      role="status"
      className="absolute left-1/2 top-[calc(max(0.625rem,env(safe-area-inset-top))+60px)] z-[70] max-w-[calc(100%-2rem)] -translate-x-1/2 animate-[am-sheet-in_.25s_ease-out] rounded-full bg-[#0f172a]/92 px-5 py-2.5 text-center text-sm font-semibold text-white shadow-[0_12px_30px_-10px_rgba(0,0,0,.6)] ring-1 ring-white/10 backdrop-blur md:bottom-10 md:top-auto"
    >
      {toast}
    </div>
  );
}
