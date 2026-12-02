import type { Metadata, Viewport } from "next";
import { Bebas_Neue, Inter, Inter_Tight, JetBrains_Mono } from "next/font/google";
import { AppShell } from "@/components/layout/AppShell";
import "./globals.css";

/* Kalshi-like UI stack (Pro Max “Modern Dark Cinema”): Inter Tight + Inter.
 * Bebas Neue = Pro Max “Bold Statement” for the original Scout sports wordmark. */
const interTight = Inter_Tight({ subsets: ["latin"], weight: ["500", "600", "700", "800"], variable: "--font-inter-tight", display: "swap" });
const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-inter", display: "swap" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-jetbrains", display: "swap" });
const bebas = Bebas_Neue({ subsets: ["latin"], weight: "400", variable: "--font-scout", display: "swap" });

export const metadata: Metadata = {
  title: "Knight Ledger, options desk",
  description: "Gold-and-black options desk: war chest, crucible sims, and a news briefing before you size a trade. Educational use only.",
};

export const viewport: Viewport = {
  themeColor: "#050505",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${interTight.variable} ${inter.variable} ${jetbrains.variable} ${bebas.variable}`}>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
