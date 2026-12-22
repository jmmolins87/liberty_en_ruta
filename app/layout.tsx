import { BrandOverlay } from "@/components/BrandLoader";
import type { Metadata } from "next";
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

export const metadata: Metadata = {
  title: "Liberty en ruta — Diario de viajes en autocaravana",
  description:
    "Recorremos carreteras secundarias, acantilados atlánticos y valles de montaña a bordo de nuestra autocaravana. Cada parada, su luz.",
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
        {children}
      </body>
    </html>
  );
}
