"use client";

import setEventGroupDiscounts from "@/actions/setEventGroupDiscounts";
import updateEventTicketTypes from "@/actions/updateEventTicketTypes";
import ManagePromoCodesButton from "@/components/atoms/ManagePromoCodesButton";
import BookDirectlyFields from "@/components/molecules/BookDirectlyFields";
import EditEventFormFields from "@/components/molecules/EditEventFormFields";
import GroupDiscountInputs from "@/components/molecules/GroupDiscountInputs";
import TicketInputs from "@/components/molecules/TicketInputs";
import TicketType from "@/components/molecules/TicketType";
import TicketTypeNotesEditor from "@/events/molecules/TicketTypeNotesEditor";
import ManageEventPhotosSection from "@/events/organisms/ManageEventPhotosSection";
import { TICKET_MODE, type TicketMode } from "@/events/ticketMode";
import { useEventEditForm } from "@/hooks/useEventEditForm";
import { useToast } from "@/hooks/useToast";
import {
  bookDirectlyProblemMessage,
  readBookDirectly,
} from "@abonten/core/bookDirectly";
import {
  type GroupDiscountTier,
  purchasesLeft,
} from "@abonten/core/checkoutPricing";
import {
  ticketCapacityHint,
  ticketCapacityProblem,
} from "@abonten/core/ticketCapacity";
import {
  FREE_TICKET_TYPE,
  SINGLE_TICKET_TYPE,
} from "@abonten/core/ticketTiers";
import type {
  ManagedEvent,
  ManagedEventTicketType,
} from "@abonten/types/managedEventType";
import type { Ticket } from "@abonten/types/ticketType";
import { useTranslations } from "next-intl";
import { useState } from "react";

// The name the create flow stores for an event with one paid ticket type
// (a value in ticket_type.type, never shown as words).

type ManageEventDetailsSectionProps = {
  event: ManagedEvent;
  hasConfirmedParticipation: boolean;
  onSaved: () => void;
};

function inferInitialTicketState(
  ticketTypes: ManagedEventTicketType[],
  event: { booking_url: string | null; currency: string | null },
): {
  mode: TicketMode;
  singleTicket: number | null;
  singleTicketQuantity: number | null;
  multipleTickets: Ticket[];
  currency: string;
} {
  const currency = ticketTypes[0]?.currency ?? event.currency ?? "";

  // Booked directly with the organizer (book-directly.md): no ticket types.
  if (event.booking_url) {
    return {
      mode: TICKET_MODE.bookDirectly,
      singleTicket: null,
      singleTicketQuantity: null,
      multipleTickets: [],
      currency,
    };
  }

  if (ticketTypes.length === 1 && ticketTypes[0].type === FREE_TICKET_TYPE) {
    return {
      mode: TICKET_MODE.free,
      singleTicket: null,
      singleTicketQuantity: null,
      multipleTickets: [],
      currency,
    };
  }

  if (ticketTypes.length === 1 && ticketTypes[0].type === SINGLE_TICKET_TYPE) {
    return {
      mode: TICKET_MODE.single,
      singleTicket: ticketTypes[0].price,
      singleTicketQuantity: ticketTypes[0].quantity,
      multipleTickets: [],
      currency,
    };
  }

  return {
    mode: TICKET_MODE.multiple,
    singleTicket: null,
    singleTicketQuantity: null,
    multipleTickets: ticketTypes.map((t) => ({
      category: t.type ?? "",
      price: t.price ?? 0,
      // Stored as places (people); the form edits purchases.
      quantity: purchasesLeft(t.quantity, t.admits),
      admits: t.admits ?? 1,
      availableFrom: t.available_from ? new Date(t.available_from) : undefined,
      availableUntil: t.available_until
        ? new Date(t.available_until)
        : undefined,
      description: t.description ?? null,
      // An amount the buyer chooses (@abonten/core/openAmountTickets).
      amountMode: t.amount_mode === "open" ? "open" : "fixed",
      minAmount: t.min_amount == null ? null : Number(t.min_amount),
      maxAmount: t.max_amount == null ? null : Number(t.max_amount),
      amountStep: t.amount_step == null ? null : Number(t.amount_step),
    })),
    currency,
  };
}

