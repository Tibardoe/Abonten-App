import { parseSalesClose } from "@abonten/core/eventPurchaseEligibility";
import {
  type StructuredAddress,
  readStructuredAddress,
} from "@abonten/core/geo/address";
import { logger } from "@abonten/core/logger";
import {
  isStricterRefundPolicy,
  parseRefundPolicy,
  refundPolicyOf,
} from "@abonten/core/refundPolicy";
import { ticketCapacityProblem } from "@abonten/core/ticketCapacity";
import { FREE_TICKET_TYPE } from "@abonten/core/ticketTiers";
import { parseEventTimestamp } from "@abonten/core/time/timeZone";
import { formatTitle } from "@abonten/core/titleCase";
import { userFacingError } from "@abonten/core/userFacingError";
import { validateLocationInput } from "@abonten/core/validateLocationInput";
import { destroyAssetIfUnused } from "@abonten/services/media/assetReferences";
import type { Database } from "@abonten/types/database.types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveListingLocation } from "../geo/locationResolution";
import { coreT, tr } from "../i18n/requestLocale";
import {
  isAccountRestricted,
  restrictedAccountMessage,
} from "../security/accountStatus";
import { getSupabaseServiceClient } from "../supabase/serviceClient";
import { getEventHasConfirmedParticipationCore } from "./getEventHasConfirmedParticipationCore";

// Post-auth, post-flyer-upload body of updateEvent, lifted so the
// PATCH /api/mobile/organizer/events/:id route runs the exact same edit flow
// as the web Server Action. The one platform difference — how a replacement
// flyer's bytes reach Cloudinary (web: a File uploaded server-side by
// saveEventFlyerToCloudinary; mobile: a signed direct upload from the
// device) — is resolved by the caller, which hands this an already-uploaded
// `flyerPublicId` / `flyerVersion` (both omitted = keep the current flyer).
// The `revalidatePath` calls stay in the thin web action (this file is
// deliberately NOT "use server"); the core returns `eventCode` for them.
//
// Deliberately does NOT touch ticket_type / promo_code / receiving_account —
// see updateEventTicketTypesCore for the separate, lock-gated ticket editor.

type DateInput = string | Date;

const CHECK_VIOLATION = "23514";

function toIsoString(d: DateInput): string;
function toIsoString(d: DateInput | null | undefined): string | null;
function toIsoString(d: DateInput | null | undefined): string | null {
  if (d == null) return null;
  return d instanceof Date ? d.toISOString() : d;
}

export type UpdateEventCoreInput = {
  eventId: string;
  title: string;
  description: string;
  address: string;
  addressDetails?: Partial<StructuredAddress> | null;
  latitude: number;
  longitude: number;
  capacity?: number | null;
  website_url?: string | null;
  category: string;
  types: string[];
  checked: boolean;
  starts_at?: DateInput | null;
  ends_at?: DateInput | null;
  specific_dates?: { start: DateInput; end: DateInput }[] | null;
  flyerPublicId?: string | null;
  flyerVersion?: string | null;
  /** The refund policy (@abonten/core/refundPolicy); omitted = keep it. */
  refundPolicy?: string | null;
  refundCutoffHours?: number | null;
  /**
   * When online sales close for each session
   * (@abonten/core/eventPurchaseEligibility): omitted = keep it, null = at
   * its start, 0/30/60/120 = that many minutes before it ends. Editable
   * after the first sale: it only changes sales still to come.
   */
  salesCloseBeforeEndMinutes?: number | null;
};

export type UpdateEventCoreResult =
  | { status: 400 | 403 | 404 | 409 | 500; message: string }
  | { status: 200; message: string; eventCode: string };

