"use server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { contentItems } from "@/db/schema/content";
import { contentItemAudit } from "@/db/schema/content-audit";
import {
  CONTENT_ITEM_STATUSES,
  VALID_RIGHTS_REVIEW_STATUSES,
} from "@/db/enums";
import { requireUser } from "@/lib/session";

async function requireAdmin() {
  const cu = await requireUser();
  if (cu.user.role !== "admin") {
    throw new Error("admin role required");
  }
  return cu;
}

const flipStatusInput = z.object({
  itemId: z.string().uuid(),
  newStatus: z.enum(CONTENT_ITEM_STATUSES),
});

export async function flipStatus(form: FormData): Promise<void> {
  const cu = await requireAdmin();
  const parsed = flipStatusInput.safeParse({
    itemId: form.get("itemId"),
    newStatus: form.get("newStatus"),
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]!.message);

  const { itemId, newStatus } = parsed.data;

  await db.transaction(async (tx) => {
    const rows = await tx
      .select({ status: contentItems.status })
      .from(contentItems)
      .where(eq(contentItems.id, itemId))
      .limit(1);
    const current = rows[0];
    if (!current) throw new Error("content item not found");
    if (current.status === newStatus) return;

    await tx
      .update(contentItems)
      .set({ status: newStatus })
      .where(eq(contentItems.id, itemId));

    await tx.insert(contentItemAudit).values({
      contentItemId: itemId,
      actorUserId: cu.user.id,
      actionType: "status_flip",
      fromValue: current.status,
      toValue: newStatus,
    });
  });

  revalidatePath("/admin/content");
  revalidatePath(`/admin/content/${itemId}`);
}

const flipRightsInput = z.object({
  itemId: z.string().uuid(),
  newStatus: z.enum(VALID_RIGHTS_REVIEW_STATUSES),
});

export async function flipRightsReviewStatus(form: FormData): Promise<void> {
  const cu = await requireAdmin();
  const parsed = flipRightsInput.safeParse({
    itemId: form.get("itemId"),
    newStatus: form.get("newStatus"),
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]!.message);

  const { itemId, newStatus } = parsed.data;

  await db.transaction(async (tx) => {
    const rows = await tx
      .select({ rights: contentItems.rightsReviewStatus })
      .from(contentItems)
      .where(eq(contentItems.id, itemId))
      .limit(1);
    const current = rows[0];
    if (!current) throw new Error("content item not found");
    if (current.rights === newStatus) return;

    await tx
      .update(contentItems)
      .set({ rightsReviewStatus: newStatus })
      .where(eq(contentItems.id, itemId));

    await tx.insert(contentItemAudit).values({
      contentItemId: itemId,
      actorUserId: cu.user.id,
      actionType: "rights_status_flip",
      fromValue: current.rights,
      toValue: newStatus,
    });
  });

  revalidatePath("/admin/content");
  revalidatePath(`/admin/content/${itemId}`);
}
