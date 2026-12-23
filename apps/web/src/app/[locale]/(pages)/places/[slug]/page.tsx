import { getPlaceBySlug } from "@/actions/getPlaceBySlug";
import { getPlaceUpcomingEvents } from "@/actions/getPlaceUpcomingEvents";
import { getQueriedPlaces } from "@/actions/getQueriedPlaces";
import GetTheAppLink from "@/components/atoms/GetTheAppLink";
import JsonLd from "@/components/atoms/JsonLd";
import StarRatingDisplay from "@/components/atoms/Rating";
import EventCard from "@/components/molecules/EventCard";
import LocationMapPreview from "@/components/molecules/LocationMapPreview";
import PhotoStrip from "@/components/molecules/PhotoStrip";
import SubscribeBell from "@/discovery/molecules/SubscribeBell";
import PlacePromptHost from "@/discovery/organisms/PlacePromptHost";
import { languageAlternates } from "@/i18n/alternates";
import PlaceViewLogger from "@/places/atoms/PlaceViewLogger";
import AddPlaceReviewButton from "@/places/molecules/AddPlaceReviewButton";
import AddPlaceToFavoriteButton from "@/places/molecules/AddPlaceToFavoriteButton";
import ClaimPlaceButton from "@/places/molecules/ClaimPlaceButton";
import PlaceCard from "@/places/molecules/PlaceCard";
import PlaceCheckIn from "@/places/molecules/PlaceCheckIn";
import PlaceMoreMenu from "@/places/molecules/PlaceMoreMenu";
import PlaceOpenStatusBadge from "@/places/molecules/PlaceOpenStatusBadge";
import PlaceOpeningHoursTable from "@/places/molecules/PlaceOpeningHoursTable";
import PlaceSpecialHoursList from "@/places/molecules/PlaceSpecialHoursList";
import PlaceWebsiteLink from "@/places/molecules/PlaceWebsiteLink";
import PlaceActionButtons from "@/places/organisms/PlaceActionButtons";
import { loadReviewPreview } from "@/reviews/loadReviews";
import ReviewsPreview from "@/reviews/organisms/ReviewsPreview";
import PlaceShopSection from "@/shop/buyer/organisms/PlaceShopSection";
import FollowButton from "@/spotlight/molecules/FollowButton";
import PublisherSpotlightGrid from "@/spotlight/organisms/PublisherSpotlightGrid";
import PageExtrasSection from "@/tools/organisms/PageExtrasSection";
import UpdatesSection from "@/tools/organisms/UpdatesSection";
import { cityAt, isIndexedAccount } from "@/utils/searchIndexing";
import VerifiedBadgePopover from "@/verification/molecules/VerifiedBadgePopover";
import { APP_STORE_LISTINGS } from "@abonten/core/brand/qrLinks";
import { placeCategoryLabel } from "@abonten/core/categoryLabels";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import {
  computePlaceOpenStatus,
  placeLocalNow,
} from "@abonten/core/computePlaceOpenStatus";
import { formatMoney } from "@abonten/core/formatMoney";
import { formatRating } from "@abonten/core/i18n/format";
import { asWkbHex, parseWKBHex } from "@abonten/core/parseWKBHex";
import { placeHasOwner } from "@abonten/core/placeOwner";
import {
  SPECIAL_HOURS_PUBLIC_DAYS,
  placeLocalDate,
  upcomingSpecialHours,
} from "@abonten/core/placeSpecialHours";
import { breadcrumbJsonLd, jsonLdGraph } from "@abonten/core/seo/jsonLd";
import { placeJsonLd } from "@abonten/core/seo/listingJsonLd";
import { cityPath, placePath } from "@abonten/core/seo/paths";
import { snippetText } from "@abonten/core/seo/snippet";
import { smartAppBanner } from "@abonten/core/social/appLinks";
import { getMarketOrDefault } from "@abonten/services/markets/marketConfig";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Suspense, cache } from "react";
import { FiGlobe, FiMapPin, FiPhone } from "react-icons/fi";
import { IoIosStar } from "react-icons/io";
import { IoLocationOutline, IoLogoWhatsapp } from "react-icons/io5";

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
// export const instant = false;

// Rendered for every visit, on purpose, like the event page (decision D7):
// a closure, a moderation decision or an edit shows on the next request.
// (It declared `revalidate = 60` and was dynamic all the same.)
export const dynamic = "force-dynamic";

// How far around a place to look for "Similar Places" -- matches
// getSimilarEvents.ts's 10km radius convention for the analogous "similar
// events" widget.
const SIMILAR_PLACES_RADIUS_KM = 10;
const SIMILAR_PLACES_LIMIT = 6;

