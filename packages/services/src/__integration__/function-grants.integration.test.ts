import type { Database } from "@abonten/types/database.types";
import type { SupabaseClient } from "@supabase/supabase-js";
// Requires a local Supabase stack (npm run test:db:up at the repo root).
//
// Why this file exists. On 2026-09-19 a migration revoked EXECUTE on the
// three `expire_stale_*_checkouts` sweeps from `authenticated`, on the
// reasoning that a pg_cron job's function belongs to the scheduler. Fourteen
// call sites run those same sweeps on demand with the CALLER'S OWN session,
// as a self-heal before reading or validating a checkout, so the revoke
// broke the checkout read path in production for about fifty minutes until
// the integration suite caught it (money-path-lockdown, by accident).
//
// A grant is not visible in TypeScript and not visible in review: the only
// thing that fails is a live call with `42501 permission denied`. So both
// directions are asserted here against a real authenticated session:
//
//   1. functions the app invokes with the caller's session MUST stay
//      callable — a revoke is a production outage;
//   2. functions reserved for the service role MUST stay refused — an
//      accidental grant hands a signed-in user a privileged entry point.
//
// Neither list is generated: each entry is a deliberate statement about how
// that function is reached. Add a row when a new RPC is called with a
// session client, or when one is locked to the service role.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type TestUser,
  createTestUser,
  deleteTestUser,
  getServiceClient,
} from "./setupClient";

const PERMISSION_DENIED = "42501";
// PostgREST does not expose a function to a role that cannot execute it.
const NOT_EXPOSED = "PGRST202";

/** A throwaway uuid: these calls are about permission, not about results. */
const ABSENT_ID = "00000000-0000-4000-8000-0000000000ff";

type Call = { name: string; args?: Record<string, unknown>; why: string };

// Called with the caller's own session somewhere in @abonten/services or
// apps/web. Every one is either read-only or idempotent, so invoking them
// here is safe: the sweeps only touch rows already past their expiry.
const SESSION_CALLABLE: Call[] = [
  {
    name: "username_redirect",
    args: { p_username: "nobody_here" },
    why: "2026-11-25: the website's profile pages and the app follow a handle that moved (old links)",
  },
  {
    name: "expire_stale_ticket_checkouts",
    why: "self-heal before reading/validating a ticket checkout (getTicketCheckoutCore, validateCheckoutCore, generateTicket, updateTicketCheckoutQuantity…)",
  },
  {
    name: "expire_stale_event_promotion_checkouts",
    why: "self-heal in getEventPromotionCheckout / activateEventPromotion",
  },
  {
    name: "expire_stale_place_promotion_checkouts",
    why: "self-heal in getPlacePromotionCheckout / activatePlacePromotion",
  },
  {
    name: "get_active_platform_fee_rate",
    why: "the service fee shown at checkout is read with the shopper's session",
  },
  {
    name: "get_unread_conversation_count",
    why: "the messages badge, read with the signed-in session",
  },
  {
    name: "get_my_credit_summary",
    why: "the Rewards screen reads the caller's own credit balance",
  },
  {
    name: "get_organizer_finance_overview",
    why: "the organizer finance page reads its own totals",
  },
  {
    name: "get_organizer_pending_earnings",
    why: "the organizer finance page reads its own pending earnings",
  },
  {
    name: "get_organizer_refund_breakdown",
    why: "the organizer finance page reads its own refunds",
  },
  {
    name: "get_event_attendance_counts",
    args: { p_event_ids: [ABSENT_ID] },
    why: "every event listing batches attendance counts with the viewer's session",
  },
  {
    name: "get_event_rating",
    args: { p_event_id: ABSENT_ID },
    why: "event pages read ratings with the viewer's session",
  },
  {
    name: "get_place_rating",
    args: { p_place_id: ABSENT_ID },
    why: "place pages read ratings with the viewer's session",
  },
  {
    name: "is_event_settled",
    args: { p_event_id: ABSENT_ID },
    why: "the organizer insights surface reads settlement with its own session",
  },
];

