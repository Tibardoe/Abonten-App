import { logger } from "@abonten/core/logger";
import {
  type TeamCapability,
  isTeamRole,
  teamRoleCan,
} from "@abonten/core/teams/roles";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import type { TeamRoleCode } from "@abonten/types/teamType";
import type {
  ToolCard,
  ToolGroup,
  ToolId,
  ToolsOverview,
} from "@abonten/types/toolsType";
import { resolveContentAccess } from "../content/contentProgram";
import { groupPricingEnabledFor } from "../events/groupPricingAccess";
import { resolveIdentityAccess } from "../identity/identityProgram";
import { isAccountRestricted } from "../security/accountStatus";
import { resolveShopAccess } from "../shop/shopProgram";
import { resolveTeamAccess } from "../teams/teamProgram";
import { resolveTicketPlanAccess } from "../ticketPlans/ticketPlanProgram";
import { getVerificationProgramCore } from "../verification/verificationProgram";
import { isToolKillSwitchOn, resolveToolPrograms } from "./toolProgram";
import { type Envelope, type ToolActor, fail } from "./toolsShared";

// The Tools hub (docs/architecture/business-tools.md): one read that
// lists every tool the account the person acts for may use, grouped by
// goal, each with its state and a number worth showing. Cards link to the
// existing screens; nothing about an existing tool moves. A tool whose
// programme is off for this person is left out, as is one their team role
// does not cover. Same answer for the website and the app
// (GET /api/mobile/tools).

type CardSpec = {
  id: ToolId;
  group: ToolGroup;
  paid?: boolean;
  /** Any one of these covers it for a team member. */
  caps: readonly TeamCapability[];
  /** Only when acting for oneself (not for a team). */
  personOnly?: boolean;
  /** Only when acting for a team. */
  teamOnly?: boolean;
  href: string | null;
};

const CARDS: readonly CardSpec[] = [
  // Reach more people
  {
    id: "feature_event",
    group: "reach",
    paid: true,
    caps: ["promotions.buy"],
    href: "/manage/events",
  },
  {
    id: "feature_place",
    group: "reach",
    paid: true,
    caps: ["promotions.buy"],
    href: "/manage/places",
  },
  {
    id: "promote_spotlight",
    group: "reach",
    paid: true,
    caps: ["content.post"],
    href: "/manage/spotlight",
  },
  {
    id: "announcements",
    group: "reach",
    caps: ["announcements.post"],
    href: "/tools/announcements",
  },
  {
    id: "announcement_boost",
    group: "reach",
    paid: true,
    caps: ["promotions.buy"],
    href: "/tools/announcements",
  },
  {
    id: "share_kit",
    group: "reach",
    caps: ["events.manage", "places.manage"],
    href: "/manage/events",
  },
  // Sell more
  {
    id: "promo_codes",
    group: "sell",
    caps: ["promo.manage"],
    href: "/manage/events",
  },
  {
    id: "group_prices",
    group: "sell",
    caps: ["events.manage"],
    href: "/manage/events",
  },
  {
    id: "comps",
    group: "sell",
    caps: ["events.manage"],
    href: "/manage/events",
  },
  {
    id: "ticket_plans",
    group: "sell",
    caps: ["events.manage"],
    href: "/manage/events",
  },
  {
    id: "promoter_commission",
    group: "sell",
    caps: ["promotions.buy"],
    href: "/manage/events",
  },
  {
    id: "waitlist",
    group: "sell",
    caps: ["events.manage"],
    href: "/tools/waitlists",
  },
  // Shop
  { id: "shop", group: "shop", caps: ["shop.manage"], href: "/manage/shop" },
  {
    id: "shop_orders",
    group: "shop",
    caps: ["orders.fulfil"],
    href: "/manage/shop?tab=orders",
  },
  {
    id: "menu",
    group: "shop",
    caps: ["shop.manage"],
    href: "/manage/shop?tab=products",
  },
  {
    id: "shop_feature",
    group: "shop",
    paid: true,
    caps: ["promotions.buy"],
    href: "/tools/purchases",
  },
  // Your page
  {
    id: "page_links",
    group: "page",
    caps: ["team.profile", "places.manage"],
    href: "/tools/page",
  },
  {
    id: "page_faqs",
    group: "page",
    caps: ["team.profile", "places.manage", "events.manage"],
    href: "/tools/page",
  },
  {
    id: "opening_hours",
    group: "page",
    caps: ["places.manage"],
    href: "/manage/places",
  },
  // Know how it's going
  {
    id: "event_insights",
    group: "insights",
    caps: ["events.manage", "money.view"],
    href: "/manage/dashboard",
  },
  {
    id: "place_insights",
    group: "insights",
    caps: ["places.manage"],
    href: "/manage/places",
  },
  {
    id: "shop_insights",
    group: "insights",
    caps: ["shop.manage"],
    href: "/manage/shop?tab=insights",
  },
  // Money
  { id: "finances", group: "money", caps: ["money.view"], href: "/finances" },
  {
    id: "payouts",
    group: "money",
    caps: ["payout.view"],
    href: "/finances/payouts",
  },
  // Team and trust
  {
    id: "team",
    group: "team",
    caps: ["team.members"],
    href: "/settings/teams",
  },
  {
    id: "verification",
    group: "team",
    caps: ["verification.request"],
    href: "/manage/verification",
  },
  {
    id: "identity",
    group: "team",
    caps: [],
    personOnly: true,
    href: "/settings/identity",
  },
];

