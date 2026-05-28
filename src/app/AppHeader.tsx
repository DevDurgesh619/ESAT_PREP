import Link from "next/link";
import { LogOut, Menu } from "lucide-react";
import { signOut } from "@/auth";
import { Logo } from "@/components/brand/Logo";
import { Mark } from "@/components/brand/Mark";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string };

function navItems(role: "student" | "admin"): NavItem[] {
  const base: NavItem[] = [
    { href: "/dashboard", label: "Dashboard" },
    { href: "/practice/pacing/start", label: "Practice" },
    { href: "/mock/start", label: "Mock" },
    { href: "/history", label: "History" },
  ];
  if (role === "admin") {
    base.push({ href: "/admin/content", label: "Admin" });
    base.push({ href: "/admin/email-outbox", label: "Outbox" });
  }
  return base;
}

async function signOutAction() {
  "use server";
  await signOut({ redirectTo: "/" });
}

export function AppHeader({
  title,
  role,
}: {
  title: string;
  role: "student" | "admin";
}) {
  const items = navItems(role);
  return (
    <header
      className={cn(
        "sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/65",
      )}
    >
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          href="/dashboard"
          aria-label={title}
          className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Logo className="hidden sm:inline-flex" />
          <Mark className="sm:hidden" />
        </Link>

        {/* Desktop nav */}
        <nav
          aria-label="Primary"
          className="hidden items-center gap-1 md:flex"
        >
          {items.map((it) => (
            <Link
              key={it.href}
              href={it.href}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-text-muted transition-colors hover:bg-secondary hover:text-text"
            >
              {it.label}
            </Link>
          ))}
          <ThemeToggle className="ml-1" />
          <form action={signOutAction}>
            <Button
              type="submit"
              variant="outline"
              size="sm"
              data-testid="header-sign-out"
              className="ml-2"
            >
              <LogOut className="size-4" aria-hidden="true" />
              <span className="ml-1.5">Sign out</span>
            </Button>
          </form>
        </nav>

        {/* Mobile theme toggle + nav trigger. The hamburger lives in the top
           bar for tertiary items (Sign out, Admin, Outbox); primary nav
           (Home / Practice / Mock / History) is the bottom tab bar. */}
        <div className="flex items-center gap-1 md:hidden">
          <ThemeToggle />
          <Sheet>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                aria-label="Open navigation menu"
                className="gap-1.5 px-2.5"
              >
                <Menu className="size-4" aria-hidden="true" />
                <span>Menu</span>
              </Button>
            </SheetTrigger>
          <SheetContent side="right" className="w-72">
            <SheetHeader>
              <SheetTitle>{title}</SheetTitle>
              <SheetDescription className="sr-only">
                Primary navigation
              </SheetDescription>
            </SheetHeader>
            <nav aria-label="Primary mobile" className="mt-4 flex flex-col gap-1 px-4">
              {items.map((it) => (
                <SheetClose asChild key={it.href}>
                  <Link
                    href={it.href}
                    className="rounded-md px-3 py-2 text-base font-medium text-text hover:bg-secondary"
                  >
                    {it.label}
                  </Link>
                </SheetClose>
              ))}
            </nav>
            <form action={signOutAction} className="mt-4 px-4">
              <Button
                type="submit"
                variant="outline"
                data-testid="header-sign-out-mobile"
                className="w-full"
              >
                <LogOut className="size-4" aria-hidden="true" />
                <span className="ml-1.5">Sign out</span>
              </Button>
            </form>
          </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
