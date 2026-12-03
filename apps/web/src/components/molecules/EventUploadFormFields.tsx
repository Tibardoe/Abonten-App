import DateTimeSelectorBtn from "@/components/atoms/DateTimeSelectorBtn";
import PostAutoComplete from "@/components/atoms/PostAutoComplete";
import PostInput from "@/components/atoms/PostInput";
import PromoCodeBtn from "@/components/atoms/PromoCodeBtn";
import BookDirectlyFields from "@/components/molecules/BookDirectlyFields";
import CategoryFilter from "@/components/molecules/CategoryFilter";
import DateTimePicker from "@/components/molecules/DateTimePicker";
import GroupDiscountInputs from "@/components/molecules/GroupDiscountInputs";
import PromoCodeInputs from "@/components/molecules/PromoCodeInputs";
import RefundPolicySelect from "@/components/molecules/RefundPolicySelect";
import SalesCloseSelect from "@/components/molecules/SalesCloseSelect";
import TicketInputs from "@/components/molecules/TicketInputs";
import TicketType from "@/components/molecules/TicketType";
import TypeFilter from "@/components/molecules/TypeFilter";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { TICKET_MODE } from "@/events/ticketMode";
import type { useEventUploadForm } from "@/hooks/useEventUploadForm";
import { useMarketContext } from "@/hooks/useMarketContext";
import PlaceSearchSelect from "@/places/molecules/PlaceSearchSelect";
import { GROUP_PRICING_FLAG } from "@abonten/core/groupPricing";
import { OPEN_AMOUNT_FLAG } from "@abonten/core/openAmountTickets";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef } from "react";

type EventUploadFormFieldsProps = Pick<
  ReturnType<typeof useEventUploadForm>,
  | "form"
  | "control"
  | "selectedAddress"
  | "setSelectedAddress"
  | "addressInputRef"
  | "handleSelectCoordinates"
  | "dateType"
  | "setDateType"
  | "handleDateAndTime"
  | "initialDateRangeForPicker"
  | "initialDateEntriesForPicker"
  | "ticket"
  | "setTicket"
  | "checked"
  | "handleChecked"
  | "refundPolicy"
  | "handleRefundPolicy"
  | "salesClose"
  | "handleSalesClose"
  | "singleTicket"
  | "handleSingleTicket"
  | "singleTicketQuantity"
  | "handleSingleTicketQuantity"
  | "multipleTickets"
  | "handleMultipleTickets"
  | "handlePromoCodesChange"
  | "promoCodes"
  | "groupDiscounts"
  | "handleGroupDiscountsChange"
  | "bookingUrl"
  | "handleBookingUrl"
  | "bookingPriceFrom"
  | "handleBookingPriceFrom"
  | "bookingProblem"
  | "currency"
  | "capacityProblem"
  | "capacityHint"
  | "showPromoCodeFormPopup"
  | "handlePromoCodeFormPopup"
  | "category"
  | "setCategory"
  | "types"
  | "handleType"
  | "handleSubmit"
  | "onSubmit"
  | "selectedPlaceId"
  | "selectedPlaceName"
  | "handleSelectPlace"
  | "clearSelectedPlace"
  | "isPlacePreselected"
  | "hasAttemptedSubmit"
  | "invalidSection"
> & {
  className?: string;
  /** "Publishing as", above the fields (EventUploadModal owns its switch). */
  publishingAs?: ReactNode;
};

