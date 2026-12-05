import { usePlacesAutocomplete } from "@/features/discovery/usePlacesAutocomplete";
import { useEventCreate } from "@/features/events/useEventCreate";
import {
  useEventDraft,
  useSaveEventDraft,
} from "@/features/events/useEventDrafts";
import { useUploadProgress } from "@/features/uploads/useUploadProgress";
import { api } from "@/lib/api";
import { TIME_RE, combineDateAndTime, hhmm, isoDate } from "@/lib/datetime";
import { uuidv4 } from "@/lib/uuid";
import type {
  EventCreateBody,
  EventCreateResult,
  EventDraftPayload,
  SaveEventDraftResult,
} from "@abonten/api-client";
import {
  bookDirectlyProblemMessage,
  readBookDirectly,
} from "@abonten/core/bookDirectly";
import type { GroupDiscountTier } from "@abonten/core/checkoutPricing";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import { eventCategoriesAndTypes } from "@abonten/core/eventCategoriesAndTypes";
import {
  validateSingleDateRange,
  validateSpecificDates,
} from "@abonten/core/eventDateValidation";
import {
  DEFAULT_SALES_CLOSE,
  salesCloseChoice,
  salesCloseFromChoice,
  salesCloseRequestValue,
} from "@abonten/core/eventPurchaseEligibility";
import {
  MAX_TICKET_ADMITS,
  groupDiscountTiersProblem,
  groupPricingProblemMessage,
  sortGroupDiscountTiers,
} from "@abonten/core/groupPricing";
import type { CoreTranslator } from "@abonten/core/i18n/translator";
import {
  type TicketAmountMode,
  openAmountRangeProblem,
  openAmountRangeProblemMessage,
} from "@abonten/core/openAmountTickets";
import {
  DEFAULT_REFUND_POLICY,
  refundPolicyChoice,
  refundPolicyFromChoice,
  refundPolicyRequestFields,
} from "@abonten/core/refundPolicy";
import {
  ticketCapacityHint,
  ticketCapacityProblem,
} from "@abonten/core/ticketCapacity";
import {
  paidTierProblem,
  ticketTierProblemMessage,
} from "@abonten/core/ticketTiers";
import {
  normalizeTicketTypeNote,
  ticketTypeNotesProblemMessage,
} from "@abonten/core/ticketTypeNote";
import { wallClockString } from "@abonten/core/time/timeZone";
import { getEventSchema } from "@abonten/validation/eventSchema";
import { useQuery } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { useEffect, useMemo, useRef, useState } from "react";

import { useToast } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";

// All state, validation and submit logic for the native event-creation
// wizard — the mobile echo of the web useEventUploadForm hook. Publishes an
// event, and (WP-4g-2) saves / resumes a draft against the same
// drafts/event_drafts rows the web saveEventDraft action writes.
//
// Venue: like the web form's PlaceSearchSelect, the Location step can pin
// the event to one of the organizer's own Abonten Places (`venuePlace`),
// which fills the address + coordinates and sends `placeId` so the event
// appears under "Upcoming events here" on that place's page. Opened from
// Manage Place › "Add an event here", the place is pre-selected. Every
// event created from this wizard used to send `placeId: null`, so a place
// owner's own events never showed on their place.

const isRemote = (uri: string | null): boolean =>
  !!uri && /^https?:/i.test(uri);

const splitIso = (iso: string): { date: string; time: string } => {
  const d = new Date(iso);
  return { date: isoDate(d), time: hhmm(d) };
};

const EVENT_MESSAGES = {
  titleRequired: "giveYourEventATitle",
  titleTooLong: "thatTitleIsTooLongMax",
  descriptionRequired: "addADescription",
  invalidUrl: "enterAValidWebsiteUrl",
  priceNotNumber: "priceMustBeANumber",
  priceNegative: "priceCanTBeNegative",
  capacityNotNumber: "capacityMustBeANumber",
  capacityNotWhole: "capacityMustBeAWholeNumber",
  capacityMustBePositive: "capacityMustBeGreaterThanZero",
};

export type ScheduleMode = "single" | "specific";
export type TicketMode = "free" | "single" | "multiple" | "book_direct";

// Each editable-list row carries a stable `id` (generated on add) so React
// keys survive reordering/removal — the values themselves aren't unique.
export type OccurrenceDraft = {
  id: string;
  dateIso: string;
  start: string;
  end: string;
};
export type TicketTier = {
  id: string;
  name: string;
  price: string;
  /** Purchases on sale (a Couple counts once); "" = no limit. */
  quantity: string;
  /** People one purchase admits (a Couple: "2"). */
  admits: string;
  /** What the ticket includes ("Kids: ages 3–12"); "" = no note. */
  description: string;
  /**
   * "open": the buyer chooses the amount from minAmount to maxAmount in
   * steps of amountStep (@abonten/core/openAmountTickets); the price field
   * is not used. Absent = "fixed".
   */
  amountMode?: TicketAmountMode;
  minAmount?: string;
  maxAmount?: string;
  amountStep?: string;
};
/** An automatic group price being edited ("10" tickets, "10" % off). */
export type GroupPriceDraft = {
  id: string;
  minTickets: string;
  percentOff: string;
};

/** People one purchase of a tier admits: 1 unless a whole number 2–20. */
export function admitsOf(tier: Pick<TicketTier, "admits">): number {
  const n = Number(tier.admits);
  return Number.isInteger(n) && n >= 1 && n <= MAX_TICKET_ADMITS ? n : 1;
}

