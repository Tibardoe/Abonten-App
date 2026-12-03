import { GroupPricesEditor } from "@/components/events/GroupPricesEditor";
import { RefundPolicyPicker } from "@/components/events/RefundPolicyPicker";
import { SalesClosePicker } from "@/components/events/SalesClosePicker";
import { TicketTierAmountFields } from "@/components/events/TicketTierAmountFields";
import type { EventWizard } from "@/features/events/useEventWizard";
import { useMarket } from "@/features/markets/MarketProvider";
import { uuidv4 } from "@/lib/uuid";
import { GROUP_PRICING_FLAG } from "@abonten/core/groupPricing";
import { OPEN_AMOUNT_FLAG } from "@abonten/core/openAmountTickets";
import { TICKET_TYPE_NOTE_MAX } from "@abonten/core/ticketTypeNote";
import { AppText, Button, Chip, Field, Input } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { Pressable, View } from "react-native";

// Step 5 of the event wizard — free, a single paid tier, or multiple named
// tiers. Mirrors the web TicketType + TicketInputs.
export function EventWizardTickets({ w }: { w: EventWizard }) {
  const t = useTranslations("events");
  const tCommon = useTranslations("common");
  // Group tickets and group prices: switched on per organizer by staff.
  const groupPricing = useMarket().flag(GROUP_PRICING_FLAG);
  // Ticket types whose amount the buyer chooses: the same kind of switch.
  const openAmount = useMarket().flag(OPEN_AMOUNT_FLAG);

  function addTier() {
    w.setTiers((prev) => [
      ...prev,
      {
        id: uuidv4(),
        name: "",
        price: "",
        quantity: "",
        admits: "1",
        description: "",
      },
    ]);
  }
  function patchTier(i: number, patch: Partial<(typeof w.tiers)[number]>) {
    w.setTiers((prev) =>
      prev.map((tier, idx) => (idx === i ? { ...tier, ...patch } : tier)),
    );
  }

  return (
    <View className="gap-4">
      <View className="flex-row flex-wrap gap-2">
        {(["free", "single", "multiple", "book_direct"] as const).map((m) => (
          <Chip
            key={m}
            label={
              m === "free"
                ? t("free")
                : m === "single"
                  ? t("onePrice")
                  : m === "multiple"
                    ? t("multipleTypes")
                    : t("bookDirectly.chip")
            }
            selected={w.ticketMode === m}
            onPress={() => w.setTicketMode(m)}
          />
        ))}
      </View>

      {w.ticketMode === "free" ? (
        <AppText variant="muted">
          {t("attendeesReserveAFreeTicketCapacity")}
        </AppText>
      ) : null}

      {/* Booked directly with the organizer (book-directly.md): their link
          and the lowest price; nothing is sold here. */}
      {w.ticketMode === "book_direct" ? (
        <View className="gap-3">
          <AppText variant="muted">{t("bookDirectly.wizardHint")}</AppText>
          <Field label={t("bookDirectly.link")}>
            <Input
              value={w.bookingUrl}
              onChangeText={w.setBookingUrl}
              keyboardType="url"
              autoCapitalize="none"
              autoCorrect={false}
              placeholder={t("bookDirectly.linkPlaceholder")}
            />
          </Field>
          <Field
            label={t("bookDirectly.priceFrom", { currency: w.currency ?? "" })}
            hint={t("bookDirectly.priceHint")}
          >
            <Input
              value={w.bookingPriceFrom}
              onChangeText={w.setBookingPriceFrom}
              keyboardType="decimal-pad"
              placeholder="0"
            />
          </Field>
        </View>
      ) : null}

      {w.ticketMode === "single" ? (
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Field label={t("price", { currency: w.currency ?? "" })}>
              <Input
                value={w.ticketPrice}
                onChangeText={w.setTicketPrice}
                keyboardType="decimal-pad"
                placeholder="0.00"
              />
            </Field>
          </View>
          <View className="flex-1">
            <Field label={t("quantity")} hint={t("optional")}>
              <Input
                value={w.ticketQuantity}
                onChangeText={w.setTicketQuantity}
                keyboardType="number-pad"
                placeholder={t("unlimited")}
              />
            </Field>
          </View>
        </View>
      ) : null}

      {w.ticketMode === "multiple" ? (
        <View className="gap-3">
          {w.tiers.map((tier, i) => (
            <View
              key={tier.id}
              className="gap-2 rounded-xl border border-border bg-card p-3"
            >
              <View className="flex-row items-center justify-between">
                <AppText variant="small" className="font-semibold">
                  {t("ticketTypeNumber", { number: i + 1 })}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    w.setTiers((prev) => prev.filter((_, idx) => idx !== i))
                  }
                >
                  <AppText variant="small" tone="error">
                    {t("remove")}
                  </AppText>
                </Pressable>
              </View>
              <Input
                value={tier.name}
                onChangeText={(v) => patchTier(i, { name: v })}
                placeholder={t("eGVip")}
              />
              <TicketTierAmountFields
                tier={tier}
                enabled={openAmount}
                currency={w.currency}
                onPatch={(patch) => patchTier(i, patch)}
              />
              <View className="flex-row gap-3">
                {tier.amountMode === "open" ? null : (
                  <View className="flex-1">
                    <Input
                      value={tier.price}
                      onChangeText={(v) => patchTier(i, { price: v })}
                      keyboardType="decimal-pad"
                      placeholder={t("price", { currency: w.currency ?? "" })}
                    />
                  </View>
                )}
                <View className="flex-1">
                  <Input
                    value={tier.quantity}
                    onChangeText={(v) => patchTier(i, { quantity: v })}
                    keyboardType="number-pad"
                    placeholder={t("qtyOptional")}
                  />
                </View>
              </View>
              {tier.amountMode !== "open" &&
              (groupPricing || Number(tier.admits) > 1) ? (
                <Field
                  label={tCommon("peoplePerTicket")}
                  hint={tCommon("peoplePerTicketHint")}
                >
                  <Input
                    value={tier.admits}
                    onChangeText={(v) => patchTier(i, { admits: v })}
                    keyboardType="number-pad"
                    placeholder="1"
                  />
                </Field>
              ) : null}
              {/* What the ticket includes, shown under its name. */}
              <Field
                label={tCommon("ticketNoteLabel")}
                hint={tCommon("ticketNoteHint", { max: TICKET_TYPE_NOTE_MAX })}
              >
                <Input
                  value={tier.description}
                  onChangeText={(v) => patchTier(i, { description: v })}
                  placeholder={tCommon("ticketNotePlaceholder")}
                  maxLength={TICKET_TYPE_NOTE_MAX}
                />
              </Field>
            </View>
          ))}
          <Button
            title={t("addTicketType")}
            variant="outline"
            size="sm"
            onPress={addTier}
          />
        </View>
      ) : null}

      {/* Capacity vs quantities, live (@abonten/core/ticketCapacity): the
          quantities that are set must fit the capacity from the Basics
          step; types without one share what is left. */}
      {w.capacityProblem ? (
        <AppText variant="small" tone="error" accessibilityLiveRegion="polite">
          {w.capacityProblem}
        </AppText>
      ) : w.capacityHint ? (
        <AppText variant="meta">{w.capacityHint}</AppText>
      ) : null}

      {/* When online sales close: free registrations and paid tickets
          alike. */}
      {w.ticketMode !== "book_direct" ? (
        <SalesClosePicker value={w.salesClose} onChange={w.setSalesClose} />
      ) : null}

      {/* Refunds -- only paid tickets have a price to give back. */}
      {w.ticketMode === "single" || w.ticketMode === "multiple" ? (
        <RefundPolicyPicker
          value={w.refundPolicy}
          onChange={w.setRefundPolicy}
        />
      ) : null}

      {/* Automatic group prices: paid events, for organizers it is on for. */}
      {(w.ticketMode === "single" || w.ticketMode === "multiple") &&
      (groupPricing || w.groupPrices.length > 0) ? (
        <GroupPricesEditor
          value={w.groupPrices}
          onChange={w.setGroupPrices}
          problem={w.groupPriceProblem}
        />
      ) : null}
    </View>
  );
}