export async function updateEventCore(
  supabase: SupabaseClient<Database>,
  userId: string,
  input: UpdateEventCoreInput,
): Promise<UpdateEventCoreResult> {
  const {
    eventId,
    title,
    description,
    address,
    latitude,
    longitude,
    capacity,
    website_url,
    category,
    types,
    checked,
    starts_at,
    ends_at,
    specific_dates,
    flyerPublicId,
    flyerVersion,
  } = input;

  // A restricted account's own writes are refused by the database trigger,
  // but the zone update below runs as the service — check first, and answer
  // with the reason instead of a generic failure.
  if (await isAccountRestricted(userId)) {
    return { status: 403, message: restrictedAccountMessage() };
  }

  // Older app builds send no policy: the event keeps the one it has.
  const nextRefundPolicy = input.refundPolicy
    ? parseRefundPolicy(input.refundPolicy, input.refundCutoffHours ?? null)
    : undefined;
  if (nextRefundPolicy === null) {
    return { status: 400, message: tr("refundPolicyInvalid") };
  }

  // Older app builds send nothing: the event keeps its setting.
  const nextSalesClose = parseSalesClose(input.salesCloseBeforeEndMinutes);
  if (nextSalesClose === "invalid") {
    return { status: 400, message: tr("salesCloseInvalid") };
  }

  const locationCheck = validateLocationInput(coreT(), {
    address,
    latitude,
    longitude,
  });
  if (!locationCheck.valid) {
    return {
      status: 400,
      message: userFacingError("Update event", locationCheck),
    };
  }

  // A moved event stays in its market: the currency its tickets were sold
  // in cannot change, so a venue in another country is refused.
  const resolved = await resolveListingLocation({
    lat: latitude,
    lng: longitude,
    countryHint: input.addressDetails?.country_code ?? null,
  });
  if (!resolved.ok)
    return { status: 400, message: userFacingError("Update event", resolved) };
  const { location } = resolved;
  const toInstant = (value: DateInput | null | undefined): Date | null =>
    value == null
      ? null
      : value instanceof Date
        ? value
        : parseEventTimestamp(value, location.timeZone);

  const isSpecificEvent = !!specific_dates && specific_dates.length > 0;

  // Ownership-scoped fetch first — also gives us the current flyer (only
  // touch Cloudinary when a replacement was supplied) and the current
  // schedule/location/capacity, used below to detect an attempted change to
  // a locked field once the event has confirmed tickets.
  const { data: existingEvent, error: fetchError } = await supabase
    .from("event")
    .select(
      "flyer_public_id, flyer_version, starts_at, ends_at, address, capacity, event_code, country_code, refund_policy, refund_cutoff_hours, booking_url, event_occurrence(starts_at, ends_at), ticket_type(id, type, quantity)",
    )
    .eq("id", eventId)
    .eq("organizer_id", userId)
    .single();

  if (fetchError || !existingEvent) {
    return {
      status: 404,
      message: tr("eventNotFoundOrUnauthorized"),
    };
  }

  // Dates, location and capacity could affect people who already hold a
  // confirmed ticket — locked once the event has any confirmed ticket (paid
  // or free registration). The client disables these fields once locked, but
  // this is the authoritative check (Part 7 of the Unified Event Management
  // spec).
  const participation = await getEventHasConfirmedParticipationCore(
    supabase,
    userId,
    eventId,
  );
  if (participation.status !== 200) {
    return { status: participation.status, message: participation.message };
  }

  if (participation.data) {
    const existingAddress =
      (existingEvent.address as { full_address?: string } | null)
        ?.full_address ?? "";
    const lockedCapacityChanged =
      (capacity ?? null) !== (existingEvent.capacity ?? null);
    const addressChanged = address !== existingAddress;
    const datesChanged = haveEventDatesChanged(
      { starts_at: existingEvent.starts_at, ends_at: existingEvent.ends_at },
      existingEvent.event_occurrence ?? [],
      isSpecificEvent ? (specific_dates ?? null) : null,
      isSpecificEvent ? null : (starts_at ?? null),
      isSpecificEvent ? null : (ends_at ?? null),
    );

    if (lockedCapacityChanged || addressChanged || datesChanged) {
      return {
        status: 409,
        message: tr("thisEventAlreadyHasConfirmedTickets"),
      };
    }

    // People bought on the refund terms the page showed them: from now on
    // the policy may only become more generous (the database guard
    // guard_event_refund_policy says the same).
    if (
      nextRefundPolicy &&
      isStricterRefundPolicy(nextRefundPolicy, refundPolicyOf(existingEvent))
    ) {
      return { status: 409, message: tr("refundPolicyStricterAfterSales") };
    }
  }

  // A new capacity must still hold the quantities set on the ticket types
  // (@abonten/core/ticketCapacity); the types without one share the rest.
  // Only reachable before the first confirmed ticket (capacity is locked
  // above once one exists), so `ticket_type.quantity` is still the
  // configured stock. The database re-checks on the write below.
  const ticketTypes = existingEvent.ticket_type ?? [];
  const nextCapacity = capacity ?? null;
  const capacityChanged = nextCapacity !== (existingEvent.capacity ?? null);
  const freeTier = ticketTypes.find((t) => t.type === FREE_TICKET_TYPE);
  if (capacityChanged && !freeTier) {
    const capacityProblem = ticketCapacityProblem(
      coreT(),
      nextCapacity,
      ticketTypes,
    );
    if (capacityProblem) return { status: 400, message: capacityProblem };
  }

  // A free event's FREE tier carries the capacity as its stock (create and
  // ticket-type edits write it that way), so a capacity change keeps the
  // two in step. Written before the event row so the lock order matches
  // the checkout paths (ticket_type first, then the event).
  if (capacityChanged && freeTier) {
    const { error: freeTierError } = await supabase
      .from("ticket_type")
      .update({ quantity: nextCapacity })
      .eq("id", freeTier.id)
      .eq("event_id", eventId);
    if (freeTierError) {
      return {
        status: 500,
        message: userFacingError("Error updating event", freeTierError),
      };
    }
  }

  let nextFlyerPublicId = existingEvent.flyer_public_id;
  let nextFlyerVersion = existingEvent.flyer_version;
  let previousFlyerPublicId: string | null = null;

  if (flyerPublicId && flyerVersion) {
    previousFlyerPublicId = nextFlyerPublicId;
    nextFlyerPublicId = flyerPublicId;
    nextFlyerVersion = flyerVersion;
  }

  const formattedTitle = formatTitle(title);

  if (existingEvent.country_code !== location.countryCode) {
    return {
      status: 400,
      message: tr("anEventCanTMoveTo"),
    };
  }

  const eventStartDate = isSpecificEvent ? null : toInstant(starts_at);
  const eventEndDate = isSpecificEvent ? null : toInstant(ends_at);
  if (!isSpecificEvent && (!eventStartDate || !eventEndDate)) {
    return { status: 400, message: tr("enterAValidStartAndEnd") };
  }
  const addressPayload: StructuredAddress = {
    ...readStructuredAddress(input.addressDetails ?? null),
    full_address: address,
    country_code: location.countryCode,
  };

  const { error: updateError } = await supabase
    .from("event")
    .update({
      title: formattedTitle,
      description,
      address: addressPayload,
      location: `POINT(${longitude} ${latitude})`,
      // Booked with the organiser: Abonten counts nobody in (book-directly.md).
      capacity: existingEvent.booking_url ? null : capacity,
      website_url,
      event_category: category,
      // event.event_type is a plain text column, but create_event's RPC
      // stores it as `array_to_json(p_event_type)::text` (a JSON-array-
      // encoded string), not a raw scalar -- match that encoding here so
      // an edited event's event_type stays parseable the same way a
      // freshly-created one is (see getEventForEditCore's
      // `string[] | string | null` type, which already anticipates this).
      event_type: JSON.stringify(types),
      require_registration: checked,
      starts_at: eventStartDate?.toISOString() ?? null,
      ends_at: eventEndDate?.toISOString() ?? null,
      flyer_public_id: nextFlyerPublicId,
      flyer_version: nextFlyerVersion,
      ...(nextRefundPolicy
        ? {
            refund_policy: nextRefundPolicy.kind,
            refund_cutoff_hours: nextRefundPolicy.cutoffHours,
          }
        : {}),
      ...(nextSalesClose !== undefined
        ? { sales_close_before_end_minutes: nextSalesClose }
        : {}),
    })
    .eq("id", eventId)
    .eq("organizer_id", userId);

  if (updateError) {
    if (updateError.code === CHECK_VIOLATION) {
      // The capacity guard raises with an organizer-facing message.
      return {
        status: 400,
        message: userFacingError("Update event", updateError),
      };
    }
    logger.error(`updateEventCore: update failed (${updateError.message})`);
    return {
      status: 500,
      message: tr("weCouldnTSaveYourEvent"),
    };
  }

  // The zone is resolved here from the venue, so the service role writes it:
  // owners can't set a listing's zone directly (guard_listing_market_columns).
  const { error: zoneError } = await getSupabaseServiceClient()
    .from("event")
    .update({ timezone: location.timeZone })
    .eq("id", eventId)
    .eq("organizer_id", userId)
    .neq("timezone", location.timeZone);
  if (zoneError) {
    logger.error(
      `updateEventCore: time zone update failed (${zoneError.message})`,
    );
    return {
      status: 500,
      message: tr("weCouldnTSaveYourEvent"),
    };
  }

  // The schedule is rewritten only when it changed. Tickets, checkouts and
  // Pay small small plans point at their date (occurrence_id, ON DELETE SET
  // NULL), so deleting and re-adding unchanged dates on every save cut those
  // links (dates themselves are locked once a ticket is confirmed, above).
  const scheduleChanged = haveEventDatesChanged(
    { starts_at: existingEvent.starts_at, ends_at: existingEvent.ends_at },
    existingEvent.event_occurrence ?? [],
    isSpecificEvent ? (specific_dates ?? null) : null,
    isSpecificEvent ? null : (starts_at ?? null),
    isSpecificEvent ? null : (ends_at ?? null),
  );
  if (scheduleChanged) {
    const { error: deleteOccurrenceError } = await supabase
      .from("event_occurrence")
      .delete()
      .eq("event_id", eventId);

    if (deleteOccurrenceError) {
      return {
        status: 500,
        message: userFacingError(
          "Error updating event dates",
          deleteOccurrenceError,
        ),
      };
    }

    if (isSpecificEvent && specific_dates) {
      const occurrencePayload = specific_dates.map((entry) => ({
        event_id: eventId,
        starts_at: toIsoString(entry.start),
        ends_at: toIsoString(entry.end),
      }));

      const { error: insertOccurrenceError } = await supabase
        .from("event_occurrence")
        .insert(occurrencePayload);

      if (insertOccurrenceError) {
        return {
          status: 500,
          message: userFacingError(
            "Error inserting event occurrences",
            insertOccurrenceError,
          ),
        };
      }
    }
  }

  if (previousFlyerPublicId) {
    try {
      // Kept when another listing or draft still uses it.
      await destroyAssetIfUnused(previousFlyerPublicId, {});
    } catch (cloudError) {
      logger.error("Cloudinary deletion of old flyer failed:", cloudError);
      // Not failing the whole update if cleanup of the old flyer fails.
    }
  }

  return {
    status: 200,
    message: tr("eventUpdatedSuccessfully"),
    eventCode: existingEvent.event_code as string,
  };
}

