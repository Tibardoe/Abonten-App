import type { PageOwnerKind, ToolPurchaseKind } from "@abonten/types/toolsType";

// React Query keys of the business tools (docs/architecture/business-tools.md).
// A switch of "Managing as" resets every query (useSwitchActingTeam), so the
// acting account is not part of the keys. A paid tool's payment invalidates
// everything under "tools" (PaymentMethodSelector).
export const toolKeys = {
  all: ["tools"] as const,
  programs: (userId: string | null) =>
    [...toolKeys.all, "programs", userId] as const,
  overview: () => [...toolKeys.all, "overview"] as const,
  announcements: () => [...toolKeys.all, "announcements"] as const,
  purchases: () => [...toolKeys.all, "purchases"] as const,
  purchaseOptions: (kind: ToolPurchaseKind, subjectId: string) =>
    [...toolKeys.all, "purchase-options", kind, subjectId] as const,
  pageExtrasManage: (kind: PageOwnerKind, id: string) =>
    [...toolKeys.all, "page-extras-manage", kind, id] as const,
  pageExtras: (kind: PageOwnerKind, id: string) =>
    [...toolKeys.all, "page-extras", kind, id] as const,
  updates: (accountId: string | null, placeId: string | null) =>
    [...toolKeys.all, "updates", accountId, placeId] as const,
  sponsored: (lat: number | null, lng: number | null) =>
    [...toolKeys.all, "sponsored", lat, lng] as const,
  featuredShops: (lat: number | null, lng: number | null) =>
    [...toolKeys.all, "featured-shops", lat, lng] as const,
  waitlistStatus: (eventId: string) =>
    [...toolKeys.all, "waitlist-status", eventId] as const,
  waitlists: () => [...toolKeys.all, "waitlists"] as const,
  waitlist: (eventId: string) =>
    [...toolKeys.all, "waitlists", eventId] as const,
  ownEvents: () => [...toolKeys.all, "own-events"] as const,
  ownPlaces: () => [...toolKeys.all, "own-places"] as const,
  ownProducts: () => [...toolKeys.all, "own-products"] as const,
  ownShops: () => [...toolKeys.all, "own-shops"] as const,
};
