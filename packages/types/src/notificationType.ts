// Types for the in-app notification system (Places Phase 2, Milestone 1).
// Domain interface (the raw row is Database["public"]["Tables"]["notification"]
// in database.types.ts). Field names/shapes here must match
// supabase/migrations/20260823090000_add_notifications.sql
// + 20260903091032_add_notification_metadata.sql exactly.

// The structured target of a notification — preferred over parsing `link`.
// `kind` drives routing + which thumbnail to show.
export type NotificationEntityKind =
  | "ticket"
  /** To the organizer: an order for their event (opens its insights). */
  | "ticket_sale"
  | "event"
  | "place"
  | "event_featured"
  | "place_featured"
  | "review_reply"
  | "review_received"
  | "profile"
  | "place_claim"
  | "place_booking"
  | "message"
  | "rewards"
  | "fieldops"
  | "verification"
  | "recommendation"
  | "spotlight"
  | "story"
  | "follow"
  | "content_campaign"
  | "area"
  | "safety"
  | "identity"
  | "ticket_plan"
  /** A ticket sent to or by the reader (Send a ticket to a friend). */
  | "ticket_transfer"
  /** A team the reader runs or is invited to (team accounts). */
  | "team"
  /** A team's payout account or payout: opens Finances managing as it. */
  | "team_money"
  /**
   * Organizer money (written by the database): earnings ready to withdraw,
   * a reminder, a payout sent / failed / cancelled / returned. Opens the
   * Finances of the account it is about: the team's for a member's copy
   * (team_id), the person's own otherwise.
   */
  | "payout"
  /**
   * The Monday note to listers ("Your listings had N views this week"):
   * routed by its link, the most viewed listing's manage page.
   */
  | "listing_views"
  /** A shop order the reader bought (opens it in Orders). */
  | "shop_purchase"
  /** A shop order to the seller (opens it in the shop's orders). */
  | "shop_sale"
  /** A product's first check (approved or not): opens the shop's products. */
  | "shop_product"
  /**
   * An update from an organizer or place the reader follows (written by the
   * database): opens the page it was posted on (placeId, else accountId).
   */
  | "announcement"
  /** A boost or a featured shop the reader paid for: opens Tools. */
  | "tool_purchase";

export type NotificationData = {
  kind?: NotificationEntityKind;
  /**
   * Set on a member's copy of a notice written to their team (stage 3): the
   * team it is about, so opening it manages as the team.
   */
  team_id?: string;
  team_name?: string;
  /** With kind "fieldops": the /field route to open (web + later Expo). */
  fieldOpsRoute?: string;
  /** With kind "verification": which subject's verification screen to open. */
  verificationSubject?: "place" | "organizer";
  eventId?: string;
  placeId?: string;
  placeSlug?: string;
  ticketId?: string;
  /** With kind "ticket" and no ticketId: the Tickets tab section to open. */
  ticketsSection?: "cancelled" | "refunds";
  reviewId?: string;
  conversationId?: string;
  /** With kind "recommendation": the digest this notice announced. */
  digestId?: string;
  /** With kind "spotlight" / "story": the post. */
  postId?: string;
  commentId?: string;
  /** With kind "content_campaign": the promotion. */
  campaignId?: string;
  /** Aggregated notices ("X and 3 others liked…"): who, newest first. */
  actorIds?: string[];
  /** With kind "area" ("Abonten is now in Kumasi"): the launched city. */
  regionId?: string;
  regionSlug?: string;
  areaLabel?: string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  /**
   * With kind "safety": "person" opens the reader's own Safety screen,
   * "watcher" opens the alert they were told about (safetyToken is the
   * reader's own link to it).
   */
  safetyRole?: "person" | "watcher";
  safetyToken?: string;
  sessionId?: string;
  /** With kind "ticket_plan": the Pay small small plan. */
  planId?: string;
  /** With kind "ticket_transfer": the offer. */
  transferId?: string;
  /** With kind "shop_purchase" / "shop_sale": the order's code. */
  orderCode?: string;
  /** With kind "shop_sale" / "shop_product": the shop. */
  shopId?: string;
  productId?: string;
  /** With kind "announcement": the update and who posted it. */
  announcementId?: string;
  accountId?: string;
  /** With kind "tool_purchase": the purchase. */
  purchaseId?: string;
  /** With kind "team": the team, and the invitation or member it is about. */
  teamId?: string;
  inviteId?: string;
  memberId?: string;
};

export type NotificationType = {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  data: NotificationData;
  image_public_id: string | null;
  image_version: string | null;
  read_at: string | null;
  created_at: string;
};

// Payload accepted by createNotification.ts — user_id/created_at/id are
// assigned by the insert, not the caller.
export type CreateNotificationInput = {
  userId: string;
  type: string;
  title: string;
  body?: string | null;
  link?: string | null;
  data?: NotificationData;
  imagePublicId?: string | null;
  imageVersion?: string | null;
  /** The push goes out at high priority (Abonten Safety alerts). */
  urgent?: boolean;
};
