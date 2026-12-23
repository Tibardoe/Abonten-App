"use server";

import {
  assertStepUpFresh,
  currentRequestMeta,
  requireAdmin,
} from "@/lib/adminGuard";
import {
  adminShopActionCore,
  adminShopOrderActionCore,
  reviewShopProductCore,
  updateShopSettingsCore,
} from "@abonten/services/admin/shop/shopAdminCore";
import {
  shopAdminOrderActionSchema,
  shopAdminShopActionSchema,
  shopProductReviewSchema,
  shopSettingsSchema,
} from "@abonten/validation/shopSchemas";
import { revalidatePath } from "next/cache";
import { adminError, firstIssue, svc } from "./_shared";

// ── Shop (Admin › Shop) ─────────────────────────────────────
// Everything is re-checked and audited in @abonten/services/admin/shop.
// The settings, pausing a shop and the money actions on an order
// (cancel with a refund, ask the provider again, record a refund made by
// hand) need shop.manage and a fresh re-auth. A first check and closing a
// reported problem with the sale standing need shop.review and move no
// money.

/** The programme switches and limits. shop.manage + step-up. */
export async function updateShopSettings(input: unknown) {
  const parsed = shopSettingsSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  try {
    const ctx = await requireAdmin({ redirectOnFail: false });
    assertStepUpFresh(ctx);
    const res = await updateShopSettingsCore(
      svc(),
      ctx,
      parsed.data,
      await currentRequestMeta(),
    );
    if (res.status === 200) revalidatePath("/shop/settings");
    return res;
  } catch (e) {
    return adminError(e, "updateShopSettings");
  }
}

/** Approve a waiting product, or turn it down with a reason. shop.review. */
export async function reviewShopProduct(input: unknown) {
  const parsed = shopProductReviewSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  try {
    const ctx = await requireAdmin({ redirectOnFail: false });
    const res = await reviewShopProductCore(
      svc(),
      ctx,
      parsed.data,
      await currentRequestMeta(),
    );
    if (res.status === 200) {
      revalidatePath("/shop/review");
      revalidatePath("/shop");
      revalidatePath("/shop/shops", "layout");
    }
    return res;
  } catch (e) {
    return adminError(e, "reviewShopProduct");
  }
}

/** Pause a shop, or lift a pause staff made. shop.manage + step-up. */
export async function adminShopAction(input: unknown) {
  const parsed = shopAdminShopActionSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  try {
    const ctx = await requireAdmin({ redirectOnFail: false });
    assertStepUpFresh(ctx);
    const res = await adminShopActionCore(
      svc(),
      ctx,
      parsed.data,
      await currentRequestMeta(),
    );
    if (res.status === 200) {
      revalidatePath("/shop/shops", "layout");
      revalidatePath("/shop");
    }
    return res;
  } catch (e) {
    return adminError(e, "adminShopAction");
  }
}

/**
 * Staff on one order. Closing a report with the sale standing is
 * shop.review; cancelling with a refund and the refund actions are
 * shop.manage + step-up.
 */
export async function adminShopOrderAction(input: unknown) {
  const parsed = shopAdminOrderActionSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  try {
    const ctx = await requireAdmin({ redirectOnFail: false });
    if (parsed.data.action !== "resolve_problem") assertStepUpFresh(ctx);
    const res = await adminShopOrderActionCore(
      svc(),
      ctx,
      parsed.data,
      await currentRequestMeta(),
    );
    if (res.status === 200) {
      revalidatePath(`/shop/orders/${parsed.data.orderId}`);
      revalidatePath("/shop/orders");
      revalidatePath("/shop");
    }
    return res;
  } catch (e) {
    return adminError(e, "adminShopOrderAction");
  }
}
