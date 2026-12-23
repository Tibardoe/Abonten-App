import { logger } from "@abonten/core/logger";
import { fromMajor } from "@abonten/core/money/money";
import type { NoticeParams } from "@abonten/core/notifications/notices";
import type { ShopCancelReason } from "@abonten/types/shopType";
import { createNotificationCore } from "../notifications/createNotification";
import { getSupabaseServiceClient } from "../supabase/serviceClient";

// The notices of the Shop (docs/architecture/shop.md). Each is a registry
// notice (@abonten/core/notifications/notices, `shop_*`) worded for the
// recipient: amounts go in as minor units with the currency, times as
// instants with the shop's zone. A notice to a team seller is copied to the
// members whose role covers it (team_notice_capability: `shop_order_*` →
// orders.fulfil, `shop_*` → shop.manage). Best-effort: a notice that fails
// never undoes a payment, a step or a refund.

type OrderContext = {
  id: string;
  code: string;
  buyerId: string;
  sellerId: string;
  shopId: string;
  shopName: string;
  timezone: string;
  currency: string;
  fulfilment: "pickup" | "delivery";
  status: string;
  saleMinor: number;
  totalMinor: number;
  refundMinor: number;
  items: number;
  acceptBy: string | null;
  settlesAt: string | null;
  cancelReason: ShopCancelReason | null;
  cancelledBy: string | null;
  photo: { publicId: string; version: string | null } | null;
};

async function loadOrder(orderId: string): Promise<OrderContext | null> {
  const { data, error } = await getSupabaseServiceClient()
    .from("shop_order")
    .select(
      "id, code, buyer_id, seller_account_id, shop_id, currency, fulfilment, status, subtotal, delivery_fee, total, refund_minor, accept_by, settles_at, cancel_reason, cancelled_by, shop:shop_id(name, timezone, image_public_id, image_version), items:shop_order_item(quantity)",
    )
    .eq("id", orderId)
    .maybeSingle();
  if (error || !data) {
    if (error) logger.error(`shopNotices: load failed (${error.message})`);
    return null;
  }
  const shop = data.shop as unknown as {
    name: string;
    timezone: string;
    image_public_id: string | null;
    image_version: string | null;
  } | null;
  const currency = String(data.currency).trim();
  const items = (data.items as unknown as { quantity: number }[]) ?? [];
  return {
    id: data.id,
    code: data.code,
    buyerId: data.buyer_id,
    sellerId: data.seller_account_id,
    shopId: data.shop_id,
    shopName: shop?.name ?? "",
    timezone: shop?.timezone ?? "UTC",
    currency,
    fulfilment: data.fulfilment === "delivery" ? "delivery" : "pickup",
    status: data.status,
    saleMinor: fromMajor(
      Number(data.subtotal) + Number(data.delivery_fee),
      currency,
    ).amountMinor,
    totalMinor: fromMajor(Number(data.total), currency).amountMinor,
    refundMinor:
      data.refund_minor == null
        ? fromMajor(Number(data.total), currency).amountMinor
        : Number(data.refund_minor),
    items: items.reduce((n, i) => n + Number(i.quantity), 0),
    acceptBy: data.accept_by,
    settlesAt: data.settles_at,
    cancelReason: data.cancel_reason as ShopCancelReason | null,
    cancelledBy: data.cancelled_by,
    photo: shop?.image_public_id
      ? { publicId: shop.image_public_id, version: shop.image_version }
      : null,
  };
}

async function toBuyer(
  ctx: OrderContext,
  id: string,
  params: NoticeParams = {},
): Promise<void> {
  await createNotificationCore(getSupabaseServiceClient(), {
    userId: ctx.buyerId,
    type: "shop_purchase",
    notice: {
      id,
      params: {
        code: ctx.code,
        shop: ctx.shopName,
        currency: ctx.currency,
        timezone: ctx.timezone,
        fulfilment: ctx.fulfilment,
        ...params,
      },
    },
    link: `/orders/${ctx.code}`,
    data: { kind: "shop_purchase", orderCode: ctx.code, shopId: ctx.shopId },
    imagePublicId: ctx.photo?.publicId ?? null,
    imageVersion: ctx.photo?.version ?? null,
  }).catch((error) =>
    logger.error(`shopNotices: ${id} for order ${ctx.code} failed (${error})`),
  );
}

async function toSeller(
  ctx: OrderContext,
  type: string,
  id: string,
  params: NoticeParams = {},
): Promise<void> {
  await createNotificationCore(getSupabaseServiceClient(), {
    userId: ctx.sellerId,
    type,
    notice: {
      id,
      params: {
        code: ctx.code,
        shop: ctx.shopName,
        currency: ctx.currency,
        timezone: ctx.timezone,
        fulfilment: ctx.fulfilment,
        ...params,
      },
    },
    link: `/manage/shop/orders/${ctx.code}`,
    data: { kind: "shop_sale", orderCode: ctx.code, shopId: ctx.shopId },
  }).catch((error) =>
    logger.error(`shopNotices: ${id} for order ${ctx.code} failed (${error})`),
  );
}

