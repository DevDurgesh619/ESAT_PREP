"use client";
// Mobile-only bottom navigation. Renders fixed at the viewport bottom for
// signed-in surfaces (anywhere AppHeader is used). Hidden on md+ where the
// header's horizontal nav is visible and sufficient.
//
// Pages using AppHeader add `pb-20 md:pb-0` to their outer wrapper so the
// last content row isn't hidden behind this bar.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Target, Timer, ClipboardList } from "lucide-react";
import { cn } from "@/lib/utils";

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  /** Prefixes that should mark this tab as active. */
  matches: string[];
};

const ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: Home, matches: ["/dashboard"] },
  {
    href: "/practice/pacing/start",
    label: "Practice",
    icon: Timer,
    matches: ["/practice"],
  },
  {
    href: "/mock/start",
    label: "Mock",
    icon: Target,
    matches: ["/mock"],
  },
  {
    href: "/history",
    label: "History",
    icon: ClipboardList,
    matches: ["/history", "/sessions"],
  },
];

export function MobileBottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Primary mobile bottom"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-[backdrop-filter]:bg-background/85 md:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {ITEMS.map(({ href, label, icon: Icon, matches }) => {
          const active = matches.some((m) => pathname?.startsWith(m));
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 py-2 text-xs font-medium transition-colors",
                  active
                    ? "text-brand-500"
                    : "text-text-subtle hover:text-text",
                )}
              >
                <Icon className="size-5" aria-hidden={true} />
                <span>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
