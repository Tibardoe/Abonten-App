import { usePlacesAutocomplete } from "@/features/discovery/usePlacesAutocomplete";
import { useSetEventGroupPrices } from "@/features/events/useSetEventGroupPrices";
import { useUpdateEvent } from "@/features/events/useUpdateEvent";
import { useUpdateEventTicketTypes } from "@/features/events/useUpdateEventTicketTypes";
import { useUpdateTicketTypeNotes } from "@/features/events/useUpdateTicketTypeNotes";
import { api } from "@/lib/api";
import { combineDateAndTime, hhmm, isoDate } from "@/lib/datetime";
import { settleEnvelope } from "@/lib/envelope";
import { useQueryView } from "@/lib/useQueryView";
import type {
  EventForEditData,
  UpdateEventResult,
  UpdateEventTicketTypesResult,
  UpdateTicketTypeNotesResult,
} from "@abonten/api-client";
import {
  bookDirectlyProblemMessage,
  readBookDirectly,
} from "@abonten/core/bookDirectly";
import { eventCategoriesAndTypes } from "@abonten/core/eventCategoriesAndTypes";
import {
  sameDateEntries,
  sameDateRange,
  validateSingleDateRange,
  validateSpecificDates,
} from "@abonten/core/eventDateValidation";
import {
  DEFAULT_SALES_CLOSE,
  salesCloseChoice,
  salesCloseOf,
  salesCloseRequestValue,
} from "@abonten/core/eventPurchaseEligibility";
import {
  groupDiscountTiersProblem,
  groupPricingProblemMessage,
  sortGroupDiscountTiers,
} from "@abonten/core/groupPricing";
import { parseEventTypes } from "@abonten/core/parseEventTypes";
import {
  DEFAULT_REFUND_POLICY,
  type RefundPolicy,
  refundPolicyChoice,
  refundPolicyOf,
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

import {
  FREE_TICKET_TYPE,
  SINGLE_TICKET_TYPE,
} from "@abonten/core/ticketTiers";
import { useToast } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import {
  type GroupPriceDraft,
  type OccurrenceDraft,
  type ScheduleMode,
  type TicketMode,
  type TicketTier,
  admitsOf,
  tierAmountDraft,
  tierAmountFields,
  tierAmountProblem,
} from "./useEventWizard";

// Mobile echo of the web useEventEditForm hook. Edits the core, non-ticketing
// fields of an event the organizer already created; ticketing/promo state is
// deliberately untouched (updateEventCore doesn't accept those). Dates,
// location and capacity lock once the event has a confirmed ticket
// (`hasConfirmedParticipation`) — the screen disables them and the server
// re-checks.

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

export type EventEditTextErrors = Partial<
  Record<"title" | "description" | "website_url" | "capacity", string>
>;

function splitIso(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  return { date: isoDate(d), time: hhmm(d) };
}

export function useEventEdit(eventId: string) {
  const t = useTranslations("events");
  const tc = useTranslations("core");

  const toast = useToast();
  const autocomplete = usePlacesAutocomplete();
  const update = useUpdateEvent();
  const updateTickets = useUpdateEventTicketTypes();
  const updateNotes = useUpdateTicketTypeNotes();
  const updateGroupPrices = useSetEventGroupPrices();
  const eventSchema = useMemo(
    () =>
      getEventSchema(
        Object.fromEntries(
          Object.entries(EVENT_MESSAGES).map(([name, key]) => [name, t(key)]),
        ) as typeof EVENT_MESSAGES,
      ),
    [t],
  );

  const query = useQuery({
    queryKey: ["mobile", "organizer", "event-edit", eventId],
    queryFn: async () =>
      settleEnvelope(await api.organizer.eventEditContext(eventId)),
    enabled: !!eventId,
  });
  const loadView = useQueryView(query);

  const [prefilled, setPrefilled] = useState(false);
  const [locked, setLocked] = useState(false);

  // basics
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [website, setWebsite] = useState("");
  const [capacity, setCapacity] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [types, setTypes] = useState<string[]>([]);
  const [requireRegistration, setRequireRegistration] = useState(false);
  const [textErrors, setTextErrors] = useState<EventEditTextErrors>({});
  // The refund policy as a choice, and the one saved: once people hold
  // tickets only a more generous one may replace it.
  const [refundPolicy, setRefundPolicy] = useState(
    refundPolicyChoice(DEFAULT_REFUND_POLICY),
  );
  const [savedRefundPolicy, setSavedRefundPolicy] = useState<RefundPolicy>(
    DEFAULT_REFUND_POLICY,
  );
  const [hasPaidTickets, setHasPaidTickets] = useState(false);
  // When online sales close, as a choice. Editable after the first sale:
  // it only changes sales still to come.
  const [salesClose, setSalesClose] = useState(
    salesCloseChoice(DEFAULT_SALES_CLOSE),
  );

  // flyer — the existing Cloudinary flyer, plus an optional replacement URI
  const [existingFlyer, setExistingFlyer] = useState<{
    publicId: string;
    version: string;
  } | null>(null);
  const [newFlyerUri, setNewFlyerUri] = useState<string | null>(null);

  // schedule
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>("single");
  // One day vs an explicit start→end span (mirrors useEventWizard). "single"
  // leaves rangeEnd null; buildSchedule falls back to rangeStart.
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
  const [resolvingLocation, setResolvingLocation] = useState(false);

  // ticket types — a separate save, like the web ManageEventDetailsSection.
  // Read-only once the event has confirmed tickets (`locked`).
  const [ticketMode, setTicketMode] = useState<TicketMode>("single");
  // Booked directly with the organizer (docs/architecture/book-directly.md).
  const [bookingUrl, setBookingUrl] = useState("");
  const [bookingPriceFrom, setBookingPriceFrom] = useState("");
  const [savedBookDirectly, setSavedBookDirectly] = useState(false);
  const [ticketPrice, setTicketPrice] = useState("");
  const [ticketQuantity, setTicketQuantity] = useState("");
  const [tiers, setTiers] = useState<TicketTier[]>([]);
  // What each saved named type includes, by ticket type id — editable after
  // the first sale too (a note changes no money), with its own save.
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [savedNotes, setSavedNotes] = useState<Record<string, string>>({});
  // Filled from the event (its market's currency) once it loads.
  const [ticketCurrency, setTicketCurrency] = useState("");

  // Automatic group prices — their own save, editable any time.
  const [groupPrices, setGroupPrices] = useState<GroupPriceDraft[]>([]);
  const [savedGroupPrices, setSavedGroupPrices] = useState("[]");

  const seededAddress = useRef<string>("");
  // The schedule as loaded: dates left as they were need no notice.
  const seededSchedule = useRef<{
    range?: { from: Date | null; to: Date | null };
    entries?: { start: Date; end: Date }[];
  }>({});

  // biome-ignore lint/correctness/useExhaustiveDependencies: prefill runs once when the fetch resolves.
  useEffect(() => {
    if (prefilled || !query.data || query.data.status !== 200) return;

    const { event, hasConfirmedParticipation } = query.data.data;
    setLocked(hasConfirmedParticipation);

    setTitle(event.title ?? "");
    setDescription(event.description ?? "");
    setWebsite(event.website_url ?? "");
    setCapacity(event.capacity != null ? String(event.capacity) : "");
    setCategory(event.event_category ?? null);
    setTypes(parseEventTypes(event.event_type));
    setRequireRegistration(!!event.require_registration);
    const savedPolicy = refundPolicyOf(event);
    setSavedRefundPolicy(savedPolicy);
    setRefundPolicy(refundPolicyChoice(savedPolicy));
    setSalesClose(salesCloseChoice(salesCloseOf(event)));
    setHasPaidTickets(
      (event.ticket_type ?? []).some((type) => Number(type.price) > 0),
    );
    setExistingFlyer({
      publicId: event.flyer_public_id,
      version: event.flyer_version,
    });

    const storedAddress = event.address?.full_address ?? "";
    setAddress(storedAddress);
    autocomplete.fill(storedAddress);
    seededAddress.current = storedAddress;

    const occ = event.event_occurrence ?? [];
    if (occ.length > 0) {
      setScheduleMode("specific");
      seededSchedule.current = {
        entries: occ.map((o) => {
          const s = splitIso(o.starts_at);
          const e = splitIso(o.ends_at);
          return {
            start: combineDateAndTime(s.date, s.time) as Date,
            end: combineDateAndTime(s.date, e.time) as Date,
          };
        }),
      };
      setOccurrences(
        occ.map((o) => {
          const s = splitIso(o.starts_at);
          const e = splitIso(o.ends_at);
          return {
            id: o.id,
            dateIso: s.date,
            start: s.time,
            end: e.time,
          };
        }),
      );
    } else if (event.starts_at && event.ends_at) {
      setScheduleMode("single");
      const s = splitIso(event.starts_at);
      const e = splitIso(event.ends_at);
      seededSchedule.current = {
        range: {
          from: combineDateAndTime(s.date, s.time),
          to: combineDateAndTime(e.date, e.time),
        },
      };
      setRangeStart(s.date);
      setRangeStartTime(s.time);
      setRangeEndTime(e.time);
      // Only a real multi-day event opens in "range" mode.
      if (e.date !== s.date) {
        setDateMode("range");
        setRangeEnd(e.date);
      }
    }

    // Ticket types — mirrors the web inferInitialTicketState.
    const tt = event.ticket_type ?? [];
    setTicketCurrency(event.currency ?? tt[0]?.currency ?? "");
    setSavedBookDirectly(!!event.booking_url);
    if (event.booking_url) {
      setTicketMode("book_direct");
      setBookingUrl(event.booking_url);
      setBookingPriceFrom(
        event.booking_price_from == null
          ? ""
          : String(event.booking_price_from),
      );
    } else if (tt.length === 1 && tt[0].type === FREE_TICKET_TYPE) {
      setTicketMode("free");
    } else if (tt.length === 1 && tt[0].type === SINGLE_TICKET_TYPE) {
      setTicketMode("single");
      setTicketPrice(String(tt[0].price));
      setTicketQuantity(tt[0].quantity != null ? String(tt[0].quantity) : "");
    } else if (tt.length > 0) {
      setTicketMode("multiple");
      setTiers(
        tt.map((t) => ({
          id: t.id,
          name: t.type,
          price: String(t.price),
          // Purchases left (a Couple counts once), as the server returns it.
          quantity: t.quantity != null ? String(t.quantity) : "",
          admits: String(t.admits ?? 1),
          description: t.description ?? "",
          ...tierAmountDraft(t),
        })),
      );
    }
    const seededNotes = Object.fromEntries(
      tt
        .filter(
          (t) => t.type !== FREE_TICKET_TYPE && t.type !== SINGLE_TICKET_TYPE,
        )
        .map((t) => [t.id, t.description ?? ""]),
    );
    setNotes(seededNotes);
    setSavedNotes(seededNotes);
    const seededGroups = (event.event_group_discount ?? []).map((g) => ({
      id: `${g.min_tickets}`,
      minTickets: String(g.min_tickets),
      percentOff: String(g.percent_off),
    }));
    setGroupPrices(seededGroups);
    setSavedGroupPrices(
      JSON.stringify(
        seededGroups.map((g) => [Number(g.minTickets), Number(g.percentOff)]),
      ),
    );

    setPrefilled(true);

    // Best-effort: forward-geocode the stored address so an unchanged
    // location still submits with coordinates. If it fails the user must
    // re-pick before Save (validateLocationInput needs finite coords).
    (async () => {
      if (!storedAddress) return;
      try {
        const [hit] = await Location.geocodeAsync(storedAddress);
        if (hit) setCoords({ lat: hit.latitude, lng: hit.longitude });
      } catch {
        // ignore — user re-picks
      }
    })();
  }, [query.data, prefilled]);

  const categoryTypes = useMemo(
    () =>
      eventCategoriesAndTypes.find((c) => c.category === category)?.types ?? [],
    [category],
  );

  function selectCategory(c: string) {
    setCategory(c);
    const allowed = new Set(
      eventCategoriesAndTypes.find((x) => x.category === c)?.types ?? [],
    );
    setTypes((prev) => prev.filter((t) => allowed.has(t)));
  }

  function toggleType(t: string) {
    setTypes((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t],
    );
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
    const next: EventEditTextErrors = {};
    for (const issue of result.error.issues) {
      const key = issue.path[0] as keyof EventEditTextErrors;
      if (key && !next[key]) next[key] = issue.message;
    }
    setTextErrors(next);
    return false;
  }

  // location — same three paths as the create wizard
  function applyLocation(lat: number, lng: number, label: string) {
    setAddress(label);
    setCoords({ lat, lng });
    autocomplete.fill(label);
    autocomplete.clear();
  }

  async function pickSuggestion(placeId: string) {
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

  function setMapLocation(loc: { lat: number; lng: number; label: string }) {
    applyLocation(loc.lat, loc.lng, loc.label);
  }

  async function pickFlyer() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      toast.error(t("photoAccessNeeded"), {
        description: t("allowPhotoAccessToPickAn"),
      });
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [4, 5],
      quality: 0.8,
    });
    if (picked.canceled || !picked.assets?.[0]) return;
    setNewFlyerUri(picked.assets[0].uri);
  }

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
      // The locked event keeps its original schedule — skip the 5-hour
      // notice check, which would fail for an event starting soon that
      // already has tickets. The server rejects any actual date change.
      // Dates left as they were need no notice either.
      if (
        !locked &&
        !sameDateRange({ from: start, to: end }, seededSchedule.current.range)
      ) {
        const check = validateSingleDateRange(tc, { from: start, to: end });
        if (!check.ok) return { ok: false, message: check.message };
      } else if (!start || !end) {
        return { ok: false, message: t("theScheduleLooksIncomplete") };
      }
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
    const kept = entries.map((e) => ({
      start: e.start as Date,
      end: e.end as Date,
    }));
    if (!locked && !sameDateEntries(kept, seededSchedule.current.entries)) {
      const check = validateSpecificDates(
        tc,
        entries.map((e) => ({ start: e.start as Date, end: e.end as Date })),
      );
      if (!check.ok) return { ok: false, message: check.message };
    }
    return {
      ok: true,
      specificDates: occurrences.map((o) => ({
        start: wallClockString(o.dateIso, o.start) as string,
        end: wallClockString(o.dateIso, o.end) as string,
      })),
    };
  }

  async function save(): Promise<UpdateEventResult | null> {
    if (!validateText()) return null;
    if (!category) {
      toast.error(t("pickACategory"), {
        description: t("chooseTheCategoryThatFitsBest"),
      });
      return null;
    }
    if (types.length === 0) {
      toast.error(t("pickAtLeastOneType"), {
        description: t("addOneOrMoreEventTypes"),
      });
      return null;
    }
    if (!address.trim() || !coords) {
      toast.error(t("confirmTheLocation"), {
        description: t("pickTheAddressFromASuggestion"),
      });
      return null;
    }

    const schedule = buildSchedule();
    if (!schedule.ok) {
      toast.error(t("checkTheSchedule"), { description: schedule.message });
      return null;
    }

    if (capacityProblem) {
      toast.error(t("checkTheCapacity"), { description: capacityProblem });
      return null;
    }

    const capNum =
      capacity.trim() === "" ? null : Math.trunc(Number(capacity.trim()));

    return update.mutateAsync({
      eventId,
      title: title.trim(),
      description: description.trim(),
      address: address.trim(),
      latitude: coords.lat,
      longitude: coords.lng,
      category,
      types,
      checked: requireRegistration,
      capacity:
        capNum != null && Number.isFinite(capNum) && capNum > 0 ? capNum : null,
      websiteUrl: website.trim() || null,
      startsAt: schedule.startsAt ?? null,
      endsAt: schedule.endsAt ?? null,
      specificDates: schedule.specificDates ?? null,
      flyerUri: newFlyerUri,
      ...refundPolicyRequestFields(refundPolicy),
      salesCloseBeforeEndMinutes: salesCloseRequestValue(salesClose),
    });
  }

  // Capacity (core fields) vs the ticket quantities (their own save), live —
  // the same rule updateEventCore / updateEventTicketTypesCore and the
  // database apply (@abonten/core/ticketCapacity). Both saves hold while
  // the two disagree, because each would be refused by the server anyway.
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
  const sellsHere =
    (ticketMode === "single" || ticketMode === "multiple") &&
    !savedBookDirectly;
  const capacityProblem = sellsHere
    ? ticketCapacityProblem(tc, capacityNumber, tiersForCapacity)
    : null;
  const capacityHint = sellsHere
    ? ticketCapacityHint(tc, capacityNumber, tiersForCapacity)
    : null;

  async function saveTicketTypes(): Promise<UpdateEventTicketTypesResult | null> {
    if (locked) return null;
    if (capacityProblem) {
      toast.error(t("checkTheCapacity"), { description: capacityProblem });
      return null;
    }

    if (ticketMode === "free") {
      return updateTickets.mutateAsync({
        eventId,
        currency: ticketCurrency,
        freeEvent: true,
      });
    }

    if (ticketMode === "book_direct") {
      const read = readBookDirectly({
        url: bookingUrl,
        priceFrom: bookingPriceFrom,
      });
      if (!read.ok) {
        toast.error(t("bookDirectly.checkTheLink"), {
          description: bookDirectlyProblemMessage(tc, read.problem),
        });
        return null;
      }
      return updateTickets.mutateAsync({
        eventId,
        currency: ticketCurrency,
        bookDirectly: { url: read.url, priceFrom: read.priceFrom },
      });
    }

    if (ticketMode === "single") {
      const price = Number(ticketPrice);
      const qty = ticketQuantity.trim() === "" ? null : Number(ticketQuantity);
      if (!Number.isFinite(price) || price <= 0) {
        toast.error(t("checkThePrice"), {
          description: t("enterATicketPriceGreaterThan"),
        });
        return null;
      }
      if (qty != null && (!Number.isFinite(qty) || qty <= 0)) {
        toast.error(t("checkTheQuantity"), {
          description: t("quantityMustBeAWholeNumber"),
        });
        return null;
      }
      return updateTickets.mutateAsync({
        eventId,
        currency: ticketCurrency,
        singleTicket: { price, quantity: qty },
      });
    }

    // An amount the buyer chooses: a valid range; its price is the
    // lowest amount and it admits one person.
    const amountProblem = tiers
      .map((tier) => tierAmountProblem(tc, tier, ticketCurrency))
      .find(Boolean);
    if (amountProblem) {
      toast.error(t("checkTheTicketTypes"), { description: amountProblem });
      return null;
    }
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
      toast.error(t("addATicketType"), {
        description: t("addAtLeastOneTicketType"),
      });
      return null;
    }
    // What each type includes: one line, no links (the server checks too).
    const noteProblem = ticketTypeNotesProblemMessage(
      tc,
      parsed.map((p) => p.description),
    );
    if (noteProblem) {
      toast.error(t("checkTheTicketTypes"), { description: noteProblem });
      return null;
    }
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
      toast.error(t("checkTheTicketTypes"), {
        description: t("eachTicketTypeNeedsAName"),
      });
      return null;
    }
    const tierProblem = parsed.map(paidTierProblem).find(Boolean);
    if (tierProblem) {
      toast.error(t("checkTheTicketTypes"), {
        description: ticketTierProblemMessage(tc, tierProblem),
      });
      return null;
    }
    return updateTickets.mutateAsync({
      eventId,
      currency: ticketCurrency,
      multipleTickets: parsed,
    });
  }

  // The notes that differ from what is saved, as the server takes them.
  const changedNotes = Object.entries(notes)
    .filter(([id, text]) => (savedNotes[id] ?? "") !== text)
    .map(([ticketTypeId, text]) => ({
      ticketTypeId,
      description: normalizeTicketTypeNote(text),
    }));

  async function saveTicketNotes(): Promise<UpdateTicketTypeNotesResult | null> {
    if (changedNotes.length === 0) return null;
    const noteProblem = ticketTypeNotesProblemMessage(
      tc,
      changedNotes.map((n) => n.description),
    );
    if (noteProblem) {
      toast.error(noteProblem);
      return null;
    }
    const res = await updateNotes.mutateAsync({ eventId, notes: changedNotes });
    if (res.status === 200) setSavedNotes(notes);
    return res;
  }

  // Group prices as the server takes them, and why they can't be saved.
  const groupTiers = sortGroupDiscountTiers(
    groupPrices
      .map((g) => ({
        minTickets: Number(g.minTickets),
        percentOff: Number(g.percentOff),
      }))
      .filter(
        (g) => Number.isInteger(g.minTickets) && Number.isInteger(g.percentOff),
      ),
  );
  const groupPriceIssue = groupDiscountTiersProblem(groupTiers);
  const groupPriceProblem = groupPriceIssue
    ? groupPricingProblemMessage(tc, groupPriceIssue)
    : null;
  const groupPricesChanged =
    JSON.stringify(groupTiers.map((g) => [g.minTickets, g.percentOff])) !==
    savedGroupPrices;

  async function saveGroupPrices() {
    if (groupPriceProblem) {
      toast.error(groupPriceProblem);
      return null;
    }
    const res = await updateGroupPrices.mutateAsync({
      eventId,
      tiers: groupTiers,
    });
    if (res.status === 200) {
      setSavedGroupPrices(
        JSON.stringify(groupTiers.map((g) => [g.minTickets, g.percentOff])),
      );
    }
    return res;
  }

  const eventData =
    query.data?.status === 200 ? query.data.data.event : undefined;

  return {
    isLoading: query.isLoading,
    /** Loading, offline and failed, told apart, for the form's gate. */
    loadView,
    loadError:
      query.isError ||
      (query.data && query.data.status !== 200
        ? (query.data as { message?: string }).message ||
          t("couldnTLoadThisEvent")
        : null),
    reload: () => query.refetch(),
    isReady: prefilled,
    locked,
    // basics
    title,
    setTitle,
    description,
    setDescription,
    website,
    setWebsite,
    capacity,
    setCapacity,
    category,
    selectCategory,
    categories: eventCategoriesAndTypes.map((c) => c.category),
    categoryTypes,
    types,
    toggleType,
    requireRegistration,
    setRequireRegistration,
    refundPolicy,
    setRefundPolicy,
    savedRefundPolicy,
    salesClose,
    setSalesClose,
    hasPaidTickets,
    textErrors,
    // flyer
    existingFlyer,
    newFlyerUri,
    pickFlyer,
    // schedule
    scheduleMode,
    setScheduleMode,
    dateMode,
    setDateMode: (m: "single" | "range") => {
      setDateMode(m);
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
    // ticket types
    ticketMode,
    setTicketMode,
    bookingUrl,
    setBookingUrl,
    bookingPriceFrom,
    setBookingPriceFrom,
    savedBookDirectly,
    capacityProblem,
    capacityHint,
    /** The saved ticketing is the FREE tier (promo codes unavailable). */
    savedFree:
      query.data?.status === 200 &&
      (query.data.data.event.ticket_type ?? []).some((t) => t.type === "FREE"),
    ticketPrice,
    setTicketPrice,
    ticketQuantity,
    setTicketQuantity,
    tiers,
    setTiers,
    ticketCurrency,
    saveTicketTypes,
    isSavingTicketTypes: updateTickets.isPending,
    // what each ticket includes, after the first sale
    noteTypes: (eventData?.ticket_type ?? []).filter((x) => x.id in notes),
    notes,
    setNote: (ticketTypeId: string, text: string) =>
      setNotes((prev) => ({ ...prev, [ticketTypeId]: text })),
    notesChanged: changedNotes.length > 0,
    saveTicketNotes,
    isSavingTicketNotes: updateNotes.isPending,
    // group prices
    groupPricingEnabled: !!eventData?.group_pricing_enabled,
    /** Ticket types whose amount the buyer chooses are switched on. */
    openAmountEnabled: !!eventData?.open_amount_enabled,
    groupPrices,
    setGroupPrices,
    groupPriceProblem,
    groupPricesChanged,
    saveGroupPrices,
    isSavingGroupPrices: updateGroupPrices.isPending,
    // submit
    save,
    isSaving: update.isPending,
  };
}

export type EventEdit = ReturnType<typeof useEventEdit>;
export type { EventForEditData };
