import { getSimilarEvents } from "@/actions/getSimilarEvents";
import { getUserRating } from "@/actions/getUserRating";
import GetDirectionBtn from "@/components/atoms/GetDirectionBtn";
import GetTheAppLink from "@/components/atoms/GetTheAppLink";
import OutlinedShareBtn from "@/components/atoms/OutlinedShareBtn";
import ReportButton from "@/components/atoms/ReportButton";
import {
  EventAttendanceHeroBadges,
  EventCapacityCard,
} from "@/components/molecules/EventAttendanceStats";
import EventDateSelector from "@/components/molecules/EventDateSelector";
import EventStatusBanner from "@/components/molecules/EventStatusBanner";
import LocationMapPreview from "@/components/molecules/LocationMapPreview";
import EventsSlider from "@/components/organisms/EventsSlider";
import { CardTitle, SectionTitle } from "@/components/ui/typography";
import { publicSupabase } from "@/config/supabase/publicClient";
import EventViewLogger from "@/events/atoms/EventViewLogger";
import GroupPricesNote from "@/events/atoms/GroupPricesNote";
import AddEventReviewButton from "@/events/molecules/AddEventReviewButton";
import EventPhotoGallery from "@/events/molecules/EventPhotoGallery";
import EventShowsPicker from "@/events/molecules/EventShowsPicker";
import NextEditionBanner from "@/events/molecules/NextEditionBanner";
import EventLastTimeSection from "@/events/organisms/EventLastTimeSection";
import EventPosterStage from "@/events/organisms/EventPosterStage";
import { languageAlternates } from "@/i18n/alternates";
import { MessageSubjectButton } from "@/messaging/components/MessageSubjectButton";
import { loadReviewPreview } from "@/reviews/loadReviews";
import ReviewsPreview from "@/reviews/organisms/ReviewsPreview";
import EventExtrasSection from "@/shop/buyer/organisms/EventExtrasSection";
import EventSpotlightRow from "@/spotlight/organisms/EventSpotlightRow";
import EventWaitlistCard from "@/tools/organisms/EventWaitlistCard";
import PageExtrasSection from "@/tools/organisms/PageExtrasSection";
import { rowOrFailure } from "@/utils/rowOrFailure";
import { bookingDestination } from "@abonten/core/bookDirectly";
import { eventCategoryLabel } from "@abonten/core/categoryLabels";
import {
  buildAvatarUrl,
  buildCloudinaryUrl,
} from "@abonten/core/cloudinaryUrl";
import {
  getFormattedEventDate,
  getRelativeTime,
} from "@abonten/core/dateFormatter";
import { readEventAddress } from "@abonten/core/eventAddress";
import { readEditionLinks } from "@abonten/core/eventEditions";
import { readEventPhotos } from "@abonten/core/eventPhotos";
import { resolveOccurrenceState } from "@abonten/core/eventPurchaseEligibility";
import { formatMoney } from "@abonten/core/formatMoney";
import { getEventSoldOutStatus } from "@abonten/core/getEventSoldOutStatus";
import { hostName } from "@abonten/core/hostDisplayName";
import { formatRating } from "@abonten/core/i18n/format";
import { isOpenAmountType } from "@abonten/core/openAmountTickets";
import { parseEventTypes } from "@abonten/core/parseEventTypes";
import { asWkbHex, parseWKBHex } from "@abonten/core/parseWKBHex";
import { isDeletedAccount } from "@abonten/core/personName";
import { refundCutoffDays, refundPolicyOf } from "@abonten/core/refundPolicy";
import { hasFreeRegistration } from "@abonten/core/ticketTiers";
import type { UserPostType } from "@abonten/types/postsType";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FiArrowUpRight } from "react-icons/fi";
import { IoLocationOutline } from "react-icons/io5";
import { MdOutlineDateRange } from "react-icons/md";

import JsonLd from "@/components/atoms/JsonLd";
import IdentityCheckedBadge from "@/identity/molecules/IdentityCheckedBadge";
import { cityAt, isIndexedAccount } from "@/utils/searchIndexing";
import VerifiedBadgePopover from "@/verification/molecules/VerifiedBadgePopover";
import { APP_STORE_LISTINGS } from "@abonten/core/brand/qrLinks";
import { breadcrumbJsonLd, jsonLdGraph } from "@abonten/core/seo/jsonLd";
import { eventJsonLd } from "@abonten/core/seo/listingJsonLd";
import { cityPath, eventPath } from "@abonten/core/seo/paths";
import { snippetText } from "@abonten/core/seo/snippet";
import { smartAppBanner } from "@abonten/core/social/appLinks";
import { getLocale, getTranslations } from "next-intl/server";
import { cache } from "react";
// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
// export const instant = false;

