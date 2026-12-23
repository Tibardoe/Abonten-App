// Every notice Abonten writes to a person (an in-app notification row, its
// push, its line in an email) is a template plus values, never a sentence:
// the row's `data.notice` holds `{ id, params }`, and the words are made
// when they are shown, in the language of whoever is looking — the
// recipient's saved language when the row is written and pushed, the
// viewer's current language when the inbox is read. A row written before
// this existed has no `notice` and shows its stored English text.
//
// The templates live under `notices.*` of the core namespace, so the web
// app, the native app and the server render the same words. SQL writers
// (the reward engine, reminders, reviews, cancellations, area launches,
// digests) attach the same `notice` shape; see the migration that added it.

import { intlLocale, isEnglishLike } from "../i18n/coreStrings";
import type {
  CoreI18n,
  CoreTranslator,
  TranslationValues,
} from "../i18n/translator";
import { isKnownCurrency } from "../money/currencies";
import { formatMoney } from "../money/formatMoney";
import { promotionDurationLabel } from "../promotionSummary";
import { noticeFromStoredText } from "./storedNotices";

export type NoticeParams = Record<
  string,
  string | number | boolean | null | undefined
>;

export type Notice = {
  /** A key of NOTICES. */
  id: string;
  params?: NoticeParams;
};

type NoticeTemplate = {
  /** Catalog key (core namespace) of the title. */
  title: string;
  /** Catalog key of the body; none means the notice is a title only. */
  body?: string;
  /** A param whose text is already words (user content): shown as the body. */
  literalBody?: string;
};

const n = (id: string, body = true): NoticeTemplate => ({
  title: `notices.${id}.title`,
  body: body ? `notices.${id}.body` : undefined,
});

