import { Badge, cn } from "@/components/ui";
import { PUBLIC_SITE_ORIGIN } from "@abonten/core/brand/socialLinks";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import { formatMoney } from "@abonten/core/money/formatMoney";
import type {
  ShopCancelReason,
  ShopCategory,
  ShopFulfilment,
  ShopOrderStatus,
  ShopPhoto,
  ShopProductStatus,
  ShopRefundStatus,
  ShopReviewState,
  ShopStatus,
} from "@abonten/types/shopType";
import Link from "next/link";

// Words and tones for Admin › Shop. The admin console is English-only; the
// buyer- and seller-facing words live in the shop catalogs.

type Tone = "neutral" | "info" | "success" | "warning" | "danger";

const ORDER_STATUS: Record<ShopOrderStatus, { label: string; tone: Tone }> = {
  pending_payment: { label: "Not paid yet", tone: "warning" },
  paid: { label: "New, waiting for the seller", tone: "info" },
  accepted: { label: "Accepted", tone: "info" },
  ready: { label: "Ready to collect", tone: "info" },
  out_for_delivery: { label: "On the way", tone: "info" },
  completed: { label: "Completed", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  expired: { label: "Expired unpaid", tone: "neutral" },
};

export function orderStatusBadge(status: ShopOrderStatus) {
  const s = ORDER_STATUS[status] ?? { label: status, tone: "neutral" };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

const REFUND: Record<ShopRefundStatus, { label: string; tone: Tone } | null> = {
  none: null,
  planned: { label: "Refund planned", tone: "info" },
  requesting: { label: "Refund being asked", tone: "warning" },
  requested: { label: "Refund asked, waiting for the provider", tone: "info" },
  refunded: { label: "Refunded", tone: "success" },
  failed: { label: "Refund needs staff", tone: "danger" },
};

export function shopRefundBadge(status: ShopRefundStatus) {
  const r = REFUND[status];
  return r ? <Badge tone={r.tone}>{r.label}</Badge> : null;
}

export function problemBadge(order: {
  problemReportedAt: string | null;
  problemResolvedAt: string | null;
}) {
  if (!order.problemReportedAt) return null;
  return order.problemResolvedAt ? (
    <Badge tone="neutral">Problem closed</Badge>
  ) : (
    <Badge tone="danger">Problem reported</Badge>
  );
}

export const CANCEL_REASON: Record<ShopCancelReason, string> = {
  buyer_changed_mind: "The buyer cancelled",
  out_of_stock: "Out of stock",
  cannot_fulfil: "The seller couldn't fulfil it",
  not_collected: "Not collected",
  not_accepted: "The seller didn't accept it in time",
  shop_closed: "The shop closed",
  problem_refund: "Refunded after a reported problem",
  staff: "Cancelled by staff",
  unpaid: "Not paid",
  other: "Another reason",
};

export const CANCELLED_BY: Record<string, string> = {
  buyer: "the buyer",
  seller: "the seller",
  staff: "staff",
  system: "Abonten (automatic)",
};

export const FULFILMENT: Record<ShopFulfilment, string> = {
  pickup: "Pickup",
  delivery: "Seller's delivery",
};

const SHOP_STATUS: Record<ShopStatus, { label: string; tone: Tone }> = {
  open: { label: "Open", tone: "success" },
  paused: { label: "Paused", tone: "warning" },
  closed: { label: "Closed", tone: "neutral" },
};

export const PAUSED_REASON: Record<string, string> = {
  seller: "by the seller",
  staff: "by Abonten",
  owner_changed: "the place changed owner",
};

export function shopStatusBadge(
  status: ShopStatus,
  pausedReason?: string | null,
) {
  const s = SHOP_STATUS[status] ?? { label: status, tone: "neutral" };
  const why =
    status === "paused" && pausedReason ? PAUSED_REASON[pausedReason] : null;
  return (
    <Badge tone={s.tone}>
      {s.label}
      {why ? ` ${why}` : ""}
    </Badge>
  );
}

const REVIEW: Record<ShopReviewState, { label: string; tone: Tone }> = {
  waiting: { label: "Waiting for a check", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Turned down", tone: "danger" },
};

export function reviewBadge(state: ShopReviewState) {
  const r = REVIEW[state] ?? { label: state, tone: "neutral" };
  return <Badge tone={r.tone}>{r.label}</Badge>;
}

export const PRODUCT_STATUS: Record<ShopProductStatus, string> = {
  active: "Listed",
  hidden: "Hidden by the seller",
  archived: "Archived",
};

export function moderationBadge(state: string) {
  if (!state || state === "visible") return null;
  return (
    <Badge tone={state === "removed" ? "danger" : "warning"}>
      {state === "removed"
        ? "Removed by staff"
        : state === "hidden"
          ? "Hidden by staff"
          : "Restricted by staff"}
    </Badge>
  );
}

export const CATEGORY: Record<ShopCategory, string> = {
  food: "Food",
  drinks: "Drinks",
  clothing: "Clothing",
  accessories: "Accessories",
  beauty: "Beauty",
  home: "Home",
  art: "Art",
  books: "Books",
  merch: "Merch",
  electronics: "Electronics",
  sports: "Sports",
  kids: "Kids",
  other: "Other",
};

export const HISTORY_KIND: Record<string, string> = {
  created: "Order placed",
  paid: "Paid",
  accepted: "Accepted",
  ready: "Ready to collect",
  out_for_delivery: "Sent out for delivery",
  completed: "Completed",
  declined: "Declined by the seller",
  cancelled: "Cancelled",
  expired: "Expired unpaid",
  refund_planned: "Refund planned",
  refund_requested: "Refund asked of the provider",
  refunded: "Refunded",
  refund_failed: "Refund failed",
  refund_retry: "Refund asked again by staff",
  refund_done_by_hand: "Recorded as refunded by staff",
  problem_reported: "Problem reported by the buyer",
  problem_resolved: "Problem closed",
};

export const HISTORY_BY: Record<string, string> = {
  buyer: "buyer",
  seller: "seller",
  staff: "staff",
  system: "Abonten",
};

export function minor(amountMinor: number, currency: string): string {
  return formatMoney({ amountMinor, currency }, { locale: "en" });
}

export function photoUrl(
  photo: ShopPhoto,
  size: { width: number; height?: number },
): string {
  return buildCloudinaryUrl(photo.publicId, photo.version ?? 1, size);
}

/** The shop's public page on the website. */
export function publicShopUrl(slug: string): string {
  const base = (process.env.WEB_BASE_URL || PUBLIC_SITE_ORIGIN).replace(
    /\/$/,
    "",
  );
  return `${base}/shop/${slug}`;
}

const TABS = [
  { href: "/shop", label: "Overview" },
  { href: "/shop/review", label: "First checks" },
  { href: "/shop/shops", label: "Shops" },
  { href: "/shop/orders", label: "Orders" },
  { href: "/shop/settings", label: "Settings" },
];

export function ShopTabs({ active }: { active: string }) {
  return (
    <div className="mb-4 flex flex-wrap gap-1 border-b border-border pb-2">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={active === t.href ? "page" : undefined}
          className={cn(
            "rounded px-3 py-1.5 text-xs",
            active === t.href
              ? "bg-primary text-primary-foreground"
              : "border border-border hover:bg-muted",
          )}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}
