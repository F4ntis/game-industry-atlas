import type { Metadata, Viewport } from "next";
import Script from "next/script";
import type { ReactNode } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "GAME INDUSTRY ATLAS — Global Gaming Industry Intelligence",
    template: "%s · GAME INDUSTRY ATLAS",
  },
  description:
    "An open global gaming industry intelligence platform connecting game companies, studios, games, markets and verified industry data.",
  applicationName: "GAME INDUSTRY ATLAS",
  icons: {
    icon: [{ url: "/brand/game-industry-atlas-logo.webp", type: "image/webp" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#09090b",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Script src="/desktop/updater-config.js" strategy="beforeInteractive" />
        <Script src="/desktop/desktop-updater.js" strategy="afterInteractive" />
        {children}
      </body>
    </html>
  );
}