/** A payment was recorded: the buyer's receipt, the seller's new order. */
export async function noticeShopOrderPaid(
  orderId: string,
  autoAccepted: boolean,
): Promise<void> {
  const ctx = await loadOrder(orderId);
  if (!ctx) return;
  const accepted = autoAccepted ? "yes" : "no";
  await toBuyer(ctx, "shop_purchase_paid", {
    autoAccepted: accepted,
    deadlineAt: ctx.acceptBy,
  });
  await toSeller(ctx, "shop_order_paid", "shop_order_new", {
    saleMinor: ctx.saleMinor,
    items: ctx.items,
    autoAccepted: accepted,
    deadlineAt: ctx.acceptBy,
  });
}

const STEP_NOTICE: Record<string, string> = {
  accepted: "shop_purchase_accepted",
  ready: "shop_purchase_ready",
  out_for_delivery: "shop_purchase_on_the_way",
  completed: "shop_purchase_completed",
};

/** The seller moved the order on: the buyer hears where it is. */
export async function noticeShopOrderStep(
  orderId: string,
  step: string,
): Promise<void> {
  const id = STEP_NOTICE[step];
  if (!id) return;
  const ctx = await loadOrder(orderId);
  if (!ctx) return;
  await toBuyer(
    ctx,
    id,
    step === "completed" ? { deadlineAt: ctx.settlesAt } : {},
  );
}

/**
 * A paid order was cancelled and its money is going back: the buyer is told
 * whoever cancelled it (it is their record of the refund), the seller
 * unless they cancelled it themselves.
 */
export async function noticeShopOrderCancelled(orderId: string): Promise<void> {
  const ctx = await loadOrder(orderId);
  if (!ctx || ctx.status !== "cancelled") return;
  await toBuyer(ctx, "shop_purchase_cancelled", {
    reason: ctx.cancelReason ?? "other",
    refundMinor: ctx.refundMinor,
  });
  const sellerNotice =
    ctx.cancelledBy === "buyer"
      ? "shop_order_cancelled_by_buyer"
      : ctx.cancelledBy === "system"
        ? "shop_order_not_accepted"
        : ctx.cancelledBy === "staff"
          ? "shop_order_cancelled_by_staff"
          : null;
  if (sellerNotice) {
    await toSeller(ctx, "shop_order_cancelled", sellerNotice);
  }
}

/** The provider confirmed the refund. */
export async function noticeShopRefunded(orderId: string): Promise<void> {
  const ctx = await loadOrder(orderId);
  if (!ctx) return;
  await toBuyer(ctx, "shop_purchase_refunded", {
    refundMinor: ctx.refundMinor,
  });
}

/** The refund could not be sent: staff have it. */
export async function noticeShopRefundProblem(orderId: string): Promise<void> {
  const ctx = await loadOrder(orderId);
  if (!ctx) return;
  await toBuyer(ctx, "shop_purchase_refund_problem");
}

/** The buyer reported a problem: the seller knows the money waits. */
export async function noticeShopProblemReported(
  orderId: string,
): Promise<void> {
  const ctx = await loadOrder(orderId);
  if (!ctx) return;
  await toSeller(ctx, "shop_order_problem", "shop_order_problem");
}

/** Staff closed the report without a refund: the sale stands. */
export async function noticeShopProblemResolved(
  orderId: string,
): Promise<void> {
  const ctx = await loadOrder(orderId);
  if (!ctx) return;
  await toSeller(ctx, "shop_order_problem", "shop_order_problem_resolved");
}

/** Staff checked a product of a shop that had not passed its first check. */
export async function noticeShopProductReviewed(
  productId: string,
  decision: "approved" | "rejected",
  reason: string | null,
): Promise<void> {
  const svc = getSupabaseServiceClient();
  const { data, error } = await svc
    .from("shop_product")
    .select("id, name, photos, shop:shop_id(id, account_id)")
    .eq("id", productId)
    .maybeSingle();
  if (error || !data) {
    if (error)
      logger.error(`shopNotices: product load failed (${error.message})`);
    return;
  }
  const shop = data.shop as unknown as {
    id: string;
    account_id: string;
  } | null;
  if (!shop) return;
  const photo = Array.isArray(data.photos)
    ? (data.photos[0] as { publicId?: string; version?: string } | undefined)
    : undefined;
  await createNotificationCore(svc, {
    userId: shop.account_id,
    type:
      decision === "approved"
        ? "shop_product_approved"
        : "shop_product_rejected",
    notice: {
      id:
        decision === "approved"
          ? "shop_product_approved"
          : "shop_product_rejected",
      params: { product: data.name, reason: reason ?? "" },
    },
    link: "/manage/shop?tab=products",
    data: { kind: "shop_product", shopId: shop.id, productId: data.id },
    imagePublicId: photo?.publicId ?? null,
    imageVersion: photo?.version ?? null,
  }).catch((e) =>
    logger.error(`shopNotices: product notice for ${productId} failed (${e})`),
  );
}
