// Read-only listing of CourseRequirement rows for the configurator UI.
// Per Stage A user reminder: the configurator reads from this endpoint, not
// from a static lookup baked into code.
import { NextResponse } from "next/server";
import { db } from "@/db";
import { courseRequirements } from "@/db/schema/courses";

export const dynamic = "force-static";
export const revalidate = 3600; // course requirements change rarely

export async function GET() {
  const rows = await db.select().from(courseRequirements);
  // Return a stable shape for the client. lastVerifiedAt → ISO string.
  const data = rows.map((r) => ({
    id: r.id,
    university: r.university,
    ucasCourseCode: r.ucasCourseCode,
    courseName: r.courseName,
    requiredModules: r.requiredModules,
    choiceModuleSets: r.choiceModuleSets,
    totalModulesRequired: r.totalModulesRequired,
    effectiveFrom: r.effectiveFrom,
  }));
  return NextResponse.json({ courses: data });
}
