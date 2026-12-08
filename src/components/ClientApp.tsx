"use client";

import dynamic from "next/dynamic";
import Splash from "./Splash";

// The map app depends on browser APIs (WebGL, geolocation, localStorage),
// so it is rendered on the client only.
const AppShell = dynamic(() => import("./AppShell"), { ssr: false, loading: () => <Splash /> });

export default function ClientApp() {
  return <AppShell />;
}
