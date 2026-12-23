import type {
  NotificationData,
  NotificationType,
} from "@abonten/types/notificationType";

// Resolves a notification to the native route it should open. Prefers the
// structured `data` (kind + entity ids, populated by createNotificationCore
// since 20260903091032) and falls back to translating the legacy web `link`
// path. Returns null when there's nothing safe to open — the caller still
// marks the row read, it just doesn't navigate (never to a broken screen).

// --- legacy `link` string → native route -----------------------------------
// The web app does `router.push(notification.link)`; on native the same links
// have to be translated. Values seen in the wild:
//   /settings/edit-profile · /settings/account-setup · /manage/events/:id · /manage/places/:id ·
//   /events/:code · /places/:slug · null
const LINK_RULES: [RegExp, (id: string) => string][] = [
  [/^\/manage\/events\/([^/?#]+)/, (id) => `/(app)/organizer/events/${id}`],
  // A booking request or cancellation: the owner's bookings, not insights.
  [
    /^\/manage\/places\/([^/?#]+)\?tab=bookings/,
    (id) => `/(app)/organizer/places/${id}/bookings`,
  ],
  [/^\/manage\/places\/([^/?#]+)/, (id) => `/(app)/organizer/places/${id}`],
  [/^\/messages\/([^/?#]+)/, (id) => `/(app)/messages/${id}`],
  [
    /^\/manage\/spotlight\/campaigns\/([^/?#]+)/,
    (id) => `/(app)/spotlight/campaign/${id}`,
  ],
  [/^\/spotlight\/([^/?#]+)/, (id) => `/(app)/spotlight/${id}`],
  [/^\/stories\/([^/?#]+)/, (id) => `/(app)/story/${id}`],
  [/^\/events?\/([^/?#]+)/, (id) => `/(app)/event/${id}`],
  // A profile (an announcement from an organizer the reader follows).
  [/^\/user\/([^/?#]+)/, (id) => `/(app)/user/${id}`],
  // NOTE: no rule for /places/:slug — the native place route is keyed by id,
  // not slug, so a bare slug link can't be routed. New notifications carry
  // data.placeId instead (handled below).
];

export function notificationHref(
  link: string | null | undefined,
): string | null {
  if (!link) return null;
  if (link === "/settings/edit-profile") return "/(app)/settings/edit-profile";
  if (link === "/settings/account-setup")
    return "/(app)/settings/account-setup";
  if (link === "/manage/spotlight") return "/(app)/spotlight/manage";
  if (link === "/spotlight") return "/(app)/(tabs)/spotlight";
  for (const [pattern, build] of LINK_RULES) {
    const match = link.match(pattern);
    if (match) return build(match[1]);
  }
  return null;
}

// --- structured `data` → native route ------------------------------------

/** Team notices that open the team's own page (the reader is in it). */
const TEAM_PAGE_NOTICES = new Set([
  "team_delete_requested",
  "team_delete_cancelled",
  "team_owner_demoted",
]);

function targetFromData(
  data: NotificationData | null | undefined,
): string | null {
  if (!data || !data.kind) return null;
  switch (data.kind) {
    case "message":
      return data.conversationId
        ? `/(app)/messages/${data.conversationId}`
        : "/(app)/(tabs)/messages";
    case "ticket":
      if (data.ticketId) return `/(app)/ticket/${data.ticketId}`;
      // e.g. "Event cancelled": open the section it's listed in.
      return data.ticketsSection
        ? `/(app)/tickets?section=${data.ticketsSection}`
        : "/(app)/tickets";
    case "ticket_sale":
      return data.eventId ? `/(app)/organizer/events/${data.eventId}` : null;
    case "event":
    case "event_featured":
      return data.eventId ? `/(app)/event/${data.eventId}` : null;
    case "place":
    case "place_featured":
      return data.placeId ? `/(app)/place/${data.placeId}` : null;
    case "review_reply":
      if (data.eventId) return `/(app)/event/${data.eventId}`;
      if (data.placeId) return `/(app)/place/${data.placeId}`;
      return null;
    case "review_received":
      // The owner/organizer got a new review — open the screen where they
      // can read and reply to it, not the public listing.
      if (data.eventId)
        return `/(app)/organizer/events/${data.eventId}/reviews`;
      if (data.placeId)
        return `/(app)/organizer/places/${data.placeId}/reviews`;
      return null;
    case "profile":
      return "/(app)/settings/account-setup";
    case "place_claim":
      return data.placeId ? `/(app)/organizer/places/${data.placeId}` : null;
    case "place_booking":
      return data.placeId ? `/(app)/place/${data.placeId}` : null;
    case "rewards":
      // A team's credit (a rebate, visit credit) shows on the team's
      // Finances; the person's own on Rewards.
      return data.team_id ? "/(app)/organizer/finance" : "/(app)/rewards";
    case "fieldops":
      // Field workers use the web app (/field). The app has no section to
      // open until Phase 9, so the notice is readable but not tappable.
      return null;
    case "verification":
      if (data.verificationSubject === "organizer") {
        return "/(app)/organizer/verification";
      }
      return data.placeId
        ? `/(app)/organizer/places/${data.placeId}/verification`
        : "/(app)/organizer/verification";
    case "spotlight":
      return data.postId ? `/(app)/spotlight/${data.postId}` : null;
    case "story":
      return data.postId ? `/(app)/story/${data.postId}` : null;
    case "content_campaign":
      return data.campaignId
        ? `/(app)/spotlight/campaign/${data.campaignId}`
        : "/(app)/spotlight/manage?tab=campaigns";
    case "follow":
      // "Someone followed you": nothing specific to open.
      return null;
    case "recommendation":
      // One pick opens it; several open the For-you list.
      if (data.eventId) return `/(app)/event/${data.eventId}`;
      if (data.placeId) return `/(app)/place/${data.placeId}`;
      return "/(app)/for-you";
    case "identity":
      return "/(app)/settings/identity";
    case "ticket_plan":
      return data.planId
        ? `/(app)/ticket-plans/${data.planId}`
        : "/(app)/balance";
    case "ticket_transfer":
      // A ticket sent to or by the reader: My Tickets shows the offers
      // waiting for them at the top, and the sender's ticket in the list.
      return "/(app)/tickets";
    case "team_money":
      // A team's payout account or payout: its Finances (the tap switches
      // "Managing as" to the team first; see manageAsNoticeTeam).
      return "/(app)/organizer/finance";
    case "payout":
      // Earnings ready to withdraw, or what became of a payout: Finances of
      // the account it is about (the team's for a member's copy, the
      // person's own otherwise; see manageAsNoticeTeam).
      return "/(app)/organizer/finance";
    case "shop_purchase":
      // The buyer's order: its page (code, status, pickup code).
      return data.orderCode
        ? `/(app)/orders/${data.orderCode}`
        : "/(app)/orders";
    case "shop_sale":
      // The seller's order (a team member's copy switches "Managing as"
      // to the team first; see manageAsNoticeTeam).
      return data.orderCode
        ? `/(app)/organizer/shop/orders/${data.orderCode}`
        : "/(app)/organizer/shop";
    case "shop_product":
      // An item approved or turned down at its first check.
      return "/(app)/organizer/shop?tab=products";
    case "announcement":
      // An update from a place the reader follows opens the place; one
      // from an organizer opens their profile (by the notice's link).
      return data.placeId ? `/(app)/place/${data.placeId}` : null;
    case "tool_purchase":
      // A boost or a featured shop the reader paid for: Tools.
      return "/(app)/organizer/tools";
    case "team":
      // A request to delete the team, or a request stopped, or an Owner
      // given another role: the team's own page, where Owners approve or
      // stop it (the reader is still a member).
      if (
        data.teamId &&
        TEAM_PAGE_NOTICES.has(
          (data as { notice?: { id?: unknown } }).notice?.id as string,
        )
      ) {
        return `/(app)/settings/team/${data.teamId}`;
      }
      // An invitation, a new member, a removal, a new role, a team deleted:
      // the Teams screen shows invitations at the top and every team the
      // reader runs.
      return "/(app)/settings/teams";
    case "safety":
      // A trusted contact opens the alert they were told about (their own
      // link); the person opens their Safety screen.
      if (data.safetyRole === "watcher" && data.safetyToken) {
        return `/(app)/safety/watch/${data.safetyToken}`;
      }
      return "/(app)/safety";
    case "area": {
      // "Abonten is now in Kumasi": Explore, moved to that city unless the
      // app is already showing it (Explore reads these parameters once).
      if (typeof data.lat !== "number" || typeof data.lng !== "number")
        return "/(app)/(tabs)";
      const q = new URLSearchParams({
        areaLat: String(data.lat),
        areaLng: String(data.lng),
      });
      if (data.areaLabel) q.set("areaLabel", data.areaLabel);
      if (typeof data.radiusKm === "number")
        q.set("areaRadiusKm", String(data.radiusKm));
      return `/(app)/(tabs)?${q.toString()}`;
    }
    default:
      return null;
  }
}

/** The route a tapped notification (list row or push) should open, or null. */
export function notificationTarget(
  input:
    | Pick<NotificationType, "link" | "data">
    | { link?: string | null; data?: NotificationData | null },
): string | null {
  return targetFromData(input.data) ?? notificationHref(input.link);
}