// Rendered for every visit, on purpose (decision D7, 2026-10-04). The page
// must show a cancellation, a moderation decision, an edit or a sell-out the
// moment it happens; a cached copy would keep showing the old state until
// something revalidated it, and those writes come from several places (the
// website, the app's API, the admin console, database jobs). It was
// rendered per request before too, while declaring `revalidate = 60`: that
// setting would have turned into a one-minute cache, with nothing
// revalidating it, the day the page stopped reading cookies. Measured on a
// production build on 2026-10-04: an edit and a hide both showed on the very
// next request. Revisit only together with revalidation on every write.
export const dynamic = "force-dynamic";

// The metadata and the page read the same row: one database read per
// request (React cache), not two. A lookup that failed is a 500, never a
// 404 (utils/rowOrFailure.ts).
const loadEvent = cache(async (eventCode: string) =>
  rowOrFailure(
    await publicSupabase
      .from("event")
      .select(
        `
        *,
    user_info!organizer_id(
      avatar_public_id,
      avatar_version,
      username,
      full_name,
      username_is_generated,
      organizer_verified,
      id_checked,
      account_kind,
      status_id
    ),
    ticket_type(
      id,
      type,
      price,
      currency,
      quantity,
      admits,
      available_from,
      available_until,
      amount_mode
    ),
    event_group_discount(
      min_tickets,
      percent_off
    ),
    event_occurrence(
      id,
      starts_at,
      ends_at
    ),
    event_photo(
      public_id,
      version,
      kind,
      position,
      width,
      height
    ),
    place:place_id(
      name,
      slug
    )
      `,
      )
      .eq("event_code", eventCode.toUpperCase())
      .single(),
    "event",
  ),
);

// The search result and the link preview when an event is shared (from web
// or the mobile share sheet): the title with its date ("… tickets" when
// tickets are sold), and the date and venue ahead of the description. The
// flyer is served straight from Cloudinary at OG dimensions — no
// ImageResponse route needed.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ eventCode: string }>;
}): Promise<Metadata> {
  const t = await getTranslations("events");

  const { eventCode } = await params;
  const event = await loadEvent(eventCode);

  // The segment layout has already answered with a 404 for a missing code.
  if (!event) return { title: t("eventNotFound") };

  const locale = await getLocale();
  const { date } = getFormattedEventDate(
    event.starts_at,
    event.ends_at,
    event.event_occurrence,
    event.timezone,
    locale,
  );
  const sellsTickets = (event.ticket_type ?? []).some(
    (tier: { price: number | null }) => Number(tier.price ?? 0) > 0,
  );
  const title = t(sellsTickets ? "metaTitleTickets" : "metaTitle", {
    title: event.title,
    date,
  });
  const venue =
    event.place?.name || readEventAddress(event.address).full_address;
  const about = snippetText(event.description);
  const description = venue
    ? snippetText(
        about
          ? t("metaDescription", { date, venue, about })
          : t("metaDescriptionNoAbout", { date, venue }),
      )
    : about || date;
  const image =
    event.flyer_public_id && event.flyer_version
      ? buildCloudinaryUrl(event.flyer_public_id, event.flyer_version, {
          width: 1200,
          height: 630,
        })
      : undefined;

  const path = eventPath(event.event_code);
  return {
    alternates: languageAlternates(path, locale),
    title,
    description,
    // iPhone Safari: Get / Open the app on this event (social/appLinks.ts).
    itunes: smartAppBanner(path, APP_STORE_LISTINGS.ios) ?? undefined,
    // Sample listings are not real events (utils/searchIndexing.ts).
    ...(isIndexedAccount(event.organizer_id)
      ? {}
      : { robots: { index: false, follow: true } }),
    openGraph: {
      title,
      description,
      type: "website",
      url: path,
      images: image ? [{ url: image, width: 1200, height: 630 }] : undefined,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      images: image ? [image] : undefined,
    },
  };
}

