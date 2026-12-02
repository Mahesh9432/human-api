import type { Metadata, Viewport } from "next";
import "@fontsource-variable/geist";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { ThemeInit } from "@/components/client";

export const metadata: Metadata = {
  title: { default: "Human API — The real world, now searchable", template: "%s · Human API" },
  description: "Ask a question about a public place. Get timely observations from consenting members of nearby communities.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icons/icon-192.png", apple: "/icons/icon-192.png" }
};
export const viewport:Viewport={themeColor:"#0a0c17",width:"device-width",initialScale:1};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning><body><ThemeInit/>{children}</body></html>;
}