export const NOTICES: Record<string, NoticeTemplate> = {
  // Verification (services)
  verification_submitted: n("verification_submitted"),
  verification_approved: n("verification_approved"),
  verification_info_requested: n("verification_info_requested"),
  verification_rejected: n("verification_rejected"),
  verification_revoked: n("verification_revoked"),
  // Written by the database: a Verified team renamed, or its badge moved to
  // a team (X42, migration 20261116190000).
  verification_back_in_review: n("verification_back_in_review"),
  // Spotlight & Stories (services)
  content_like: n("content_like", false),
  content_reaction: n("content_reaction", false),
  content_comment: {
    title: "notices.content_comment.title",
    literalBody: "snippet",
  },
  content_reply: {
    title: "notices.content_reply.title",
    literalBody: "snippet",
  },
  content_follow: n("content_follow", false),
  content_moderation: n("content_moderation"),
  content_moderation_visible: n("content_moderation_visible", false),
  content_campaign: {
    title: "notices.content_campaign.title",
    literalBody: "reason",
  },
  content_campaign_refunded: n("content_campaign_refunded"),
  // Abonten Safety (services): to a trusted contact or the event team…
  safety_alert: n("safety_alert"),
  safety_check_in_missed: n("safety_check_in_missed"),
  safety_share: n("safety_share"),
  safety_safe: n("safety_safe"),
  safety_false_alarm: n("safety_false_alarm"),
  safety_event_team: n("safety_event_team"),
  // …and to the person themselves.
  safety_contact_viewed: n("safety_contact_viewed", false),
  safety_contact_ack: n("safety_contact_ack"),
  safety_check_in_due: n("safety_check_in_due"),
  safety_check_in_escalated: n("safety_check_in_escalated"),
  safety_contact_accepted: n("safety_contact_accepted", false),
  safety_contact_declined: n("safety_contact_declined", false),
  // Identity verification (services)
  identity_approved: n("identity_approved"),
  identity_in_review: n("identity_in_review"),
  identity_rejected: n("identity_rejected"),
  identity_failed: n("identity_failed"),
  identity_revoked: n("identity_revoked"),
  // Places (services)
  place_booking_requested: n("place_booking_requested"),
  place_booking_cancelled: n("place_booking_cancelled"),
  place_booking_accepted: n("place_booking_accepted"),
  place_booking_declined: n("place_booking_declined"),
  place_claim_approved: n("place_claim_approved"),
  place_claim_rejected: n("place_claim_rejected"),
  // To the account that ran a place when staff approved an ownership
  // dispute against it (claimsAdminCore, 2026-11-26). Never names the new
  // owner.
  place_ownership_moved: n("place_ownership_moved"),
  review_reply_place: n("review_reply_place"),
  review_reply_event: n("review_reply_event"),
  // Money (services)
  refund_requested: n("refund_requested"),
  refund_requested_credit: n("refund_requested_credit"),
  refund_completed: n("refund_completed"),
  refund_completed_credit: n("refund_completed_credit"),
  refund_completed_plain: n("refund_completed_plain"),
  refund_failed: n("refund_failed"),
  refund_failed_credit: n("refund_failed_credit"),
  orphan_refund: n("orphan_refund"),
  // A ticket payment that failed after the buyer left the payment screen
  // (payments/paymentFailedNotice.ts).
  payment_not_through: n("payment_not_through"),
  payment_not_through_orders: n("payment_not_through_orders"),
  // Tickets and promotions (web server utilities)
  ticket_confirmed: n("ticket_confirmed"),
  ticket_sold: n("ticket_sold"),
  ticket_reserved: n("ticket_reserved"),
  promotion_started_event: n("promotion_started_event"),
  promotion_started_place: n("promotion_started_place"),
  promotion_started_generic: n("promotion_started_generic"),
  // Field Ops (services + SQL)
  fieldops_content_brief: {
    title: "notices.fieldops_content_brief.title",
    literalBody: "description",
  },
  fieldops_assignment_created: n("fieldops_assignment_created"),
  fieldops_assignment_changed: {
    title: "notices.fieldops_assignment_changed.title",
    literalBody: "reason",
  },
  fieldops_review_verified: n("fieldops_review_verified"),
  // An admin's decision carries the admin's own note as its body.
  fieldops_review_verified_noted: {
    title: "notices.fieldops_review_verified.title",
    literalBody: "note",
  },
  fieldops_commission_reversed: {
    title: "notices.fieldops_commission_reversed.title",
    literalBody: "reason",
  },
  fieldops_review_needs_changes: {
    title: "notices.fieldops_review_needs_changes.title",
    literalBody: "note",
  },
  fieldops_review_rejected: {
    title: "notices.fieldops_review_rejected.title",
    literalBody: "note",
  },
  fieldops_membership_added: n("fieldops_membership_added"),
  fieldops_claim_received: n("fieldops_claim_received"),
  fieldops_event_received: n("fieldops_event_received"),
  fieldops_onboarding_received: n("fieldops_onboarding_received"),
  fieldops_content_received: n("fieldops_content_received"),
  fieldops_not_eligible: n("fieldops_not_eligible"),
  fieldops_flag_raised: n("fieldops_flag_raised"),
  fieldops_confirmed: n("fieldops_confirmed"),
  fieldops_paid: n("fieldops_paid"),
  fieldops_content_approved: n("fieldops_content_approved"),
  fieldops_content_rejected: {
    title: "notices.fieldops_content_rejected.title",
    literalBody: "note",
  },
  fieldops_content_commission_confirmed: n(
    "fieldops_content_commission_confirmed",
  ),
  fieldops_stipend: n("fieldops_stipend"),
  // SQL: reviews, cancellations, reminders, area launch, digests
  review_received_event: n("review_received_event"),
  review_received_place: n("review_received_place"),
  event_cancelled_paid: n("event_cancelled_paid"),
  event_cancelled_free: n("event_cancelled_free"),
  event_reminder: n("event_reminder"),
  // The organizer moved an event the reader holds a ticket for
  // (event_reschedule(), migrations 20261120170000 and 20261120210000): a
  // new date; a new date and venue; a new venue; one date of several; or
  // postponed with no date yet.
  event_rescheduled: n("event_rescheduled"),
  event_moved_venue: n("event_moved_venue"),
  event_venue_changed: n("event_venue_changed"),
  event_date_moved: n("event_date_moved"),
  event_postponed: n("event_postponed"),
  // Monday note to listers: their views and how many came from Abonten's
  // own posts (written by the database, migration 20261121230000).
  listing_views_weekly: n("listing_views_weekly"),
  area_launched: n("area_launched"),
  digest_organizer: n("digest_organizer"),
  digest_organizer_unknown: n("digest_organizer_unknown"),
  digest_place: n("digest_place"),
  digest_place_unknown: n("digest_place_unknown"),
  digest_event: n("digest_event"),
  digest_place_pick: n("digest_place_pick"),
  digest_many: n("digest_many"),
  // Pay small small (services)
  ticket_plan_part_received: n("ticket_plan_part_received"),
  ticket_plan_reminder: n("ticket_plan_reminder"),
  ticket_plan_lapsed: n("ticket_plan_lapsed"),
  ticket_plan_cancelled: n("ticket_plan_cancelled"),
  ticket_plan_event_cancelled: n("ticket_plan_event_cancelled"),
  ticket_plan_ended_by_staff: n("ticket_plan_ended_by_staff"),
  ticket_plan_refunded: n("ticket_plan_refunded"),
  ticket_plan_refund_problem: n("ticket_plan_refund_problem"),
  // Send a ticket to a friend (services + the expiry job)
  // Complimentary tickets (services)
  complimentary_tickets: n("complimentary_tickets"),
  // Seats given to tickets sold before the event's seating was set
  // (event_seating_set(), migration 20261124090000): `seats` lists the
  // seat labels, `count` how many; `startsAt` is null when postponed.
  ticket_seat_assigned: n("ticket_seat_assigned"),
  ticket_transfer_received: n("ticket_transfer_received"),
  ticket_transfer_accepted: n("ticket_transfer_accepted"),
  ticket_transfer_declined: n("ticket_transfer_declined"),
  ticket_transfer_cancelled: n("ticket_transfer_cancelled"),
  ticket_transfer_expired: n("ticket_transfer_expired"),
  ticket_transfer_stopped_sender: n("ticket_transfer_stopped_sender"),
  ticket_transfer_stopped_receiver: n("ticket_transfer_stopped_receiver"),
  // Team accounts (services)
  team_invite_received: n("team_invite_received"),
  team_invite_accepted: n("team_invite_accepted"),
  team_member_removed: n("team_member_removed"),
  team_role_changed: n("team_role_changed"),
  // An Owner removed or demoted by another Owner: who did it (the guard
  // against one Owner clearing the others out before deleting the team).
  team_owner_removed: n("team_owner_removed"),
  team_owner_demoted: n("team_owner_demoted"),
  // Deleting a team (every Owner agrees): to the other Owners, then to
  // every member once it is done; staff deleting one tell every member.
  team_delete_requested: n("team_delete_requested"),
  team_delete_cancelled: n("team_delete_cancelled"),
  team_deleted: n("team_deleted"),
  team_deleted_by_staff: n("team_deleted_by_staff"),
  // Team money (services, stage 3): to every Owner, through the team
  team_payout_account_added: n("team_payout_account_added"),
  team_payout_account_removed: n("team_payout_account_removed"),
  team_payout_account_default: n("team_payout_account_default"),
  team_payout_requested: n("team_payout_requested"),
  // Organizer money (written by the database, migration 20261212100000):
  // ticket earnings ready to withdraw once an event's 48 hours have passed,
  // the 7- and 30-day reminders, and what became of a payout. `team` names
  // the team when the money is a team's (its Owners and Finance get it).
  payout_funds_ready: n("payout_funds_ready"),
  payout_funds_reminder: n("payout_funds_reminder"),
  payout_sent: n("payout_sent"),
  payout_failed: n("payout_failed"),
  payout_cancelled: n("payout_cancelled"),
  payout_reversed: n("payout_reversed"),
  // The Shop (services): to the buyer…
  shop_purchase_paid: n("shop_purchase_paid"),
  shop_purchase_accepted: n("shop_purchase_accepted"),
  shop_purchase_ready: n("shop_purchase_ready"),
  shop_purchase_on_the_way: n("shop_purchase_on_the_way"),
  shop_purchase_completed: n("shop_purchase_completed"),
  shop_purchase_cancelled: n("shop_purchase_cancelled"),
  shop_purchase_refunded: n("shop_purchase_refunded"),
  shop_purchase_refund_problem: n("shop_purchase_refund_problem"),
  // …and to the seller (a team's members by role: orders.fulfil for orders,
  // shop.manage for products)
  shop_order_new: n("shop_order_new"),
  shop_order_cancelled_by_buyer: n("shop_order_cancelled_by_buyer"),
  shop_order_not_accepted: n("shop_order_not_accepted"),
  shop_order_cancelled_by_staff: n("shop_order_cancelled_by_staff"),
  shop_order_problem: n("shop_order_problem"),
  shop_order_problem_resolved: n("shop_order_problem_resolved"),
  shop_product_approved: n("shop_product_approved"),
  shop_product_rejected: {
    title: "notices.shop_product_rejected.title",
    literalBody: "reason",
  },
  // Written by the database (migration 20261222100000): shop sales ready
  // to withdraw once an order's 48 hours have passed.
  payout_shop_funds_ready: n("payout_shop_funds_ready"),
  // Business tools (docs/architecture/business-tools.md). Written by the
  // database (migration 20261223100000): an update to a follower (the
  // body is what the organizer or place wrote) and "tickets are back" to
  // someone on a sold-out event's waiting list…
  announcement_posted: {
    title: "notices.announcement_posted.title",
    literalBody: "text",
  },
  waitlist_tickets_back: n("waitlist_tickets_back"),
  // …and by the services: a boost or a featured shop paid for, refunded.
  tool_boost_live: n("tool_boost_live"),
  tool_feature_live: n("tool_feature_live"),
  tool_purchase_refunded: n("tool_purchase_refunded"),
  // Invited promoters (services, X33/X36): to the promoter
  promoter_added: n("promoter_added"),
  promoter_removed: n("promoter_removed"),
  // SQL: rewards
  welcome_credit: n("welcome_credit"),
  referral_qualified: n("referral_qualified"),
  loyalty_reward: n("loyalty_reward"),
  referral_joined: n("referral_joined"),
  commission_pending: n("commission_pending"),
  reward_pending: n("reward_pending"),
  reward_available: n("reward_available"),
  promotion_credit_earned: n("promotion_credit_earned"),
  milestone_reached: n("milestone_reached"),
  promotion_credit_visits: n("promotion_credit_visits"),
};

