import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, BarChart3, Compass, Target } from "lucide-react";
import { getCurrentUser } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/Logo";

export default async function HomePage() {
  const cu = await getCurrentUser();
  if (cu && cu.user.status === "active") {
    if (cu.profile?.onboardingCompletedAt) redirect("/dashboard");
    redirect("/onboarding/courses");
  }

  return (
    <div className="relative min-h-dvh overflow-hidden bg-background">
      {/* Ambient depth: cyan radial glow top-center, fading into the dark base. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-70"
        style={{
          background:
            "radial-gradient(60% 100% at 50% 0%, oklch(0.78 0.145 197 / 0.18), transparent 70%)",
        }}
      />

      <header className="relative z-10 border-b border-border/60">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <Link
            href="/signin"
            className="text-sm font-medium text-text-muted transition-colors hover:text-text"
          >
            Sign in
          </Link>
        </div>
      </header>

      <main className="relative z-10">
        <section className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6 sm:py-24">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/[0.08] px-3 py-1 text-xs font-medium text-brand-300">
            <span className="size-1.5 rounded-full bg-brand-400" aria-hidden="true" />
            Built for the ESAT — Cambridge · Imperial · UCL
          </span>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-text sm:text-5xl">
            Know exactly how ready you are.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base text-text-muted sm:text-lg">
            An honest readiness range built from your own sessions — never a single
            fake score. A plan that rebuilds after every test, focused on what
            actually moves your result.
          </p>

          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button asChild size="lg">
              <Link href="/diagnostic/start" data-testid="home-diagnostic-cta">
                Try the free diagnostic
                <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/signup" data-testid="home-signup-cta">
                Create an account
              </Link>
            </Button>
            <Button asChild size="lg" variant="ghost" className="sm:hidden">
              <Link href="/signin" data-testid="home-signin-cta">
                Sign in
              </Link>
            </Button>
          </div>

          <p className="mt-4 text-xs text-text-subtle">
            <Link
              href="/signin"
              data-testid="home-signin-cta-desktop"
              className="hidden font-medium text-text-muted hover:text-text sm:inline"
            >
              I already have an account — sign in →
            </Link>
          </p>

          {/* Product mock — a readiness card preview, the signature surface. */}
          <div className="mx-auto mt-14 max-w-xl">
            <ReadinessPreview />
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 pb-20 sm:px-6 sm:pb-28">
          <div className="grid gap-4 sm:grid-cols-3">
            <FeatureCard
              icon={<BarChart3 className="size-5 text-brand-400" />}
              title="Honest scoring"
              body="Readiness shown as a range with explicit confidence labels. No false precision from small samples."
            />
            <FeatureCard
              icon={<Compass className="size-5 text-brand-400" />}
              title="Adaptive practice"
              body="The plan rebuilds after every session — focused on the modules and topics where you'll move the needle."
            />
            <FeatureCard
              icon={<Target className="size-5 text-brand-400" />}
              title="JEE-aware"
              body="Already prepping for JEE? Practice prioritizes the ESAT-only topics your JEE syllabus doesn't cover."
            />
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-border/60">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-8 text-xs text-text-subtle sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Logo />
          <span>
            The diagnostic produces an ESAT-scale readiness range you can save by
            creating an account afterwards.
          </span>
        </div>
      </footer>
    </div>
  );
}

// A static, on-brand mock of the readiness card — pure decoration for the hero.
function ReadinessPreview() {
  return (
    <div className="rounded-xl border border-border bg-surface p-5 text-left shadow-lg">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
            Maths 1
          </p>
          <p className="mt-0.5 text-sm text-text-muted">
            <span className="tabular-nums">52</span> questions · High confidence
          </p>
        </div>
        <span className="rounded-full border border-brand-500/30 bg-brand-500/[0.08] px-2 py-0.5 text-xs font-medium text-brand-300">
          On track
        </span>
      </div>
      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-surface-muted">
        <div className="h-full w-[68%] rounded-full bg-brand-500" />
      </div>
      <div className="mt-2 flex items-center justify-between text-xs text-text-muted">
        <span className="tabular-nums">
          <span className="font-semibold text-text">6.2</span>–
          <span className="font-semibold text-text">6.8</span> estimated
        </span>
        <span>
          Target <span className="tabular-nums font-medium text-text">7.0</span>
        </span>
      </div>
      <p className="mt-3 text-xs text-brand-300">On pace for 7.0 in ~3 weeks.</p>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-surface p-5 shadow-sm transition-colors hover:border-border-strong sm:p-6">
      <span
        aria-hidden="true"
        className="flex size-10 items-center justify-center rounded-lg border border-brand-500/20 bg-brand-500/[0.08]"
      >
        {icon}
      </span>
      <h3 className="mt-3 text-base font-semibold text-text">{title}</h3>
      <p className="mt-1.5 text-sm text-text-muted">{body}</p>
    </div>
  );
}
