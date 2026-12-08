"use client";

import { UserRound } from "lucide-react";
import { useAppStore } from "@/lib/store";

/** The signed-in user's photo or initial; a plain person icon when signed out. */
export default function Avatar({ size = 32 }: { size?: number }) {
  const user = useAppStore((s) => s.user);
  if (!user) return <UserRound size={Math.round(size * 0.56)} />;
  const label = (user.name || user.email || user.phone || "?").trim();
  if (user.photo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={user.photo} alt="" width={size} height={size} referrerPolicy="no-referrer" className="rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span
      className="grid place-items-center rounded-full bg-gradient-to-br from-accent to-accent-2 font-bold text-white"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {label.replace(/^\+880/, "").charAt(0).toUpperCase()}
    </span>
  );
}