// Reserved for the service role. Arguments must match each signature
// exactly: PostgREST answers PGRST202 both for "this role cannot see the
// function" and for "no function with those arguments", so the test proves
// the signature is right by calling the same thing as the service role
// first. (create_ticket_checkout and issue_tickets_for_checkout are covered
// with real fixtures in money-path-lockdown, so they are not repeated here.)
const SERVICE_ROLE_ONLY: Call[] = [
  {
    name: "place_claim_situation",
    args: { p_place_id: ABSENT_ID, p_claimant_id: ABSENT_ID },
    why: "Admin › Claims and the guard on new requests: it reads staff accounts and team memberships (2026-11-26)",
  },
  {
    name: "place_listed_by_abonten",
    args: { p_owner_id: ABSENT_ID, p_claimed: false },
    why: "whether staff listed a place; the apps work it out from public columns (2026-11-26)",
  },
  {
    name: "admin_place_claims_page",
    args: { p_status: "pending", p_limit: 1 },
    why: "the Admin › Claims list, with every claimant's contact details (2026-11-26)",
  },
  {
    name: "orphan_refund_retry_candidates",
    args: { p_limit: 1 },
    why: "read by the payment-reconcile sweep only: it lists charges with no order (card checks, late captures) owed back to people (2026-11-17)",
  },
  {
    name: "refund_retry_candidates",
    args: { p_limit: 1 },
    why: "read by the payment-reconcile sweep only: it lists other people's payments that are owed a refund (2026-11-16)",
  },
  {
    name: "safety_record_locations",
    args: { p_session_id: ABSENT_ID, p_user_id: ABSENT_ID, p_points: [] },
    why: "Abonten Safety positions are written by the service after it proved who is asking (2026-10-21)",
  },
  {
    name: "safety_claim_messages",
    args: { p_limit: 1, p_ids: [] },
    why: "the Safety outbox is sent by the service and the safety-dispatch job only",
  },
  {
    name: "safety_dispatch_due",
    why: "read by the safety-dispatch job",
  },
  {
    name: "safety_expire_sessions",
    why: "run by the safety-dispatch job",
  },
  {
    name: "safety_housekeeping",
    why: "the daily safety-housekeeping job deletes old positions and sessions",
  },
  {
    name: "run_safety_dispatch",
    why: "pg_cron safety-dispatch only",
  },
  {
    name: "safety_forget_account",
    args: { p_user_id: ABSENT_ID },
    why: "removes a deleted account's Safety data; called by the account-deletion trigger (2026-10-22)",
  },
  {
    name: "identity_transition",
    args: {
      p_verification_id: ABSENT_ID,
      p_action: "approve",
      p_actor_kind: "staff",
    },
    why: "the only thing that moves an identity check and sets the ID-checked flags (2026-10-23)",
  },
  {
    name: "identity_document_matches",
    args: { p_hash: "x", p_person_hash: "x", p_user_id: ABSENT_ID },
    why: "finds the other accounts that showed the same document; staff and the service only",
  },
  {
    name: "identity_housekeeping",
    why: "the daily identity-housekeeping job expires and deletes identity checks",
  },
  {
    name: "ticket_plan_create",
    args: {
      p_user_id: ABSENT_ID,
      p_event_id: ABSENT_ID,
      p_occurrence_id: null,
      p_lines: [],
      p_currency: "GHS",
      p_country_code: "GH",
      p_ticket_minor: 1,
      p_fee_minor: 0,
      p_tax_minor: 0,
      p_fee_bps: 500,
      p_first_part_min_minor: 1,
      p_part_min_minor: 1,
      p_keep_fee_on_refund: true,
      p_hold_expires_at: "2099-01-01T00:00:00Z",
      p_deadline_at: "2099-01-02T00:00:00Z",
      p_event_starts_at: "2099-01-03T00:00:00Z",
    },
    why: "starts a Pay small small plan and holds its seats at the price the service worked out (2026-10-25)",
  },
  {
    name: "ticket_plan_record_payment",
    args: {
      p_attempt_id: ABSENT_ID,
      p_amount_minor: 1,
      p_provider_fee_minor: 0,
      p_provider_transaction_id: "x",
    },
    why: "records a part finalizePayment verified with the provider; would let anyone pay a plan with nothing",
  },
  {
    name: "ticket_plan_release",
    args: { p_plan_id: ABSENT_ID, p_status: "cancelled", p_reason: "buyer" },
    why: "ends a plan, releases its seats and plans its refund",
  },
  {
    name: "ticket_plan_part_refund_outcome",
    args: {
      p_provider: "paystack",
      p_reference: "x",
      p_provider_transaction_id: null,
      p_outcome: "processed",
      p_detail: null,
    },
    why: "the provider's refund webhook for a plan's part",
  },
  {
    name: "ticket_plan_admin_part_refund",
    args: { p_payment_id: ABSENT_ID, p_action: "retry", p_note: "x" },
    why: "Admin › Pay small small: retry a refund share or record it as done",
  },
  {
    name: "run_ticket_plan_dispatch",
    why: "pg_cron ticket-plans-dispatch only",
  },
  {
    name: "admin_listing_views",
    args: {
      p_from: "2026-01-01T00:00:00Z",
      p_to: "2026-01-02T00:00:00Z",
    },
    why: "Admin › Analytics' most viewed listings (2026-10-18), read with the console's service role",
  },
  {
    name: "get_transaction_refundable_amount",
    args: { p_transaction_id: ABSENT_ID },
    why: "locked down 2026-09-18: it answered with an amount for any transaction id",
  },
  {
    name: "content_feed",
    args: {
      p_viewer: ABSENT_ID,
      p_surface: "spotlight",
      p_lat: 5.6,
      p_lng: -0.2,
      p_radius_km: 50,
      p_as_of: new Date().toISOString(),
      p_cursor_score: null,
      p_cursor_id: null,
      p_limit: 1,
    },
    why: "the Spotlight feed is assembled server-side with the service role",
  },
  {
    name: "content_story_tray",
    args: { p_viewer: ABSENT_ID },
    why: "the Stories tray is assembled server-side with the service role",
  },
  {
    name: "recommendations_for_user",
    args: { p_user: ABSENT_ID, p_limit: 1 },
    why: "recommendations are generated server-side, never read by a client",
  },
  {
    name: "referral_ensure_code",
    args: { p_user_id: ABSENT_ID },
    why: "a referral code is minted server-side after its own checks",
  },
  {
    name: "place_visit_record",
    args: {
      p_user_id: ABSENT_ID,
      p_place_id: ABSENT_ID,
      p_code: "000000",
      p_lat: 5.6,
      p_lng: -0.2,
      p_accuracy_m: 10,
      p_platform: "android",
      p_install_id: "integration-test",
      p_mocked: false,
    },
    why: "a place visit pays credit; the server verifies the rotating code and distance first",
  },
  {
    name: "create_event",
    args: {
      p_client_request_id: ABSENT_ID,
      p_organizer_id: ABSENT_ID,
      p_title: "x",
      p_slug: "x",
      p_description: "x",
      p_event_code: "x",
      p_event_category: "x",
      p_event_type: [],
      p_latitude: 5.6,
      p_longitude: -0.2,
      p_address: {},
      p_capacity: null,
      p_website_url: null,
      p_flyer_public_id: "x",
      p_flyer_version: "1",
      p_starts_at: null,
      p_ends_at: null,
      p_require_registration: false,
      p_featured: true,
      p_specific_dates: null,
      p_ticket_types: null,
      p_promo_codes: null,
      p_receiving_account: null,
      p_place_id: null,
      p_country_code: "GH",
      p_timezone: "Africa/Accra",
      p_currency: "GHS",
    },
    why: "locked 2026-09-25: it takes owner, country, zone, currency and 'featured' as parameters; the service resolves them",
  },
  {
    name: "create_place",
    args: {
      p_client_request_id: ABSENT_ID,
      p_owner_id: ABSENT_ID,
      p_name: "x",
      p_slug: "x",
      p_description: "x",
      p_category_id: 1,
      p_latitude: 5.6,
      p_longitude: -0.2,
      p_address: {},
      p_website_url: null,
      p_phone: null,
      p_whatsapp: null,
      p_social_links: null,
      p_cover_public_id: null,
      p_cover_version: null,
      p_opening_hours: null,
      p_services: null,
      p_country_code: "GH",
      p_timezone: "Africa/Accra",
    },
    why: "locked 2026-09-25: it takes owner, country and zone as parameters; the service resolves them",
  },
  {
    name: "issue_free_ticket",
    args: {
      p_user_id: ABSENT_ID,
      p_event_id: ABSENT_ID,
      p_occurrence_id: null,
      p_ticket_code: "TKT-X",
      p_qr_public_id: "x",
      p_qr_version: "1",
      p_expires_at: "2099-01-01T00:00:00Z",
    },
    why: "locked 2026-09-25: it trusts the ticket code, QR and expiry it is given",
  },
  {
    name: "event_seating_set",
    args: { p_event_id: ABSENT_ID, p_plan_id: null, p_sections: {} },
    why: "2026-11-24: changes an event's seating and seats its sold tickets once the service has checked the organizer",
  },
  {
    name: "phone_otp_claim_send",
    // An invalid number: the service call is refused inside the function,
    // so it proves the signature without writing a send-log row.
    args: {
      p_phone_e164: "not-a-number",
      p_ip_address: null,
      p_cooldown_seconds: 60,
      p_per_number_hour: 5,
      p_per_number_day: 10,
      p_per_ip_hour: 10,
    },
    why: "gate 2026-09-25: a caller could spend other people's text-message budget",
  },
  {
    name: "phone_otp_take_attempt",
    args: {
      p_purpose: "sign-in",
      p_phone_e164: "+10000000000",
      p_max_attempts: 5,
    },
    why: "gate 2026-09-25: it clears a pending code",
  },
  {
    name: "weekly_edition_document",
    args: { p_edition_id: ABSENT_ID },
    why: "Abonten Weekly reads go through the programme check in @abonten/services",
  },
  {
    name: "team_update_profile",
    args: { p_team: ABSENT_ID, p_by: ABSENT_ID, p_patch: {} },
    why: "2026-11-25: changes a team's username and photo once the service has checked the Owner",
  },
  {
    name: "username_states",
    args: { p_usernames: ["abc"], p_for: ABSENT_ID },
    why: "2026-11-25: the username check is rate-limited in @abonten/services",
  },
  {
    name: "team_delete_finish",
    args: { p_request: ABSENT_ID, p_by: ABSENT_ID },
    why: "2026-11-25: deletes a team once every Owner approved, after the service's fresh sign-in check",
  },
  {
    name: "admin_team_delete",
    args: { p_team: ABSENT_ID, p_staff: ABSENT_ID },
    why: "2026-11-25: staff delete a team through the console (teams.manage, step-up, audit)",
  },
  {
    name: "showcase_wall",
    args: { p_lat: 5.6037, p_lng: -0.187 },
    why: "2026-11-26: the On Abonten wall is read through the programme and audience check in @abonten/services",
  },
  {
    name: "showcase_admin_entries",
    args: { p_country_code: "GH" },
    why: "2026-11-26: Admin › Showcase reads it with showcase.view",
  },
  {
    name: "showcase_entry_add",
    args: {
      p_subject_kind: "host",
      p_subject_id: ABSENT_ID,
      p_country_code: "GH",
    },
    why: "2026-11-26: staff put hosts and places on the wall through the console (showcase.edit, audit)",
  },
  {
    name: "showcase_count",
    args: { p_entry_id: ABSENT_ID, p_kind: "tap" },
    why: "2026-11-26: taps and follows are counted only after the service's own checks",
  },
  {
    name: "shop_order_create",
    args: {
      p_buyer: ABSENT_ID,
      p_shop: ABSENT_ID,
      p_items: [],
      p_fulfilment: "pickup",
      p_event: null,
      p_delivery: null,
      p_buyer_note: null,
      p_fee_rate: 0.05,
    },
    why: "2026-12-22: places a shop order and holds its stock at the fee rate the service read; would let anyone order as someone else",
  },
  {
    name: "shop_order_record_payment",
    args: {
      p_attempt_id: ABSENT_ID,
      p_amount_minor: 1,
      p_provider_fee_minor: 0,
      p_provider_transaction_id: "x",
      p_payer_email: null,
      p_settlement_currency: null,
      p_gateway_response: null,
    },
    why: "2026-12-22: records a shop payment finalizePayment verified with the provider",
  },
  {
    name: "shop_order_transition",
    args: {
      p_order: ABSENT_ID,
      p_action: "accept",
      p_actor: ABSENT_ID,
      p_actor_account: null,
    },
    why: "2026-12-22: the order's state machine; the services check who may act first",
  },
  {
    name: "shop_order_refund_outcome",
    args: { p_transaction_id: ABSENT_ID, p_outcome: "processed" },
    why: "2026-12-22: the provider's refund webhook for a shop order",
  },
  {
    name: "shop_order_admin_refund",
    args: {
      p_order: ABSENT_ID,
      p_action: "retry",
      p_actor: ABSENT_ID,
      p_note: "x",
    },
    why: "2026-12-22: Admin › Shop: retry a refund or record it as done (shop.manage, audit)",
  },
  {
    name: "shop_product_review",
    args: { p_product: ABSENT_ID, p_decision: "approved", p_actor: ABSENT_ID },
    why: "2026-12-22: staff check a new seller's first products (shop.review)",
  },
  {
    name: "shop_products_list",
    why: "2026-12-22: every product list reads through the service, which checks the programme first",
  },
  {
    name: "shop_order_expire_due",
    why: "2026-12-22: the shop job releases unpaid orders' stock",
  },
  {
    name: "shop_work_due",
    why: "2026-12-22: pg_cron shop-dispatch only",
  },
  {
    name: "run_shop_dispatch",
    why: "2026-12-22: pg_cron shop-dispatch only",
  },
  {
    name: "shop_payout_notices_run",
    why: "2026-12-22: the payout-notices job tells sellers their shop money is ready",
  },
  {
    name: "shop_order_settled",
    args: { p_order: ABSENT_ID },
    why: "2026-12-22: used inside the finance functions only",
  },
  {
    name: "page_extras_set",
    args: {
      p_owner_kind: "nobody",
      p_owner_id: ABSENT_ID,
      p_links: null,
      p_faqs: null,
      p_max_links: 6,
      p_max_faqs: 10,
    },
    why: "2026-12-23: writes a page's links and questions after the service checked who acts for it",
  },
  {
    name: "announcement_publish",
    args: {
      p_account: ABSENT_ID,
      p_place: null,
      p_actor: ABSENT_ID,
      p_body: "x",
      p_photo_public_id: null,
      p_photo_version: null,
      p_link_kind: null,
      p_link_id: null,
      p_publisher_name: "x",
      p_page_link: "/x",
    },
    why: "2026-12-23: posts an update and tells every follower; would let anyone post as anyone",
  },
  {
    name: "tool_purchase_create",
    args: {
      p_kind: "nothing",
      p_buyer: ABSENT_ID,
      p_account: ABSENT_ID,
      p_subject: ABSENT_ID,
      p_tier: 1,
      p_platform: "web",
    },
    why: "2026-12-23: prices a boost or a featured shop from the tier row",
  },
  {
    name: "tool_purchase_record_payment",
    args: {
      p_attempt_id: ABSENT_ID,
      p_amount_minor: 1,
      p_provider_fee_minor: 0,
      p_provider_transaction_id: "x",
      p_payer_email: null,
      p_settlement_currency: null,
      p_gateway_response: null,
    },
    why: "2026-12-23: records a tool payment finalizePayment verified with the provider",
  },
  {
    name: "tool_purchase_expire_due",
    why: "2026-12-23: the business-tools job closes unpaid purchases",
  },
  {
    name: "tool_purchase_refund_plan",
    args: { p_purchase: ABSENT_ID, p_actor: ABSENT_ID, p_reason: "x" },
    why: "2026-12-23: Admin › Tools plans a refund (tools.manage, step-up, audit)",
  },
  {
    name: "tool_purchase_refund_outcome",
    args: { p_transaction_id: ABSENT_ID, p_outcome: "processed" },
    why: "2026-12-23: the provider's refund webhook for a tool purchase",
  },
  {
    name: "announcement_boosts_near",
    args: { p_country: "ZZ" },
    why: "2026-12-23: Sponsored cards are read through the service, which checks the programme and blocks",
  },
  {
    name: "shop_featured_list",
    args: { p_country: "ZZ" },
    why: "2026-12-23: featured shops are read through the service, which checks the programme",
  },
  {
    name: "business_tools_count",
    args: { p_kind: "nothing", p_ids: [] },
    why: "2026-12-23: views and taps are counted only after the service's own checks",
  },
  {
    name: "_event_sold_out",
    args: { p_event: ABSENT_ID },
    why: "2026-12-23: used inside the waiting-list functions only",
  },
  {
    name: "event_waitlist_join",
    args: { p_event: ABSENT_ID, p_user: ABSENT_ID },
    why: "2026-12-23: joins a waiting list for the person the service proved",
  },
  {
    name: "event_waitlist_status",
    args: { p_event: ABSENT_ID, p_user: null },
    why: "2026-12-23: a person's place on a list; would tell anyone who waits",
  },
  {
    name: "event_waitlist_overview",
    args: { p_events: [] },
    why: "2026-12-23: the organizer's counts, after the service checked the events are theirs",
  },
  {
    name: "event_waitlist_dispatch",
    why: "2026-12-23: the business-tools job tells the people waiting",
  },
  {
    name: "business_tools_tick",
    why: "2026-12-23: pg_cron business-tools-tick only",
  },
  {
    name: "admin_organizer_balance",
    args: { p_organizer_id: ABSENT_ID },
    why: "2026-12-22: the console's per-organizer balance (finance.view)",
  },
];

