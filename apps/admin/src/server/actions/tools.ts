"use server";

import {
  assertStepUpFresh,
  currentRequestMeta,
  requireAdmin,
} from "@/lib/adminGuard";
import {
  refundToolPurchaseAdminCore,
  resolveToolRefundAdminCore,
  updateToolSettingAdminCore,
  updateToolTierAdminCore,
} from "@abonten/services/admin/tools/toolsAdminCore";
import {
  toolAdminRefundSchema,
  toolAdminResolveRefundSchema,
  toolAdminSettingSchema,
  toolAdminTierSchema,
} from "@abonten/validation/toolsSchemas";
import { revalidatePath } from "next/cache";
import { adminError, firstIssue, svc } from "./_shared";

// ── Business tools (Admin › Tools) ──────────────────────────
// Everything is re-checked and audited in @abonten/services/admin/tools.
// Every change here (a programme's switches and numbers, a price, a refund
// and what staff do with a refund the provider refused) needs tools.manage
// and a fresh re-auth. Announcements are hidden or removed through the
// ordinary moderation action (server/actions/moderation.ts), not here.

/** One tool's switch, audience, beta list and numbers. tools.manage + step-up. */
export async function updateToolSetting(input: unknown) {
  const parsed = toolAdminSettingSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  try {
    const ctx = await requireAdmin({ redirectOnFail: false });
    assertStepUpFresh(ctx);
    const res = await updateToolSettingAdminCore(
      svc(),
      ctx,
      parsed.data,
      await currentRequestMeta(),
    );
    if (res.status === 200) {
      revalidatePath("/tools/settings");
      revalidatePath("/tools");
    }
    return res;
  } catch (e) {
    return adminError(e, "updateToolSetting");
  }
}

/** A boost or featuring price, or switching that length off. tools.manage + step-up. */
export async function updateToolTier(input: unknown) {
  const parsed = toolAdminTierSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  try {
    const ctx = await requireAdmin({ redirectOnFail: false });
    assertStepUpFresh(ctx);
    const res = await updateToolTierAdminCore(
      svc(),
      ctx,
      parsed.data,
      await currentRequestMeta(),
    );
    if (res.status === 200) revalidatePath("/tools/prices");
    return res;
  } catch (e) {
    return adminError(e, "updateToolTier");
  }
}

/** Refund a paid boost or featured shop in full. tools.manage + step-up. */
export async function refundToolPurchase(input: unknown) {
  const parsed = toolAdminRefundSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  try {
    const ctx = await requireAdmin({ redirectOnFail: false });
    assertStepUpFresh(ctx);
    const res = await refundToolPurchaseAdminCore(
      svc(),
      ctx,
      parsed.data,
      await currentRequestMeta(),
    );
    if (res.status === 200) {
      revalidatePath("/tools/purchases");
      revalidatePath("/tools");
    }
    return res;
  } catch (e) {
    return adminError(e, "refundToolPurchase");
  }
}

/**
 * A refund the provider refused or never confirmed: ask again, or record
 * it as refunded by hand. tools.manage + step-up.
 */
export async function resolveToolRefund(input: unknown) {
  const parsed = toolAdminResolveRefundSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  try {
    const ctx = await requireAdmin({ redirectOnFail: false });
    assertStepUpFresh(ctx);
    const res = await resolveToolRefundAdminCore(
      svc(),
      ctx,
      parsed.data,
      await currentRequestMeta(),
    );
    if (res.status === 200) {
      revalidatePath("/tools/purchases");
      revalidatePath("/tools");
    }
    return res;
  } catch (e) {
    return adminError(e, "resolveToolRefund");
  }
}