// Details/Edit tab of the Unified Event Management page. Reuses
// useEventEditForm + EditEventFormFields directly for the core fields
// (title/description/location/dates/category/website/capacity/flyer) — the
// exact same hook/component EditEventModal.tsx used to render inside a
// modal, now embedded in a page instead (EditEventModal.tsx itself has been
// retired, see EditEventButton.tsx). Adds the two capabilities event editing
// never had before: a ticket-types editor and a promo-codes entry point,
// both locked entirely once the event has confirmed tickets (Part 6/7 of
// the Unified Event Management spec).
export default function ManageEventDetailsSection({
  event,
  hasConfirmedParticipation,
  onSaved,
}: ManageEventDetailsSectionProps) {
  const t = useTranslations("events");
  const tc = useTranslations("core");

  const toast = useToast();

  const eventEditForm = useEventEditForm({
    eventId: event.id,
    onSuccess: onSaved,
  });

  const {
    isSubmitting,
    isResolvingLocation,
    isFetchingEvent,
    isReady,
    handleSubmit,
    onSubmit,
  } = eventEditForm;

  const initialTicketState = inferInitialTicketState(
    event.ticket_type ?? [],
    event,
  );

  const [ticketMode, setTicketMode] = useState<TicketMode | null>(
    initialTicketState.mode,
  );
  const [ticketRegistrationChecked, setTicketRegistrationChecked] =
    useState(false);
  const [singleTicket, setSingleTicket] = useState<number | null>(
    initialTicketState.singleTicket,
  );
  const [singleTicketQuantity, setSingleTicketQuantity] = useState<
    number | null
  >(initialTicketState.singleTicketQuantity);
  const [multipleTickets, setMultipleTickets] = useState<Ticket[]>(
    initialTicketState.multipleTickets,
  );
  const [isSavingTickets, setIsSavingTickets] = useState(false);
  const [bookingUrl, setBookingUrl] = useState<string>(event.booking_url ?? "");
  const [bookingPriceFrom, setBookingPriceFrom] = useState<string>(
    event.booking_price_from == null ? "" : String(event.booking_price_from),
  );
  const [bookingProblem, setBookingProblem] = useState<string | null>(null);

  // Group tickets and group prices (switched on per organizer by staff).
  const groupPricingEnabled = !!event.group_pricing_enabled;
  const initialGroupDiscounts: GroupDiscountTier[] = (
    event.event_group_discount ?? []
  ).map((row) => ({
    minTickets: row.min_tickets,
    percentOff: row.percent_off,
  }));
  const [groupDiscounts, setGroupDiscounts] = useState<GroupDiscountTier[]>(
    initialGroupDiscounts,
  );
  const [isSavingGroupPrices, setIsSavingGroupPrices] = useState(false);
  const groupPricesChanged =
    JSON.stringify(groupDiscounts) !== JSON.stringify(initialGroupDiscounts);

  const handleSaveGroupPrices = async () => {
    setIsSavingGroupPrices(true);
    try {
      const response = await setEventGroupDiscounts({
        eventId: event.id,
        tiers: groupDiscounts,
      });
      if (response.status === 200) {
        toast.success(response.message);
        onSaved();
      } else {
        toast.error(`❌ ${response.message}`);
      }
    } finally {
      setIsSavingGroupPrices(false);
    }
  };

  const handleSaveTicketTypes = async () => {
    const booking =
      ticketMode === TICKET_MODE.bookDirectly
        ? readBookDirectly({ url: bookingUrl, priceFrom: bookingPriceFrom })
        : null;
    if (booking && !booking.ok) {
      setBookingProblem(bookDirectlyProblemMessage(tc, booking.problem));
      return;
    }
    setIsSavingTickets(true);
    try {
      const response = await updateEventTicketTypes({
        eventId: event.id,
        freeEvents: ticketMode,
        currency: initialTicketState.currency,
        singleTicket: booking ? null : singleTicket,
        singleTicketQuantity,
        multipleTickets: booking ? [] : multipleTickets,
        bookDirectly: booking?.ok
          ? { url: booking.url, priceFrom: booking.priceFrom }
          : null,
      });

      if (response.status === 200) {
        toast.success(t("ticketTypesUpdatedSuccessfully"));
        onSaved();
      } else {
        toast.error(`❌ ${response.message}`);
      }
    } finally {
      setIsSavingTickets(false);
    }
  };

  // Capacity (the core-fields form) vs the ticket quantities being edited
  // here, live — the same rule updateEventCore / updateEventTicketTypesCore
  // and the database apply (@abonten/core/ticketCapacity).
  const watchedCapacity = eventEditForm.form.watch("capacity");
  const tiersForCapacity =
    ticketMode === TICKET_MODE.single
      ? [{ quantity: singleTicketQuantity }]
      : ticketMode === TICKET_MODE.multiple
        ? multipleTickets.map((t) => ({
            quantity:
              t.quantity == null
                ? t.quantity
                : t.quantity * Math.max(1, t.admits ?? 1),
          }))
        : [];
  const sellsHere =
    !!ticketMode &&
    ticketMode !== TICKET_MODE.free &&
    ticketMode !== TICKET_MODE.bookDirectly &&
    initialTicketState.mode !== TICKET_MODE.bookDirectly;
  const capacityProblem = sellsHere
    ? ticketCapacityProblem(tc, watchedCapacity, tiersForCapacity)
    : null;
  const capacityHint = sellsHere
    ? ticketCapacityHint(tc, watchedCapacity, tiersForCapacity)
    : null;

  const saveButtonLabel = isResolvingLocation
    ? t("resolvingLocation")
    : isSubmitting
      ? t("saving")
      : t("saveChanges2");

  // Wait for prefill to actually finish (isReady), not just for the raw
  // fetch to settle (isFetchingEvent) -- there's one render in between where
  // the query has resolved but the hook's own hydration effect hasn't run
  // yet, so initialRange/initialEntries are still undefined. DateTimePicker
  // seeds its internal date state from those props only once, at mount
  // (useState's lazy initializer), so mounting it during that gap
  // permanently locked its date/time in as empty even once the real values
  // arrived a moment later -- title/description/category didn't show this
  // because they're driven by react-hook-form's reset() or passed straight
  // through as live props instead of being seeded once.
  if (isFetchingEvent || !isReady) {
    return (
      <div className="flex items-center justify-center py-10 text-muted-foreground text-sm">
        {t("loadingEvent")}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <EditEventFormFields
          {...eventEditForm}
          restrictedLocked={hasConfirmedParticipation}
          bookDirectly={initialTicketState.mode === TICKET_MODE.bookDirectly}
        />

        {capacityProblem && (
          <p role="alert" className="text-sm text-destructive">
            {capacityProblem}
          </p>
        )}

        <button
          type="button"
          onClick={handleSubmit(onSubmit)}
          disabled={isSubmitting || !isReady || !!capacityProblem}
          className="w-full bg-primary text-primary-foreground py-3 rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-60"
        >
          {saveButtonLabel}
        </button>
      </div>

      <hr className="border-border" />

      <ManageEventPhotosSection eventId={event.id} />

      <hr className="border-border" />

      <div className="space-y-4">
        <div>
          <h2 className="font-semibold text-lg">{t("ticketTypes")}</h2>
          <p className="text-sm text-muted-foreground">
            {hasConfirmedParticipation
              ? t("thisEventAlreadyHasConfirmedTickets")
              : t("ticketOptionsIntro")}
          </p>
        </div>

        <fieldset
          disabled={hasConfirmedParticipation}
          className={
            hasConfirmedParticipation ? "opacity-60 space-y-4" : "space-y-4"
          }
        >
          <TicketType
            ticket={ticketMode}
            handleTicket={setTicketMode}
            checked={ticketRegistrationChecked}
            handleChecked={setTicketRegistrationChecked}
          />

          {ticketMode === TICKET_MODE.single && (
            <TicketInputs
              ticketType={ticketMode}
              singleTicketPrice={singleTicket}
              handleSingleTicket={setSingleTicket}
              singleTicketQuantity={singleTicketQuantity}
              handleSingleTicketQuantity={setSingleTicketQuantity}
            />
          )}

          {ticketMode === TICKET_MODE.bookDirectly && (
            <BookDirectlyFields
              url={bookingUrl}
              priceFrom={bookingPriceFrom}
              onUrlChange={(value) => {
                setBookingUrl(value);
                setBookingProblem(null);
              }}
              onPriceFromChange={(value) => {
                setBookingPriceFrom(value);
                setBookingProblem(null);
              }}
              currency={initialTicketState.currency || null}
              problem={bookingProblem}
            />
          )}

          {ticketMode === TICKET_MODE.multiple && (
            <TicketInputs
              ticketType={ticketMode}
              multipleTickets={multipleTickets}
              handleMultipleTickets={setMultipleTickets}
              groupTicketsEnabled={groupPricingEnabled}
              openAmountEnabled={!!event.open_amount_enabled}
              // Before the first sale each type's note is edited in place
              // and saved with the types; after it, the notes editor below.
              notesEditable={!hasConfirmedParticipation}
            />
          )}

          {capacityProblem ? (
            <p role="alert" className="text-sm text-destructive">
              {capacityProblem}
            </p>
          ) : capacityHint ? (
            <p className="text-xs text-muted-foreground">{capacityHint}</p>
          ) : null}

          {ticketMode === TICKET_MODE.free &&
            initialTicketState.mode !== TICKET_MODE.free && (
              <p className="text-xs text-muted-foreground">
                {t("makingThisEventFreeRemovesIts")}
              </p>
            )}
        </fieldset>

        {/* What each type includes stays editable after the first sale:
            it changes no money (PROJECT.md §90). */}
        {hasConfirmedParticipation &&
          initialTicketState.mode === TICKET_MODE.multiple && (
            <TicketTypeNotesEditor
              eventId={event.id}
              ticketTypes={event.ticket_type ?? []}
              onSaved={onSaved}
            />
          )}

        {!hasConfirmedParticipation && (
          <button
            type="button"
            onClick={handleSaveTicketTypes}
            disabled={isSavingTickets || !ticketMode || !!capacityProblem}
            className="w-full bg-primary text-primary-foreground py-3 rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-60"
          >
            {isSavingTickets ? t("saving") : t("saveTicketTypes")}
          </button>
        )}
      </div>

      {initialTicketState.mode !== TICKET_MODE.free &&
        (groupPricingEnabled || initialGroupDiscounts.length > 0) && (
          <>
            <hr className="border-border" />
            <div className="space-y-4">
              <div>
                <h2 className="font-semibold text-lg">{t("groupPrices")}</h2>
                <p className="text-sm text-muted-foreground">
                  {t("groupPricesEditableAnyTime")}
                </p>
              </div>
              <GroupDiscountInputs
                tiers={groupDiscounts}
                onChange={setGroupDiscounts}
                disabled={isSavingGroupPrices}
              />
              <button
                type="button"
                onClick={handleSaveGroupPrices}
                disabled={isSavingGroupPrices || !groupPricesChanged}
                className="w-full bg-primary text-primary-foreground py-3 rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-60"
              >
                {isSavingGroupPrices ? t("saving") : t("saveGroupPrices")}
              </button>
            </div>
          </>
        )}

      {initialTicketState.mode === TICKET_MODE.bookDirectly ? null : (
        <>
          <hr className="border-border" />

          <div>
            <h2 className="font-semibold text-lg mb-2">{t("promoCodes")}</h2>
            {initialTicketState.mode === TICKET_MODE.free ? (
              <p className="text-sm text-muted-foreground">
                {t("promoCodesArenTAvailableOn")}
              </p>
            ) : (
              <ManagePromoCodesButton eventId={event.id} />
            )}
          </div>
        </>
      )}
    </div>
  );
}
