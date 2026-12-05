import { useSession } from "@/auth/SessionProvider";
import { DetailHeaderActions } from "@/components/DetailHeaderActions";
import { EventCard } from "@/components/EventCard";
import { EventReminderButton } from "@/components/EventReminderButton";
import { type GalleryPhoto, PhotoGallery } from "@/components/PhotoGallery";
import { ReportSheet } from "@/components/ReportSheet";
import { AppHeader } from "@/components/app/AppHeader";
import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { FreeRsvpCard } from "@/components/checkout/FreeRsvpCard";
import { PendingCheckoutBanner } from "@/components/checkout/PendingCheckoutBanner";
import { EventSpotlightStrip } from "@/components/content/EventSpotlightStrip";
import {
  IdentityCheckedPill,
  showsIdentityBadge,
} from "@/components/identity/IdentityCheckedPill";
import { StaticMapPreview } from "@/components/map/StaticMapPreview";
import { ReviewsPreviewSection } from "@/components/reviews/ReviewsPreviewSection";
import { EventDetailSkeleton } from "@/components/skeletons";
import {
  VerifiedPill,
  showsOrganizerBadge,
} from "@/components/verification/VerifiedPill";
import { useFreeRsvpFlow } from "@/features/checkout/useFreeRsvpFlow";
import { useDirections } from "@/features/directions/DirectionsSheet";
import { useLogEventView } from "@/features/discovery/eventEngagement";
import { useAttendingEventIds } from "@/features/discovery/useAttendingEventIds";
import { useEventDetail } from "@/features/discovery/useEventDetail";
import { useGeocode } from "@/features/discovery/useGeocode";
import { useSimilarEvents } from "@/features/discovery/useSimilarEvents";
import {
  LastTimeSection,
  NextEditionBanner,
  useEventEditions,
} from "@/features/events/EventEditions";
import { EventShowsPicker } from "@/features/events/EventShowsPicker";
import { GroupPricesNote } from "@/features/events/GroupPricesNote";
import { useMarket } from "@/features/markets/MarketProvider";
import { useOpenConversation } from "@/features/messaging/useOpenConversation";
import type { ReviewSubject } from "@/features/reviews/useReviewSubject";
import { PromoterEarnNote } from "@/features/rewards/PromoterEarnNote";
import {
  logEventShare,
  useReferralCode,
} from "@/features/rewards/useReferralCode";
import { coordsFromLocation } from "@/lib/directions";
import { isNotFoundError } from "@/lib/queryErrors";
import { eventShareUrl } from "@/lib/share";
import { useNowTick } from "@/lib/useNowTick";
import { useQueryView } from "@/lib/useQueryView";
import { eventCategoryLabel } from "@abonten/core/categoryLabels";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import {
  formatDateWithSuffix,
  formatFullDateTimeRange,
  getFormattedEventDate,
  getRelativeTime,
} from "@abonten/core/dateFormatter";
import { resolveEventCta } from "@abonten/core/eventCta";
import { readEventPhotos } from "@abonten/core/eventPhotos";
import {
  resolveOccurrenceState,
  salesCloseClock,
} from "@abonten/core/eventPurchaseEligibility";
import { formatMoney } from "@abonten/core/formatMoney";
import { getEventSoldOutStatus } from "@abonten/core/getEventSoldOutStatus";
import { hostName } from "@abonten/core/hostDisplayName";
import { formatRating } from "@abonten/core/i18n/format";
import { parseEventTypes } from "@abonten/core/parseEventTypes";
import { isDeletedAccount } from "@abonten/core/personName";
import { refundCutoffDays, refundPolicyOf } from "@abonten/core/refundPolicy";
import { nextReminderStart } from "@abonten/core/reminderStart";
import { hasFreeRegistration } from "@abonten/core/ticketTiers";
import {
  AppText,
  Avatar,
  BottomBar,
  Button,
  Icon,
  type IoniconName,
  Refresher,
  ScreenError,
  SectionTitle,
  Stars,
  useToast,
} from "@abonten/ui-native";
import {
  getCurrentLocale,
  translatorFor,
  useLocale,
  useTranslations,
} from "@abonten/ui-native/i18n";
import { useCarouselCardWidth } from "@abonten/ui-native/theme";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  FlatList,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";