export default async function page({
  params,
}: {
  params: Promise<{ eventCode: string }>;
}) {
  const locale = await getLocale();

  const t = await getTranslations("events");
  const tc = await getTranslations("core");

  const supabase = publicSupabase;

  const { eventCode } = await params;

  const event = await loadEvent(eventCode);

  if (!event) notFound();

  const event_dates =
    event.event_occurrence.length > 0
      ? event.event_occurrence
      : // Single-date events have no event_occurrence rows — synthesize one
        // pseudo-occurrence from the event's own dates. Deliberately no
        // `id`: this array's occurrence "id" flows downstream as the
        // occurrenceId sent to registerForFreeEvent/validateCheckout, which
        // validate it against the event's real event_occurrence rows — a
        // fabricated id here would fail that check with "Invalid event
        // date". EventDateSelector falls back to the array index for its
        // list key instead of relying on this id.
        [{ starts_at: event.starts_at ?? "", ends_at: event.ends_at ?? "" }];

  const organizerGone = isDeletedAccount(event.user_info.username);
  const organizerName = hostName(tc, event.user_info) || t("organizer");

  const address = readEventAddress(event.address);
  const eventId = event.id;
  const photos = readEventPhotos(event.event_photo);
  // The previous edition and a newer one, read as the visitor
  // (docs/architecture/event-videos-and-last-time.md). A failed read hides
  // both: they add to the page, nothing on it depends on them.
  const { data: editionData } = await publicSupabase.rpc(
    "event_edition_links",
    { p_event_id: event.id },
  );
  const editions = readEditionLinks(editionData);
  const locationWkb = asWkbHex(event.location);
  // The event row carries its own coordinates. Before 2026-09-25 the page
  // geocoded the address text instead: a billed Google call per page, a
  // guess where the venue pin is exact, and an event with no address line
  // (structured address only) threw and took the whole page down.
  const { eventLat: lat, eventLng: lng } = parseWKBHex(locationWkb);

  // Everything below depends on `event` only, not on each other, so it is
  // asked for at once: one round trip after the event instead of two.
  const [
    { data: attendanceCountResult },
    averageRating,
    reviewPreview,
    similarEventsResponse,
    city,
    showsResult,
  ] = await Promise.all([
    // `attendance` has RLS restricting SELECT to the row's owner or the
    // event's organizer — this cookie-free publicSupabase client always has
    // auth.uid() = null, so a direct read here would always return zero
    // rows. get_event_attendance_count is a narrow SECURITY DEFINER RPC
    // that returns only the aggregate (sums number_of_tickets, only rows
    // still 'attending' — see 20260902120000_add_public_attendance_count_rpcs.sql).
    supabase.rpc("get_event_attendance_count", { p_event_id: event.id }),
    // Rates the organizer as a person (generic `review` table) — distinct
    // from eventRating below, which rates this specific event.
    getUserRating(event.organizer_id),
    // The reviews block: summary + the three most helpful (never the
    // whole history — "See all" opens /events/<code>/reviews).
    loadReviewPreview("event", event.id),
    // The same category near the event's own pin. An event with no
    // coordinates simply has no "similar events" section.
    lat === null || lng === null
      ? null
      : getSimilarEvents(event.event_category, lng, lat, {
          excludeEventId: event.id,
        }),
    // The market city the pin is in: the address's locality and the
    // breadcrumb's middle step for search engines.
    cityAt(lat, lng),
    // A run of shows: its other upcoming shows, for the show picker.
    event.series_id
      ? supabase.rpc("get_event_shows", { p_event_id: event.id })
      : null,
  ]);

  const attendanceCount = Number(attendanceCountResult ?? 0);

  const soldOut = getEventSoldOutStatus({
    capacity: event.capacity,
    attendeeCount: attendanceCount,
    ticketTypes: event.ticket_type,
  });

  const similarEvents: UserPostType[] =
    similarEventsResponse?.similarEvents ?? [];

  // The cheapest tier, from the tiers the event was read with (this was a
  // second query for the same rows).
  const minTicket: { price: number | null; currency: string | null } | null =
    [...(event.ticket_type ?? [])].sort(
      (a: { price: number | null }, b: { price: number | null }) =>
        Number(a.price ?? 0) - Number(b.price ?? 0),
    )[0] ?? null;

  const postedAt = getRelativeTime(event.created_at, undefined, locale);
  // A postponed event has no date to show: its old one would mislead.
  const eventDateAndTime = event.postponed_at
    ? { date: tc("postponedNewDateToCome"), time: "" }
    : getFormattedEventDate(
        event.starts_at,
        event.ends_at,
        event.event_occurrence,
        event.timezone,
        locale,
      );

  const tags = parseEventTypes(event.event_type);

  // Free registration = the FREE tier, the same test issue_free_ticket
  // applies (@abonten/core/ticketTiers).
  const isAbsolutelyFreeEvent = hasFreeRegistration(event.ticket_type);

  // The refund policy, said before anyone pays (@abonten/core/refundPolicy).
  const sellsPaidTickets = (event.ticket_type ?? []).some(
    (type: { price: number | null }) => Number(type.price ?? 0) > 0,
  );
  const refundPolicy = refundPolicyOf(event);
  const refundPolicyLine =
    refundPolicy.kind === "none"
      ? t("refundPolicyLine.none")
      : refundPolicy.kind === "until_cutoff"
        ? t("refundPolicyLine.untilCutoff", {
            days: refundCutoffDays(refundPolicy.cutoffHours),
          })
        : t("refundPolicyLine.untilStart");

  // A date already on that still sells (same-day sales): nobody can cancel
  // a ticket once its show has started (buyerCancelGate), so say so before
  // anyone pays. The page renders for every request, so `now` is fresh.
  const sellingWhileOn =
    refundPolicy.kind !== "none" &&
    resolveOccurrenceState(
      event.starts_at,
      event.ends_at,
      event.event_occurrence,
      { salesCloseBeforeEndMinutes: event.sales_close_before_end_minutes },
    ).onNow;

  // "From" only when there is more than one price to choose from: several
  // prices, or a type whose amount the buyer chooses (its price is the
  // lowest amount, never the only one).
  const prices = (event.ticket_type ?? []).map((t: { price: number | null }) =>
    Number(t.price ?? 0),
  );
  const hasPriceRange =
    new Set(prices).size > 1 ||
    (event.ticket_type ?? []).some((t: { amount_mode?: string | null }) =>
      isOpenAmountType(t),
    );
  const lowestPrice =
    minTicket === null
      ? ""
      : formatMoney(minTicket?.currency, minTicket?.price, {
          trimZeroFraction: true,
          locale,
        });
  // Booked directly with the organizer (docs/architecture/book-directly.md):
  // nothing sold here, their "from" price and a button to their page.
  const bookingPriceFrom =
    event.booking_url && event.booking_price_from !== null
      ? Number(event.booking_price_from)
      : null;
  const booking = event.booking_url
    ? {
        url: event.booking_url as string,
        label:
          bookingDestination(event.booking_url).kind === "whatsapp"
            ? t("bookDirectly.buttonWhatsApp")
            : t("bookDirectly.buttonSite", {
                host: bookingDestination(event.booking_url).host,
              }),
      }
    : null;
  const priceLabel = booking
    ? !bookingPriceFrom
      ? t("free")
      : t("fromPrice", {
          price: formatMoney(event.currency, bookingPriceFrom, {
            trimZeroFraction: true,
            locale,
          }),
        })
    : minTicket?.price === 0 || minTicket === null
      ? t("free")
      : hasPriceRange
        ? t("fromPrice", { price: lowestPrice })
        : lowestPrice;

  // Organizers type the address with or without the scheme.
  const websiteHref = event.website_url
    ? /^https?:\/\//i.test(event.website_url)
      ? event.website_url
      : `https://${event.website_url}`
    : null;

  const hasOrganizerRating = averageRating.totalRatings > 0;

  // What search engines read: the event (one entry per date still to come)
  // and Home › city › event. Sample listings carry none.
  const tn = await getTranslations("navigation");
  const structuredData = isIndexedAccount(event.organizer_id)
    ? jsonLdGraph([
        ...eventJsonLd(event, {
          city: city?.name,
          lat,
          lng,
          soldOut,
        }),
        breadcrumbJsonLd([
          { name: tn("home"), path: "/" },
          ...(city?.launched
            ? [{ name: city.name, path: cityPath(city.slug) }]
            : []),
          { name: event.title, path: eventPath(event.event_code) },
        ]),
      ])
    : null;

  return (
    <div className="bg-background">
      {structuredData ? <JsonLd data={structuredData} /> : null}
      <EventViewLogger eventId={event.id} />
      {/* The flyer, whole, on its own colours (EventPosterStage) */}
      <EventPosterStage
        title={event.title}
        category={
          event.event_category
            ? eventCategoryLabel(tc, event.event_category)
            : null
        }
        when={[eventDateAndTime.date, eventDateAndTime.time]
          .filter(Boolean)
          .join(" · ")}
        where={event.place?.name ?? address.full_address ?? ""}
        priceLabel={priceLabel}
        badges={
          <EventAttendanceHeroBadges
            eventId={event.id}
            capacity={event.capacity}
            ticketTypes={event.ticket_type}
            initialCount={attendanceCount}
          />
        }
        flyer={
          event.flyer_public_id && event.flyer_version
            ? {
                publicId: event.flyer_public_id,
                version: event.flyer_version,
              }
            : null
        }
        photos={photos}
      />

      {/* A cancelled, ended or started event says so above the fold, not
          only on the ticket button. */}
      <EventStatusBanner
        eventDates={event_dates}
        eventStatus={event.status}
        postponed={!!event.postponed_at}
        salesCloseBeforeEndMinutes={event.sales_close_before_end_minutes}
      />

      {/* The organizer listed this event again: point to the new one. */}
      {editions.next ? <NextEditionBanner next={editions.next} /> : null}

      {/* Main Content. One grid: on phones everything stacks with the ticket
          panel straight after the organizer, so buying never needs a long
          scroll; on wide screens the panel is a sticky right-hand column
          beside the details. grid-cols-1 (a column that may shrink) keeps a
          long row of dates from widening the page past a phone's screen. */}
      <div className="max-w-7xl mx-auto px-2 lg:px-8 py-6 md:py-10">
        <div className="grid grid-cols-1 items-start gap-4 md:gap-6 lg:grid-cols-3 lg:gap-8">
          {/* Organizer Card. An organizer whose account was deleted is a
              "Former Abonten member": no profile link, no Message. */}
          <section className="lg:col-span-2 bg-card text-card-foreground rounded-xl p-4 md:p-6 shadow-sm">
            <div className="flex items-center gap-3 md:gap-4">
              {organizerGone ? (
                <Image
                  src={buildAvatarUrl(null, null, { width: 56, height: 56 })}
                  alt={organizerName}
                  width={56}
                  height={56}
                  className="shrink-0 rounded-full border-2 border-border"
                />
              ) : (
                <Link
                  href={`/user/${event.user_info.username}/posts`}
                  className="shrink-0 hover:scale-105 transition-transform"
                >
                  <Image
                    src={buildAvatarUrl(
                      event.user_info.avatar_public_id,
                      event.user_info.avatar_version,
                      { width: 56, height: 56 },
                    )}
                    alt={organizerName}
                    width={56}
                    height={56}
                    className="rounded-full border-2 border-border"
                  />
                </Link>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">
                  {t("hostedBy")}
                </p>
                <div className="flex items-center gap-1.5 min-w-0">
                  {organizerGone ? (
                    <span className="text-lg font-semibold text-card-foreground truncate">
                      {organizerName}
                    </span>
                  ) : (
                    <Link
                      href={`/user/${event.user_info.username}/posts`}
                      className="text-lg font-semibold text-card-foreground truncate hover:underline"
                    >
                      {organizerName}
                    </Link>
                  )}
                  {event.user_info.organizer_verified &&
                  event.user_info.status_id === 1 ? (
                    <VerifiedBadgePopover
                      subjectType="organizer"
                      compact
                      team={event.user_info.account_kind === "team"}
                    />
                  ) : null}
                  {/* A person's live ID check, or a team's (one of its
                      Owners): public.account_id_checked. */}
                  {event.user_info.id_checked ? (
                    <IdentityCheckedBadge
                      compact
                      team={event.user_info.account_kind === "team"}
                    />
                  ) : null}
                </div>
                {/* No stars at all until someone has rated them: five grey
                    stars and "(0.0)" read as a bad rating. */}
                {hasOrganizerRating && (
                  <div className="flex items-center gap-2 mt-0.5">
                    <div className="flex items-center gap-0.5" aria-hidden>
                      {[...Array(5)].map((_, i) => (
                        <span
                          key={`star-${i.toLocaleString()}`}
                          className={`text-sm ${
                            i < Math.floor(averageRating.averageRating)
                              ? "text-warning"
                              : "text-muted-foreground/40"
                          }`}
                        >
                          ★
                        </span>
                      ))}
                    </div>
                    <span className="text-sm text-muted-foreground">
                      {formatRating(averageRating.averageRating, locale)} (
                      {averageRating.totalRatings})
                    </span>
                  </div>
                )}
              </div>
              <span className="hidden sm:block text-sm text-muted-foreground shrink-0">
                {t("posted", { postedAt: postedAt })}
              </span>
            </div>
            {organizerGone ? null : (
              <MessageSubjectButton
                input={{ type: "event", eventId: event.id }}
                ownerId={event.organizer_id}
                label={t("messageOrganizer")}
                className="mt-4 w-full sm:w-auto"
              />
            )}
          </section>

          {/* Ticket panel */}
          <aside
            id="tickets"
            aria-label={t("tickets")}
            className="lg:col-start-3 lg:row-start-1 lg:row-span-4 lg:sticky lg:top-28"
          >
            <div className="bg-card text-card-foreground rounded-xl border border-border p-4 md:p-6 shadow-sm space-y-5">
              <div>
                <p className="text-sm text-muted-foreground">{t("tickets")}</p>
                <p className="text-2xl font-bold">{priceLabel}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {eventDateAndTime.date}
                  <br />
                  {eventDateAndTime.time}
                </p>
              </div>

              <EventShowsPicker
                shows={showsResult?.data ?? null}
                currentId={event.id}
              />

              <EventDateSelector
                eventDates={event_dates}
                eventId={event.id}
                timeZone={event.timezone}
                time={eventDateAndTime.time}
                eventTitle={event.title}
                requireRegistration={event.require_registration}
                soldOut={soldOut}
                isAbsolutelyFreeEvent={isAbsolutelyFreeEvent}
                eventStatus={event.status}
                postponed={!!event.postponed_at}
                salesCloseBeforeEndMinutes={
                  event.sales_close_before_end_minutes
                }
                booking={booking}
              />

              {booking ? (
                <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
                  {t("bookDirectly.note")}
                </p>
              ) : null}

              {isAbsolutelyFreeEvent &&
                !event.require_registration &&
                !booking && (
                  <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
                    {t("freeEntryNoTicketOrRegistration")}
                  </p>
                )}

              {sellsPaidTickets && (
                <p className="text-sm text-muted-foreground">
                  {refundPolicyLine}
                  {sellingWhileOn
                    ? ` ${t("refundPolicyLine.startedDate")}`
                    : null}
                </p>
              )}

              <EventCapacityCard
                eventId={event.id}
                capacity={event.capacity}
                ticketTypes={event.ticket_type}
                initialCount={attendanceCount}
              />

              {/* Sold out: wait for tickets to come back (hidden while
                  the waiting list is off for the visitor) */}
              <EventWaitlistCard eventId={event.id} soldOut={soldOut} />

              <GroupPricesNote tiers={event.event_group_discount} />

              <div className="flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
                <OutlinedShareBtn
                  title={event.title}
                  address={address.full_address}
                  eventCode={event.event_code}
                  eventId={event.id}
                />
                {websiteHref && (
                  <a
                    href={websiteHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center justify-center gap-2 border border-border bg-background py-2.5 rounded-lg text-sm font-medium hover:bg-accent transition-colors"
                  >
                    {t("website")} <FiArrowUpRight className="text-base" />
                  </a>
                )}
                {/* Android phones only (an iPhone has Safari's banner). */}
                <GetTheAppLink path={eventPath(event.event_code)} />
              </div>

              <div className="flex justify-center">
                <ReportButton
                  targetType="event"
                  targetId={event.id}
                  targetLabel={event.title}
                  ownerId={event.organizer_id}
                />
              </div>
            </div>
          </aside>

          {/* Description */}
          <section className="lg:col-span-2 bg-card text-card-foreground rounded-xl p-4 md:p-6 shadow-sm">
            <SectionTitle className="mb-3 md:mb-4 text-card-foreground">
              {t("aboutThisEvent")}
            </SectionTitle>
            <p className="text-muted-foreground leading-relaxed text-sm md:text-base whitespace-pre-line">
              {event.description}
            </p>
          </section>

          {/* Photos besides the flyer (docs/architecture/event-photos.md) */}
          {photos.length > 0 ? (
            <section className="lg:col-span-2 bg-card text-card-foreground rounded-xl p-4 md:p-6 shadow-sm">
              <SectionTitle className="mb-3 md:mb-4 text-card-foreground">
                {t("eventPhotos.title")}
              </SectionTitle>
              <EventPhotoGallery title={event.title} photos={photos} />
            </section>
          ) : null}

          {/* The event's own videos (Spotlights linked to it) */}
          <EventSpotlightRow
            eventId={event.id}
            title={t("eventVideos.title")}
            className="lg:col-span-2 bg-card text-card-foreground rounded-xl p-4 md:p-6 shadow-sm"
          />

          {/* Extras: the organizer's products for this event (hidden while
              the Shop is off for the visitor or there are none) */}
          <EventExtrasSection
            eventId={event.id}
            className="lg:col-span-2 bg-card text-card-foreground rounded-xl p-4 md:p-6 shadow-sm"
          />

          {/* The organizer's common questions about this event (hidden
              while the tool is off for the visitor or there are none) */}
          <PageExtrasSection
            ownerKind="event"
            ownerId={event.id}
            className="lg:col-span-2"
          />

          {/* Last time: the previous edition the organizer named */}
          {editions.previous ? (
            <section className="lg:col-span-2 bg-card text-card-foreground rounded-xl p-4 md:p-6 shadow-sm">
              <SectionTitle className="mb-3 md:mb-4 text-card-foreground">
                {t("lastTime.title")}
              </SectionTitle>
              <EventLastTimeSection previous={editions.previous} />
            </section>
          ) : null}

          {/* When and where */}
          <section className="lg:col-span-2 bg-card text-card-foreground rounded-xl p-4 md:p-6 shadow-sm space-y-5">
            <SectionTitle className="text-card-foreground">
              {t("whenAndWhere")}
            </SectionTitle>

            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                <MdOutlineDateRange className="text-xl text-foreground" />
              </span>
              <div>
                <CardTitle>{eventDateAndTime.date}</CardTitle>
                <p className="text-sm text-muted-foreground">
                  {eventDateAndTime.time}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                <IoLocationOutline className="text-xl text-foreground" />
              </span>
              <div className="min-w-0">
                <CardTitle>{event.place?.name ?? t("location")}</CardTitle>
                <p className="text-sm text-muted-foreground">
                  {address.full_address}
                </p>
                {event.place && (
                  <Link
                    href={`/places/${event.place.slug}`}
                    className="mt-1 inline-block text-sm font-medium text-primary hover:underline"
                  >
                    {t("seeTheVenue")}
                  </Link>
                )}
              </div>
            </div>

            <LocationMapPreview
              location={locationWkb}
              label={address.full_address}
            />
            <GetDirectionBtn location={locationWkb} />
          </section>

          {/* Category and tags */}
          <section className="lg:col-span-2 bg-card text-card-foreground rounded-xl p-4 md:p-6 shadow-sm">
            <SectionTitle className="mb-3 text-card-foreground">
              {t("goodToKnow")}
            </SectionTitle>
            <div className="flex flex-wrap gap-2">
              {event.event_category && (
                <span className="px-3 py-1 rounded-full bg-primary/10 text-sm font-medium text-foreground">
                  {eventCategoryLabel(tc, event.event_category)}
                </span>
              )}
              {tags.map((tag: string) => (
                <span
                  key={tag}
                  className="px-3 py-1 bg-muted text-muted-foreground rounded-full text-sm"
                >
                  #{tag}
                </span>
              ))}
            </div>
          </section>
        </div>

        <div className="mt-6 md:mt-8">
          <ReviewsPreview
            subject={{
              kind: "event",
              id: event.id,
              slug: event.event_code,
              title: event.title,
              ownerId: event.organizer_id,
            }}
            initialSummary={reviewPreview.summary}
            initialReviews={reviewPreview.reviews}
            addReviewButton={
              <AddEventReviewButton
                eventId={event.id}
                organizerId={event.organizer_id}
                eventStatus={event.status}
                startsAt={event.starts_at}
                endsAt={event.ends_at}
                occurrences={event.event_occurrence}
              />
            }
          />
        </div>

        <div className="mt-6 md:mt-8">
          <EventsSlider
            heading={t("similarEvents")}
            events={similarEvents ?? []}
            eventCategory={event.event_category}
          />
        </div>
      </div>
    </div>
  );
}