/**
 * Compares the incoming schedule against the event's current schedule,
 * treating a switch between single-date and specific-dates as a change too.
 * Times are compared by value (`getTime()`), since the DB round-trips dates
 * as ISO strings.
 */
function haveEventDatesChanged(
  existingSingle: { starts_at: string | null; ends_at: string | null },
  existingOccurrences: { starts_at: string; ends_at: string }[],
  incomingSpecificDates: { start: DateInput; end: DateInput }[] | null,
  incomingStartsAt: DateInput | null,
  incomingEndsAt: DateInput | null,
): boolean {
  const wasSpecific = existingOccurrences.length > 0;
  const isSpecific = incomingSpecificDates !== null;

  if (wasSpecific !== isSpecific) return true;

  if (isSpecific) {
    const incoming = incomingSpecificDates ?? [];
    if (incoming.length !== existingOccurrences.length) return true;

    const toKey = (start: DateInput, end: DateInput) =>
      `${new Date(start).getTime()}_${new Date(end).getTime()}`;

    const existingKeys = new Set(
      existingOccurrences.map((occ) => toKey(occ.starts_at, occ.ends_at)),
    );
    const incomingKeys = new Set(
      incoming.map((entry) => toKey(entry.start, entry.end)),
    );

    if (existingKeys.size !== incomingKeys.size) return true;
    for (const key of incomingKeys) {
      if (!existingKeys.has(key)) return true;
    }
    return false;
  }

  const existingStart = existingSingle.starts_at
    ? new Date(existingSingle.starts_at).getTime()
    : null;
  const existingEnd = existingSingle.ends_at
    ? new Date(existingSingle.ends_at).getTime()
    : null;
  const nextStart = incomingStartsAt
    ? new Date(incomingStartsAt).getTime()
    : null;
  const nextEnd = incomingEndsAt ? new Date(incomingEndsAt).getTime() : null;

  return existingStart !== nextStart || existingEnd !== nextEnd;
}
