import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { ThemeScript } from "@/components/theme/ThemeScript";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "ESAT Prep — honest readiness, built from your own sessions",
    template: "%s · ESAT Prep",
  },
  description:
    "ESAT preparation that measures real readiness, plans your next session, and tells you when you're on track.",
};

// Stage UI.3 — light is the default theme; the ThemeScript flips to dark
// when the user has saved that preference. themeColor is provided as a pair
// so iOS/Android chrome matches whichever theme is active.
export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fcfcfd" },
    { media: "(prefers-color-scheme: dark)", color: "#13182a" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable} data-theme="light" suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="bg-background text-text antialiased">{children}</body>
    </html>
  );
}
