import type { ToolPaymentStart } from "@abonten/api-client";
import { isKnownCurrency } from "@abonten/core/money";
import { formatMoney } from "@abonten/core/money/formatMoney";
import type { useRouter } from "expo-router";

type Router = ReturnType<typeof useRouter>;

// Paying for a boost or a featured shop (docs/architecture/business-tools.md).
// The Buy screen starts the payment, then REPLACES itself with
// the one payment screen: when the payment is done (or fails, or is left),
// Back lands on the screen that opened Buy (the updates, the purchases),
// which reads its purchases afresh — the verification invalidates every
// Tools read on success — never on a Buy screen whose purchase has started.
//
// Never called on the iPhone app: boosts and featuring are digital goods
// (App Review 3.1.1, decision D6, lib/storePolicy), so the screens show no
// purchase there at all.

/** "GH₵30.00" in the app's language, from minor units. */
export function toolMoney(
  amountMinor: number,
  currency: string,
  locale: string,
): string {
  if (!isKnownCurrency(currency)) return String(amountMinor);
  return formatMoney({ amountMinor, currency }, { locale });
}

/** Opens the payment screen for a started boost or featured shop. */
export function openToolPayment(
  router: Router,
  start: ToolPaymentStart,
  labels: {
    contextTitle: string;
    amountLabel: string;
    successNote: string;
    successCtaLabel: string;
  },
): void {
  const ps = start.payment;
  router.replace({
    pathname: "/(app)/payment/[attemptId]",
    params: {
      attemptId: start.attemptId,
      kind: "tool_purchase",
      mode: ps.mode,
      deepLink: `abonten://organizer/tools/purchases?purchase=${encodeURIComponent(start.purchaseId)}`,
      contextTitle: labels.contextTitle,
      amountLabel: labels.amountLabel,
      successNote: labels.successNote,
      successBack: "1",
      successHref: "/(app)/organizer/tools/purchases",
      successCtaLabel: labels.successCtaLabel,
      ...(ps.mode === "popup"
        ? { authorizationUrl: ps.authorizationUrl }
        : ps.mode === "redirect"
          ? { authorizationUrl: ps.url }
          : {
              chargeStatus: ps.chargeStatus,
              displayMessage: ps.displayMessage,
            }),
    },
  });
}
