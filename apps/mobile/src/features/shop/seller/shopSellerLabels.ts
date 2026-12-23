import type {
  ShopOrderHistoryEntry,
  ShopOrderStatus,
  ShopProductManage,
  ShopStatus,
} from "@abonten/types/shopType";
import type { BadgeTone } from "@abonten/ui-native";

// Codes the seller screens turn into words and tones. A code decides; the
// words come from the catalogs (shop.json shared labels, shopAppSeller).

export const ORDER_STATUS_TONE: Record<ShopOrderStatus, BadgeTone> = {
  pending_payment: "muted",
  paid: "warning",
  accepted: "accent",
  ready: "primary",
  out_for_delivery: "primary",
  completed: "success",
  cancelled: "destructive",
  expired: "muted",
};

export const SHOP_STATUS_TONE: Record<ShopStatus, BadgeTone> = {
  open: "success",
  paused: "warning",
  closed: "muted",
};

/** The steps an order's record may show, each with its own words. */
export const HISTORY_KINDS = [
  "created",
  "paid",
  "accepted",
  "ready",
  "out_for_delivery",
  "completed",
  "declined",
  "cancelled",
  "expired",
  "refund_planned",
  "refund_requested",
  "refunded",
  "refund_failed",
  "refund_retry",
  "refund_done_by_hand",
  "problem_reported",
  "problem_resolved",
] as const;

export type HistoryKind = (typeof HISTORY_KINDS)[number];

export function historyKind(
  entry: ShopOrderHistoryEntry,
): HistoryKind | "other" {
  return (HISTORY_KINDS as readonly string[]).includes(entry.kind)
    ? (entry.kind as HistoryKind)
    : "other";
}

/** What a product row says about whether buyers can see it. */
export type ProductVisibility =
  | "waiting"
  | "rejected"
  | "hiddenByAbonten"
  | "hidden"
  | "menuOnly"
  | "live";

export function productVisibility(p: ShopProductManage): ProductVisibility {
  if (p.moderationState === "hidden" || p.moderationState === "removed") {
    return "hiddenByAbonten";
  }
  if (p.reviewState === "rejected") return "rejected";
  if (p.reviewState === "waiting") return "waiting";
  if (p.status === "hidden") return "hidden";
  if (!p.sellOnline) return "menuOnly";
  return "live";
}

export const VISIBILITY_TONE: Record<ProductVisibility, BadgeTone> = {
  waiting: "warning",
  rejected: "destructive",
  hiddenByAbonten: "destructive",
  hidden: "muted",
  menuOnly: "accent",
  live: "success",
};
