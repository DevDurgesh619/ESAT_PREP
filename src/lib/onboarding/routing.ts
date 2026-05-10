// Decide where a user should be sent based on their auth + onboarding state.
import type { CurrentUser } from "@/lib/session";

export type OnboardingDestination =
  | "/verify/pending"
  | "/onboarding/courses"
  | "/onboarding/context"
  | "/onboarding/review"
  | "/dashboard";

/**
 * Returns the canonical landing route for the user given their current state.
 * Caller (middleware, signin action, verify action) redirects accordingly.
 */
export function nextDestination(cu: CurrentUser): OnboardingDestination {
  if (cu.user.status !== "active") return "/verify/pending";

  // If a profile exists with onboarding_completed_at, they're done.
  if (cu.profile && cu.profile.onboardingCompletedAt) return "/dashboard";

  // Otherwise route based on draft progress.
  const step = cu.draft?.stepCompleted ?? null;
  if (step === null) return "/onboarding/courses";
  if (step === "courses") return "/onboarding/context";
  if (step === "context") return "/onboarding/review";
  return "/onboarding/courses";
}