export function isNotice(value: unknown): value is Notice {
  return (
    !!value &&
    typeof value === "object" &&
    typeof (value as Notice).id === "string" &&
    (value as Notice).id in NOTICES
  );
}

/** "Sat 20 Sep, 7:30pm" on the event's clock, in the reader's language. */
function whenText(
  startsAt: string,
  timeZone: string | null | undefined,
  locale: string,
): string {
  let zone = "UTC";
  if (timeZone) {
    try {
      new Intl.DateTimeFormat("en-GB", { timeZone });
      zone = timeZone;
    } catch {
      zone = "UTC";
    }
  }
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: zone,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    ...(isEnglishLike(locale) ? { hour12: true } : {}),
  }).format(new Date(startsAt));
}

/** "Friday 14:30" on the event's clock, for the day-before reminder. */
function dayTimeText(
  startsAt: string,
  timeZone: string | null | undefined,
  locale: string,
): string {
  let zone = "UTC";
  if (timeZone) {
    try {
      new Intl.DateTimeFormat("en-GB", { timeZone });
      zone = timeZone;
    } catch {
      zone = "UTC";
    }
  }
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: zone,
    weekday: "long",
    hour: "numeric",
    minute: "2-digit",
    ...(isEnglishLike(locale) ? { hour12: true } : {}),
  }).format(new Date(startsAt));
}

