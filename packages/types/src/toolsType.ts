// The business tools (docs/architecture/business-tools.md): the Tools hub,
// announcements and their boost, waiting lists, page extras (links and
// questions) and featured shops. Money on the wire is integer minor units
// with its currency, like every other amount the apps format.

import type { ShopPhoto } from "./shopType";

export type ToolKey =
  | "announcements"
  | "waitlist"
  | "page_extras"
  | "paid_tools";

export type ToolAudience = "staff" | "beta" | "all";

/** One tool as one person sees it: on for them, and its numbers. */
export type ToolPrograms = {
  announcements: {
    enabled: boolean;
    freePerWeek: number;
    updatesDays: number;
    pushesPerFollowerPerDay: number;
  };
  waitlist: {
    enabled: boolean;
    headStartMinutes: number;
    headStartPeople: number;
  };
  pageExtras: { enabled: boolean; maxLinks: number; maxFaqs: number };
  paidTools: { enabled: boolean; holdMinutes: number; boostRadiusKm: number };
};

// ── Tools hub ─────────────────────────────────────────────────────────

export type ToolGroup =
  | "reach"
  | "sell"
  | "shop"
  | "page"
  | "insights"
  | "money"
  | "team";

/** What a card says about the tool for this account. */
export type ToolState = "on" | "setup" | "off" | "soon";

export type ToolId =
  | "feature_event"
  | "feature_place"
  | "promote_spotlight"
  | "announcements"
  | "announcement_boost"
  | "share_kit"
  | "promoter_commission"
  | "promo_codes"
  | "group_prices"
  | "comps"
  | "ticket_plans"
  | "waitlist"
  | "shop"
  | "shop_orders"
  | "shop_feature"
  | "menu"
  | "page_links"
  | "page_faqs"
  | "opening_hours"
  | "event_insights"
  | "place_insights"
  | "shop_insights"
  | "finances"
  | "payouts"
  | "team"
  | "verification"
  | "identity";

export type ToolCard = {
  id: ToolId;
  group: ToolGroup;
  state: ToolState;
  /** A paid tool (pay per use, BT4). */
  paid: boolean;
  /** Where it opens on the website; the app maps the id to its screen. */
  href: string | null;
  /** A number worth showing on the card (open orders, people waiting…). */
  count: number | null;
};

export type ToolsOverview = {
  /** The account the hub is for (the person, or the team they chose). */
  accountId: string;
  accountKind: "person" | "team";
  /** Its display name and handle, shown at the top of the hub. */
  accountName: string | null;
  accountUsername: string | null;
  counts: {
    events: number;
    upcomingEvents: number;
    places: number;
    followers: number;
    shops: number;
    openShopOrders: number;
    waitingPeople: number;
    announcementsThisWeek: number;
  };
  programs: ToolPrograms;
  tools: ToolCard[];
};

// ── Page extras ───────────────────────────────────────────────────────

export type PageOwnerKind = "account" | "place" | "event";

export type PageLink = { label: string; url: string };

export type PageFaq = { question: string; answer: string };

export type PageExtras = {
  links: PageLink[];
  faqs: PageFaq[];
};

export type PageExtrasManage = PageExtras & {
  ownerKind: PageOwnerKind;
  ownerId: string;
  maxLinks: number;
  maxFaqs: number;
};

// ── Announcements ─────────────────────────────────────────────────────

export type AnnouncementLinkKind = "event" | "place" | "product";

export type AnnouncementLinkView = {
  kind: AnnouncementLinkKind;
  id: string;
  title: string;
  /** The website path it opens. */
  path: string;
};

/** An update as people see it under Updates (or as a Sponsored card). */
export type AnnouncementView = {
  id: string;
  accountId: string;
  placeId: string | null;
  publisherName: string;
  publisherUsername: string | null;
  publisherPlaceSlug: string | null;
  publisherImage: ShopPhoto | null;
  body: string;
  photo: ShopPhoto | null;
  link: AnnouncementLinkView | null;
  createdAt: string;
  /** Set on a Sponsored card (a boost running now). */
  boostId?: string | null;
};

/** The author's view: who was told and what it did. */
/** A boosted update shown as a Sponsored card. */
export type SponsoredAnnouncement = AnnouncementView & { boostId: string };

