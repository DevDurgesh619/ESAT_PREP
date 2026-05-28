"use client";
// Stage UI.3 — single-button theme toggle (light ↔ dark). Reads/writes the
// `data-theme` attribute on <html> and mirrors the choice to localStorage so
// the inline <head> script can apply it on the next page load before React
// hydrates (no FOUC).
//
// The initial render uses the SSR default (light, per Stage UI.3 decision);
// on mount we sync local state to whatever the inline script already wrote.
import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const THEME_STORAGE_KEY = "esat-theme";

type Theme = "light" | "dark";

function readDocumentTheme(): Theme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.getAttribute("data-theme") === "dark"
    ? "dark"
    : "light";
}

export function ThemeToggle({ className }: { className?: string }) {
  // SSR default = "light" (matches :root and the inline-script fallback).
  // After mount we read what the inline script set so the icon matches reality.
  const [theme, setTheme] = useState<Theme>("light");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setTheme(readDocumentTheme());
    setMounted(true);
  }, []);

  const next: Theme = theme === "dark" ? "light" : "dark";
  const label = `Switch to ${next} mode`;

  function toggle() {
    document.documentElement.setAttribute("data-theme", next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      /* localStorage may be unavailable (private mode, etc.) — toggle still works for the session */
    }
    setTheme(next);
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={toggle}
      aria-label={label}
      title={label}
      data-testid="theme-toggle"
      // Render a stable icon during SSR/first-paint to avoid hydration flash;
      // after mount the icon mirrors the actual theme.
      className={cn("relative", className)}
    >
      <Sun
        className={cn(
          "size-4 transition-all",
          mounted && theme === "dark" ? "rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100",
        )}
        aria-hidden="true"
      />
      <Moon
        className={cn(
          "absolute size-4 transition-all",
          mounted && theme === "dark" ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-0 opacity-0",
        )}
        aria-hidden="true"
      />
    </Button>
  );
}
