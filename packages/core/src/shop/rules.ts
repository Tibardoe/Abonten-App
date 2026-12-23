import type {
  ShopCancelReason,
  ShopCategory,
  ShopFulfilment,
  ShopOrderStatus,
  ShopProgram,
  ShopRefundStatus,
  ShopSellerAction,
} from "@abonten/types/shopType";
import { roundHalfAwayFromZero } from "../money/money";

// The rules of the Shop that the services, the screens and the database
// share (docs/architecture/shop.md). The SQL in
// supabase/migrations/20261222100000_shop_foundation.sql enforces the same
// ones (shop_order_create, shop_order_transition): change them together.
// Amounts are integer minor units; nothing here rounds money through a
// float except the one fee multiplication, rounded half away from zero as
// SQL round() does.

/** BT6: the allowed categories, in the order screens list them. */
export const SHOP_CATEGORIES: readonly ShopCategory[] = [
  "food",
  "drinks",
  "clothing",
  "accessories",
  "beauty",
  "home",
  "art",
  "books",
  "merch",
  "electronics",
  "sports",
  "kids",
  "other",
];

export function isShopCategory(value: unknown): value is ShopCategory {
  return (
    typeof value === "string" &&
    (SHOP_CATEGORIES as readonly string[]).includes(value)
  );
}

export const DEFAULT_SHOP_PROGRAM: ShopProgram = {
  enabled: false,
  sellingEnabled: true,
  deliveryEnabled: true,
  holdMinutes: 30,
  acceptWithinHours: 24,
  uncollectedCancelDays: 7,
  settleHours: 48,
  maxProductsPerShop: 200,
  maxPhotosPerProduct: 6,
  maxLinesPerOrder: 20,
};

export const SHOP_LIMITS = {
  nameMin: 2,
  shopNameMax: 80,
  productNameMax: 120,
  aboutMax: 1000,
  descriptionMax: 2000,
  noteMax: 500,
  addressMax: 300,
  optionNameMax: 60,
  optionsMax: 20,
  quantityMax: 100,
  maxPerOrderMax: 100,
  problemNoteMax: 1000,
} as const;

export type ShopPricedLine = { unitMinor: number; quantity: number };

export type ShopPricing = {
  subtotalMinor: number;
  deliveryFeeMinor: number;
  serviceFeeMinor: number;
  totalMinor: number;
};

/**
 * What an order costs (BT1): the price and the seller's delivery fee, and
 * Abonten's service fee on top of both, at the ticket rate of the market.
 */
export function priceShopOrder(
  lines: readonly ShopPricedLine[],
  deliveryFeeMinor: number,
  feeRate: number,
): ShopPricing {
  const subtotalMinor = lines.reduce(
    (acc, l) => acc + l.unitMinor * l.quantity,
    0,
  );
  const base = subtotalMinor + deliveryFeeMinor;
  const serviceFeeMinor =
    base > 0 && feeRate > 0 ? roundHalfAwayFromZero(base * feeRate) : 0;
  return {
    subtotalMinor,
    deliveryFeeMinor,
    serviceFeeMinor,
    totalMinor: base + serviceFeeMinor,
  };
}

/** Orders the seller still has to act on. */
export const SHOP_OPEN_STATUSES: readonly ShopOrderStatus[] = [
  "paid",
  "accepted",
  "ready",
  "out_for_delivery",
];

export function isShopOrderOpen(status: ShopOrderStatus): boolean {
  return SHOP_OPEN_STATUSES.includes(status);
}

/** Reasons a seller may give when cancelling an order they accepted. */
export const SHOP_SELLER_CANCEL_REASONS: readonly ShopCancelReason[] = [
  "out_of_stock",
  "cannot_fulfil",
  "not_collected",
  "shop_closed",
  "other",
];

/** Reasons a seller may give when declining a paid order. */
export const SHOP_DECLINE_REASONS: readonly ShopCancelReason[] = [
  "out_of_stock",
  "cannot_fulfil",
  "shop_closed",
  "other",
];

type OrderFacts = {
  status: ShopOrderStatus;
  fulfilment: ShopFulfilment;
};

