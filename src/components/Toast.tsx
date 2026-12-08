"use client";

import { useAppStore } from "@/lib/store";

export default function Toast() {
  const toast = useAppStore((s) => s.toast);
  if (!toast) return null;
  return (
    <div
      role="status"
      className="glass absolute bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-xl px-4 py-2.5 text-sm font-medium md:bottom-10"
    >
      {toast}
    </div>
  );
}
