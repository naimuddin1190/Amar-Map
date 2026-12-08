"use client";

import { useAppStore } from "@/lib/store";

export default function Toast() {
  const toast = useAppStore((s) => s.toast);
  if (!toast) return null;
  return (
    <div
      role="status"
      className="glass absolute left-1/2 top-[calc(max(0.625rem,env(safe-area-inset-top))+60px)] z-50 max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-xl px-4 py-2.5 text-center text-sm font-medium md:bottom-10 md:top-auto"
    >
      {toast}
    </div>
  );
}