describe("database grants match how each function is actually reached", () => {
  let service: SupabaseClient<Database>;
  let user: TestUser;

  beforeAll(async () => {
    service = getServiceClient();
    user = await createTestUser(service);
  });

  afterAll(async () => {
    await deleteTestUser(service, user.id);
  });

  it.each(SESSION_CALLABLE)(
    "$name stays callable by a signed-in caller ($why)",
    async ({ name, args }) => {
      const { error } = await user.client.rpc(
        name as never,
        (args ?? {}) as never,
      );

      // A domain error ("not authorized for this event", a bad uuid, a null
      // result) is fine — this asserts only that the GRANT is intact.
      expect(
        error?.code,
        `${name} is no longer executable by "authenticated". A migration revoked it; the app calls it with the caller's own session, so this is a production outage. Restore the grant.`,
      ).not.toBe(PERMISSION_DENIED);
    },
  );

  it.each(SERVICE_ROLE_ONLY)(
    "$name stays refused for a signed-in caller ($why)",
    async ({ name, args }) => {
      // The service role reaches it with these exact arguments, so a
      // "not found" for the signed-in caller below can only mean the
      // function is invisible to that role — not that the call was malformed.
      const asService = await service.rpc(name as never, (args ?? {}) as never);
      expect(
        asService.error?.code,
        `${name}: the service role could not resolve this signature, so the arguments in this test are wrong — fix them, the grant is not being tested.`,
      ).not.toBe(NOT_EXPOSED);

      const { error } = await user.client.rpc(
        name as never,
        (args ?? {}) as never,
      );

      // Either shape is a refusal: Postgres denies EXECUTE (42501), or
      // PostgREST never exposes the function to a role that cannot execute
      // it (PGRST202).
      expect(
        error?.code,
        `${name} became reachable by "authenticated". A migration granted it, which hands a signed-in user a privileged entry point.`,
      ).toBeOneOf([PERMISSION_DENIED, NOT_EXPOSED]);
    },
  );
});
