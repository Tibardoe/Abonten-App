import {
  bookDirectlyProblemMessage,
  readBookDirectly,
} from "@abonten/core/bookDirectly";
import type { GroupDiscountTier } from "@abonten/core/checkoutPricing";
import { generateEventCode } from "@abonten/core/eventCodeGenerator";
import { parseSalesClose } from "@abonten/core/eventPurchaseEligibility";
import { generateSlug } from "@abonten/core/geerateSlug";
import {
  type StructuredAddress,
  readStructuredAddress,
} from "@abonten/core/geo/address";
import { groupPricingProblemMessage } from "@abonten/core/groupPricing";
import { logger } from "@abonten/core/logger";
import { type CurrencyCode, fromMajor, toMajor } from "@abonten/core/money";
import {
  type TicketAmountMode,
  openAmountTypeProblemMessage,
} from "@abonten/core/openAmountTickets";
import { promoExpiryForStorage } from "@abonten/core/promoExpiry";
import {
  DEFAULT_REFUND_POLICY,
  parseRefundPolicy,
} from "@abonten/core/refundPolicy";
import { ticketCapacityProblem } from "@abonten/core/ticketCapacity";
import {
  SINGLE_TICKET_TYPE,
  freeEventPromoCodeProblem,
  freeEventPromoCodesMessage,
  paidTierProblem,
  ticketTierProblemMessage,
} from "@abonten/core/ticketTiers";
import {
  normalizeTicketTypeNote,
  ticketTypeNotesProblemMessage,
} from "@abonten/core/ticketTypeNote";
import { parseEventTimestamp } from "@abonten/core/time/timeZone";
import { formatTitle } from "@abonten/core/titleCase";
import { userFacingError } from "@abonten/core/userFacingError";
import { validateLocationInput } from "@abonten/core/validateLocationInput";
import type { Database } from "@abonten/types/database.types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveListingLocation } from "../geo/locationResolution";
import { coreT, tr } from "../i18n/requestLocale";
import { requireVerifiedIdentity } from "../identity/identityCore";
import {
  isAccountRestricted,
  restrictedAccountMessage,
} from "../security/accountStatus";
import { getSupabaseServiceClient } from "../supabase/serviceClient";
import {
  groupPricingProblem,
  replaceEventGroupDiscounts,
} from "./groupPricingAccess";
import {
  openAmountColumns,
  openAmountTicketsProblem,
} from "./openAmountAccess";

// Post-auth, post-flyer-upload body of postEvent, lifted so the
// `/api/mobile/events` route runs the exact same create flow as the web
// Server Action. The one platform difference — how the flyer bytes reach
// Cloudinary (web: a File uploaded server-side by saveEventFlyerToCloudinary;
// mobile: a signed direct upload from the device) — is resolved by the
// caller, which hands this an already-uploaded `flyerPublicId` /
// `flyerVersion`. Everything below (location check, event code, slug, the
// ticket/promo/date payload shaping, the create_event RPC, draft cleanup)
// is identical for both. Deliberately NOT a "use server" file.

const UNIQUE_VIOLATION = "23505";
const CHECK_VIOLATION = "23514";
// A generated code (and the slug built from it) that is already taken is
// drawn again. With six random characters this should never be needed more
// than once; the cap only stops a runaway loop.
const EVENT_CODE_ATTEMPTS = 3;

type DateInput = string | Date;

