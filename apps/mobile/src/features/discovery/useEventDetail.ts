import { NotFoundError } from "@/lib/queryErrors";
import { supabase } from "@/lib/supabase";
import { isUuid } from "@/lib/uuid";
import { parseRatingAggregate, roundRating } from "@abonten/core/ratings";
import { translatorFor } from "@abonten/ui-native/i18n";
import { type QueryClient, useQuery } from "@tanstack/react-query";

// Same select shape the web event detail page (`events/[eventCode]/page.tsx`)
// runs against `publicSupabase`, minus the reviews/similar-events extras the
// mobile screen doesn't show yet. `event` RLS allows a direct read of
// published/canceled events, so no RPC or endpoint is needed.
const EVENT_DETAIL_SELECT = `
  *,
  user_info!organizer_id ( avatar_public_id, avatar_version, username, full_name, username_is_generated, organizer_verified, id_checked, account_kind, status_id ),
  ticket_type ( id, type, price, currency, quantity, admits, pass_shows, available_from, available_until, description, amount_mode, min_amount, max_amount, amount_step ),
  event_group_discount ( min_tickets, percent_off ),
  event_occurrence ( id, starts_at, ends_at ),
  event_photo ( public_id, version, kind, position, width, height ),
  place:place_id ( id, name, slug )
`;

export type EventDetail = {
  id: string;
  title: string;
  /** The event's IANA zone; its times read on the venue's clock. */
  timezone: string | null;
  country_code: string | null;
  currency: string | null;
  description: string;
  event_category: string;
  event_type: string;
  address: { full_address?: string } | null;
  /** The venue's point, PostGIS geography as WKB hex (`*` selects it). */
  location: string | null;
  website_url: string | null;
  /** Booked directly with the organizer (docs/architecture/book-directly.md). */
  booking_url?: string | null;
  booking_price_from?: number | string | null;
  capacity: number | null;
  /**
   * Photos besides the flyer (docs/architecture/event-photos.md); visible
   * ones only (the table's read rule). Absent from a cache written before.
   */
  event_photo?:
    | {
        public_id: string;
        version: string;
        kind: string;
        position: number | null;
        width: number | null;
        height: number | null;
      }[]
    | null;
  flyer_public_id: string;
  flyer_version: string;
  starts_at: string | null;
  ends_at: string | null;
  /** Postponed with no new date yet (docs/architecture/event-reschedule.md). */
  postponed_at?: string | null;
  status: string;
  event_code: string;
  created_at: string;
  organizer_id: string;
  user_info: {
    avatar_public_id: string;
    avatar_version: string;
    username: string;
    full_name: string | null;
    /** Still the made-up username: show full_name instead (hostDisplayName). */
    username_is_generated: boolean | null;
    organizer_verified: boolean | null;
    /** A person's live ID check, or a team's (one of its Owners). */
    id_checked: boolean | null;
    account_kind: string | null;
    status_id: number | null;
  } | null;
  ticket_type: {
    id: string;
    type: string;
    price: number;
    currency: string;
    /** Places (people) left; a group type sells floor(quantity / admits). */
    quantity: number | null;
    /** People one purchase admits (a Couple: 2); absent in an older cache. */
    admits?: number | null;
    /** A pass: the shows of the run it covers; absent in an older cache. */
    pass_shows?: number | null;
    available_from: string | null;
    available_until: string | null;
    /** What the ticket includes; absent in an older cache. */
    description?: string | null;
    /**
     * "open": the buyer chooses the amount from min_amount to max_amount in
     * steps of amount_step (open-amount tickets); price is the minimum.
     */
    amount_mode?: string | null;
    min_amount?: number | null;
    max_amount?: number | null;
    amount_step?: number | null;
  }[];
  /** Automatic group prices ("10+ tickets: 10% off"); absent in an older cache. */
  event_group_discount?: { min_tickets: number; percent_off: number }[] | null;
  /** The run of shows this event belongs to (event_series), or null. */
  series_id?: string | null;
  event_occurrence: { id: string; starts_at: string; ends_at: string }[];
  place: { id: string; name: string; slug: string } | null;
  /** @abonten/core/refundPolicy (absent from an older server or cache). */
  refund_policy?: string | null;
  refund_cutoff_hours?: number | null;
  /**
   * When online sales close (@abonten/core/eventPurchaseEligibility): null
   * = at the start; absent from an older server or cache.
   */
  sales_close_before_end_minutes?: number | null;
};

export type OrganizerRating = { average: number; count: number };

async function fetchEventDetail(id: string): Promise<{
  event: EventDetail;
  attendanceCount: number;
  organizerRating: OrganizerRating;
}> {
  if (!isUuid(id)) throw new NotFoundError(translatorFor("discovery")("event"));

  // The event row and its attendance count only need the id, so they go out
  // together; the organizer's rating needs the row's organizer_id.
  const [eventRes, countRes] = await Promise.all([
    supabase
      .from("event")
      .select(EVENT_DETAIL_SELECT)
      .eq("id", id)
      .maybeSingle(),
    // `attendance` RLS only exposes a viewer's own rows, so a direct count
    // would under-report. get_event_attendance_count is the narrow public
    // SECURITY DEFINER aggregate the web page uses for the same reason.
    supabase.rpc("get_event_attendance_count", { p_event_id: id }),
  ]);

  if (eventRes.error) throw eventRes.error;
  if (!eventRes.data)
    throw new NotFoundError(translatorFor("discovery")("event"));

  const event = eventRes.data as unknown as EventDetail;

  // Same as the web page's getUserRating(organizer_id): the organizer rated
  // as a person via the generic `review` table. Aggregated in Postgres
  // (get_user_rating, SECURITY INVOKER + anon-granted) rather than pulling
  // every review row for that organizer onto the device.
  const { data: ratingRow } = await supabase
    .rpc("get_user_rating", { p_reviewed_id: event.organizer_id })
    .maybeSingle();
  const parsed = parseRatingAggregate(ratingRow);
  const organizerRating: OrganizerRating = {
    count: parsed.count,
    average: roundRating(parsed.average),
  };

  return {
    event,
    attendanceCount: Number(countRes.data ?? 0),
    organizerRating,
  };
}

/** A detail fetched ahead of a tap is still fresh when the tap comes. */
const DETAIL_PREFETCH_STALE_MS = 5 * 60_000;

export function eventDetailQueryKey(id: string | undefined) {
  return ["mobile", "event", id] as const;
}

export function useEventDetail(id: string | undefined) {
  return useQuery({
    queryKey: eventDetailQueryKey(id),
    enabled: !!id,
    queryFn: () => fetchEventDetail(id ?? ""),
  });
}

/**
 * Load an event's detail before it is opened (a card being pressed, or the
 * first cards of a list the person is looking at), so the screen renders
 * from cache — and the event is saved for offline — instead of starting
 * from a skeleton. A cached or in-flight detail is not fetched again.
 */
export function prefetchEventDetail(qc: QueryClient, id: string): void {
  if (!isUuid(id)) return;
  void qc.prefetchQuery({
    queryKey: eventDetailQueryKey(id),
    queryFn: () => fetchEventDetail(id),
    staleTime: DETAIL_PREFETCH_STALE_MS,
  });
}
