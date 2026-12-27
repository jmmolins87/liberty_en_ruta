import { BrandOverlay } from "@/components/BrandLoader";
import Reveal from "@/components/Reveal";
import AnalyticsTracker from "@/components/AnalyticsTracker";
import { ToastViewport } from "@/components/Toast";
import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Crimson_Pro, Merriweather_Sans, Spline_Sans_Mono } from "next/font/google";
import "./globals.css";

const crimsonPro = Crimson_Pro({
  variable: "--font-crimson-pro",
  subsets: ["latin"],
  weight: ["600", "700"],
});

const merriweatherSans = Merriweather_Sans({
  variable: "--font-merriweather-sans",
  subsets: ["latin"],
  weight: ["400", "600"],
});

const splineSansMono = Spline_Sans_Mono({
  variable: "--font-spline-sans-mono",
  subsets: ["latin"],
  weight: ["500"],
});

const description =
  "Recorremos carreteras secundarias, acantilados atlánticos y valles de montaña a bordo de nuestra autocaravana. Cada parada, su luz.";

export const viewport: Viewport = { themeColor: "#005284" };

export const metadata: Metadata = {
  metadataBase: new URL("https://www.libertyenruta.com"),
  title: "Liberty en ruta — Diario de viajes en autocaravana",
  description,
  applicationName: "Liberty en ruta",
  manifest: "/manifest.webmanifest",
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    locale: "es_ES",
    siteName: "Liberty en ruta",
    url: "/",
    title: "Liberty en ruta — Diario de viajes en autocaravana",
    description,
  },
  twitter: {
    card: "summary",
    title: "Liberty en ruta — Diario de viajes en autocaravana",
    description,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      data-scroll-behavior="smooth"
      className={`${crimsonPro.variable} ${merriweatherSans.variable} ${splineSansMono.variable} h-full antialiased`}
    >
      <body className="bg-surface text-on-surface font-body antialiased min-h-full flex flex-col">
        <BrandOverlay />
        <ToastViewport />
        <Reveal />
        <Suspense fallback={null}><AnalyticsTracker /></Suspense>
        {children}
      </body>
    </html>
  );
}