export type PostEventCoreInput = {
  title: string;
  description: string;
  category: string;
  types: string[];
  address: string;
  /** Structured address from the client's geocoder, when it has one. */
  addressDetails?: Partial<StructuredAddress> | null;
  latitude: number;
  longitude: number;
  capacity?: number | null;
  websiteUrl?: string | null;
  requireRegistration: boolean;
  /**
   * Booked directly with the organiser (docs/architecture/book-directly.md):
   * their booking link and the lowest price (0 = free). The listing then
   * sells nothing on Abonten: no ticket types, promo codes or group prices,
   * no registration and no capacity.
   */
  bookDirectly?: {
    url: string | null;
    priceFrom: number | string | null;
  } | null;
  // Schedule — a single start/end range OR a list of specific date entries
  // (occurrences), never both. Each value is either an instant (ISO string
  // with a zone, or a Date) or a wall-clock "yyyy-mm-ddTHH:MM" in the
  // VENUE's zone — which the server works out from the coordinates.
  startsAt?: DateInput | null;
  endsAt?: DateInput | null;
  specificDates?: { start: DateInput; end: DateInput }[] | null;
  // Ticketing — free, a single paid tier, or multiple named tiers.
  freeEvent?: boolean;
  singleTicket?: { price: number; quantity: number | null } | null;
  multipleTickets?:
    | {
        type: string;
        price: number;
        /** Purchases on sale (a Couple counts once); null = no limit. */
        quantity: number | null;
        /** People one purchase admits (a Couple: 2). Default 1. */
        admits?: number | null;
        availableFrom?: DateInput | null;
        availableUntil?: DateInput | null;
        /** What the ticket includes (@abonten/core/ticketTypeNote). */
        description?: string | null;
        /**
         * "open": the buyer chooses the amount, from minAmount to
         * maxAmount in steps of amountStep (major units); the price is the
         * minimum (@abonten/core/openAmountTickets). Default "fixed".
         */
        amountMode?: TicketAmountMode | null;
        minAmount?: number | null;
        maxAmount?: number | null;
        amountStep?: number | null;
      }[]
    | null;
  /** Automatic group prices (docs/architecture/group-tickets-and-prices.md). */
  groupDiscounts?: GroupDiscountTier[] | null;
  promoCodes?:
    | {
        promoCode: string;
        discount: number;
        maximumUse: number;
        expiryDate: DateInput;
      }[]
    | null;
  flyerPublicId: string;
  flyerVersion: string;
  // Generated once per submission and reused across retries so create_event
  // can recognise a replay and return the already-created event.
  clientRequestId: string;
  placeId?: string | null;
  draftId?: string | null;
  /** The refund policy (@abonten/core/refundPolicy); omitted = the default. */
  refundPolicy?: string | null;
  refundCutoffHours?: number | null;
  /**
   * When online sales close for each session
   * (@abonten/core/eventPurchaseEligibility): null or omitted = at its
   * start; 0, 30, 60 or 120 = that many minutes before it ends.
   */
  salesCloseBeforeEndMinutes?: number | null;
};

export type PostEventCoreResult =
  | { status: 400 | 403 | 409 | 500; message: string }
  | { status: 200; message: string; eventId: string };