const OPEN_ORDER_STATUSES = ["paid", "accepted", "ready", "out_for_delivery"];

type Counts = ToolsOverview["counts"];

async function readCounts(
  svc: ServiceRoleClient,
  actor: ToolActor,
): Promise<Counts | "error"> {
  const now = new Date().toISOString();
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  let placesQuery = svc
    .from("place")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", actor.accountId)
    .neq("status", "deleted");
  if (actor.placeIds) placesQuery = placesQuery.in("id", actor.placeIds);

  const [events, upcoming, places, follows, shops, orders, announcements] =
    await Promise.all([
      svc
        .from("event")
        .select("id", { count: "exact", head: true })
        .eq("organizer_id", actor.accountId)
        .is("archived_at", null),
      svc
        .from("event")
        .select("id")
        .eq("organizer_id", actor.accountId)
        .eq("status", "published")
        .is("archived_at", null)
        .or(`ends_at.gt.${now},and(ends_at.is.null,starts_at.gt.${now})`)
        .limit(500),
      placesQuery,
      svc
        .from("follow_count")
        .select("follower_count")
        .eq("target_kind", "organizer")
        .eq("target_id", actor.accountId)
        .maybeSingle(),
      svc
        .from("shop")
        .select("id", { count: "exact", head: true })
        .eq("account_id", actor.accountId)
        .neq("status", "closed"),
      svc
        .from("shop_order")
        .select("id", { count: "exact", head: true })
        .eq("seller_account_id", actor.accountId)
        .in("status", OPEN_ORDER_STATUSES),
      svc
        .from("announcement")
        .select("id", { count: "exact", head: true })
        .eq("account_id", actor.accountId)
        .gt("created_at", weekAgo),
    ]);
  for (const r of [
    events,
    upcoming,
    places,
    follows,
    shops,
    orders,
    announcements,
  ]) {
    if (r.error) {
      logger.error(`toolsOverview: count failed (${r.error.message})`);
      return "error";
    }
  }
  const upcomingIds = (upcoming.data ?? []).map((e) => e.id);
  let waitingPeople = 0;
  if (upcomingIds.length) {
    const { count, error } = await svc
      .from("event_waitlist")
      .select("user_id", { count: "exact", head: true })
      .in("event_id", upcomingIds);
    if (error) {
      logger.error(`toolsOverview: waiting count failed (${error.message})`);
      return "error";
    }
    waitingPeople = count ?? 0;
  }
  return {
    events: events.count ?? 0,
    upcomingEvents: upcomingIds.length,
    places: places.count ?? 0,
    followers: follows.data?.follower_count ?? 0,
    shops: shops.count ?? 0,
    openShopOrders: orders.count ?? 0,
    waitingPeople,
    announcementsThisWeek: announcements.count ?? 0,
  };
}