function priceRange(tickets: { price: number; currency: string }[]): string {
  if (tickets.length === 0) return translatorFor("events")("free");
  const prices = tickets.map((t) => t.price);
  const min = Math.min(...prices);
  if (min === 0) return translatorFor("events")("freeEntry");
  const currency = tickets[0]?.currency ?? "";
  return translatorFor("events")("from", {
    formatMoney: formatMoney(currency, min, {
      trimZeroFraction: true,
      locale: getCurrentLocale(),
    }),
  });
}

/** Booked with the organizer: their "from" price (book-directly.md). */
function bookingPriceLabel(priceFrom: number, currency: string): string {
  if (priceFrom === 0) return translatorFor("events")("free");
  return translatorFor("events")("from", {
    formatMoney: formatMoney(currency, priceFrom, {
      trimZeroFraction: true,
      locale: getCurrentLocale(),
    }),
  });
}

function InfoRow({
  icon,
  label,
  sub,
}: {
  icon: IoniconName;
  label: string;
  sub?: string;
}) {
  return (
    <View className="flex-row gap-3">
      <Icon name={icon} size={18} tone="muted" style={{ marginTop: 2 }} />
      <View className="flex-1">
        <AppText variant="body">{label}</AppText>
        {sub ? <AppText variant="meta">{sub}</AppText> : null}
      </View>
    </View>
  );
}

