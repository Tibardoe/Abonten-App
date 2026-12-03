import type { Occurrence } from "./occurrenceType";
import type { CheckoutSessionStatus, Ticket } from "./ticketType";

// export type PostsType = {
//   id?: string;
//   slug?: string;
//   title?: string;
//   description?: string;
//   event_category?: string;
//   event_type: string;
//   price?: number | string;
//   currency?: string;
//   location?: string;
//   latitude?: number;
//   longitude?: number;
//   address?: string;
//   capacity?: number;
//   created_at?: Date;
//   organizer_id?: string;
//   event_type_id?: number;
//   website_url?: string;
//   flyer_public_id?: string;
//   flyer_version?: string;
//   selectedFlyer: File;
//   start_at?: Date | string;
//   end_at?: Date | string;
//   timezone?: string;
//   status?: string;
//   flyerUrl?: string;
// };

export type PostsType = {
  address: string;
  latitude: number;
  longitude: number;
  category: string;
  types: string[];
  /** Wall-clock "yyyy-mm-ddTHH:MM" in the venue's zone (see @abonten/core/time). */
  starts_at?: string | undefined;
  ends_at?: string | undefined;
  specific_dates?: {
    start: string;
    end: string;
  }[];
  title: string;
  checked: boolean;
  description: string;
  website_url?: string | undefined;
  price?: number | undefined;
  capacity?: number | undefined;
  // Optional when publishing a continued draft whose flyer wasn't replaced
  // — postEvent falls back to existingFlyer below instead of re-uploading.
  selectedFile: File | null;
  // Set when the flyer was already uploaded as part of an event draft and
  // hasn't been replaced — lets postEvent skip a redundant Cloudinary
  // upload and pass the existing asset straight to create_event.
  existingFlyer?: { public_id: string; version: string };
  // The draft this event is being published from, if any. Deleted only
  // after create_event succeeds — a failed publish leaves the draft intact.
  draftId?: string;
  currency: string | null | undefined;
  freeEvents: string | null;
  /** Booked directly with the organizer (docs/architecture/book-directly.md). */
  bookDirectly?: { url: string; priceFrom: number } | null;
  singleTicket: number | null;
  singleTicketQuantity: number | null;
  multipleTickets: Ticket[];
  /** Automatic group prices ("10 or more tickets: 10% off"). */
  groupDiscounts?: { minTickets: number; percentOff: number }[] | null;
  promoCodes: {
    promoCode: string;
    discount: number;
    maximumUse: number;
    expiryDate: Date;
  }[];
  // Generated once per upload-modal session and reused across retries of
  // the same submission, so create_event can recognize a network retry or
  // a double submit and return the already-created event instead of
  // inserting a duplicate.
  clientRequestId: string;
  // The Abonten Place this event happens at, if the organizer picked one as
  // the venue instead of (or alongside) typing a free-text address — see
  // useEventUploadForm.ts's selectedPlaceId. Optional/nullable: most events
  // still have no associated Place.
  placeId?: string | null;
  // The refund-policy choice ("until_start", "until_cutoff:48", "none";
  // @abonten/core/refundPolicy). Omitted = the default.
  refundPolicy?: string | null;
  // When online sales close for each session: null = at its start, 0/30/
  // 60/120 = minutes before it ends (@abonten/core/eventPurchaseEligibility).
  salesCloseBeforeEndMinutes?: number | null;
};

export type EventDates = {
  /** Wall-clock "yyyy-mm-ddTHH:MM" in the venue's zone. */
  starts_at?: string;
  ends_at?: string;
  specific_dates?: {
    start: string;
    end: string;
  }[];
};

export type UserPostType = {
  /** Booked directly with the organizer (docs/architecture/book-directly.md). */
  booking_url?: string | null;
  booking_price_from?: number | string | null;
  id: string;
  // `quantity` is remaining stock (create_ticket_checkout decrements it,
  // expire_stale_ticket_checkouts restocks it) and is null for an unlimited
  // tier. Optional because the discovery RPCs return an aggregated
  // min_price/currency rather than the tier rows; mobile backfills it via
  // withEventTicketAvailability so cards can show real "spots left"/"Sold out"
  // instead of the capacity figure alone.
  ticket_type?: {
    price: number;
    currency: string;
    quantity?: number | null;
  }[];
  // Postgres returns this as an ISO timestamp string over PostgREST — it
  // was never actually a real Date object at runtime (every consumer
  // already treats it as string-like: String(), .localeCompare, or a
  // date-formatting helper that accepts string | Date).
  created_at: string;
  organizer_id?: string;
  event_category?: string;
  flyer_public_id?: string;
  flyer_version?: string;
  address: { full_address: string };
  // ISO timestamps from PostgREST (a multi-date event has null here and
  // carries its dates in event_occurrence). Date is accepted for callers
  // that build listings from form state.
  starts_at?: string | Date | null;
  ends_at?: string | Date | null;
  /** Postponed with no new date yet (docs/architecture/event-reschedule.md). */
  postponed_at?: string | null;
  event_code: string;
  occurrences?: Occurrence[];
  event_occurrence?: Occurrence[];
  /** The event's IANA zone: its times are shown on the venue's clock. */
  timezone?: string | null;
  /** The event's market (ISO country). */
  country_code?: string | null;
  title: string;
  // Null when the organizer set no limit.
  capacity?: number | null;
  min_price?: number | undefined;
  currency: string;
  flyerUrl?: string;
  minTicket?: { price: number; currency: string };
  attendanceCount?: number | null;
  attendance_count?: number | null;
  // Organizer's rating across their visible reviews (`review.reviewed_id`,
  // the same predicate get_user_rating uses). Only get_nearby_events
  // returns these; the "Top-rated organizers" slider ranks by them.
  organizer_avg_rating?: number | null;
  organizer_rating_count?: number | null;
  ticket_price?: number | undefined;
  ticket_currency?: string;
  status?: string;
  featured?: boolean;
  distance_km?: number | null;
  // Raw PostGIS geography value as returned by PostgREST — not parsed here,
  // same as PlaceType.location. Only populated by get_nearby_events and
  // get_filtered_events; every other UserPostType producer omits it.
  location?: string;
};

// Row shape for event_promotion_tier -- Unified Event Management, Event
// Promotion milestone. Field names must match
// supabase/migrations/20260829090000_add_event_promotions.sql exactly.
// Mirrors PlacePromotionTier.
export type EventPromotionTier = {
  id: number;
  duration_label: string;
  duration: string;
  price: number;
  currency: string;
  is_active: boolean;
};

// Discriminated-union sibling of placeType.ts's PlacePromotionSummaryProps,
// consumed by the same OrderSummary component -- an Event Promotion purchase
// is a single, standalone purchase with no basket concept, same shape as a
// place promotion purchase.
export type EventPromotionSummaryProps = {
  type: "event-promotion";
  eventTitle: string;
  tierLabel: string;
  amount: number;
  totalAmount: number;
  /** The promotion price list's currency (the event's market). */
  currency: string;
  status: CheckoutSessionStatus;
  expiresAt: string | null;
};