export async function toolsOverviewCore(
  svc: ServiceRoleClient,
  actor: ToolActor & { role: TeamRoleCode | null },
): Promise<Envelope<ToolsOverview>> {
  const forTeam = actor.accountId !== actor.personId;
  const [
    counts,
    programs,
    shop,
    content,
    plans,
    teams,
    verification,
    identity,
    groupPricing,
    restricted,
    account,
  ] = await Promise.all([
    readCounts(svc, actor),
    resolveToolPrograms(svc, actor.personId),
    resolveShopAccess(svc, actor.personId),
    resolveContentAccess(svc, actor.personId),
    resolveTicketPlanAccess(svc, actor.personId),
    resolveTeamAccess(svc, actor.personId),
    getVerificationProgramCore(svc, actor.personId),
    resolveIdentityAccess(svc, actor.personId),
    groupPricingEnabledFor(actor.accountId),
    isAccountRestricted(actor.accountId),
    // Named at the top of the hub, so a member sees whose tools these are.
    svc
      .from("user_info")
      .select("full_name, username")
      .eq("id", actor.accountId)
      .maybeSingle(),
  ]);
  if (counts === "error") return fail("tools overview", actor.accountId);

  const role = actor.role && isTeamRole(actor.role) ? actor.role : null;
  const covers = (spec: CardSpec): boolean => {
    if (spec.personOnly && forTeam) return false;
    if (spec.teamOnly && !forTeam) return false;
    if (!forTeam || !role) return true;
    return spec.caps.some((c) => teamRoleCan(role, c));
  };

  const shopOn = shop.program.enabled;
  const paidOn = programs.paidTools.enabled;
  // Whether the tool exists for this person at all (its programme).
  const available: Record<ToolId, boolean> = {
    feature_event: true,
    feature_place: true,
    promote_spotlight: content.program.spotlightPromotions,
    announcements: programs.announcements.enabled,
    announcement_boost: programs.announcements.enabled && paidOn,
    share_kit: true,
    promo_codes: true,
    group_prices: groupPricing,
    comps: true,
    ticket_plans: plans.program.enabled,
    promoter_commission: true,
    waitlist: programs.waitlist.enabled,
    shop: shopOn,
    shop_orders: shopOn && counts.shops > 0,
    menu: shopOn && counts.places > 0,
    shop_feature: shopOn && paidOn,
    page_links: programs.pageExtras.enabled,
    page_faqs: programs.pageExtras.enabled,
    opening_hours: true,
    event_insights: true,
    place_insights: true,
    shop_insights: shopOn && counts.shops > 0,
    finances: true,
    payouts: true,
    team: teams.program.enabled,
    verification:
      verification.organizerRequestsEnabled ||
      verification.placeRequestsEnabled,
    identity: identity.program.enabled,
  };
  // Set up already (on), or still to set up.
  const inUse: Record<ToolId, boolean> = {
    feature_event: counts.upcomingEvents > 0,
    feature_place: counts.places > 0,
    promote_spotlight: true,
    announcements: counts.followers > 0,
    announcement_boost: counts.announcementsThisWeek > 0,
    share_kit: counts.upcomingEvents > 0 || counts.places > 0,
    promo_codes: counts.upcomingEvents > 0,
    group_prices: counts.upcomingEvents > 0,
    comps: counts.upcomingEvents > 0,
    ticket_plans: counts.upcomingEvents > 0,
    promoter_commission: counts.upcomingEvents > 0,
    waitlist: counts.upcomingEvents > 0,
    shop: counts.shops > 0,
    shop_orders: true,
    menu: counts.shops > 0,
    shop_feature: counts.shops > 0,
    page_links: true,
    page_faqs: true,
    opening_hours: counts.places > 0,
    event_insights: counts.events > 0,
    place_insights: counts.places > 0,
    shop_insights: true,
    finances: true,
    payouts: true,
    team: true,
    verification: true,
    identity: true,
  };
  const count: Partial<Record<ToolId, number>> = {
    announcements: counts.announcementsThisWeek,
    waitlist: counts.waitingPeople,
    shop_orders: counts.openShopOrders,
  };
  const paused: Partial<Record<ToolId, boolean>> = {
    announcement_boost: isToolKillSwitchOn("paid_tools"),
    shop_feature: isToolKillSwitchOn("paid_tools"),
  };

  const tools: ToolCard[] = CARDS.filter(
    (spec) => covers(spec) && available[spec.id],
  ).map((spec) => ({
    id: spec.id,
    group: spec.group,
    state:
      restricted || paused[spec.id] ? "off" : inUse[spec.id] ? "on" : "setup",
    paid: !!spec.paid,
    href: spec.href,
    count: count[spec.id] ?? null,
  }));

  return {
    status: 200,
    data: {
      accountId: actor.accountId,
      accountKind: forTeam ? "team" : "person",
      accountName: account.data?.full_name?.trim() || null,
      accountUsername: account.data?.username ?? null,
      counts,
      programs,
      tools,
    },
  };
}