export default function EventDetailScreen() {
  const { locale } = useLocale();

  const t = useTranslations("events");
  const tc = useTranslations("core");

  const toast = useToast();
  // `src`: the tag of an Abonten link that opened this screen (a post on
  // Abonten's own socials); it goes with the view.
  const { id, src } = useLocalSearchParams<{ id: string; src?: string }>();
  const router = useRouter();
  const similarCardWidth = useCarouselCardWidth();
  const detail = useEventDetail(id);
  const { data, isError, error, isRefetching, refetch } = detail;
  const detailView = useQueryView(detail);
  const editions = useEventEditions(data?.event.id);
  useLogEventView(data?.event.id, src);
  const { session } = useSession();
  const { estimate } = useMarket();
  const messageOrganizer = useOpenConversation();
  // Advances every 30s and on foreground so the "ongoing / ended / next
  // date" state below recomputes while the screen sits open across an
  // occurrence boundary (issue §4).
  const nowMs = useNowTick();
  const [reportTarget, setReportTarget] = useState<{
    targetType: "event";
    targetId: string;
    label: string;
  } | null>(null);

  const address = data?.event.address?.full_address;
  // The venue's stored pin. The address is geocoded on the phone only for an
  // event saved without one: it finds the area ("East Legon"), not the
  // venue, and Apple's geocoder knows little of Ghana.
  const location = data?.event.location;
  const storedCoords = useMemo(() => coordsFromLocation(location), [location]);
  const { data: geocoded } = useGeocode(storedCoords ? null : address);
  const coords = storedCoords ?? geocoded ?? null;
  const directions = useDirections({
    label: data?.event.title ?? "",
    address,
    coords,
  });
  const similar = useSimilarEvents(
    data?.event.id,
    data?.event.event_category,
    coords,
  );

  const eventCode = data?.event.event_code;
  const eventTitle = data?.event.title;
  const referralCode = useReferralCode();
  // Before the loading/offline returns below: hooks can't follow them.
  const rsvpFlow = useFreeRsvpFlow(data?.event);
  const attendingIds = useAttendingEventIds();

  const header = (
    <AppHeader
      variant="detail"
      title={eventTitle ?? t("event")}
      backFallback="/(app)"
      rightAccessory={
        <DetailHeaderActions
          kind="event"
          id={id}
          shareTitle={eventTitle ?? t("event")}
          shareUrl={eventCode ? eventShareUrl(eventCode, referralCode) : null}
          onShared={() => {
            if (session && data?.event.id) {
              logEventShare(session.user.id, data.event.id, referralCode);
            }
          }}
          onReport={
            session &&
            data?.event.organizer_id &&
            data.event.organizer_id !== session.user.id
              ? () =>
                  setReportTarget({
                    targetType: "event",
                    targetId: data.event.id,
                    label: data.event.title,
                  })
              : undefined
          }
        />
      }
    />
  );

  // Cached data (restored from the last session too) keeps rendering when a
  // refresh fails or the device is offline; only "no longer exists" or
  // "not on this phone" replaces it (useQueryView).
  if (isError && isNotFoundError(error)) {
    return (
      <View className="flex-1 bg-background">
        {header}
        <ScreenError message={t("thisEventIsNoLongerAvailable")} />
      </View>
    );
  }
  if (!data || detailView.kind !== "content") {
    return (
      <View className="flex-1 bg-background">
        {header}
        <QueryUnavailable
          view={detailView}
          subject={t("thisEvent")}
          onRetry={() => refetch()}
          loading={<EventDetailSkeleton />}
          className="flex-1 justify-center"
        />
      </View>
    );
  }

  const { event, attendanceCount, organizerRating } = data;
  const organizerGone = isDeletedAccount(event.user_info?.username);
  const flyer =
    event.flyer_public_id && event.flyer_version
      ? buildCloudinaryUrl(event.flyer_public_id, event.flyer_version, {
          width: 900,
          height: 540,
        })
      : null;
  // Photos besides the flyer (docs/architecture/event-photos.md): the whole
  // flyer first (the header crops it), then the organizer's photos.
  const eventPhotos = readEventPhotos(event.event_photo);
  const galleryPhotos: GalleryPhoto[] = [
    ...(event.flyer_public_id && event.flyer_version
      ? [
          {
            id: `flyer-${event.flyer_public_id}`,
            public_id: event.flyer_public_id,
            version: event.flyer_version,
            badge: t("eventPhotos.flyer"),
            label: t("eventPhotos.flyerAlt", { title: event.title }),
          },
        ]
      : []),
    ...eventPhotos.map((p) => ({
      id: p.publicId,
      public_id: p.publicId,
      version: p.version,
      badge: p.kind === "past_edition" ? t("eventPhotos.pastEdition") : null,
      label:
        p.kind === "past_edition"
          ? t("eventPhotos.pastEditionAlt", { title: event.title })
          : t("eventPhotos.photoAlt", { title: event.title }),
    })),
  ];
  // The card-size flyer (EventCard's exact URL) is usually already on disk:
  // it stands in while the large one loads, and offline it is the picture.
  const flyerPlaceholder =
    event.flyer_public_id && event.flyer_version
      ? buildCloudinaryUrl(event.flyer_public_id, event.flyer_version, {
          width: 480,
          height: 320,
        })
      : null;
  // Multi-date events carry their real dates in `event_occurrence` and can
  // have a null top-level starts_at/ends_at — feeding those straight into
  // formatFullDateTimeRange rendered "N/A" / "N/A - N/A". getFormattedEventDate
  // resolves the representative occurrence (same as the web detail page);
  // the full list is rendered below when there's more than one.
  // "≈ £12" next to a price in another currency, when estimates are on.
  const lowest = (event.ticket_type ?? []).reduce<number | null>(
    (m, t) => (m == null || t.price < m ? t.price : m),
    null,
  );
  // Booked directly with the organizer (docs/architecture/book-directly.md):
  // nothing sold here, their "from" price and a button to their page.
  const booking = event.booking_url
    ? {
        url: event.booking_url,
        priceFrom: Number(event.booking_price_from ?? 0),
      }
    : null;
  const priceLabel = booking
    ? bookingPriceLabel(booking.priceFrom, event.currency ?? "")
    : priceRange(event.ticket_type);
  const approxPrice = estimate(
    booking ? booking.priceFrom || null : lowest,
    event.currency ?? "",
  );
  // A postponed event has no date to show: its old one would mislead.
  const when = event.postponed_at
    ? { date: tc("postponedNewDateToCome"), time: "" }
    : getFormattedEventDate(
        event.starts_at,
        event.ends_at,
        event.event_occurrence,
        event.timezone,
        locale,
      );
  const tags = parseEventTypes(event.event_type);
  const canceled = event.status === "canceled";
  const occ = event.event_occurrence ?? [];
  const sortedOccurrences =
    occ.length > 1
      ? [...occ].sort(
          (a, b) =>
            new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime(),
        )
      : [];
  // Authoritative "can a ticket still be sold" state, recomputed on every
  // tick. `ended` = every session is over; `inProgressNoFuture` = a session
  // is happening now and nothing is on sale (a single-date event that has
  // started counts here too, unless the organizer keeps selling while it's
  // on and its cut-off has not come). Either way no ticket can be bought;
  // when a later occurrence still sells the event stays purchasable even
  // while an earlier date is mid-run.
  const occurrenceState = resolveOccurrenceState(
    event.starts_at,
    event.ends_at,
    event.event_occurrence,
    {
      now: nowMs,
      salesCloseBeforeEndMinutes: event.sales_close_before_end_minutes ?? null,
    },
  );
  // On now and still selling: "On now — tickets on sale until 18:00".
  const onNowClock =
    occurrenceState.onNow && occurrenceState.salesCloseAt
      ? salesCloseClock(
          occurrenceState.salesCloseAt,
          event.timezone,
          locale,
          nowMs,
        )
      : null;
  const onNowLine = onNowClock
    ? onNowClock.day
      ? t("salesClose.onNowDay", {
          day: onNowClock.day,
          time: onNowClock.time,
        })
      : t("salesClose.onNow", { time: onNowClock.time })
    : null;
  // Postponed with no new date yet: nothing is on sale, and its old date
  // passing does not end it.
  const postponed = !canceled && !!event.postponed_at;
  const hasEnded =
    !canceled && !postponed && occurrenceState.blockReason === "ended";
  const inProgressNoFuture =
    !canceled &&
    !postponed &&
    occurrenceState.blockReason === "ongoing_no_future";
  const salesClosed = postponed || hasEnded || inProgressNoFuture;
  // The next date that has not begun (the event's own start, or the next
  // of its dates): what a reminder is set against.
  const remindStart = nextReminderStart(event.starts_at, occ, {
    now: nowMs,
    postponedAt: event.postponed_at,
  });
  const soldOut = getEventSoldOutStatus({
    capacity: event.capacity,
    attendeeCount: attendanceCount,
    ticketTypes: event.ticket_type,
  });
  const isFree = hasFreeRegistration(event.ticket_type);
  // The refund policy, said before anyone pays (@abonten/core/refundPolicy).
  const refundPolicy = refundPolicyOf(event);
  const refundPolicyLine =
    refundPolicy.kind === "none"
      ? t("refundPolicyLine.none")
      : refundPolicy.kind === "until_cutoff"
        ? t("refundPolicyLine.untilCutoff", {
            days: refundCutoffDays(refundPolicy.cutoffHours),
          })
        : t("refundPolicyLine.untilStart");
  const reviewSubject: ReviewSubject = {
    kind: "event",
    id: event.id,
    title: event.title,
    slug: event.event_code ?? null,
    ownerId: event.organizer_id,
    event: {
      id: event.id,
      organizer_id: event.organizer_id,
      status: event.status,
      starts_at: event.starts_at,
      ends_at: event.ends_at,
      event_occurrence: event.event_occurrence,
    },
  };
  // The page's one primary action, pinned to its foot (resolveEventCta).
  const cta = resolveEventCta(tc, {
    canceled,
    postponed,
    ended: hasEnded,
    inProgressNoFuture,
    soldOut,
    ticketTypeCount: event.ticket_type.length,
    isFree,
    bookDirectly: !!booking,
    attending: attendingIds.has(event.id) || rsvpFlow.done,
  });
  const onCta = () => {
    if (cta.kind === "book_direct" && booking)
      void Linking.openURL(booking.url);
    else if (cta.kind === "buy") router.push(`/(app)/buy/${event.id}`);
    else if (cta.kind === "rsvp") void rsvpFlow.submit();
    else if (cta.kind === "going") router.push("/(app)/tickets");
  };
  const multiDateRsvp = cta.kind === "rsvp" && rsvpFlow.occurrences.length > 1;
  const chosenDate = multiDateRsvp
    ? rsvpFlow.occurrences.find((o) => o.id === rsvpFlow.occurrenceId)
    : undefined;

  return (
    <View className="flex-1 bg-background">
      {header}
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="pb-12"
        refreshControl={<Refresher onRefresh={() => refetch()} />}
      >
        {/* Hero */}
        <View className="relative h-72 bg-muted">
          {flyer ? (
            <Image
              source={{ uri: flyer }}
              placeholder={
                flyerPlaceholder ? { uri: flyerPlaceholder } : undefined
              }
              placeholderContentFit="cover"
              style={{ width: "100%", height: "100%" }}
              contentFit="cover"
              transition={150}
            />
          ) : (
            <View className="flex-1 items-center justify-center">
              <Icon name="image-outline" size={28} tone="muted" />
            </View>
          )}
          <View
            className="absolute inset-x-0 bottom-0 h-2/3"
            style={{ backgroundColor: "rgba(0,0,0,0.32)" }}
          />
          <View
            className="absolute inset-x-0 bottom-0 h-1/3"
            style={{ backgroundColor: "rgba(0,0,0,0.34)" }}
          />
          <View className="absolute inset-x-0 bottom-0 gap-2 p-4">
            <AppText
              className="text-[24px] font-bold text-white"
              style={{
                textShadowColor: "rgba(0,0,0,0.5)",
                textShadowRadius: 8,
              }}
              numberOfLines={3}
            >
              {event.title}
            </AppText>
            <View className="flex-row flex-wrap items-center gap-2">
              <View className="flex-row items-center gap-1 rounded-full bg-black/40 px-3 py-1">
                <Icon name="pricetag" size={13} color="#fff" />
                <AppText className="text-[12px] font-semibold text-white">
                  {priceLabel}
                  {approxPrice ? ` · ${approxPrice}` : ""}
                </AppText>
              </View>
              {attendanceCount > 0 ? (
                <View className="flex-row items-center gap-1 rounded-full bg-black/40 px-3 py-1">
                  <Icon name="people" size={13} color="#fff" />
                  <AppText className="text-[12px] font-semibold text-white">
                    {t("going", {
                      count: attendanceCount,
                    })}
                  </AppText>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        {canceled || salesClosed ? (
          <View className="mx-4 mt-4 rounded-lg border border-destructive/40 bg-muted px-3 py-2">
            <AppText
              variant="small"
              tone="error"
              className="text-center font-medium"
            >
              {canceled
                ? t("thisEventHasBeenCanceled")
                : postponed
                  ? t("thisEventIsPostponed")
                  : hasEnded
                    ? t("thisEventHasEnded")
                    : t("thisEventIsCurrentlyInProgress")}
            </AppText>
          </View>
        ) : null}

        <View className="gap-6 p-4">
          {/* The organizer listed this event again: point to the new one
              (docs/architecture/event-videos-and-last-time.md). */}
          {editions.data?.next ? (
            <NextEditionBanner next={editions.data.next} />
          ) : null}

          {/* Organizer. One whose account was deleted is a "Former
              Abonten member": no profile to open, no Message. */}
          {event.user_info ? (
            <Pressable
              accessibilityRole={organizerGone ? undefined : "button"}
              disabled={organizerGone}
              className="flex-row items-center gap-3 rounded-xl border border-border bg-card p-3 active:opacity-80"
              onPress={() =>
                router.push(`/(app)/user/${event.user_info?.username}`)
              }
            >
              <Avatar
                publicId={
                  organizerGone ? undefined : event.user_info.avatar_public_id
                }
                version={
                  organizerGone ? undefined : event.user_info.avatar_version
                }
                size={44}
              />
              <View className="flex-1">
                <AppText variant="caption">{t("organizedBy")}</AppText>
                <View className="flex-row items-center gap-1.5">
                  <AppText
                    variant="bodyStrong"
                    numberOfLines={1}
                    className="shrink"
                  >
                    {hostName(tc, event.user_info)}
                  </AppText>
                  {showsOrganizerBadge(event.user_info) ? (
                    <VerifiedPill
                      subjectType="organizer"
                      team={event.user_info.account_kind === "team"}
                    />
                  ) : null}
                  {showsIdentityBadge(event.user_info) ? (
                    <IdentityCheckedPill
                      team={event.user_info.account_kind === "team"}
                    />
                  ) : null}
                </View>
                {/* No stars until someone has rated them: five grey stars
                    and "(0.0)" read as a bad rating. */}
                {organizerRating.count > 0 ? (
                  <View className="mt-0.5 flex-row items-center gap-1">
                    <Stars rating={organizerRating.average} size={12} />
                    <AppText variant="caption">
                      {formatRating(organizerRating.average, locale)} (
                      {organizerRating.count})
                    </AppText>
                  </View>
                ) : null}
              </View>
              <View className="items-end gap-1">
                <AppText variant="caption">
                  {getRelativeTime(event.created_at, undefined, locale)}
                </AppText>
                {organizerGone ? null : (
                  <Icon name="chevron-forward" size={16} tone="muted" />
                )}
              </View>
            </Pressable>
          ) : null}

          {/* A run of shows: its other shows, each with its own seats. */}
          <EventShowsPicker eventId={event.id} inRun={!!event.series_id} />

          {!canceled && !salesClosed ? (
            <GroupPricesNote tiers={event.event_group_discount} />
          ) : null}

          {!canceled && !salesClosed ? (
            <PromoterEarnNote
              eventId={event.id}
              organizerId={event.organizer_id}
            />
          ) : null}

          {!organizerGone &&
          session &&
          event.organizer_id !== session.user.id ? (
            <Button
              title={t("messageOrganizer")}
              variant="outline"
              leftIcon="chatbubble-ellipses-outline"
              loading={messageOrganizer.isPending}
              onPress={() =>
                messageOrganizer.mutate(
                  { type: "event", eventId: id },
                  {
                    onSuccess: (res) => {
                      if (res.status !== 200) {
                        toast.error(t("canTStartAConversation"), {
                          description: res.message ?? t("pleaseTryAgain"),
                        });
                      }
                    },
                    onError: () =>
                      toast.error(t("canTStartAConversation"), {
                        description: t("pleaseTryAgain"),
                      }),
                  },
                )
              }
            />
          ) : null}

          {/* Date / location / attendance */}
          <View className="gap-3 rounded-xl border border-border bg-card p-4">
            {sortedOccurrences.length > 1 ? (
              <View className="flex-row gap-3">
                <Icon
                  name="calendar-outline"
                  size={18}
                  tone="muted"
                  style={{ marginTop: 2 }}
                />
                <View className="flex-1 gap-1">
                  <AppText variant="body">
                    {t("dates", { length: sortedOccurrences.length })}
                  </AppText>
                  {sortedOccurrences.map((o) => {
                    const w = formatFullDateTimeRange(
                      o.starts_at,
                      o.ends_at,
                      event.timezone,
                      locale,
                    );
                    return (
                      <AppText key={o.id} variant="meta">
                        {w.date} · {w.time}
                      </AppText>
                    );
                  })}
                </View>
              </View>
            ) : (
              <InfoRow
                icon="calendar-outline"
                label={when.date}
                sub={when.time}
              />
            )}
            <InfoRow
              icon="location-outline"
              label={address ?? t("locationUnavailable")}
              sub={
                event.place
                  ? t("atPlaceName", { name: event.place.name })
                  : undefined
              }
            />
            {/* Turnout once someone is going; before that, just the
                capacity ("0 attending" reads as a warning sign). */}
            {attendanceCount > 0 ? (
              <InfoRow
                icon="people-outline"
                label={t("going", {
                  count: attendanceCount,
                })}
                sub={
                  event.capacity
                    ? t("capacity", { capacity: event.capacity })
                    : undefined
                }
              />
            ) : event.capacity ? (
              <InfoRow
                icon="people-outline"
                label={t("capacity", { capacity: event.capacity })}
              />
            ) : null}

            {coords ? (
              <StaticMapPreview
                coords={coords}
                label={address ?? event.title}
                onPress={directions.show}
              />
            ) : null}

            <View className="flex-row gap-2 pt-1">
              <Button
                title={t("getDirections")}
                variant="outline"
                size="sm"
                leftIcon="navigate-outline"
                className="flex-1"
                onPress={directions.show}
              />
              {event.place ? (
                <Button
                  title={t("viewVenue")}
                  variant="outline"
                  size="sm"
                  leftIcon="storefront-outline"
                  className="flex-1"
                  onPress={() => router.push(`/(app)/place/${event.place?.id}`)}
                />
              ) : null}
            </View>
          </View>

          {/* "Get a reminder before it starts": only while a date is
              still to come. Once the event (or its last date) is on, even
              while tickets still sell during it, there is nothing left to
              remind anyone of (@abonten/core/reminderStart). */}
          {!canceled && !salesClosed && remindStart ? (
            <EventReminderButton
              eventId={event.id}
              eventTitle={event.title}
              startsAtIso={remindStart}
              status={event.status}
            />
          ) : null}

          {event.website_url ? (
            <Button
              title={t("visitWebsite")}
              variant="outline"
              rightIcon="open-outline"
              onPress={() =>
                Linking.openURL(
                  event.website_url?.startsWith("http")
                    ? event.website_url
                    : `https://${event.website_url}`,
                ).catch(() => {})
              }
            />
          ) : null}

          {/* About */}
          {event.description ? (
            <View className="gap-2">
              <SectionTitle>{t("aboutTheEvent")}</SectionTitle>
              <AppText variant="body" tone="muted">
                {event.description}
              </AppText>
            </View>
          ) : null}

          {/* Photos besides the flyer (docs/architecture/event-photos.md) */}
          {eventPhotos.length > 0 ? (
            <View className="gap-2">
              <SectionTitle>{t("eventPhotos.title")}</SectionTitle>
              <PhotoGallery photos={galleryPhotos} />
            </View>
          ) : null}

          {/* The event's own videos, and how its previous edition went */}
          <EventSpotlightStrip
            eventId={event.id}
            title={t("eventVideos.title")}
            inset={false}
          />
          {editions.data?.previous ? (
            <LastTimeSection previous={editions.data.previous} />
          ) : null}

          {/* Category + tags */}
          <View className="gap-2">
            <SectionTitle>{t("categoryTags")}</SectionTitle>
            <View className="flex-row flex-wrap gap-2">
              <View className="rounded-full bg-muted px-3 py-1">
                <AppText variant="meta">
                  {eventCategoryLabel(tc, event.event_category)}
                </AppText>
              </View>
              {tags.map((t) => (
                <View key={t} className="rounded-full bg-muted px-3 py-1">
                  <AppText variant="meta">#{t}</AppText>
                </View>
              ))}
            </View>
          </View>

          {/* Tickets / checkout */}
          <View className="gap-3">
            <SectionTitle>{t("tickets")}</SectionTitle>
            {canceled ? (
              <View className="items-center rounded-xl bg-muted px-4 py-3">
                <AppText variant="muted" className="font-semibold">
                  {t("ticketsUnavailableThisEventWasCanceled")}
                </AppText>
              </View>
            ) : salesClosed ? (
              <View className="items-center rounded-xl bg-muted px-4 py-3">
                <AppText variant="muted" className="font-semibold">
                  {postponed
                    ? t("thisEventIsPostponed")
                    : hasEnded
                      ? t("thisEventHasEnded")
                      : t("thisEventIsInProgressTicket")}
                </AppText>
              </View>
            ) : soldOut ? (
              <View className="items-center rounded-xl bg-muted px-4 py-3">
                <AppText variant="muted" className="font-semibold">
                  {t("soldOut")}
                </AppText>
              </View>
            ) : booking ? (
              <View className="gap-2 rounded-xl border border-border bg-card p-4">
                <AppText variant="caption">{t("tickets")}</AppText>
                <AppText variant="cardTitle">
                  {priceLabel}
                  {approxPrice ? ` · ${approxPrice}` : ""}
                </AppText>
                {/* The button is the sticky bar at the foot of the page. */}
                <AppText variant="meta">{t("bookDirectly.note")}</AppText>
              </View>
            ) : event.ticket_type.length === 0 ? (
              <AppText variant="muted">{t("noTicketsHaveBeenSetUp")}</AppText>
            ) : isFree ? (
              <View className="gap-3">
                {onNowLine ? (
                  <AppText variant="small" tone="success">
                    {onNowLine}
                  </AppText>
                ) : null}
                <FreeRsvpCard
                  event={event}
                  flow={rsvpFlow}
                  showAction={false}
                />
              </View>
            ) : (
              <View className="gap-3">
                {onNowLine ? (
                  <AppText variant="small" tone="success">
                    {onNowLine}
                  </AppText>
                ) : null}
                <PendingCheckoutBanner eventId={event.id} />
                <View className="gap-3 rounded-xl border border-border bg-card p-4">
                  <View className="flex-row items-center justify-between">
                    <View>
                      <AppText variant="caption">{t("tickets")}</AppText>
                      <AppText variant="cardTitle">
                        {priceRange(event.ticket_type)}
                        {approxPrice ? ` · ${approxPrice}` : ""}
                      </AppText>
                    </View>
                    <Icon name="ticket-outline" size={22} tone="muted" />
                  </View>
                  {/* The Buy button is the sticky bar at the foot of the page. */}
                  <AppText variant="meta">
                    {t("ticketTypesChooseYoursAtCheckout", {
                      length: event.ticket_type.length,
                    })}
                  </AppText>
                  <AppText variant="meta">
                    {refundPolicyLine}
                    {/* Same-day sales: no buyer cancels once a date has started. */}
                    {occurrenceState.onNow && refundPolicy.kind !== "none"
                      ? ` ${t("refundPolicyLine.startedDate")}`
                      : null}
                  </AppText>
                </View>
              </View>
            )}
          </View>

          {/* Reviews: a summary and the top few; "See all" opens the rest. */}
          <ReviewsPreviewSection subject={reviewSubject} />

          {/* Similar events (item 13) */}
          {similar.data && similar.data.length > 0 ? (
            <View className="gap-3">
              <SectionTitle>{t("similarEvents")}</SectionTitle>
              <FlatList
                horizontal
                data={similar.data}
                keyExtractor={(e) => e.id}
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-3"
                renderItem={({ item }) => (
                  <View style={{ width: similarCardWidth }}>
                    <EventCard event={item} />
                  </View>
                )}
              />
            </View>
          ) : null}

          {session && event.organizer_id !== session.user.id ? (
            <Pressable
              accessibilityRole="button"
              className="items-center py-2 active:opacity-60"
              onPress={() =>
                setReportTarget({
                  targetType: "event",
                  targetId: event.id,
                  label: event.title,
                })
              }
            >
              <AppText variant="caption" tone="muted" className="font-medium">
                {t("reportThisEvent")}
              </AppText>
            </Pressable>
          ) : null}
        </View>

        <ReportSheet
          open={reportTarget != null}
          onClose={() => setReportTarget(null)}
          targetType={reportTarget?.targetType ?? "event"}
          targetId={reportTarget?.targetId ?? event.id}
          label={reportTarget?.label ?? event.title}
        />
        {directions.sheet}
      </ScrollView>

      {/* Sticky primary action. In the flex column under the ScrollView (not
          floating over it), so it never covers content; BottomBar pads it
          clear of the home indicator / gesture bar and collapses that pad
          when a keyboard is up. It always says what the page's state is —
          buy, reserve, your ticket, or why nothing can be bought. */}
      <BottomBar>
        <View className="flex-row items-center gap-3">
          <View className="flex-1">
            {cta.kind === "going" ? (
              <>
                <AppText variant="caption" tone="success">
                  {t("youReGoing")}
                </AppText>
                <AppText variant="bodyStrong" numberOfLines={1}>
                  {when.time ? `${when.date} · ${when.time}` : when.date}
                </AppText>
              </>
            ) : (
              <>
                <AppText variant="caption" numberOfLines={1}>
                  {chosenDate
                    ? t("date", {
                        formatDateWithSuffix: formatDateWithSuffix(
                          chosenDate.starts_at,
                          undefined,
                          locale,
                        ),
                      })
                    : cta.actionable
                      ? t("tickets")
                      : t("ticketsUnavailable")}
                </AppText>
                <AppText variant="cardTitle" numberOfLines={1}>
                  {event.ticket_type.length > 0 || booking ? priceLabel : "—"}
                </AppText>
              </>
            )}
          </View>
          <Button
            title={
              cta.kind === "rsvp" && rsvpFlow.pending
                ? t("reserving")
                : cta.label
            }
            variant={cta.kind === "going" ? "outline" : "primary"}
            disabled={!cta.actionable}
            loading={cta.kind === "rsvp" && rsvpFlow.pending}
            onPress={onCta}
            accessibilityHint={
              cta.kind === "buy"
                ? t("opensTicketSelection")
                : cta.kind === "rsvp"
                  ? t("reservesAFreeTicket")
                  : cta.kind === "book_direct"
                    ? t("bookDirectly.opensBookingPage")
                    : undefined
            }
          />
        </View>
      </BottomBar>
    </View>
  );
}