// The event-details fields shared by every step-2 (details) screen of the
// event upload flow. Previously pasted twice (once per desktop/mobile
// modal) with identical fields, validation messages and handlers.
//
// Section order follows a "what -> when/where -> details -> tickets ->
// promo" hierarchy. Promotion (featuring an event) intentionally has no
// field here at all -- it now only happens after creation, via Manage ->
// Events -> Promotion.
export default function EventUploadFormFields({
  form,
  control,
  selectedAddress,
  setSelectedAddress,
  addressInputRef,
  handleSelectCoordinates,
  dateType,
  setDateType,
  handleDateAndTime,
  initialDateRangeForPicker,
  initialDateEntriesForPicker,
  ticket,
  setTicket,
  checked,
  handleChecked,
  refundPolicy,
  handleRefundPolicy,
  salesClose,
  handleSalesClose,
  singleTicket,
  handleSingleTicket,
  singleTicketQuantity,
  handleSingleTicketQuantity,
  multipleTickets,
  handleMultipleTickets,
  handlePromoCodesChange,
  promoCodes,
  groupDiscounts,
  handleGroupDiscountsChange,
  bookingUrl,
  handleBookingUrl,
  bookingPriceFrom,
  handleBookingPriceFrom,
  bookingProblem,
  currency,
  capacityProblem,
  capacityHint,
  showPromoCodeFormPopup,
  handlePromoCodeFormPopup,
  category,
  setCategory,
  types,
  handleType,
  handleSubmit,
  onSubmit,
  selectedPlaceId,
  selectedPlaceName,
  handleSelectPlace,
  clearSelectedPlace,
  isPlacePreselected,
  hasAttemptedSubmit,
  invalidSection,
  className,
  publishingAs,
}: EventUploadFormFieldsProps) {
  const t = useTranslations("common");
  // Group tickets and group prices: switched on per organizer by staff.
  const groupPricing = useMarketContext().flag(GROUP_PRICING_FLAG);
  // Ticket types whose amount the buyer chooses: the same kind of switch.
  const openAmount = useMarketContext().flag(OPEN_AMOUNT_FLAG);

  const dateSectionRef = useRef<HTMLDivElement>(null);
  const locationSectionRef = useRef<HTMLDivElement>(null);
  const ticketSectionRef = useRef<HTMLDivElement>(null);

  // Points the organizer at whichever section a failed submit's manual
  // (non-RHF) validation blamed -- otherwise a 3-second toast is the only
  // clue, and the offending section may already be scrolled out of view.
  useEffect(() => {
    if (!invalidSection) return;
    const target = {
      date: dateSectionRef,
      location: locationSectionRef,
      tickets: ticketSectionRef,
    }[invalidSection];
    target.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [invalidSection]);

  return (
    <Form {...form}>
      <form className={className} onSubmit={handleSubmit(onSubmit)}>
        <div className="space-y-6 py-5 font-normal">
          {publishingAs}

          {/* Event basics -- what is the event? */}
          <div className="space-y-4 text-sm">
            <FormField
              control={control}
              name="title"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="text-sm font-medium">
                    {t("eventName")}
                  </FormLabel>
                  <FormControl>
                    <PostInput
                      type="text"
                      inputPlaceholder={t("title")}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage className="text-sm" />
                </FormItem>
              )}
            />

            <FormField
              control={control}
              name="description"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="text-sm font-medium">
                    {t("description")}
                  </FormLabel>
                  <FormControl>
                    <PostInput
                      type="text"
                      inputPlaceholder={t("description")}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage className="text-sm" />
                </FormItem>
              )}
            />

            <CategoryFilter handleCategory={setCategory} category={category} />
            {hasAttemptedSubmit && category === "" && (
              <p className="text-destructive text-sm">
                {t("selectEventCategory")}
              </p>
            )}

            <TypeFilter
              selectedTypes={types}
              selectedCategory={category}
              handleType={handleType}
            />
            {hasAttemptedSubmit && types.length === 0 && (
              <p className="text-destructive text-sm">
                {t("selectAtLeastOneTypeFor")}
              </p>
            )}
          </div>

          {/* Date and time -- when is it? */}
          <div ref={dateSectionRef} className="space-y-4 text-sm">
            <h2>{t("dateTime")}</h2>
            <div className="grid grid-cols-2 gap-4">
              <DateTimeSelectorBtn
                dateType="single"
                currentType={dateType}
                title={t("singleRange")}
                text={t("oneDateOrContinuousRange")}
                onClick={setDateType}
              />

              <DateTimeSelectorBtn
                dateType="specific"
                currentType={dateType}
                title={t("multipleDates")}
                text={t("setSpecificNonConsecutiveDates")}
                onClick={setDateType}
              />
            </div>

            {/* Every date here shares one stock of tickets: a play with
                separate seats per show needs the Shows card instead. */}
            {dateType === "specific" ? (
              <p className="text-muted-foreground text-xs">
                {t("multipleDatesShareTicketsHint")}
              </p>
            ) : null}

            <DateTimePicker
              handleDateAndTime={handleDateAndTime}
              dateType={dateType}
              initialRange={initialDateRangeForPicker}
              initialEntries={initialDateEntriesForPicker}
            />
          </div>

          {/* Location -- where is it? */}
          <div ref={locationSectionRef} className="space-y-4 text-sm">
            <h2>{t("location")}</h2>

            <PostAutoComplete
              ref={addressInputRef}
              address={{ address: setSelectedAddress }}
              onSelectCoordinates={handleSelectCoordinates}
              value={selectedAddress}
              placeholderText={{
                text: t("location"),
                svgUrl: "/assets/images/location.svg",
              }}
            />
            {hasAttemptedSubmit && selectedAddress === "" && (
              <p className="text-destructive text-sm">
                {t("locationRequired")}
              </p>
            )}

            {/* Venue / Place (optional) -- an alternative to typing the address
              above: pick an existing Abonten Place instead, which fills the
              address field for you. Hidden entirely when the venue is already
              locked in (opened from a place's own "+ Add Upcoming Event"
              button), per the Places spec. */}
            {!isPlacePreselected && (
              <PlaceSearchSelect
                selectedPlaceId={selectedPlaceId}
                selectedPlaceName={selectedPlaceName}
                onSelect={handleSelectPlace}
                onClear={clearSelectedPlace}
              />
            )}
          </div>

          {/* Event details -- capacity and website */}
          <div className="space-y-4 text-sm">
            <h2>{t("eventDetails")}</h2>

            {/* Abonten counts nobody in when people book with the
                organizer (book-directly.md). */}
            {ticket === TICKET_MODE.bookDirectly ? null : (
              <FormField
                control={control}
                name="capacity"
                render={({ field }) => (
                  <FormItem className="space-y-1.5">
                    <FormLabel className="text-sm font-medium">
                      {t("capacity")}
                    </FormLabel>
                    <FormControl>
                      <PostInput
                        type="number"
                        inputPlaceholder={t("capacity")}
                        {...field}
                        onChange={(e) =>
                          field.onChange(
                            (e.target as HTMLInputElement).valueAsNumber,
                          )
                        }
                      />
                    </FormControl>
                    <p className="text-xs text-muted-foreground">
                      {t("leaveBlankForUnlimitedCapacity")}
                    </p>
                    <FormMessage className="text-sm" />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={control}
              name="website_url"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="text-sm font-medium">
                    {t("websiteOptional")}
                  </FormLabel>
                  <FormControl>
                    <PostInput
                      type="text"
                      inputPlaceholder={t("websiteOptional")}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage className="text-sm" />
                </FormItem>
              )}
            />
          </div>

          {/* Tickets -- how can people attend? */}
          <div ref={ticketSectionRef} className="space-y-3 text-sm font-normal">
            <h2>{t("tickets")}</h2>

            <TicketType
              handleTicket={setTicket}
              ticket={ticket}
              checked={checked}
              handleChecked={handleChecked}
            />

            {ticket === TICKET_MODE.single && (
              <TicketInputs
                ticketType={ticket}
                singleTicketPrice={singleTicket}
                handleSingleTicket={handleSingleTicket}
                singleTicketQuantity={singleTicketQuantity}
                handleSingleTicketQuantity={handleSingleTicketQuantity}
              />
            )}

            {ticket === TICKET_MODE.bookDirectly && (
              <BookDirectlyFields
                url={bookingUrl}
                priceFrom={bookingPriceFrom}
                onUrlChange={handleBookingUrl}
                onPriceFromChange={handleBookingPriceFrom}
                currency={currency}
                problem={bookingProblem}
              />
            )}

            {ticket === TICKET_MODE.multiple && (
              <TicketInputs
                ticketType={ticket}
                multipleTickets={multipleTickets}
                handleMultipleTickets={handleMultipleTickets}
                groupTicketsEnabled={groupPricing}
                openAmountEnabled={openAmount}
              />
            )}

            {/* Capacity vs quantities, live (@abonten/core/ticketCapacity):
                the quantities that are set must fit the capacity; types
                without one share what is left. */}
            {capacityProblem ? (
              <p role="alert" className="text-sm text-destructive">
                {capacityProblem}
              </p>
            ) : capacityHint ? (
              <p className="text-xs text-muted-foreground">{capacityHint}</p>
            ) : null}

            {/* When online sales close: free registrations and paid
                tickets alike. */}
            {ticket && ticket !== TICKET_MODE.bookDirectly ? (
              <SalesCloseSelect
                value={salesClose}
                onChange={handleSalesClose}
              />
            ) : null}

            {/* Refunds -- only paid tickets have a price to give back. */}
            {ticket !== TICKET_MODE.free &&
            ticket !== TICKET_MODE.bookDirectly &&
            ticket ? (
              <RefundPolicySelect
                value={refundPolicy}
                onChange={handleRefundPolicy}
              />
            ) : null}
          </div>

          {/* Promo codes -- optional, relates directly to ticket purchasing.
              A free event has no price to discount, so the section is not
              offered at all (and the hook drops any drafted codes). */}
          {ticket === TICKET_MODE.bookDirectly ? null : ticket === "Free" ? (
            <p className="text-xs text-muted-foreground">
              {t("promoCodesArenTAvailableOn")}
            </p>
          ) : (
            <div className="space-y-2 text-sm font-normal">
              <PromoCodeBtn
                handlePromoCodeFormPopup={handlePromoCodeFormPopup}
              />

              {showPromoCodeFormPopup && (
                <PromoCodeInputs
                  onPromoCodesChange={handlePromoCodesChange}
                  initialPromoCodes={promoCodes}
                />
              )}
            </div>
          )}

          {/* Group prices -- automatic % off from a number of tickets in
              one order. Only for organizers it is switched on for, and
              never on a free event. */}
          {ticket &&
            ticket !== TICKET_MODE.free &&
            ticket !== TICKET_MODE.bookDirectly &&
            (groupPricing || groupDiscounts.length > 0) && (
              <div className="space-y-2 text-sm font-normal">
                <h2>{t("groupPrices")}</h2>
                <GroupDiscountInputs
                  tiers={groupDiscounts}
                  onChange={handleGroupDiscountsChange}
                />
              </div>
            )}

          <hr className="border-border" />
        </div>
      </form>
    </Form>
  );
}