/** What the seller may do with an order now (shop_order_transition). */
export function sellerActions(order: OrderFacts): ShopSellerAction[] {
  const { status, fulfilment } = order;
  const out: ShopSellerAction[] = [];
  if (status === "paid") out.push("accept", "decline");
  if (fulfilment === "pickup") {
    if (status === "paid" || status === "accepted") out.push("ready");
    if (status === "paid" || status === "accepted" || status === "ready") {
      out.push("complete");
    }
  } else {
    if (status === "paid" || status === "accepted") {
      out.push("out_for_delivery");
    }
    if (status === "accepted" || status === "out_for_delivery") {
      out.push("complete");
    }
  }
  if (
    status === "accepted" ||
    status === "ready" ||
    status === "out_for_delivery"
  ) {
    out.push("cancel_seller");
  }
  return out;
}

/** The buyer may cancel until the seller accepts (refunded in full). */
export function buyerMayCancel(status: ShopOrderStatus): boolean {
  return status === "pending_payment" || status === "paid";
}

/**
 * The buyer may report a problem while the order is ready, on its way, or
 * completed and not yet settled to the seller (and only once).
 */
export function buyerMayReportProblem(order: {
  status: ShopOrderStatus;
  settlesAt: string | null;
  problemReportedAt: string | null;
  now?: number;
}): boolean {
  if (order.problemReportedAt) return false;
  if (order.status === "ready" || order.status === "out_for_delivery") {
    return true;
  }
  if (order.status !== "completed" || !order.settlesAt) return false;
  return new Date(order.settlesAt).getTime() > (order.now ?? Date.now());
}

/** The pickup code is shown only while it can still be used. */
export function pickupCodeVisible(order: OrderFacts): boolean {
  return (
    order.fulfilment === "pickup" &&
    (order.status === "paid" ||
      order.status === "accepted" ||
      order.status === "ready")
  );
}

/** The step an order is at, for a progress line (0 = placed … 3 = done). */
export function orderProgressStep(status: ShopOrderStatus): number {
  switch (status) {
    case "pending_payment":
      return 0;
    case "paid":
      return 1;
    case "accepted":
      return 2;
    case "ready":
    case "out_for_delivery":
      return 3;
    case "completed":
      return 4;
    default:
      return -1;
  }
}

/** Whether the refund has reached the buyer, is on its way, or is stuck. */
export function refundPhase(
  status: ShopRefundStatus,
): "none" | "pending" | "done" | "problem" {
  if (status === "none") return "none";
  if (status === "refunded") return "done";
  if (status === "failed") return "problem";
  return "pending";
}

/** Cloudinary folder root of shop photo uploads (+ "/<account id>"). */
export const SHOP_PHOTO_FOLDER = "shop_photos";

/**
 * Whether an upload sits in the folder its account was allowed to fill (the
 * signature binds the folder to the shop's account): shop_photos/<id>/…
 */
export function isShopPhotoOf(publicId: string, accountId: string): boolean {
  return publicId.startsWith(`${SHOP_PHOTO_FOLDER}/${accountId}/`);
}

/** A slug base from a shop name ("Kente Corner" → "kente-corner"). */
export function shopSlugBase(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[ɔɛŋɖƒɣʋ]/g, (ch) =>
      ch === "ɔ"
        ? "o"
        : ch === "ɛ"
          ? "e"
          : ch === "ŋ"
            ? "n"
            : ch === "ɖ"
              ? "d"
              : ch === "ƒ"
                ? "f"
                : ch === "ɣ"
                  ? "g"
                  : "v",
    )
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70)
    .replace(/-+$/g, "");
  return base.length >= 2 ? base : "shop";
}

/** Keyset cursor for product lists: "km|createdAt|id". */
export function encodeShopCursor(
  km: number | null,
  createdAt: string,
  id: string,
): string {
  return `${km ?? ""}|${createdAt}|${id}`;
}

export function decodeShopCursor(
  cursor: string | null | undefined,
): { km: number | null; createdAt: string; id: string } | null {
  if (!cursor) return null;
  const [km, createdAt, id] = cursor.split("|");
  if (!createdAt || !id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  if (Number.isNaN(new Date(createdAt).getTime())) return null;
  const n = km === "" ? null : Number(km);
  return {
    km: n == null || !Number.isFinite(n) ? null : Math.trunc(n),
    createdAt,
    id,
  };
}