export type AnnouncementManage = AnnouncementView & {
  status: "published" | "deleted";
  moderationState: string;
  expiresAt: string;
  recipients: number;
  pushed: number;
  opened: number;
  boost: {
    active: boolean;
    endsAt: string | null;
    impressions: number;
    clicks: number;
  } | null;
};

export type AnnouncementsManage = {
  program: ToolPrograms["announcements"];
  /** Followers who would be told by a new announcement. */
  followers: number;
  /** Announcements posted in the last 7 days (deleted ones count). */
  usedThisWeek: number;
  /** When the next free one is available, when the allowance is used. */
  nextFreeAt: string | null;
  /** The places the account may post as (its places, for its role). */
  places: { id: string; name: string; slug: string | null }[];
  items: AnnouncementManage[];
};

export type AnnouncementInput = {
  /** Post as one of the account's places; absent = as the account. */
  placeId?: string | null;
  body: string;
  photo?: ShopPhoto | null;
  link?: { kind: AnnouncementLinkKind; id: string } | null;
};

// ── Waiting lists ─────────────────────────────────────────────────────

/** A person's place on an event's waiting list. */
export type WaitlistStatus = {
  /** The list can be joined (programme on, event sold out and open). */
  canJoin: boolean;
  joined: boolean;
  /** Their place in the order they joined (1 = first). */
  position: number | null;
  waiting: number;
  soldOut: boolean;
};

/** One upcoming event on the organizer's Waiting lists screen. */
export type WaitlistEventRow = {
  eventId: string;
  eventCode: string;
  title: string;
  startsAt: string | null;
  timezone: string;
  waiting: number;
  soldOut: boolean;
};

export type WaitlistOrganizerView = {
  eventId: string;
  eventCode: string;
  title: string;
  startsAt: string | null;
  /** The event's own zone: every time on the screen is shown in it. */
  timezone: string;
  waiting: number;
  soldOut: boolean;
  releases: {
    releasedAt: string;
    toldEarly: number;
    toldRest: number | null;
  }[];
};

// ── Paid tools: boosts and featured shops ─────────────────────────────

export type ToolPurchaseKind = "announcement_boost" | "shop_feature";

export type ToolPriceTier = {
  id: number;
  kind: ToolPurchaseKind;
  days: number;
  priceMinor: number;
  currency: string;
};

export type ToolPurchaseStatus =
  | "pending_payment"
  | "paid"
  | "expired"
  | "cancelled"
  | "refunded";

export type ToolPurchaseView = {
  id: string;
  kind: ToolPurchaseKind;
  status: ToolPurchaseStatus;
  subjectId: string;
  subjectTitle: string;
  days: number;
  amountMinor: number;
  currency: string;
  createdAt: string;
  paidAt: string | null;
  startsAt: string | null;
  endsAt: string | null;
  /** An unpaid purchase lapses at this moment. */
  expiresAt: string;
  /** The zone its window is shown in: the shop's, else the market's. */
  timezone: string;
  refundStatus: string;
};

export type ToolPurchaseOptions = {
  kind: ToolPurchaseKind;
  subjectId: string;
  subjectTitle: string;
  tiers: ToolPriceTier[];
  /** A window already running or queued for this subject. */
  activeUntil: string | null;
  /** False on the iPhone app: digital goods are not sold there (D6). */
  purchasable: boolean;
};

export type ToolPurchaseInput = {
  kind: ToolPurchaseKind;
  subjectId: string;
  tierId: number;
};

export type FeaturedShop = {
  shopId: string;
  slug: string;
  name: string;
  image: ShopPhoto | null;
  placeId: string | null;
  placeName: string | null;
  distanceKm: number | null;
  productPhotos: ShopPhoto[];
};

// ── Admin › Tools ─────────────────────────────────────────────────────

export type ToolAdminSetting = {
  tool: ToolKey;
  enabled: boolean;
  audience: ToolAudience;
  beta_user_ids: string[];
  config: Record<string, number>;
  updated_at: string;
};

export type ToolAdminPurchaseRow = ToolPurchaseView & {
  buyerId: string;
  buyerName: string | null;
  accountId: string;
  accountName: string | null;
  transactionId: string | null;
  refundFailure: string | null;
  refundReason: string | null;
  platform: string | null;
};

export type ToolAdminAnnouncementRow = AnnouncementManage & {
  postedBy: string | null;
  postedByName: string | null;
};
