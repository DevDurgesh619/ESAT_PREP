import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ESAT Prep",
  description: "ESAT preparation program — constraint-aware practice and pacing.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
