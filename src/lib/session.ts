// Session helpers — wrap Auth.js v5's `auth()` to load the application user
// row (with status, role) for the current request. Keeps server actions and
// pages from re-querying the user table.
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { users, studentProfiles } from "@/db/schema/users";
import { onboardingDrafts } from "@/db/schema/onboarding";
import type { User, StudentProfile } from "@/db/schema/users";
import type { OnboardingDraft } from "@/db/schema/onboarding";

export type CurrentUser = {
  user: User;
  profile: StudentProfile | null;
  draft: OnboardingDraft | null;
};

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;

  const userRows = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const user = userRows[0];
  if (!user) return null;

  const profileRows = await db
    .select()
    .from(studentProfiles)
    .where(eq(studentProfiles.userId, userId))
    .limit(1);

  const draftRows = await db
    .select()
    .from(onboardingDrafts)
    .where(eq(onboardingDrafts.userId, userId))
    .limit(1);

  return {
    user,
    profile: profileRows[0] ?? null,
    draft: draftRows[0] ?? null,
  };
}

export async function requireUser(): Promise<CurrentUser> {
  const cu = await getCurrentUser();
  if (!cu) redirect("/signin");
  return cu;
}
