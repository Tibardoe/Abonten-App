import { openExternalLink } from "@/lib/legalLinks";
import { PUBLIC_SITE_ORIGIN } from "@abonten/core/brand/socialLinks";
import type {
  AnnouncementLinkView,
  AnnouncementView,
  ToolCard,
  ToolGroup,
  ToolId,
} from "@abonten/types/toolsType";
import type { IoniconName } from "@abonten/ui-native";
import type { useRouter } from "expo-router";

type Router = ReturnType<typeof useRouter>;

// Where each Tools card opens in the app. The hub's answer names the
// website page (`href`); the app has its own screen for every tool today,
// so the website is only the fallback for a card added on the server
// before this build knows it (opened in the in-app browser, in the app's
// language).

const APP_ROUTE: Record<ToolId, string> = {
  feature_event: "/(app)/organizer/events",
  feature_place: "/(app)/organizer/places",
  promote_spotlight: "/(app)/spotlight/manage",
  announcements: "/(app)/organizer/tools/announcements",
  announcement_boost: "/(app)/organizer/tools/announcements",
  share_kit: "/(app)/organizer/events",
  promoter_commission: "/(app)/organizer/events",
  promo_codes: "/(app)/organizer/events",
  group_prices: "/(app)/organizer/events",
  comps: "/(app)/organizer/events",
  ticket_plans: "/(app)/organizer/events",
  waitlist: "/(app)/organizer/tools/waitlists",
  shop: "/(app)/organizer/shop",
  shop_orders: "/(app)/organizer/shop?tab=orders",
  shop_feature: "/(app)/organizer/tools/purchases",
  menu: "/(app)/organizer/shop?tab=products",
  page_links: "/(app)/organizer/tools/page",
  page_faqs: "/(app)/organizer/tools/page",
  opening_hours: "/(app)/organizer/places",
  event_insights: "/(app)/organizer/events",
  place_insights: "/(app)/organizer/places",
  shop_insights: "/(app)/organizer/shop?tab=insights",
  finances: "/(app)/organizer/finance",
  payouts: "/(app)/organizer/payouts",
  team: "/(app)/settings/teams",
  verification: "/(app)/organizer/verification",
  identity: "/(app)/settings/identity",
};

export const TOOL_ICON: Record<ToolId, IoniconName> = {
  feature_event: "star-outline",
  feature_place: "star-outline",
  promote_spotlight: "play-circle-outline",
  announcements: "megaphone-outline",
  announcement_boost: "rocket-outline",
  share_kit: "share-social-outline",
  promoter_commission: "people-outline",
  promo_codes: "pricetag-outline",
  group_prices: "people-circle-outline",
  comps: "gift-outline",
  ticket_plans: "calendar-number-outline",
  waitlist: "hourglass-outline",
  shop: "storefront-outline",
  shop_orders: "receipt-outline",
  shop_feature: "sparkles-outline",
  menu: "restaurant-outline",
  page_links: "link-outline",
  page_faqs: "help-circle-outline",
  opening_hours: "time-outline",
  event_insights: "stats-chart-outline",
  place_insights: "analytics-outline",
  shop_insights: "bar-chart-outline",
  finances: "wallet-outline",
  payouts: "cash-outline",
  team: "people-outline",
  verification: "shield-checkmark-outline",
  identity: "id-card-outline",
};

/** The hub's groups, in the order the hub shows them. */
export const TOOL_GROUPS: ToolGroup[] = [
  "reach",
  "sell",
  "shop",
  "page",
  "insights",
  "money",
  "team",
];

export function openToolCard(router: Router, card: ToolCard): void {
  const route = (APP_ROUTE as Partial<Record<string, string>>)[card.id];
  if (route) {
    router.push(route as never);
    return;
  }
  if (card.href) void openExternalLink(`${PUBLIC_SITE_ORIGIN}${card.href}`);
}

/** The app's screen for what an update links to (null: not in the app). */
export function announcementLinkRoute(
  link: AnnouncementLinkView,
): string | null {
  if (link.kind === "event") return `/(app)/event/${link.id}`;
  if (link.kind === "place") return `/(app)/place/${link.id}`;
  // A product's path is /shop/<slug>/item/<id>.
  const m = link.path.match(/^\/shop\/([a-z0-9-]{1,90})\/item\//);
  return m ? `/(app)/shop/${m[1]}/item/${link.id}` : null;
}

/** The page of whoever posted an update. */
export function publisherRoute(item: AnnouncementView): string | null {
  if (item.placeId) return `/(app)/place/${item.placeId}`;
  if (item.publisherUsername) {
    return `/(app)/user/${encodeURIComponent(item.publisherUsername)}`;
  }
  return null;
}