/** "September" for a 'YYYY-MM-DD' period start, in the reader's language. */
function monthText(period: string, locale: string): string {
  const [y, m] = period.split("-").map(Number);
  if (!y || !m) return period;
  return new Intl.DateTimeFormat(intlLocale(locale), {
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
}

function monthYearText(period: string, locale: string): string {
  const [y, m] = period.split("-").map(Number);
  if (!y || !m) return period;
  return new Intl.DateTimeFormat(intlLocale(locale), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
}

const isEmpty = (value: unknown) =>
  value === null || value === undefined || value === "";

/**
 * The values an ICU message may take, from a notice's params: everything
 * is passed through as text or number, and a few conventions are turned
 * into words for the reader:
 *
 *  - `hasPlace` ("yes" | "no") for every param `place`, so a message words
 *    the missing-name case itself instead of the writer storing an English
 *    stand-in like "the place";
 *  - an empty `actor` reads "Someone";
 *  - `startsAt` (+ `timezone`) becomes `when` and `dayTime`,
 *    `previousStartsAt` becomes `previousWhen`, `deadlineAt`
 *    becomes `deadline` (same clock), `period` becomes `month` and
 *    `monthYear`, `fromDate` becomes `from`;
 *  - `durationLabel` (a tier's English "3 days") becomes `duration`.
 */
function valuesFor(
  t: CoreTranslator,
  params: NoticeParams,
  locale: string,
): TranslationValues {
  const values: TranslationValues = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined) {
      values[key] = "";
    } else if (typeof value === "boolean") {
      values[key] = value ? "true" : "false";
    } else {
      values[key] = value;
    }
  }
  for (const [key, value] of Object.entries(params)) {
    if (key.startsWith("has")) continue;
    const flag = `has${key.charAt(0).toUpperCase()}${key.slice(1)}`;
    if (!(flag in params)) values[flag] = isEmpty(value) ? "no" : "yes";
  }
  if ("actor" in params && isEmpty(params.actor)) {
    values.actor = t("noticeWords.someone");
  }
  if (typeof params.durationLabel === "string") {
    values.duration = promotionDurationLabel(t, params.durationLabel);
  }
  if (typeof params.startsAt === "string") {
    const tz = typeof params.timezone === "string" ? params.timezone : null;
    values.when = whenText(params.startsAt, tz, locale);
    values.dayTime = dayTimeText(params.startsAt, tz, locale);
  }
  if (typeof params.previousStartsAt === "string") {
    const tz = typeof params.timezone === "string" ? params.timezone : null;
    values.previousWhen = whenText(params.previousStartsAt, tz, locale);
  }
  if (typeof params.deadlineAt === "string") {
    const tz = typeof params.timezone === "string" ? params.timezone : null;
    values.deadline = whenText(params.deadlineAt, tz, locale);
  }
  if (typeof params.period === "string") {
    values.month = monthText(params.period, locale);
    values.monthYear = monthYearText(params.period, locale);
  }
  // `creditMinor: 500` + `currency: "GHS"` → `credit: "GH₵5.00"`, written
  // the way the reader's language writes amounts. A notice stored before
  // this carries the amount already said (`credit: "GH₵5.00"`): kept as is.
  if (typeof params.currency === "string") {
    for (const [key, value] of Object.entries(params)) {
      if (!key.endsWith("Minor") || typeof value !== "number") continue;
      const name = key.slice(0, -5);
      if (name in params || !isKnownCurrency(params.currency)) continue;
      values[name] = formatMoney(
        { amountMinor: value, currency: params.currency },
        { locale },
      );
    }
  }
  // `fromDate: "2026-10-03"` → `from: "3 Oct 2026"` in the reader's language.
  for (const [key, value] of Object.entries(params)) {
    if (
      key.endsWith("Date") &&
      typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}/.test(value)
    ) {
      const [y, m, day] = value.slice(0, 10).split("-").map(Number);
      values[key.slice(0, -4)] = new Intl.DateTimeFormat(intlLocale(locale), {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(Date.UTC(y, m - 1, day)));
    }
  }
  // Last, so a derived value (`when`) gets its flag (`hasWhen`) too. The
  // flag says whether the writer gave a value, so "Someone" stays "no".
  for (const key of Object.keys(values)) {
    if (key.startsWith("has")) continue;
    const flag = `has${key.charAt(0).toUpperCase()}${key.slice(1)}`;
    if (flag in values) continue;
    const given = key in params ? params[key] : values[key];
    values[flag] = isEmpty(given) ? "no" : "yes";
  }
  return values;
}

/**
 * The words of a notice in the reader's language, or null when the notice
 * is not one this build knows (an older app meeting a newer notice shows
 * the row's stored text instead).
 */
export function renderNotice(
  { t, locale }: CoreI18n,
  notice: Notice,
): { title: string; body: string | null } | null {
  const template = NOTICES[notice.id];
  if (!template) return null;
  const params = notice.params ?? {};
  const values = valuesFor(t, params, locale);
  const title = t(template.title, values);
  let body: string | null = null;
  if (template.literalBody) {
    const raw = params[template.literalBody];
    body = typeof raw === "string" && raw.trim() ? raw : null;
  } else if (template.body) {
    body = t(template.body, values);
  }
  return { title, body };
}

/**
 * The stored title/body of a notification row, re-rendered in the reader's
 * language when the row carries a notice. Rows without one keep their text.
 */
export function localizeNotificationRow<
  T extends { type: string; title: string; body: string | null; data: unknown },
>(i18n: CoreI18n, row: T): T {
  const data = row.data as { notice?: unknown } | null;
  // A row written with its notice says what it is; one the database (or an
  // older release) wrote is read back from its English text.
  const notice =
    data && isNotice(data.notice) ? data.notice : noticeFromStoredText(row);
  if (!notice) return row;
  const words = renderNotice(i18n, notice);
  if (!words) return row;
  return { ...row, title: words.title, body: words.body };
}
