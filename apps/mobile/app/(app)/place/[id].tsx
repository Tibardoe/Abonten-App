import { useSession } from "@/auth/SessionProvider";
import { DetailHeaderActions } from "@/components/DetailHeaderActions";
import { EventCard } from "@/components/EventCard";
import { PhotoGallery } from "@/components/PhotoGallery";
import { PlaceCard } from "@/components/PlaceCard";
import { ReportSheet } from "@/components/ReportSheet";
import { PlacePromptHost } from "@/components/alerts/PlacePromptHost";
import { SubscribeBell } from "@/components/alerts/SubscribeBell";
import { AppHeader } from "@/components/app/AppHeader";
import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { FollowButton } from "@/components/content/FollowButton";
import { PublisherSpotlightStrip } from "@/components/content/PublisherSpotlightStrip";
import { StaticMapPreview } from "@/components/map/StaticMapPreview";
import { BookPlaceSheet } from "@/components/places/BookPlaceSheet";
import { ClaimPlaceSheet } from "@/components/places/ClaimPlaceSheet";
import {
  type PlaceAction,
  PlaceActionsSheet,
} from "@/components/places/PlaceActionsSheet";
import { PlaceSpecialHoursList } from "@/components/places/PlaceSpecialHoursList";
import { ReviewsPreviewSection } from "@/components/reviews/ReviewsPreviewSection";
import { PlaceDetailSkeleton } from "@/components/skeletons";
import { VerifiedPill } from "@/components/verification/VerifiedPill";
import { announcePlaceInteraction } from "@/features/alerts/placeInteraction";
import { useDirections } from "@/features/directions/DirectionsSheet";
import { useMarket } from "@/features/markets/MarketProvider";
import { useOpenConversation } from "@/features/messaging/useOpenConversation";
import { useLogPlaceView } from "@/features/places/placeEngagement";
import { usePlaceClaimInvite } from "@/features/places/usePlaceClaimInvite";
import { usePlaceDetail } from "@/features/places/usePlaceDetail";
import {
  usePlaceUpcomingEvents,
  useSimilarPlaces,
} from "@/features/places/usePlaceExtras";
import type { ReviewSubject } from "@/features/reviews/useReviewSubject";
import { PlaceCheckInSheet } from "@/features/rewards/PlaceCheckInSheet";
import { useCheckIn } from "@/features/rewards/usePlaceVisits";
import { useRewardsProgram } from "@/features/rewards/useRewards";
import { PlaceShopSection } from "@/features/shop/buyer/PlaceShopSection";
import {
  PageFaqSection,
  PageLinksSection,
} from "@/features/tools/PageExtrasSections";
import { UpdatesSection } from "@/features/tools/UpdatesSection";
import { setPendingRedirect } from "@/lib/authRedirect";
import { isNotFoundError } from "@/lib/queryErrors";
import { placeShareUrl } from "@/lib/share";
import { useQueryView } from "@/lib/useQueryView";
import { placeCategoryLabel } from "@abonten/core/categoryLabels";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import {
  computePlaceOpenStatus,
  formatClockTime,
} from "@abonten/core/computePlaceOpenStatus";
import { dayName, getRelativeTime } from "@abonten/core/dateFormatter";
import { formatMoney } from "@abonten/core/formatMoney";
import { formatCount, formatRating } from "@abonten/core/i18n/format";
import { parseWKBHex } from "@abonten/core/parseWKBHex";
import { placeHasOwner } from "@abonten/core/placeOwner";
import {
  SPECIAL_HOURS_PUBLIC_DAYS,
  placeLocalDate,
  upcomingSpecialHours,
} from "@abonten/core/placeSpecialHours";
import type { PlaceType } from "@abonten/types/placeType";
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
  useModalHandoff,
  useToast,
} from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { useCarouselCardWidth } from "@abonten/ui-native/theme";
import { Image } from "expo-image";
import { useLocalSearchParams, usePathname, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";

function ContactRow({
  icon,
  label,
  onPress,
}: {
  icon: IoniconName;
  label: string;
  onPress?: () => void;
}) {
  const body = (
    <View className="min-h-[40px] flex-row items-center gap-3">
      <Icon name={icon} size={18} tone="muted" />
      <AppText
        variant="body"
        tone={onPress ? "brand" : "primary"}
        className="flex-1"
        numberOfLines={1}
      >
        {label}
      </AppText>
    </View>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="active:opacity-60"
    >
      {body}
    </Pressable>
  ) : (
    body
  );
}

export default function PlaceDetailScreen() {
  const t = useTranslations("places");
  const tc = useTranslations("core");
  const { locale } = useLocale();

  const toast = useToast();
  // `visit`: opened from a place's check-in QR code (Rewards Phase 8).
  // `src`: the tag of an Abonten link that opened this screen; it goes with
  // the view.
  const { id, visit, src } = useLocalSearchParams<{
    id: string;
    visit?: string;
    src?: string;
  }>();
  const router = useRouter();
  const pathname = usePathname();
  const carouselCardWidth = useCarouselCardWidth();
  const detail = usePlaceDetail(id);
  const { data: place, isError, error, isRefetching, refetch } = detail;
  useLogPlaceView(place?.id, src);
  const { markets } = useMarket();
  // Service prices are in the place's market currency.
  const placeCurrency =
    markets.find((m) => m.countryCode === place?.country_code)
      ?.defaultCurrency ?? "";
  const detailView = useQueryView(detail);
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimMode, setClaimMode] = useState<"claim" | "dispute">("claim");
  const [menuOpen, setMenuOpen] = useState(false);
  const [bookOpen, setBookOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    targetType: "place";
    targetId: string;
    label: string;
  } | null>(null);
  const { session } = useSession();
  const messagePlace = useOpenConversation();
  const program = useRewardsProgram();
  const checkIn = useCheckIn();
  const [scanOpen, setScanOpen] = useState(false);
  const [checkedIn, setCheckedIn] = useState(false);
  const runCheckIn = (input: {
    placeId?: string;
    placeSlug?: string;
    code: string;
  }) =>
    checkIn.mutate(input, {
      onSuccess: (outcome) => {
        if (outcome.ok) {
          setCheckedIn(true);
          toast.success(outcome.message);
          if (place?.id) {
            announcePlaceInteraction({ placeId: place.id, trigger: "visit" });
          }
        } else {
          toast.error(t("couldnTCheckYouIn"), {
            description: outcome.message,
          });
        }
      },
      onError: () =>
        toast.error(t("couldnTCheckYouIn"), {
          description: t("pleaseTryAgain"),
        }),
    });

  // Claiming (@abonten/core/placeClaimInvite): a card only where nobody
  // runs the place; where someone does, "I own this business" in the ⋯
  // menu opens the same sheet as a dispute. Signed out, it signs in first
  // and comes back here.
  const { invite: claimInvite, runsPlace } = usePlaceClaimInvite(place);
  const handoff = useModalHandoff();
  const openClaim = (mode: "claim" | "dispute") => {
    if (!session) {
      if (pathname) setPendingRedirect(pathname);
      router.push("/(auth)/sign-in");
      return;
    }
    setClaimMode(mode);
    setClaimOpen(true);
  };
  const placeActions: { action: PlaceAction; label: string }[] = [
    ...(session && place && !runsPlace
      ? [{ action: "report" as const, label: t("reportThisPlace") }]
      : []),
    ...(place && claimInvite.kind === "dispute"
      ? [{ action: "dispute" as const, label: t("iOwnThisBusiness") }]
      : []),
  ];
  const onPlaceAction = (action: PlaceAction) => {
    handoff.after(() => {
      if (action === "dispute") {
        openClaim("dispute");
      } else if (place) {
        setReportTarget({
          targetType: "place",
          targetId: place.id,
          label: place.name,
        });
      }
    });
    setMenuOpen(false);
  };

  const placeSlug = place?.slug;
  const header = (
    <AppHeader
      variant="detail"
      title={place?.name ?? t("place")}
      backFallback="/(app)"
      rightAccessory={
        <View className="flex-row items-center gap-1">
          <FollowButton
            kind="place"
            targetId={place?.id}
            ownerId={place?.owner_id}
            label={place?.name ?? t("thisPlace")}
          />
          <SubscribeBell
            kind="place"
            targetId={place?.id}
            ownerId={place?.owner_id}
            label={place?.name ?? t("thisPlace")}
            compact
          />
          <DetailHeaderActions
            kind="place"
            id={id}
            shareTitle={place?.name ?? t("place")}
            shareUrl={placeSlug ? placeShareUrl(placeSlug) : null}
            onMore={
              placeActions.length > 0 ? () => setMenuOpen(true) : undefined
            }
            moreLabel={t("placeMoreOptions", {
              name: place?.name ?? t("thisPlace"),
            })}
          />
        </View>
      }
    />
  );

  const coords = useMemo(() => {
    if (!place?.location) return null;
    try {
      const { eventLat, eventLng } = parseWKBHex(place.location);
      return Number.isFinite(eventLat) && Number.isFinite(eventLng)
        ? { lat: eventLat, lng: eventLng }
        : null;
    } catch {
      return null;
    }
  }, [place?.location]);

  const directions = useDirections({
    label: place?.name ?? "",
    address: place?.address?.full_address,
    coords,
  });

  const upcoming = usePlaceUpcomingEvents(place?.id);
  const similarPlaces: PlaceType[] =
    useSimilarPlaces(place?.id, place?.category_id, coords).data ?? [];

  // Cached data (restored from the last session too) keeps rendering when a
  // refresh fails or the device is offline; only "no longer exists" or
  // "not on this phone" replaces it (useQueryView).
  if (isError && isNotFoundError(error)) {
    return (
      <View className="flex-1 bg-background">
        {header}
        <ScreenError message={t("thisPlaceIsNoLongerAvailable")} />
      </View>
    );
  }
  if (!place || detailView.kind !== "content") {
    return (
      <View className="flex-1 bg-background">
        {header}
        <QueryUnavailable
          view={detailView}
          subject={t("thisPlace")}
          onRetry={() => refetch()}
          loading={<PlaceDetailSkeleton />}
          className="flex-1 justify-center"
        />
      </View>
    );
  }

  const cover =
    place.cover_public_id && place.cover_version
      ? buildCloudinaryUrl(place.cover_public_id, place.cover_version, {
          width: 900,
          height: 500,
        })
      : null;
  // PlaceCard's exact URL — usually on disk already; see the event screen.
  const coverPlaceholder =
    place.cover_public_id && place.cover_version
      ? buildCloudinaryUrl(place.cover_public_id, place.cover_version, {
          width: 480,
          height: 320,
        })
      : null;
  const placeZone = (place as { timezone?: string | null }).timezone;
  const now = new Date();
  const openStatus = computePlaceOpenStatus(
    { t: tc, locale },
    place.openingHours,
    place.temporary_status,
    now,
    placeZone,
    // A special date (a holiday) replaces its weekday's hours.
    place.specialHours ?? [],
  );
  const upcomingSpecial = upcomingSpecialHours(
    place.specialHours,
    now,
    placeZone,
  );
  const address = place.address?.full_address;
  const reviewSubject: ReviewSubject = {
    kind: "place",
    id: place.id,
    title: place.name,
    slug: place.slug ?? null,
    ownerId: place.owner_id ?? null,
  };
  const upcomingEvents = upcoming.data ?? [];

  const whatsappDigits = place.whatsapp?.replace(/\D/g, "");
  // "Book" is offered on any place to anyone who isn't the owner — same
  // gating as web's RequestBookingButton; signed out, it signs in first and
  // comes back here. The service picker inside the sheet is optional and
  // only appears when the place lists services.
  // A place whose owner's account was deleted takes no bookings or
  // messages (nobody would answer); the claim card says so instead.
  const hasOwner = placeHasOwner(place.owner);
  const canBook = hasOwner && (!session || place.owner_id !== session.user.id);
  const onBook = () => {
    if (!session) {
      if (pathname) setPendingRedirect(pathname);
      router.push("/(auth)/sign-in");
      return;
    }
    setBookOpen(true);
  };
  const isVisitor = !session || place.owner_id !== session.user.id;
  const visitsOn = !!program.data?.placeVisits;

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
          {cover ? (
            <Image
              source={{ uri: cover }}
              placeholder={
                coverPlaceholder ? { uri: coverPlaceholder } : undefined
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
              numberOfLines={2}
            >
              {place.name}
            </AppText>
            <View className="flex-row flex-wrap items-center gap-2">
              <View className="rounded-full bg-black/40 px-3 py-1">
                <AppText className="text-[12px] font-semibold text-white">
                  {placeCategoryLabel(tc, place.place_category ?? {}) ||
                    t("place")}
                </AppText>
              </View>
              {place.verified ? (
                <VerifiedPill subjectType="place" variant="overlay" />
              ) : null}
              <View className="rounded-full bg-black/40 px-3 py-1">
                <AppText className="text-[12px] font-semibold text-white">
                  {openStatus.label}
                </AppText>
              </View>
              {/* Until someone reviews it the place is "New", not "0.0"
                  (which reads as a bad rating); the website says the same. */}
              {place.reviewCount > 0 ? (
                <View className="flex-row items-center gap-1 rounded-full bg-black/40 px-3 py-1">
                  <Icon name="star" size={12} tone="warning" />
                  <AppText className="text-[12px] font-semibold text-white">
                    {formatRating(place.avgRating, locale)} (
                    {formatCount(place.reviewCount, locale)})
                  </AppText>
                </View>
              ) : (
                <View className="rounded-full bg-black/40 px-3 py-1">
                  <AppText className="text-[12px] font-semibold text-white">
                    {t("newText")}
                  </AppText>
                </View>
              )}
            </View>
            {address ? (
              <View className="flex-row items-start gap-1">
                <Icon name="location-outline" size={13} color="#fff" />
                <AppText
                  className="flex-1 text-[12px] text-white/90"
                  numberOfLines={1}
                >
                  {address}
                </AppText>
              </View>
            ) : null}
          </View>
        </View>

        <View className="gap-6 p-4">
          {visit && isVisitor && !checkedIn ? (
            <View className="gap-3 rounded-xl border border-primary bg-card p-4">
              <View className="flex-row items-center gap-2">
                <Icon name="location" size={18} tone="primary" />
                <AppText variant="bodyStrong" className="flex-1">
                  {t("checkInAt2", { name: place.name })}
                </AppText>
              </View>
              <AppText variant="small" tone="muted">
                {session ? t("weLlUseYourLocationOnce") : t("signInToCheckIn")}
              </AppText>
              {session ? (
                <Button
                  title={t("checkIn")}
                  leftIcon="checkmark-circle-outline"
                  loading={checkIn.isPending}
                  onPress={() => runCheckIn({ placeId: place.id, code: visit })}
                />
              ) : (
                <Button
                  title={t("signIn")}
                  onPress={() => router.push("/(auth)/sign-in")}
                />
              )}
            </View>
          ) : null}

          {hasOwner && session && place.owner_id !== session.user.id ? (
            <Button
              title={t("messageThisPlace")}
              variant="outline"
              fullWidth
              leftIcon="chatbubble-ellipses-outline"
              loading={messagePlace.isPending}
              onPress={() =>
                messagePlace.mutate(
                  { type: "place", placeId: place.id },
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

          {/* Quick contact — Directions and Check in live with the map in
              the Location card below, the same arrangement as Event
              Details. */}
          {place.phone || whatsappDigits ? (
            <View className="flex-row gap-2">
              {place.phone ? (
                <Button
                  title={t("call")}
                  variant="outline"
                  size="sm"
                  leftIcon="call-outline"
                  className="flex-1"
                  onPress={() =>
                    Linking.openURL(`tel:${place.phone}`).catch(() => {})
                  }
                />
              ) : null}
              {whatsappDigits ? (
                <Button
                  title="WhatsApp"
                  variant="outline"
                  size="sm"
                  leftIcon="logo-whatsapp"
                  className="flex-1"
                  onPress={() =>
                    Linking.openURL(`https://wa.me/${whatsappDigits}`).catch(
                      () => {},
                    )
                  }
                />
              ) : null}
            </View>
          ) : null}

          {/* Claim this place: only where nobody runs it */}
          {claimInvite.kind === "pending" ? (
            <View className="flex-row items-center gap-2 rounded-xl border border-border bg-muted px-3 py-2.5">
              <Icon name="hourglass-outline" size={16} tone="muted" />
              <AppText variant="small" tone="muted" className="flex-1">
                {t("yourClaimForThisPlaceIs")}
              </AppText>
            </View>
          ) : claimInvite.kind === "claim" ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => openClaim("claim")}
              className="flex-row items-center gap-3 rounded-xl border border-border bg-card p-3 active:opacity-80"
            >
              <Icon
                name="shield-checkmark-outline"
                size={20}
                tone="foreground"
              />
              <View className="flex-1">
                <AppText variant="bodyStrong">
                  {claimInvite.reason === "owner_deleted"
                    ? t("noOwnerTitle")
                    : t("ownThisPlace")}
                </AppText>
                <AppText variant="meta">
                  {claimInvite.reason === "owner_deleted"
                    ? t("noOwnerBody")
                    : t("claimItToManageItsDetails")}
                </AppText>
              </View>
              <Icon name="chevron-forward" size={16} tone="muted" />
            </Pressable>
          ) : null}

          {/* Location */}
          <View className="gap-3 rounded-xl border border-border bg-card p-4">
            <View className="flex-row items-center gap-2">
              <Icon name="location-outline" size={18} tone="foreground" />
              <AppText variant="bodyStrong">{t("location")}</AppText>
            </View>
            <AppText variant="muted">
              {address ?? t("addressNotSpecified")}
            </AppText>
            {coords ? (
              <StaticMapPreview
                coords={coords}
                label={address ?? place.name}
                onPress={directions.show}
              />
            ) : null}

            <View className="flex-row gap-2 pt-1">
              <Button
                title={t("directions")}
                variant="outline"
                size="sm"
                leftIcon="navigate-outline"
                className="flex-1"
                onPress={directions.show}
              />
              {session && isVisitor && visitsOn ? (
                <Button
                  title={t("checkIn")}
                  variant="outline"
                  size="sm"
                  leftIcon="qr-code-outline"
                  className="flex-1"
                  loading={checkIn.isPending}
                  onPress={() => setScanOpen(true)}
                />
              ) : null}
            </View>
          </View>

          {/* Contact */}
          {place.phone || place.whatsapp || place.website_url ? (
            <View className="gap-1 rounded-xl border border-border bg-card p-4">
              <AppText variant="bodyStrong" className="mb-1">
                {t("contact")}
              </AppText>
              {place.phone ? (
                <ContactRow
                  icon="call-outline"
                  label={place.phone}
                  onPress={() =>
                    Linking.openURL(`tel:${place.phone}`).catch(() => {})
                  }
                />
              ) : null}
              {place.whatsapp ? (
                <ContactRow
                  icon="logo-whatsapp"
                  label={place.whatsapp}
                  onPress={() =>
                    Linking.openURL(`https://wa.me/${whatsappDigits}`).catch(
                      () => {},
                    )
                  }
                />
              ) : null}
              {place.website_url ? (
                <ContactRow
                  icon="globe-outline"
                  label={place.website_url}
                  onPress={() =>
                    Linking.openURL(
                      place.website_url?.startsWith("http")
                        ? place.website_url
                        : `https://${place.website_url}`,
                    ).catch(() => {})
                  }
                />
              ) : null}
            </View>
          ) : null}

          {/* About */}
          {place.description ? (
            <View className="gap-2">
              <SectionTitle>{t("about")}</SectionTitle>
              <AppText variant="body" tone="muted">
                {place.description}
              </AppText>
            </View>
          ) : null}

          {/* The place's own links (Tools › Your page) */}
          <PageLinksSection ownerKind="place" ownerId={place.id} />

          {/* Opening hours, then the special dates of the next month */}
          {place.openingHours.length > 0 || upcomingSpecial.length > 0 ? (
            <View className="gap-2">
              <SectionTitle>{t("openingHours")}</SectionTitle>
              {place.openingHours.length > 0 ? (
                <View className="rounded-xl border border-border bg-card">
                  {[...place.openingHours]
                    .sort((a, b) => a.day_of_week - b.day_of_week)
                    .map((h, i, arr) => (
                      <View
                        key={h.day_of_week}
                        className={`flex-row justify-between px-4 py-2.5 ${
                          i < arr.length - 1 ? "border-b border-border" : ""
                        }`}
                      >
                        <AppText variant="small">
                          {dayName(h.day_of_week, "short", locale)}
                        </AppText>
                        <AppText variant="muted">
                          {h.is_closed || !h.open_time || !h.close_time
                            ? t("closed")
                            : `${formatClockTime(h.open_time, locale)} – ${formatClockTime(h.close_time, locale)}`}
                        </AppText>
                      </View>
                    ))}
                </View>
              ) : null}
              {upcomingSpecial.length > 0 ? (
                <View className="gap-2 pt-1">
                  <AppText variant="label">
                    {t("specialHoursComingUp", {
                      days: SPECIAL_HOURS_PUBLIC_DAYS,
                    })}
                  </AppText>
                  <PlaceSpecialHoursList
                    rows={upcomingSpecial}
                    today={placeLocalDate(now, placeZone)}
                  />
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Services */}
          {place.services.length > 0 ? (
            <View className="gap-2">
              <SectionTitle>{t("services")}</SectionTitle>
              {place.services.map((s) => (
                <View
                  key={s.id}
                  className="rounded-xl border border-border bg-card p-3"
                >
                  <View className="flex-row justify-between gap-3">
                    <AppText variant="body" className="flex-1 font-medium">
                      {s.name}
                    </AppText>
                    {/* Priced 0 reads "Free", shown whether or not the
                        price is. */}
                    {s.price === 0 ? (
                      <AppText variant="muted">{t("serviceFree")}</AppText>
                    ) : s.show_price && s.price != null ? (
                      <AppText variant="muted">
                        {formatMoney(placeCurrency, s.price, {
                          trimZeroFraction: true,
                          locale,
                        })}
                        {s.price_unit ? ` / ${s.price_unit}` : ""}
                      </AppText>
                    ) : null}
                  </View>
                  {s.description ? (
                    <AppText variant="meta" className="mt-1">
                      {s.description}
                    </AppText>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}

          {/* Shop or menu (docs/architecture/shop.md) */}
          <PlaceShopSection placeId={place.id} />

          {/* What the place told its followers (business-tools.md) */}
          <UpdatesSection owner={{ placeId: place.id }} />

          {/* Photos */}
          {place.photos.length > 0 ? (
            <View className="gap-2">
              <SectionTitle>{t("photos")}</SectionTitle>
              <PhotoGallery photos={place.photos} />
            </View>
          ) : null}

          <PublisherSpotlightStrip
            publisherKind="place"
            publisherId={place.id}
            className="-mx-4"
          />

          {/* Questions people ask (Tools › Your page) */}
          <PageFaqSection ownerKind="place" ownerId={place.id} />

          {/* Reviews: a summary and the top few; "See all" opens the rest. */}
          <ReviewsPreviewSection subject={reviewSubject} />

          {/* Upcoming events (item 13) */}
          {upcomingEvents.length > 0 ? (
            <View className="gap-3">
              <SectionTitle>{t("upcomingEventsHere")}</SectionTitle>
              <FlatList
                horizontal
                data={upcomingEvents}
                keyExtractor={(e) => e.id}
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-3"
                renderItem={({ item }) => (
                  <View style={{ width: carouselCardWidth }}>
                    <EventCard event={item} />
                  </View>
                )}
              />
            </View>
          ) : null}

          {/* Similar places (item 13) */}
          {similarPlaces.length > 0 ? (
            <View className="gap-3">
              <SectionTitle>{t("similarPlaces")}</SectionTitle>
              <FlatList
                horizontal
                data={similarPlaces}
                keyExtractor={(p) => p.id}
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-3"
                renderItem={({ item }) => (
                  <View style={{ width: carouselCardWidth }}>
                    <PlaceCard place={item} />
                  </View>
                )}
              />
            </View>
          ) : null}

          {session && !runsPlace ? (
            <Pressable
              accessibilityRole="button"
              className="items-center py-2 active:opacity-60"
              onPress={() =>
                setReportTarget({
                  targetType: "place",
                  targetId: place.id,
                  label: place.name,
                })
              }
            >
              <AppText variant="caption" tone="muted" className="font-medium">
                {t("reportThisPlace")}
              </AppText>
            </Pressable>
          ) : null}
        </View>

        <PlacePromptHost placeId={place?.id} />

        <PlaceCheckInSheet
          open={scanOpen}
          onClose={() => setScanOpen(false)}
          onScanned={(scanned) => {
            setScanOpen(false);
            runCheckIn({ placeSlug: scanned.slug, code: scanned.code });
          }}
        />

        <ClaimPlaceSheet
          open={claimOpen}
          onClose={() => setClaimOpen(false)}
          placeId={place.id}
          placeName={place.name}
          mode={claimMode}
          retryAfter={
            claimMode === "dispute" && claimInvite.kind === "dispute"
              ? claimInvite.retryAfter
              : null
          }
        />

        <PlaceActionsSheet
          open={menuOpen}
          onClose={() => {
            handoff.cancel();
            setMenuOpen(false);
          }}
          onDismiss={handoff.onDismiss}
          actions={placeActions}
          onAction={onPlaceAction}
        />

        {directions.sheet}
        <ReportSheet
          open={reportTarget != null}
          onClose={() => setReportTarget(null)}
          targetType={reportTarget?.targetType ?? "place"}
          targetId={reportTarget?.targetId ?? place.id}
          label={reportTarget?.label ?? place.name}
        />

        <BookPlaceSheet
          open={bookOpen}
          onClose={() => setBookOpen(false)}
          placeId={place.id}
          placeName={place.name}
          services={place.services.map((s) => ({ id: s.id, name: s.name }))}
        />
      </ScrollView>

      {/* Sticky primary action — see the event screen: in the column under
          the ScrollView, padded clear of the home indicator by BottomBar. */}
      {canBook ? (
        <BottomBar>
          <View className="flex-row items-center gap-3">
            <View className="flex-1">
              <AppText variant="caption" numberOfLines={1}>
                {placeCategoryLabel(tc, place.place_category ?? {}) ||
                  t("place")}
              </AppText>
              <AppText variant="bodyStrong" numberOfLines={1}>
                {openStatus.label}
              </AppText>
            </View>
            <Button
              title={session ? t("book") : t("signInToBook")}
              leftIcon="calendar-outline"
              onPress={onBook}
              accessibilityHint={t("requestABookingWithThisPlace")}
            />
          </View>
        </BottomBar>
      ) : null}
    </View>
  );
}
