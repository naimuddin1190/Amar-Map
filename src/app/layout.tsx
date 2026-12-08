import type { Metadata, Viewport } from "next";
import { Inter, Noto_Sans_Bengali } from "next/font/google";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
// Noto Sans Bengali: clean, complete Bangla (Hind Siliguri draws the digit ১ broken)
// and the same family the map labels use.
const bangla = Noto_Sans_Bengali({
  subsets: ["bengali"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-bangla",
  display: "swap",
});

export const metadata: Metadata = {
  title: "AmarMap · আমার ম্যাপ",
  description: "Bangladesh's bilingual map: search, directions and more in Bangla and English.",
  applicationName: "AmarMap",
  appleWebApp: { capable: true, title: "AmarMap", statusBarStyle: "black-translucent" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#070b14" },
    { media: "(prefers-color-scheme: light)", color: "#eef2f8" },
  ],
};

// Applies the saved theme/language before first paint to avoid a flash.
const bootScript = `try{var s=JSON.parse(localStorage.getItem('amarmap-prefs')||'{}').state||{};var d=document.documentElement;if((s.theme||'dark')==='dark')d.classList.add('dark');d.lang=s.lang||'bn';}catch(e){document.documentElement.classList.add('dark')}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn" className={`${inter.variable} ${bangla.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
