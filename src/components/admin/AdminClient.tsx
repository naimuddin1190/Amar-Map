"use client";

import dynamic from "next/dynamic";

// Uses Firebase in the browser only.
const AdminDashboard = dynamic(() => import("./AdminDashboard"), { ssr: false });

export default function AdminClient() {
  return <AdminDashboard />;
}