export async function postEventCore(
  supabase: SupabaseClient<Database>,
  userId: string,
  input: PostEventCoreInput,
): Promise<PostEventCoreResult> {
  // create_event runs with the service role (it takes the owner, country, zone
  // and currency as parameters, so clients may not call it — migration
  // 20260925110100); the restricted-account check the database applies to
  // a person's own writes is made here instead.
  if (await isAccountRestricted(userId)) {
    return { status: 403, message: restrictedAccountMessage() };
  }

  const locationCheck = validateLocationInput(coreT(), {
    address: input.address,
    latitude: input.latitude,
    longitude: input.longitude,
  });
  if (!locationCheck.valid) {
    return {
      status: 400,
      message: userFacingError("Create event", locationCheck),
    };
  }

  // Where the venue is decides the market, and with it the currency the
  // tickets are priced in, the time zone the times are read in and the
  // provider that will take payment. Never taken from the client.
  const resolved = await resolveListingLocation({
    lat: input.latitude,
    lng: input.longitude,
    countryHint: input.addressDetails?.country_code ?? null,
  });
  if (!resolved.ok)
    return { status: 400, message: userFacingError("Create event", resolved) };
  const { location } = resolved;
  const currency = location.market?.defaultCurrency as string;
  // Booked with the organiser: never together with anything sold here.
  let booking: { url: string; priceFrom: number } | null = null;
  if (input.bookDirectly) {
    if (
      input.freeEvent ||
      input.singleTicket ||
      (input.multipleTickets?.length ?? 0) > 0 ||
      (input.promoCodes?.length ?? 0) > 0 ||
      (input.groupDiscounts?.length ?? 0) > 0
    ) {
      return {
        status: 400,
        message: bookDirectlyProblemMessage(coreT(), "with_tickets"),
      };
    }
    const read = readBookDirectly(input.bookDirectly);
    if (!read.ok) {
      return {
        status: 400,
        message: bookDirectlyProblemMessage(coreT(), read.problem),
      };
    }
    booking = {
      url: read.url,
      // Stored in the currency's own precision (no fractions of a franc).
      priceFrom: toMajor(fromMajor(read.priceFrom, currency as CurrencyCode)),
    };
  }
  const toInstant = (value: DateInput | null | undefined): Date | null =>
    value == null
      ? null
      : value instanceof Date
        ? value
        : parseEventTimestamp(value, location.timeZone);

  // Ticketing rules (@abonten/core/ticketTiers + ticketCapacity), checked
  // here for both transports before anything is written. The database
  // enforces the same two rules with triggers, so a caller that skips this
  // service still cannot create a free event with promo codes or ticket
  // quantities that add up to more than the capacity.
  // A type whose amount the buyer chooses is priced at its minimum and
  // admits one person, whatever the client sent.
  const multipleTickets = (input.multipleTickets ?? []).map((tier) =>
    tier.amountMode === "open"
      ? { ...tier, price: tier.minAmount ?? 0, admits: 1 }
      : tier,
  );

  const promoProblem = freeEventPromoCodeProblem(
    !!input.freeEvent,
    input.promoCodes,
  );
  if (promoProblem) {
    return { status: 400, message: freeEventPromoCodesMessage(coreT()) };
  }

  // What each ticket type includes: plain text, one line, no links.
  if (!input.freeEvent) {
    const noteProblem = ticketTypeNotesProblemMessage(
      coreT(),
      multipleTickets.map((tier) => tier.description),
    );
    if (noteProblem) return { status: 400, message: noteProblem };
  }

  // Group tickets and group prices: valid, and switched on for this
  // organizer when used at all.
  const groupProblem = await groupPricingProblem(userId, {
    freeEvent: !!input.freeEvent,
    tiers: multipleTickets,
    groupDiscounts: input.groupDiscounts,
  });
  if (groupProblem) {
    return {
      status: groupProblem === "not_enabled" ? 403 : 400,
      message: groupPricingProblemMessage(coreT(), groupProblem),
    };
  }

  // Amounts the buyer chooses: a valid range, and switched on for this
  // organizer when used at all.
  const amountProblem = await openAmountTicketsProblem(userId, {
    freeEvent: !!input.freeEvent,
    currency,
    tiers: input.freeEvent ? [] : multipleTickets,
  });
  if (amountProblem) {
    return {
      status: amountProblem === "not_enabled" ? 403 : 400,
      message: openAmountTypeProblemMessage(coreT(), amountProblem),
    };
  }

  if (!input.freeEvent) {
    // Quantities are stored as places (people): a purchase of a type that
    // admits two takes two.
    const tiers = [
      ...(input.singleTicket ? [input.singleTicket] : []),
      ...multipleTickets.map((tier) => ({
        ...tier,
        quantity:
          tier.quantity == null
            ? null
            : tier.quantity * Math.max(1, tier.admits ?? 1),
      })),
    ];
    // Selling tickets needs a traceable organizer, when that is required.
    if (tiers.some((tier) => tier.price > 0)) {
      const identityGate = await requireVerifiedIdentity(
        getSupabaseServiceClient(),
        userId,
        "paid_events",
      );
      if (identityGate) {
        return {
          status: identityGate.status === 503 ? 500 : 409,
          message: identityGate.message ?? "",
        };
      }
    }
    for (const tier of tiers) {
      const problem = paidTierProblem(tier);
      if (problem) {
        return {
          status: 400,
          message: ticketTierProblemMessage(coreT(), problem),
        };
      }
    }
    const capacityProblem = ticketCapacityProblem(
      coreT(),
      input.capacity,
      tiers,
    );
    if (capacityProblem) return { status: 400, message: capacityProblem };
  }

  const refundPolicy = input.refundPolicy
    ? parseRefundPolicy(input.refundPolicy, input.refundCutoffHours ?? null)
    : DEFAULT_REFUND_POLICY;
  if (!refundPolicy) {
    return { status: 400, message: tr("refundPolicyInvalid") };
  }

  const salesClose = parseSalesClose(input.salesCloseBeforeEndMinutes);
  if (salesClose === "invalid") {
    return { status: 400, message: tr("salesCloseInvalid") };
  }

  const formattedTitle = formatTitle(input.title);

  const isSpecificEvent =
    !!input.specificDates && input.specificDates.length > 0;

  const eventStartDate = isSpecificEvent ? null : toInstant(input.startsAt);
  const eventEndDate = isSpecificEvent ? null : toInstant(input.endsAt);
  if (!isSpecificEvent && (!eventStartDate || !eventEndDate)) {
    return { status: 400, message: tr("enterAValidStartAndEnd") };
  }

  const specificDatesPayload = isSpecificEvent
    ? // biome-ignore lint/style/noNonNullAssertion: guarded by isSpecificEvent
      input.specificDates!.map((entry) => ({
        start: toInstant(entry.start)?.toISOString() ?? null,
        end: toInstant(entry.end)?.toISOString() ?? null,
      }))
    : null;
  if (specificDatesPayload?.some((d) => !d.start || !d.end)) {
    return {
      status: 400,
      message: tr("enterAValidStartAndEnd2"),
    };
  }

  const addressPayload: StructuredAddress = {
    ...readStructuredAddress(input.addressDetails ?? null),
    full_address: input.address,
    country_code: location.countryCode,
  };

  const ticketTypesPayload = input.freeEvent
    ? [
        {
          type: "FREE",
          price: 0,
          currency,
          quantity: input.capacity ?? null,
          available_from: null,
          available_until: null,
        },
      ]
    : [
        ...(input.singleTicket
          ? [
              {
                type: SINGLE_TICKET_TYPE,
                price: input.singleTicket.price,
                currency,
                quantity: input.singleTicket.quantity,
                available_from: null,
                available_until: null,
              },
            ]
          : []),
        ...multipleTickets.map((ticket) => {
          const admits = Math.max(1, ticket.admits ?? 1);
          return {
            type: ticket.type,
            price: ticket.price,
            // Places (people) on sale: purchases x admits.
            quantity: ticket.quantity == null ? null : ticket.quantity * admits,
            admits,
            available_from: ticket.availableFrom ?? null,
            available_until: ticket.availableUntil ?? null,
            currency,
            description: normalizeTicketTypeNote(ticket.description),
            ...openAmountColumns(ticket),
          };
        }),
      ];

  const promoCodesPayload =
    input.promoCodes && input.promoCodes.length > 0
      ? input.promoCodes.map((promo) => ({
          promo_code: promo.promoCode,
          discount_percentage: promo.discount,
          // The day the organizer picked, in the event's own calendar.
          expires_at: promoExpiryForStorage(
            promo.expiryDate,
            location.timeZone,
          ),
          max_uses: promo.maximumUse,
        }))
      : null;

  // create_event is idempotent on client_request_id, and a unique violation
  // rolls the whole insert back, so a retry with a new code is safe.
  let eventId: unknown = null;
  let createEventError: { code: string; message: string } | null = null;
  for (let attempt = 1; attempt <= EVENT_CODE_ATTEMPTS; attempt++) {
    const eventCode = generateEventCode(input.title);
    // generateSlug(title) alone collides for same-titled events; eventCode
    // carries a random suffix, so appending it keeps the slug unique without
    // touching the unique constraint (slug is search-only, not routing).
    const slug = `${generateSlug(input.title)}-${generateSlug(eventCode)}`;
    const result = await getSupabaseServiceClient().rpc(
      "create_event",
      // create_event's SQL signature has no DEFAULT on several of these
      // params even though the function genuinely accepts (and this app has
      // always passed) null for "not set" -- a generated-type gap, not a
      // real constraint. Same class of cast as get_filtered_events, see
      // useFilteredEvents.ts on mobile for the fuller explanation.
      {
        p_client_request_id: input.clientRequestId,
        p_organizer_id: userId,
        p_title: formattedTitle,
        p_slug: slug,
        p_description: input.description,
        p_event_code: eventCode,
        p_event_category: input.category,
        p_event_type: input.types,
        p_latitude: input.latitude,
        p_longitude: input.longitude,
        p_address: addressPayload,
        // Abonten counts nobody in for a listing booked elsewhere.
        p_capacity: booking ? null : (input.capacity ?? null),
        p_website_url: input.websiteUrl ?? null,
        p_flyer_public_id: input.flyerPublicId,
        p_flyer_version: String(input.flyerVersion),
        p_starts_at: eventStartDate?.toISOString() ?? null,
        p_ends_at: eventEndDate?.toISOString() ?? null,
        p_require_registration: booking ? false : input.requireRegistration,
        // Featuring an event happens only through the paid Promotion flow.
        p_featured: false,
        p_specific_dates: specificDatesPayload,
        p_ticket_types:
          ticketTypesPayload.length > 0 ? ticketTypesPayload : null,
        p_promo_codes: promoCodesPayload,
        p_receiving_account: null,
        p_place_id: input.placeId ?? null,
        p_country_code: location.countryCode,
        p_timezone: location.timeZone,
        p_currency: currency,
        p_booking_url: booking?.url ?? null,
        p_booking_price_from: booking?.priceFrom ?? null,
      } as unknown as Database["public"]["Functions"]["create_event"]["Args"],
    );
    eventId = result.data;
    createEventError = result.error;
    const codeTaken =
      result.error?.code === UNIQUE_VIOLATION &&
      (result.error.message.includes("event_event_code_key") ||
        result.error.message.includes("event_slug_key"));
    if (!codeTaken) break;
    logger.warn(
      `create_event: generated event code already taken (attempt ${attempt})`,
    );
  }

  if (createEventError) {
    if (createEventError.code === CHECK_VIOLATION) {
      // The capacity / free-event guards raise check_violation with a
      // message written for the organizer (see the migration).
      return {
        status: 400,
        message: userFacingError("Create event", createEventError),
      };
    }
    if (createEventError.code === UNIQUE_VIOLATION) {
      if (
        createEventError.message.includes(
          "promo_code_event_id_normalized_code_key",
        )
      ) {
        return {
          status: 409,
          message: tr("oneOfYourPromoCodesIs"),
        };
      }
      return {
        status: 500,
        message: tr("weCouldnTPostYourEvent"),
      };
    }

    logger.error(`Error creating event: ${createEventError.message}`);
    return {
      status: 500,
      message: tr("weCouldnTPostYourEvent"),
    };
  }

  // Group prices go in beside the event (service role: clients cannot
  // write them). Written whole, like create_event is idempotent, so a retry
  // of the same submission completes them.
  const groupDiscounts = input.freeEvent ? [] : (input.groupDiscounts ?? []);
  if (groupDiscounts.length > 0) {
    const tierError = await replaceEventGroupDiscounts(
      eventId as string,
      groupDiscounts,
    );
    if (tierError) {
      logger.error(
        `Event ${eventId as string} created but its group prices failed: ${tierError}`,
      );
      return { status: 500, message: tr("weCouldnTPostYourEvent") };
    }
  }

  // create_event doesn't take the refund policy (its signature is shared
  // with other work), so the service writes it straight after. A retry
  // with the same clientRequestId finds the event and writes it again.
  if (refundPolicy.kind !== DEFAULT_REFUND_POLICY.kind) {
    const { error: policyError } = await getSupabaseServiceClient()
      .from("event")
      .update({
        refund_policy: refundPolicy.kind,
        refund_cutoff_hours: refundPolicy.cutoffHours,
      })
      .eq("id", eventId as string)
      .eq("organizer_id", userId);
    if (policyError) {
      logger.error(
        `postEventCore: saving the refund policy failed (${policyError.message})`,
      );
      return { status: 500, message: tr("refundPolicyNotSaved") };
    }
  }

  // The same for when online sales close (create_event doesn't take it
  // either). Omitted or null = at the start, the column's default.
  if (salesClose != null) {
    const { error: salesCloseError } = await getSupabaseServiceClient()
      .from("event")
      .update({ sales_close_before_end_minutes: salesClose })
      .eq("id", eventId as string)
      .eq("organizer_id", userId);
    if (salesCloseError) {
      logger.error(
        `postEventCore: saving when sales close failed (${salesCloseError.message})`,
      );
      return { status: 500, message: tr("salesCloseNotSaved") };
    }
  }

  if (input.draftId) {
    const { error: deleteDraftError } = await supabase
      .from("drafts")
      .delete()
      .eq("id", input.draftId)
      .eq("user_id", userId);

    if (deleteDraftError) {
      logger.error(
        `Failed to delete draft ${input.draftId} after successful publish: ${deleteDraftError.message}`,
      );
    }
  }

  return {
    status: 200,
    message: tr("eventPostedSuccessfully"),
    eventId: eventId as string,
  };
}