type PlaceAddress = { full_address?: string };

// The metadata and the page read the same place: one database read per
// request (React cache), not two.
const loadPlace = cache((slug: string) => getPlaceBySlug(slug));

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const t = await getTranslations("places");
  const tc = await getTranslations("core");

  const { slug } = await params;
  const response = await loadPlace(slug);

  if (response.status >= 500) {
    throw new Error(`place lookup failed (${response.status})`);
  }
  // The segment layout has already answered with a 404 for a missing slug.
  if (response.status !== 200 || !response.data) {
    return { title: t("placeNotFound") };
  }

  const place = response.data;
  const categoryName =
    placeCategoryLabel(tc, place.place_category ?? {}) || undefined;
  const addressText = (place.address as PlaceAddress)?.full_address;
  const { eventLat, eventLng } = parseWKBHex(asWkbHex(place.location));
  const city = await cityAt(eventLat, eventLng);
  // "Republic Bar · Pub in Accra": what it is and where, as people search.
  const title = categoryName
    ? city
      ? t("metaTitleInCity", {
          name: place.name,
          category: categoryName,
          city: city.name,
        })
      : t("metaTitle", { name: place.name, category: categoryName })
    : place.name;
  const location = [categoryName, addressText].filter(Boolean).join(" · ");
  const description = snippetText(place.description) || location || undefined;
  const image =
    place.cover_public_id && place.cover_version
      ? buildCloudinaryUrl(place.cover_public_id, place.cover_version, {
          width: 1200,
          height: 630,
        })
      : undefined;

  const locale = await getLocale();
  const path = placePath(place.slug);
  return {
    title,
    description,
    alternates: languageAlternates(path, locale),
    // iPhone Safari: Get / Open the app on this place (social/appLinks.ts).
    itunes: smartAppBanner(path, APP_STORE_LISTINGS.ios) ?? undefined,
    ...(isIndexedAccount(place.owner_id)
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
  params: Promise<{ slug: string }>;
}) {
  const t = await getTranslations("places");
  const tc = await getTranslations("core");
  const locale = await getLocale();

  const { slug } = await params;

  const placeResponse = await loadPlace(slug);

  // Could not be read is not "does not exist": a 404 here would tell a
  // visitor, and a search engine, that the place is gone.
  if (placeResponse.status >= 500) {
    throw new Error(`place lookup failed (${placeResponse.status})`);
  }
  if (placeResponse.status !== 200 || !placeResponse.data) notFound();

  const place = placeResponse.data;
  const locationWkb = asWkbHex(place.location);
  const { eventLat: placeLat, eventLng: placeLng } = parseWKBHex(locationWkb);

  // Everything below depends on the place only, not on each other, so it is
  // asked for at once: one round trip after the place instead of three.
  const [
    market,
    upcomingEventsResponse,
    reviewPreview,
    similarPlacesResponse,
    city,
    tn,
  ] = await Promise.all([
    // Service prices are in the place's market currency.
    getMarketOrDefault(
      (place as { country_code?: string | null }).country_code ?? null,
    ),
    getPlaceUpcomingEvents(place.id),
    // The reviews block: summary + the three most helpful ("See all"
    // opens /places/<slug>/reviews).
    loadReviewPreview("place", place.id),
    // The nearest places of the same category, asked for as that. (It
    // used to be "the 20 nearest places of any kind, then keep this
    // category", which in a busy street found none.) One more than shown:
    // this place is its own nearest.
    getQueriedPlaces({
      categoryId: place.category_id,
      lat: placeLat,
      lng: placeLng,
      maxDistanceKm: SIMILAR_PLACES_RADIUS_KM,
      pageSize: SIMILAR_PLACES_LIMIT + 1,
    }),
    // The market city the pin is in, for the address and the breadcrumb.
    cityAt(placeLat, placeLng),
    getTranslations("navigation"),
  ]);
  const placeCurrency = market.defaultCurrency;
  const similarPlaces = (
    similarPlacesResponse.status === 200 ? similarPlacesResponse.data : []
  )
    .filter((p) => p.id !== place.id)
    .slice(0, SIMILAR_PLACES_LIMIT);

  const categoryName =
    placeCategoryLabel(tc, place.place_category ?? {}) || t("placeKind");
  const fullAddress =
    (place.address as PlaceAddress)?.full_address ?? t("addressNotSpecified");
  const placeTimeZone = (place as { timezone?: string | null }).timezone;
  const openStatus = computePlaceOpenStatus(
    { t: tc, locale },
    place.openingHours,
    place.temporary_status,
    new Date(),
    placeTimeZone,
    place.specialHours,
  );
  // Holidays and other special dates of the next 30 days, on its calendar.
  const upcomingSpecial = upcomingSpecialHours(
    place.specialHours,
    new Date(),
    placeTimeZone,
  );
  const galleryPhotos = place.photos ?? [];
  const services = place.services ?? [];
  const upcomingEvents =
    upcomingEventsResponse.status === 200 ? upcomingEventsResponse.data : [];

  // What search engines read: the business and Home › city › place.
  const structuredData = isIndexedAccount(place.owner_id)
    ? jsonLdGraph([
        placeJsonLd(
          { ...place, lat: placeLat, lng: placeLng },
          { city: city?.name },
        ),
        breadcrumbJsonLd([
          { name: tn("home"), path: "/" },
          ...(city?.launched
            ? [{ name: city.name, path: cityPath(city.slug) }]
            : []),
          { name: place.name, path: placePath(place.slug) },
        ]),
      ])
    : null;

  return (
    <div className="bg-background">
      {structuredData ? <JsonLd data={structuredData} /> : null}
      <PlaceViewLogger placeId={place.id} />
      <PlacePromptHost placeId={place.id} />

      {/* Hero Section */}
      <div className="relative h-72 md:h-[500px] bg-muted">
        <Image
          src={buildCloudinaryUrl(place.cover_public_id, place.cover_version, {
            width: 1280,
            height: 500,
          })}
          alt={place.name}
          fill
          className="object-cover object-center"
          priority
          sizes="(max-width: 768px) 100vw, 80vw"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-overlay/80 via-overlay/40 to-transparent" />

        <div className="absolute bottom-0 left-0 right-0 p-3 md:p-8 space-y-1.5 md:space-y-4">
          <div className="flex items-start justify-between gap-2 md:gap-3">
            <h1 className="text-xl md:text-4xl lg:text-5xl font-bold text-white drop-shadow-2xl line-clamp-2">
              {place.name}
            </h1>
            {/* On phones the actions sit in the photo's top corner, away
                from the name, so a long name keeps the full width. */}
            <div className="text-white shrink-0 flex items-center gap-1 md:gap-2 absolute right-3 top-3 md:static md:mt-2">
              {/* Only where nobody runs the place; elsewhere the "…"
                  holds the quiet "I own this business". */}
              <ClaimPlaceButton
                placeId={place.id}
                placeName={place.name}
                ownerId={place.owner_id}
                claimed={place.claimed}
                owner={place.owner}
              />
              <AddPlaceToFavoriteButton placeId={place.id} compact />
              <FollowButton
                kind="place"
                targetId={place.id}
                ownerId={place.owner_id}
                label={place.name}
                variant="overlay"
                className="px-2.5 py-1 text-xs md:text-sm"
              />
              <SubscribeBell
                kind="place"
                targetId={place.id}
                ownerId={place.owner_id}
                label={place.name}
                compact
                className="border-white/40 bg-black/20 text-white hover:bg-black/30"
              />
              <PlaceMoreMenu
                placeId={place.id}
                placeName={place.name}
                ownerId={place.owner_id}
                claimed={place.claimed}
                owner={place.owner}
              />
            </div>
          </div>

          {/* Wraps onto multiple lines on mobile instead of scrolling
              sideways, so the rating chip is always visible and the banner
              can't cause page-level horizontal scroll. The full 5-star glyph
              row is desktop-only; on mobile a single star + the numeric
              rating carries the same information in far less width. */}
          <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
            <span className="px-2 py-1 md:px-4 md:py-2 bg-black/20 backdrop-blur-sm rounded-full text-white text-xs md:text-base">
              {categoryName}
            </span>
            {place.verified && (
              <span className="px-2 py-1 md:px-4 md:py-2 bg-black/20 backdrop-blur-sm rounded-full text-xs md:text-base">
                <VerifiedBadgePopover subjectType="place" />
              </span>
            )}
            <span className="px-2 py-1 md:px-4 md:py-2 bg-black/20 backdrop-blur-sm rounded-full text-xs md:text-base">
              <PlaceOpenStatusBadge status={openStatus} />
            </span>
            {/* Until someone reviews it the place is "New", not "0.0". */}
            {place.reviewCount > 0 ? (
              <span className="px-2 py-1 md:px-4 md:py-2 bg-black/20 backdrop-blur-sm rounded-full text-white flex items-center gap-1 md:gap-1.5 text-xs md:text-base">
                <IoIosStar
                  aria-hidden
                  className="text-primary text-sm md:hidden"
                />
                <span className="hidden md:flex">
                  <StarRatingDisplay rating={place.avgRating} />
                </span>
                <span className="tabular-nums">
                  {formatRating(place.avgRating, locale)} ({place.reviewCount})
                </span>
              </span>
            ) : (
              <span className="px-2 py-1 md:px-4 md:py-2 bg-black/20 backdrop-blur-sm rounded-full text-white text-xs md:text-base">
                {t("newText")}
              </span>
            )}
          </div>

          <div className="flex items-start gap-1.5 md:gap-2 text-white/90 text-xs md:text-base max-w-2xl">
            <IoLocationOutline className="mt-0.5 flex-shrink-0" />
            <span className="line-clamp-1 md:line-clamp-none">
              {fullAddress}
            </span>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-2 lg:px-8 py-8 md:py-12">
        <div className="md:grid lg:grid-cols-3 gap-6 md:gap-8 flex flex-col mb-5">
          <div className="lg:col-span-2 space-y-6 md:space-y-8">
            {/* Opened from the place's check-in QR code (?visit=CODE). */}
            <Suspense fallback={null}>
              <PlaceCheckIn
                placeId={place.id}
                placeName={place.name}
                ownerId={place.owner_id}
              />
            </Suspense>

            {/* Primary Actions */}
            <div className="bg-card text-card-foreground rounded-xl p-4 md:p-6 shadow-sm">
              <PlaceActionButtons
                placeId={place.id}
                placeName={place.name}
                ownerId={place.owner_id}
                hasOwner={placeHasOwner(place.owner)}
                claimed={place.claimed}
                owner={place.owner}
                location={locationWkb}
                phone={place.phone}
                whatsapp={place.whatsapp}
                services={services}
              />
              {/* Android phones only (an iPhone has Safari's banner). */}
              <GetTheAppLink path={placePath(place.slug)} className="mt-3" />
            </div>

            {/* About */}
            <div className="bg-card text-card-foreground rounded-xl p-4 md:p-6 shadow-sm">
              <h2 className="text-lg md:text-xl font-semibold mb-3 md:mb-4 text-card-foreground">
                {t("about")}
              </h2>
              <p className="text-muted-foreground leading-relaxed text-sm md:text-base whitespace-pre-line">
                {place.description}
              </p>
            </div>

            {/* What the place told its followers lately (hidden while
                announcements are off for the visitor or there are none) */}
            <UpdatesSection placeId={place.id} />

            {/* Opening Hours */}
            <div className="bg-card text-card-foreground rounded-xl p-4 md:p-6 shadow-sm">
              <h2 className="text-lg md:text-xl font-semibold mb-3 md:mb-4 text-card-foreground">
                {t("openingHours")}
              </h2>
              <PlaceOpeningHoursTable
                openingHours={place.openingHours}
                today={placeLocalNow(new Date(), placeTimeZone).dow}
              />
              {upcomingSpecial.length > 0 && (
                <div className="mt-4 space-y-2">
                  <h3 className="text-sm font-semibold text-card-foreground">
                    {t("specialHoursComingUp", {
                      days: SPECIAL_HOURS_PUBLIC_DAYS,
                    })}
                  </h3>
                  <PlaceSpecialHoursList
                    rows={upcomingSpecial}
                    today={placeLocalDate(new Date(), placeTimeZone)}
                  />
                </div>
              )}
            </div>

            {/* Services */}
            {services.length > 0 && (
              <div className="bg-card text-card-foreground rounded-xl p-4 md:p-6 shadow-sm">
                <h2 className="text-lg md:text-xl font-semibold mb-3 md:mb-4 text-card-foreground">
                  {t("services")}
                </h2>
                <div className="space-y-4">
                  {services.map(
                    (service: {
                      id: string;
                      name: string;
                      description: string | null;
                      price: number | null;
                      price_unit: string | null;
                      show_price: boolean;
                    }) => (
                      <div
                        key={service.id}
                        className="flex items-start justify-between gap-4 pb-4 border-b border-border last:border-0 last:pb-0"
                      >
                        <div>
                          <h3 className="font-medium text-card-foreground">
                            {service.name}
                          </h3>
                          {service.description && (
                            <p className="text-sm text-muted-foreground mt-1">
                              {service.description}
                            </p>
                          )}
                        </div>
                        {/* A service priced 0 is free, whether or not the
                            owner shows prices. */}
                        {service.price === 0 ? (
                          <span className="shrink-0 font-medium text-card-foreground">
                            {t("serviceFree")}
                          </span>
                        ) : (
                          service.show_price &&
                          service.price != null && (
                            <span className="shrink-0 font-medium text-card-foreground">
                              {formatMoney(placeCurrency, service.price, {
                                trimZeroFraction: true,
                                locale,
                              })}
                              {service.price_unit
                                ? ` / ${service.price_unit}`
                                : ""}
                            </span>
                          )
                        )}
                      </div>
                    ),
                  )}
                </div>
              </div>
            )}

            {/* Shop or menu (hidden while off for the visitor or empty) */}
            <PlaceShopSection placeId={place.id} />

            {/* The place's links and common questions (hidden while the
                tool is off for the visitor or there are none) */}
            <PageExtrasSection ownerKind="place" ownerId={place.id} />

            {/* Photos */}
            {galleryPhotos.length > 0 && (
              <div className="bg-card text-card-foreground rounded-xl p-4 md:p-6 shadow-sm">
                <h2 className="text-lg md:text-xl font-semibold mb-3 md:mb-4 text-card-foreground">
                  {t("photos")}
                </h2>
                <PhotoStrip
                  photos={galleryPhotos.map(
                    (photo: {
                      id: string;
                      public_id: string;
                      version: string;
                    }) => ({
                      id: photo.id,
                      public_id: photo.public_id,
                      version: photo.version,
                      alt: t("photo", { name: place.name }),
                    }),
                  )}
                />
              </div>
            )}

            {/* Spotlight (hidden while off for the visitor or empty) */}
            <PublisherSpotlightGrid
              publisherKind="place"
              publisherId={place.id}
              title={t("spotlight")}
              hideWhenEmpty
            />

            {/* Reviews */}
            <ReviewsPreview
              subject={{
                kind: "place",
                id: place.id,
                slug: place.slug,
                title: place.name,
                ownerId: place.owner_id,
              }}
              initialSummary={reviewPreview.summary}
              initialReviews={reviewPreview.reviews}
              addReviewButton={
                <AddPlaceReviewButton
                  placeId={place.id}
                  ownerId={place.owner_id}
                />
              }
            />
          </div>

          {/* Sidebar */}
          <div className="space-y-4 md:space-y-6">
            {/* Location */}
            <div className="bg-card text-card-foreground p-4 md:p-6 rounded-xl shadow-sm">
              <div className="flex items-center gap-1 md:gap-4 mb-3 md:mb-4">
                <FiMapPin className="text-xl md:text-2xl text-foreground" />
                <h3 className="text-lg font-medium">{t("location")}</h3>
              </div>
              <p className="text-muted-foreground mb-4 text-sm md:text-base">
                {fullAddress}
              </p>
              <LocationMapPreview location={locationWkb} label={fullAddress} />
            </div>

            {/* Contact */}
            {(place.phone || place.whatsapp || place.website_url) && (
              <div className="bg-card text-card-foreground p-4 md:p-6 rounded-xl shadow-sm space-y-3">
                <h3 className="text-lg font-medium">{t("contact")}</h3>

                {place.phone && (
                  <a
                    href={`tel:${place.phone}`}
                    className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <FiPhone /> {place.phone}
                  </a>
                )}

                {place.whatsapp && (
                  <a
                    href={`https://wa.me/${place.whatsapp.replace(/\D/g, "")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <IoLogoWhatsapp /> {place.whatsapp}
                  </a>
                )}

                {place.website_url && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <FiGlobe className="shrink-0" />
                    <PlaceWebsiteLink
                      placeId={place.id}
                      websiteUrl={place.website_url}
                      className="hover:text-foreground hover:underline transition-colors truncate"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Upcoming Events */}
        <div className="mb-10">
          <h2 className="font-semibold text-lg mb-3">{t("upcomingEvents")}</h2>
          {upcomingEvents.length > 0 ? (
            <ul className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-x-2 gap-y-3">
              {upcomingEvents.map((event, index) => (
                <EventCard key={event.id} {...event} priority={index < 4} />
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-sm">
              {t("noUpcomingEventsHere")}
            </p>
          )}
        </div>

        {/* Similar Places */}
        {similarPlaces.length > 0 && (
          <div>
            <h2 className="font-semibold text-lg mb-3">{t("similarPlaces")}</h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-2 gap-y-3">
              {similarPlaces.map((similarPlace, index) => (
                <PlaceCard
                  key={similarPlace.id}
                  {...similarPlace}
                  priority={index < 3}
                />
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