const amountNumber = (text: string | undefined): number | null => {
  const trimmed = (text ?? "").trim();
  if (trimmed === "") return null;
  const n = Number(trimmed.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

/**
 * How a tier is priced, as the server takes it: fixed, or an amount the
 * buyer chooses (its price is then the lowest amount, one person a ticket).
 */
export function tierAmountFields(tier: TicketTier): {
  amountMode: TicketAmountMode;
  minAmount: number | null;
  maxAmount: number | null;
  amountStep: number | null;
} {
  if (tier.amountMode !== "open") {
    return {
      amountMode: "fixed",
      minAmount: null,
      maxAmount: null,
      amountStep: null,
    };
  }
  return {
    amountMode: "open",
    minAmount: amountNumber(tier.minAmount),
    maxAmount: amountNumber(tier.maxAmount),
    amountStep: amountNumber(tier.amountStep),
  };
}

/** What is wrong with an open tier's range, worded, or null. */
export function tierAmountProblem(
  tc: CoreTranslator,
  tier: TicketTier,
  currency: string | null,
): string | null {
  if (tier.amountMode !== "open") return null;
  const fields = tierAmountFields(tier);
  const problem = openAmountRangeProblem(
    {
      minAmount: fields.minAmount ?? undefined,
      maxAmount: fields.maxAmount ?? undefined,
      amountStep: fields.amountStep ?? undefined,
    },
    currency ?? "",
  );
  return problem ? openAmountRangeProblemMessage(tc, problem) : null;
}

/** A tier's editor fields from a stored ticket type (draft or server). */
export function tierAmountDraft(type: {
  amountMode?: string | null;
  amount_mode?: string | null;
  minAmount?: number | null;
  min_amount?: number | null;
  maxAmount?: number | null;
  max_amount?: number | null;
  amountStep?: number | null;
  amount_step?: number | null;
}): Pick<TicketTier, "amountMode" | "minAmount" | "maxAmount" | "amountStep"> {
  const open = (type.amountMode ?? type.amount_mode) === "open";
  const text = (n: number | null | undefined) => (n == null ? "" : String(n));
  return open
    ? {
        amountMode: "open",
        minAmount: text(type.minAmount ?? type.min_amount),
        maxAmount: text(type.maxAmount ?? type.max_amount),
        amountStep: text(type.amountStep ?? type.amount_step),
      }
    : { amountMode: "fixed" };
}
export type PromoDraft = {
  id: string;
  promoCode: string;
  discount: string;
  maximumUse: string;
  expiryIso: string;
};

export type EventWizardTextErrors = Partial<
  Record<"title" | "description" | "website_url" | "capacity", string>
>;

export type VenuePlace = {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
};

export function useEventWizard(
  resumeDraftId?: string,
  options: { preselectedPlace?: VenuePlace | null } = {},
) {
  const t = useTranslations("events");
  const tc = useTranslations("core");

  const toast = useToast();
  const autocomplete = usePlacesAutocomplete();
  const create = useEventCreate();
  const saveDraftMutation = useSaveEventDraft();
  const draftQuery = useEventDraft(resumeDraftId);
  // Flyer uploads are the slow part of both Publish and Save-as-draft; the
  // wizard owns one progress state so the screen can show a real bar
  // instead of a spinner that says nothing.
  const uploadProgress = useUploadProgress();

  const clientRequestId = useRef(uuidv4()).current;
  const eventSchema = useMemo(
    () =>
      getEventSchema(
        Object.fromEntries(
          Object.entries(EVENT_MESSAGES).map(([name, key]) => [name, t(key)]),
        ) as typeof EVENT_MESSAGES,
      ),
    [t],
  );

  // Draft tracking: `currentDraftId` becomes set after the first save (or is
  // seeded when resuming); `draftUpdatedAt` feeds the optimistic-concurrency
  // check; `savedFlyerUri` is the flyer URI already persisted, so an
  // unchanged flyer isn't re-uploaded on every save.
  const [currentDraftId, setCurrentDraftId] = useState<string | undefined>(
    resumeDraftId,
  );
  const draftUpdatedAt = useRef<string | undefined>(undefined);
  const savedFlyerUri = useRef<string | null>(null);
  // The resumed draft's already-uploaded flyer, reused on Publish instead of
  // trying to re-upload a Cloudinary URL.
  const resumedFlyer = useRef<{ publicId: string; version: string } | null>(
    null,
  );
  const hydratedRef = useRef(false);

  const [step, setStep] = useState(0);

  // basics
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [website, setWebsite] = useState("");
  const [capacity, setCapacity] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [types, setTypes] = useState<string[]>([]);
  const [requireRegistration, setRequireRegistration] = useState(false);
  // The refund policy, as a choice (@abonten/core/refundPolicy).
  const [refundPolicy, setRefundPolicy] = useState(
    refundPolicyChoice(DEFAULT_REFUND_POLICY),
  );
  // When online sales close, as a choice
  // (@abonten/core/eventPurchaseEligibility).
  const [salesClose, setSalesClose] = useState(
    salesCloseChoice(DEFAULT_SALES_CLOSE),
  );
  const [textErrors, setTextErrors] = useState<EventWizardTextErrors>({});

  // flyer — the picked source dimensions ride along so the in-app
  // crop/rotate/flip editor (ImageCropModal) can be re-opened on it.
  const [flyerUri, setFlyerUri] = useState<string | null>(null);
  const [flyerSize, setFlyerSize] = useState<{ w: number; h: number } | null>(
    null,
  );

  // schedule
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>("single");
  // Within a single-event schedule: one calendar day, or an explicit
  // start-day → end-day span. "single" leaves rangeEnd null and the
  // schedule builder falls back to rangeStart for the end date.
  const [dateMode, setDateMode] = useState<"single" | "range">("single");
  const [rangeStart, setRangeStart] = useState<string | null>(null);
  const [rangeEnd, setRangeEnd] = useState<string | null>(null);
  const [rangeStartTime, setRangeStartTime] = useState("18:00");
  const [rangeEndTime, setRangeEndTime] = useState("22:00");
  const [occurrences, setOccurrences] = useState<OccurrenceDraft[]>([]);

  // location
  const [address, setAddress] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  // The venue decides the market: the currency prices are entered in and
  // the zone the times are read in (same resolver the server saves with).
  const venueMarket = useQuery({
    queryKey: ["listing-market", coords?.lat, coords?.lng],
    queryFn: () =>
      api.markets.at({
        lat: coords?.lat as number,
        lng: coords?.lng as number,
      }),
    enabled: coords !== null,
    staleTime: 10 * 60 * 1000,
  });
  const CURRENCY = venueMarket.data?.data?.currency ?? null;
  const venueMarketMessage =
    venueMarket.data && venueMarket.data.status !== 200
      ? (venueMarket.data.message ?? null)
      : null;
  const venueTimeZone = venueMarket.data?.data?.timeZone ?? null;

  const [resolvingLocation, setResolvingLocation] = useState(false);
  // The Abonten Place this event happens at, if any (see the header note).
  const [venuePlace, setVenuePlaceState] = useState<VenuePlace | null>(null);
  const preselectApplied = useRef(false);

  // tickets
  const [ticketMode, setTicketMode] = useState<TicketMode>("single");
  const [ticketPrice, setTicketPrice] = useState("");
  const [ticketQuantity, setTicketQuantity] = useState("");
  const [tiers, setTiers] = useState<TicketTier[]>([]);
  // Booked directly with the organizer (docs/architecture/book-directly.md).
  const [bookingUrl, setBookingUrl] = useState("");
  const [bookingPriceFrom, setBookingPriceFrom] = useState("");

  // promo codes
  const [promos, setPromos] = useState<PromoDraft[]>([]);

  // automatic group prices (docs/architecture/group-tickets-and-prices.md)
  const [groupPrices, setGroupPrices] = useState<GroupPriceDraft[]>([]);

  const categoryTypes = useMemo(
    () =>
      eventCategoriesAndTypes.find((c) => c.category === category)?.types ?? [],
    [category],
  );

  function toggleType(t: string) {
    setTypes((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t],
    );
  }

  function selectCategory(c: string) {
    setCategory(c);
    // Drop any previously-picked types that don't belong to the new category.
    const allowed = new Set(
      eventCategoriesAndTypes.find((x) => x.category === c)?.types ?? [],
    );
    setTypes((prev) => prev.filter((t) => allowed.has(t)));
  }

  function clearTextError(key: keyof EventWizardTextErrors) {
    setTextErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function validateText(): boolean {
    const capNum = capacity.trim() === "" ? undefined : Number(capacity.trim());
    const result = eventSchema.safeParse({
      title,
      description,
      website_url: website,
      capacity: capNum,
    });
    if (result.success) {
      setTextErrors({});
      return true;
    }
    const next: EventWizardTextErrors = {};
    for (const issue of result.error.issues) {
      const key = issue.path[0] as keyof EventWizardTextErrors;
      if (key && !next[key]) next[key] = issue.message;
    }
    setTextErrors(next);
    return false;
  }

  function validateBasics(): boolean {
    if (!validateText()) return false;
    if (!category) {
      toast.error(t("pickACategory"), {
        description: t("chooseTheCategoryThatFitsBest"),
      });
      return false;
    }
    if (types.length === 0) {
      toast.error(t("pickAtLeastOneType"), {
        description: t("addOneOrMoreEventTypes"),
      });
      return false;
    }
    return true;
  }

  // location — same three paths as the place wizard
  function applyLocation(lat: number, lng: number, label: string) {
    setAddress(label);
    setCoords({ lat, lng });
    autocomplete.fill(label);
    autocomplete.clear();
  }

  async function pickSuggestion(placeId: string) {
    setVenuePlaceState(null);
    setResolvingLocation(true);
    const resolved = await autocomplete.resolvePlace(placeId);
    setResolvingLocation(false);
    if (!resolved) {
      toast.error(t("couldnTUseThatLocation"), {
        description: t("pleaseTryAnotherSuggestionOrType"),
      });
      return;
    }
    applyLocation(resolved.lat, resolved.lng, resolved.address);
  }

  async function useCurrentLocation() {
    setVenuePlaceState(null);
    setResolvingLocation(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        toast.error(t("locationAccessNeeded"), {
          description: t("allowLocationAccessToUseYour"),
        });
        return;
      }
      const pos = await Location.getCurrentPositionAsync({});
      const [place] = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
      const label = place
        ? [place.name, place.street, place.city, place.region, place.country]
            .filter(Boolean)
            .join(", ")
        : `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`;
      applyLocation(pos.coords.latitude, pos.coords.longitude, label);
    } catch {
      toast.error(t("couldnTGetYourLocation"), {
        description: t("pleaseTryAgainOrTypeThe"),
      });
    } finally {
      setResolvingLocation(false);
    }
  }

  // Pinning a venue fills the address from the place; changing the address
  // any other way (typing, map, GPS) unpins it, so the two can never
  // disagree — same rule as the web form's clearSelectedPlace.
  function setVenuePlace(place: VenuePlace | null) {
    setVenuePlaceState(place);
    if (place) {
      setAddress(place.address);
      autocomplete.fill(place.address);
      autocomplete.clear();
      setCoords({ lat: place.lat, lng: place.lng });
    }
  }

  const preselectedPlace = options.preselectedPlace ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the preselected venue is applied exactly once, by id; setVenuePlace is a stable closure over state setters
  useEffect(() => {
    if (!preselectedPlace || preselectApplied.current) return;
    preselectApplied.current = true;
    setVenuePlace(preselectedPlace);
  }, [preselectedPlace?.id]);

  function setMapLocation(loc: { lat: number; lng: number; label: string }) {
    setVenuePlaceState(null);
    applyLocation(loc.lat, loc.lng, loc.label);
  }

  // Returns the freshly-picked local asset so the caller can open the
  // in-app editor on it; no OS crop UI (the editor does crop/rotate/flip).
  async function pickFlyer(): Promise<{
    uri: string;
    width: number;
    height: number;
  } | null> {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      toast.error(t("photoAccessNeeded"), {
        description: t("allowPhotoAccessToPickAn"),
      });
      return null;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 1,
    });
    const asset = picked.canceled ? null : picked.assets?.[0];
    if (!asset) return null;
    setFlyerUri(asset.uri);
    setFlyerSize({ w: asset.width ?? 0, h: asset.height ?? 0 });
    return {
      uri: asset.uri,
      width: asset.width ?? 0,
      height: asset.height ?? 0,
    };
  }

  // Commit the editor's baked result.
  function setFlyer(uri: string, w: number, h: number) {
    setFlyerUri(uri);
    setFlyerSize({ w, h });
  }

  // --- draft: hydrate on resume ------------------------------------
  // biome-ignore lint/correctness/useExhaustiveDependencies: one-shot hydration guarded by hydratedRef; the setters are stable
  useEffect(() => {
    if (hydratedRef.current) return;
    if (!resumeDraftId || draftQuery.data?.status !== 200) return;
    hydratedRef.current = true;

    const detail = draftQuery.data.data;
    const p = detail.payload;
    draftUpdatedAt.current = detail.updatedAt;

    if (p.title) setTitle(p.title);
    if (p.description) setDescription(p.description);
    if (p.websiteUrl) setWebsite(p.websiteUrl);
    if (p.capacity != null) setCapacity(String(p.capacity));
    if (p.category) setCategory(p.category);
    if (p.types?.length) setTypes(p.types);
    if (p.requireRegistration != null)
      setRequireRegistration(p.requireRegistration);
    if (p.refundPolicy && refundPolicyFromChoice(p.refundPolicy))
      setRefundPolicy(p.refundPolicy);
    if (p.salesClose && salesCloseFromChoice(p.salesClose) !== "invalid")
      setSalesClose(p.salesClose);

    if (detail.flyerPublicId && detail.flyerVersion) {
      const url = buildCloudinaryUrl(
        detail.flyerPublicId,
        detail.flyerVersion,
        { width: 800 },
      );
      setFlyerUri(url);
      savedFlyerUri.current = url;
      resumedFlyer.current = {
        publicId: detail.flyerPublicId,
        version: detail.flyerVersion,
      };
    }

    if (p.dateType === "specific") {
      setScheduleMode("specific");
      if (p.multipleDates?.length) {
        setOccurrences(
          p.multipleDates.map((d) => {
            const s = splitIso(d.start);
            return {
              id: uuidv4(),
              dateIso: s.date,
              start: s.time,
              end: splitIso(d.end).time,
            };
          }),
        );
      }
    } else if (p.singleDateRange?.from) {
      setScheduleMode("single");
      const from = splitIso(p.singleDateRange.from);
      setRangeStart(from.date);
      setRangeStartTime(from.time);
      if (p.singleDateRange.to) {
        const to = splitIso(p.singleDateRange.to);
        setRangeEndTime(to.time);
        // Only a genuine multi-day span makes this a "range"; a same-day
        // draft round-trips back to the simpler single-date picker.
        if (to.date !== from.date) {
          setDateMode("range");
          setRangeEnd(to.date);
        }
      }
    }

    if (p.address) {
      setAddress(p.address);
      autocomplete.fill(p.address);
    }
    if (p.latitude != null && p.longitude != null)
      setCoords({ lat: p.latitude, lng: p.longitude });

    if (
      p.ticket === "free" ||
      p.ticket === "single" ||
      p.ticket === "multiple" ||
      p.ticket === "book_direct"
    )
      setTicketMode(p.ticket);
    if (p.bookingUrl) setBookingUrl(p.bookingUrl);
    if (p.bookingPriceFrom != null)
      setBookingPriceFrom(String(p.bookingPriceFrom));
    if (p.singleTicket != null) setTicketPrice(String(p.singleTicket));
    if (p.singleTicketQuantity != null)
      setTicketQuantity(String(p.singleTicketQuantity));
    if (p.multipleTickets?.length) {
      setTiers(
        p.multipleTickets.map((t) => ({
          id: uuidv4(),
          name: t.category ?? "",
          price: String(t.price),
          quantity: t.quantity != null ? String(t.quantity) : "",
          admits: String(t.admits ?? 1),
          description: t.description ?? "",
          ...tierAmountDraft(t),
        })),
      );
    }
    if (p.groupDiscounts?.length) {
      setGroupPrices(
        p.groupDiscounts.map((g) => ({
          id: uuidv4(),
          minTickets: String(g.minTickets),
          percentOff: String(g.percentOff),
        })),
      );
    }
    if (p.promoCodes?.length) {
      setPromos(
        p.promoCodes.map((c) => ({
          id: uuidv4(),
          promoCode: c.promoCode,
          discount: String(c.discount),
          maximumUse: String(c.maximumUse),
          expiryIso: c.expiryDate,
        })),
      );
    }
  }, [resumeDraftId, draftQuery.data]);

  // --- draft: build payload from current state --------------------
  function buildDraftPayload(): EventDraftPayload {
    const capNum = capacity.trim() === "" ? undefined : Number(capacity.trim());
    const single =
      scheduleMode === "single" && rangeStart
        ? {
            from: combineDateAndTime(rangeStart, rangeStartTime)?.toISOString(),
            to: combineDateAndTime(
              rangeEnd ?? rangeStart,
              rangeEndTime,
            )?.toISOString(),
          }
        : undefined;
    const multi =
      scheduleMode === "specific" && occurrences.length > 0
        ? occurrences
            .map((o) => ({
              start: combineDateAndTime(o.dateIso, o.start)?.toISOString(),
              end: combineDateAndTime(o.dateIso, o.end)?.toISOString(),
            }))
            .filter(
              (e): e is { start: string; end: string } => !!e.start && !!e.end,
            )
        : undefined;

    return {
      title: title.trim() || undefined,
      description: description.trim() || undefined,
      websiteUrl: website.trim() || undefined,
      capacity:
        capNum != null && Number.isInteger(capNum) && capNum > 0
          ? capNum
          : undefined,
      category: category ?? undefined,
      types: types.length > 0 ? types : undefined,
      address: address.trim() || undefined,
      latitude: coords?.lat,
      longitude: coords?.lng,
      dateType: scheduleMode,
      singleDateRange:
        single?.from && single?.to
          ? { from: single.from, to: single.to }
          : undefined,
      multipleDates: multi && multi.length > 0 ? multi : undefined,
      ticket: ticketMode,
      bookingUrl:
        ticketMode === "book_direct" && bookingUrl.trim()
          ? bookingUrl.trim()
          : undefined,
      bookingPriceFrom:
        ticketMode === "book_direct" &&
        bookingPriceFrom.trim() !== "" &&
        Number.isFinite(Number(bookingPriceFrom))
          ? Number(bookingPriceFrom)
          : undefined,
      singleTicket:
        ticketMode === "single" && ticketPrice.trim() !== ""
          ? Number(ticketPrice)
          : undefined,
      singleTicketQuantity:
        ticketMode === "single" && ticketQuantity.trim() !== ""
          ? Number(ticketQuantity)
          : undefined,
      multipleTickets:
        ticketMode === "multiple" && tiers.length > 0
          ? tiers.map((t) => ({
              category: t.name.trim() || undefined,
              price: Number(t.price) || 0,
              quantity: t.quantity.trim() === "" ? null : Number(t.quantity),
              admits: admitsOf(t),
              description: normalizeTicketTypeNote(t.description),
              ...tierAmountFields(t),
            }))
          : undefined,
      groupDiscounts:
        groupPrices.length > 0
          ? (buildGroupDiscounts() ?? undefined)
          : undefined,
      promoCodes:
        promos.length > 0
          ? promos
              .filter((c) => c.promoCode.trim() !== "" && c.expiryIso)
              .map((c) => ({
                promoCode: c.promoCode.trim().toUpperCase(),
                discount: Number(c.discount) || 0,
                maximumUse: Number(c.maximumUse) || 0,
                expiryDate: c.expiryIso,
              }))
          : undefined,
      requireRegistration,
      currency: CURRENCY,
      refundPolicy,
      salesClose,
    };
  }

  async function saveDraft(): Promise<SaveEventDraftResult> {
    const localFlyer =
      flyerUri && !isRemote(flyerUri) && flyerUri !== savedFlyerUri.current
        ? flyerUri
        : null;

    if (localFlyer) uploadProgress.start();
    else uploadProgress.setPhase("saving");
    let res: SaveEventDraftResult;
    try {
      res = await saveDraftMutation.mutateAsync({
        draftId: currentDraftId,
        payload: buildDraftPayload(),
        expectedUpdatedAt: draftUpdatedAt.current,
        flyerUri: localFlyer,
        onUploadProgress: uploadProgress.onProgress,
        onUploadComplete: uploadProgress.finishUpload,
      });
    } finally {
      uploadProgress.reset();
    }

    if (res.status === 200) {
      setCurrentDraftId(res.data.draftId);
      draftUpdatedAt.current = res.data.updatedAt;
      if (flyerUri) savedFlyerUri.current = flyerUri;
    }
    return res;
  }

  // Resolve the schedule step into the shape the API expects, or return an
  // error message.
  function buildSchedule():
    | {
        ok: true;
        startsAt?: string;
        endsAt?: string;
        specificDates?: { start: string; end: string }[];
      }
    | { ok: false; message: string } {
    if (scheduleMode === "single") {
      const start = combineDateAndTime(rangeStart, rangeStartTime);
      const end = combineDateAndTime(rangeEnd ?? rangeStart, rangeEndTime);
      const check = validateSingleDateRange(tc, { from: start, to: end });
      if (!check.ok) return { ok: false, message: check.message };
      return {
        ok: true,
        startsAt: wallClockString(
          rangeStart as string,
          rangeStartTime,
        ) as string,
        endsAt: wallClockString(
          (rangeEnd ?? rangeStart) as string,
          rangeEndTime,
        ) as string,
      };
    }
    const entries = occurrences.map((o) => ({
      start: combineDateAndTime(o.dateIso, o.start),
      end: combineDateAndTime(o.dateIso, o.end),
    }));
    if (entries.some((e) => !e.start || !e.end)) {
      return {
        ok: false,
        message: t("everyDateNeedsAValidStart"),
      };
    }
    const check = validateSpecificDates(
      tc,
      entries.map((e) => ({ start: e.start as Date, end: e.end as Date })),
    );
    if (!check.ok) return { ok: false, message: check.message };
    return {
      ok: true,
      specificDates: occurrences.map((o) => ({
        start: wallClockString(o.dateIso, o.start) as string,
        end: wallClockString(o.dateIso, o.end) as string,
      })),
    };
  }

  // Capacity (Basics step) vs the ticket quantities (Tickets step), live —
  // the same rule postEventCore and the database apply
  // (@abonten/core/ticketCapacity). Free events carry the capacity on their
  // FREE tier, so nothing to check there.
  const capacityNumber =
    capacity.trim() === "" ? null : Number(capacity.trim());
  const tiersForCapacity =
    ticketMode === "single"
      ? [
          {
            quantity:
              ticketQuantity.trim() === "" ? null : Number(ticketQuantity),
          },
        ]
      : ticketMode === "multiple"
        ? // A group type (a Couple) takes `admits` places per ticket.
          tiers.map((t) => ({
            quantity:
              t.quantity.trim() === ""
                ? null
                : Number(t.quantity) * admitsOf(t),
          }))
        : [];
  // Free and booked-with-the-organizer listings sell nothing here.
  const sellsHere = ticketMode === "single" || ticketMode === "multiple";
  const capacityProblem = sellsHere
    ? ticketCapacityProblem(tc, capacityNumber, tiersForCapacity)
    : null;
  const capacityHint = sellsHere
    ? ticketCapacityHint(tc, capacityNumber, tiersForCapacity)
    : null;

  // A free event has nothing to discount: switching to it drops any promo
  // codes drafted so far, and the wizard skips the promo step.
  function selectTicketMode(mode: TicketMode) {
    setTicketMode(mode);
    if (mode === "free" || mode === "book_direct") setPromos([]);
  }

  function buildTickets():
    | {
        ok: true;
        body: Pick<
          EventCreateBody,
          "freeEvent" | "singleTicket" | "multipleTickets" | "bookDirectly"
        >;
      }
    | { ok: false; message: string } {
    if (ticketMode === "free") {
      return { ok: true, body: { freeEvent: true } };
    }
    if (ticketMode === "book_direct") {
      const read = readBookDirectly({
        url: bookingUrl,
        priceFrom: bookingPriceFrom,
      });
      if (!read.ok) {
        return {
          ok: false,
          message: bookDirectlyProblemMessage(tc, read.problem),
        };
      }
      return {
        ok: true,
        body: { bookDirectly: { url: read.url, priceFrom: read.priceFrom } },
      };
    }
    if (ticketMode === "single") {
      const price = Number(ticketPrice);
      const qty = ticketQuantity.trim() === "" ? null : Number(ticketQuantity);
      if (!Number.isFinite(price) || price <= 0) {
        return {
          ok: false,
          message: t("enterATicketPriceGreaterThan"),
        };
      }
      if (qty != null && (!Number.isFinite(qty) || qty <= 0)) {
        return {
          ok: false,
          message: t("quantityMustBeAWholeNumber"),
        };
      }
      if (capacityProblem) return { ok: false, message: capacityProblem };
      return {
        ok: true,
        body: { singleTicket: { price, quantity: qty } },
      };
    }
    // An amount the buyer chooses: a valid range; its price is the
    // lowest amount and it admits one person.
    const amountProblem = tiers
      .map((tier) => tierAmountProblem(tc, tier, CURRENCY))
      .find(Boolean);
    if (amountProblem) return { ok: false, message: amountProblem };
    const parsed = tiers.map((t) => {
      const amounts = tierAmountFields(t);
      const open = amounts.amountMode === "open";
      return {
        type: t.name.trim(),
        price: open ? (amounts.minAmount ?? 0) : Number(t.price),
        quantity: t.quantity.trim() === "" ? null : Number(t.quantity),
        admits: open ? 1 : admitsOf(t),
        description: normalizeTicketTypeNote(t.description),
        ...amounts,
      };
    });
    if (parsed.length === 0) {
      return { ok: false, message: t("addAtLeastOneTicketType") };
    }
    // What each type includes: one line, no links (the server checks too).
    const noteProblem = ticketTypeNotesProblemMessage(
      tc,
      parsed.map((p) => p.description),
    );
    if (noteProblem) return { ok: false, message: noteProblem };
    if (
      parsed.some(
        (t) =>
          !t.type ||
          !Number.isFinite(t.price) ||
          t.price < 0 ||
          (t.quantity != null &&
            (!Number.isFinite(t.quantity) || t.quantity <= 0)),
      )
    ) {
      return {
        ok: false,
        message: t("eachTicketTypeNeedsAName"),
      };
    }
    const tierProblem = parsed.map(paidTierProblem).find(Boolean);
    if (tierProblem) {
      return {
        ok: false,
        message: ticketTierProblemMessage(tc, tierProblem),
      };
    }
    if (capacityProblem) return { ok: false, message: capacityProblem };
    return { ok: true, body: { multipleTickets: parsed } };
  }

  /** The tiers as the server takes them; null when none are complete. */
  function buildGroupDiscounts(): GroupDiscountTier[] | null {
    if (!sellsHere) return null;
    const cleaned = groupPrices
      .map((g) => ({
        minTickets: Number(g.minTickets),
        percentOff: Number(g.percentOff),
      }))
      .filter(
        (g) => Number.isInteger(g.minTickets) && Number.isInteger(g.percentOff),
      );
    return cleaned.length > 0 ? sortGroupDiscountTiers(cleaned) : null;
  }

  // Why the drafted group prices can't be saved, worded for the organizer.
  const groupPriceProblem = (() => {
    const tiersNow = buildGroupDiscounts();
    const problem = tiersNow ? groupDiscountTiersProblem(tiersNow) : null;
    return problem ? groupPricingProblemMessage(tc, problem) : null;
  })();

  function buildPromos(): EventCreateBody["promoCodes"] {
    if (!sellsHere) return null;
    const cleaned = promos
      .map((p) => ({
        promoCode: p.promoCode.trim().toUpperCase(),
        discount: Number(p.discount),
        maximumUse: Number(p.maximumUse),
        expiryDate: p.expiryIso,
      }))
      .filter(
        (p) =>
          p.promoCode &&
          Number.isFinite(p.discount) &&
          p.discount > 0 &&
          p.discount <= 100 &&
          Number.isFinite(p.maximumUse) &&
          p.maximumUse > 0 &&
          !!p.expiryDate,
      );
    return cleaned.length > 0 ? cleaned : null;
  }

  async function submit(): Promise<EventCreateResult | null> {
    // A missing prerequisite used to return null here and Publish did
    // nothing at all — the organiser was left tapping a dead button with no
    // idea which of seven steps was incomplete. Now each gap names itself
    // and sends them back to the step that owns it.
    if (!flyerUri) {
      toast.error(t("yourEventNeedsAFlyer"), {
        description: t("addOneOnTheFirstStep"),
        action: { label: t("goThere"), onPress: () => setStep(0) },
      });
      return null;
    }
    if (!category) {
      toast.error(t("pickACategory2"), {
        description: t("itIsOnTheBasicInfo"),
        action: { label: t("goThere"), onPress: () => setStep(1) },
      });
      return null;
    }
    if (!coords) {
      toast.error(t("confirmTheLocation2"), {
        description: t("pickTheAddressFromASuggestion"),
        action: { label: t("goThere"), onPress: () => setStep(3) },
      });
      return null;
    }

    const schedule = buildSchedule();
    if (!schedule.ok) {
      toast.error(schedule.message, {
        description: t("checkTheDateAndTimeStep"),
        action: { label: t("goThere"), onPress: () => setStep(2) },
      });
      return null;
    }
    const tickets = buildTickets();
    if (!tickets.ok) {
      toast.error(tickets.message, {
        description: t("checkTheTicketsAndPricingStep"),
        action: { label: t("goThere"), onPress: () => setStep(4) },
      });
      return null;
    }

    const capNum =
      capacity.trim() === "" ? null : Math.trunc(Number(capacity.trim()));

    // A resumed draft's flyer is a Cloudinary URL, not a local file — reuse
    // its ids rather than re-uploading. A freshly picked flyer is local.
    const flyerFields = isRemote(flyerUri)
      ? {
          flyerPublicId: resumedFlyer.current?.publicId,
          flyerVersion: resumedFlyer.current?.version,
        }
      : { flyerUri };

    if (!isRemote(flyerUri)) uploadProgress.start();
    else uploadProgress.setPhase("saving");
    try {
      return await create.mutateAsync({
        // The draft this publish came from, so postEventCore can delete it
        // once create_event succeeds. The web action always sent this; the
        // mobile path dropped it and left every published-from-draft event's
        // draft behind in the list.
        draftId: currentDraftId ?? null,
        onUploadProgress: uploadProgress.onProgress,
        onUploadComplete: uploadProgress.finishUpload,
        title: title.trim(),
        description: description.trim(),
        category,
        types,
        address: address.trim(),
        latitude: coords.lat,
        longitude: coords.lng,
        capacity:
          ticketMode !== "book_direct" &&
          capNum &&
          Number.isFinite(capNum) &&
          capNum > 0
            ? capNum
            : null,
        websiteUrl: website.trim() || null,
        requireRegistration:
          ticketMode === "book_direct" ? false : requireRegistration,
        clientRequestId,
        ...flyerFields,
        startsAt: schedule.startsAt ?? null,
        endsAt: schedule.endsAt ?? null,
        specificDates: schedule.specificDates ?? null,
        ...tickets.body,
        groupDiscounts: buildGroupDiscounts(),
        promoCodes: buildPromos(),
        placeId: venuePlace?.id ?? null,
        // A free event has nothing to refund: it keeps the default.
        ...refundPolicyRequestFields(sellsHere ? refundPolicy : null),
        salesCloseBeforeEndMinutes: salesCloseRequestValue(salesClose),
      });
    } finally {
      uploadProgress.reset();
    }
  }

  // Whether the current step's requirements are met, so the header's "Next"
  // can be disabled. Step 0 (basics) always returns true here — it runs
  // validateBasics() on press instead, which surfaces field errors. These
  // gates used to live on each step component's own Next button.
  // The same start-before-end rule buildSchedule() enforces at Publish,
  // evaluated live so the organizer is stopped on the step where the times
  // are entered instead of four steps later on Review. Compares the full
  // datetimes (not just the clock times) so a range like Fri 6pm -> Sat 5pm
  // stays valid. Null until there is enough input to judge.
  const scheduleTimeError = useMemo(() => {
    if (scheduleMode !== "single") return null;
    if (!rangeStart) return null;
    if (!TIME_RE.test(rangeStartTime) || !TIME_RE.test(rangeEndTime)) {
      return null;
    }
    if (dateMode === "range" && !rangeEnd) return null;

    const start = combineDateAndTime(rangeStart, rangeStartTime);
    const end = combineDateAndTime(rangeEnd ?? rangeStart, rangeEndTime);
    if (!start || !end) return null;

    return start >= end ? t("startTimeMustBeEarlierThan") : null;
  }, [
    scheduleMode,
    dateMode,
    rangeStart,
    rangeEnd,
    rangeStartTime,
    rangeEndTime,
    t,
  ]);

  const scheduleValid =
    scheduleMode === "single"
      ? !!rangeStart &&
        (dateMode === "single" || !!rangeEnd) &&
        TIME_RE.test(rangeStartTime) &&
        TIME_RE.test(rangeEndTime) &&
        !scheduleTimeError
      : occurrences.length > 0;

  // Step order (see app/(app)/event/new.tsx): 0 Flyer · 1 Basics · 2 Schedule
  // · 3 Location · 4 Tickets · 5 Promos · 6 Review. Basics (step 1) validates
  // on Next-press via validateBasics(), so it isn't gated here.
  const canAdvance = useMemo(() => {
    switch (step) {
      case 0:
        return !!flyerUri;
      case 2:
        return scheduleValid;
      case 3:
        return !!address && !!coords;
      case 4:
        return !capacityProblem && !groupPriceProblem;
      default:
        return true;
    }
  }, [
    step,
    flyerUri,
    scheduleValid,
    address,
    coords,
    capacityProblem,
    groupPriceProblem,
  ]);

  return {
    step,
    setStep,
    canAdvance,
    // basics. Each text setter also clears that field's own error, so a red
    // field turns back to normal the moment the user starts correcting it
    // instead of staying red until the next Next press re-validates.
    title,
    setTitle: (v: string) => {
      setTitle(v);
      clearTextError("title");
    },
    description,
    setDescription: (v: string) => {
      setDescription(v);
      clearTextError("description");
    },
    website,
    setWebsite: (v: string) => {
      setWebsite(v);
      clearTextError("website_url");
    },
    capacity,
    setCapacity: (v: string) => {
      setCapacity(v);
      clearTextError("capacity");
    },
    category,
    selectCategory,
    categories: eventCategoriesAndTypes.map((c) => c.category),
    categoryTypes,
    types,
    toggleType,
    requireRegistration,
    setRequireRegistration,
    textErrors,
    validateBasics,
    // flyer
    flyerUri,
    flyerSize,
    pickFlyer,
    setFlyer,
    // schedule
    scheduleMode,
    setScheduleMode,
    dateMode,
    setDateMode: (m: "single" | "range") => {
      setDateMode(m);
      // Leaving range mode: drop the now-hidden end day so validity and the
      // review summary reflect a single date. Entering range mode keeps the
      // chosen start as the range's first day.
      if (m === "single") setRangeEnd(null);
    },
    rangeStart,
    rangeEnd,
    setRange: (r: { start: string | null; end: string | null }) => {
      setRangeStart(r.start);
      setRangeEnd(r.end);
    },
    rangeStartTime,
    setRangeStartTime,
    rangeEndTime,
    setRangeEndTime,
    scheduleTimeError,
    occurrences,
    setOccurrences,
    // location
    autocomplete,
    address,
    coords,
    resolvingLocation,
    pickSuggestion,
    useCurrentLocation,
    setMapLocation,
    venuePlace,
    setVenuePlace,
    // tickets
    ticketMode,
    setTicketMode: selectTicketMode,
    bookingUrl,
    setBookingUrl,
    bookingPriceFrom,
    setBookingPriceFrom,
    refundPolicy,
    setRefundPolicy,
    salesClose,
    setSalesClose,
    capacityProblem,
    capacityHint,
    ticketPrice,
    setTicketPrice,
    ticketQuantity,
    setTicketQuantity,
    tiers,
    setTiers,
    currency: CURRENCY,
    venueMarketMessage,
    venueTimeZone,
    // promos
    promos,
    setPromos,
    // group prices
    groupPrices,
    setGroupPrices,
    groupPriceProblem,
    // submit
    submit,
    uploadProgress,
    isSubmitting: create.isPending,
    isSubmitError: create.isError,
    // draft
    saveDraft,
    isSavingDraft: saveDraftMutation.isPending,
    // "Save as draft" is only offered once there is something to save. An
    // untouched wizard used to save a completely empty draft row (found in
    // production: a draft with no flyer, no title, nothing) which then sat
    // in the Event drafts list as "(untitled)" until it expired.
    hasDraftContent:
      !!flyerUri ||
      title.trim() !== "" ||
      description.trim() !== "" ||
      website.trim() !== "" ||
      capacity.trim() !== "" ||
      !!category ||
      types.length > 0 ||
      !!rangeStart ||
      occurrences.length > 0 ||
      address.trim() !== "" ||
      ticketPrice.trim() !== "" ||
      ticketQuantity.trim() !== "" ||
      tiers.length > 0 ||
      promos.length > 0,
    currentDraftId,
    isHydratingDraft: !!resumeDraftId && draftQuery.isLoading,
    draftLoadError:
      !!resumeDraftId &&
      draftQuery.data != null &&
      draftQuery.data.status !== 200
        ? draftQuery.data.message
        : null,
  };
}

export type EventWizard = ReturnType<typeof useEventWizard>;
