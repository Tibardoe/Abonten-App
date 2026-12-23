import type { ShopPaymentStart } from "@abonten/api-client";
import type { useRouter } from "expo-router";

type Router = ReturnType<typeof useRouter>;

// Handing a started payment from the cart to the order screen. The cart
// places the order, then REPLACES itself with the order's screen, which
// opens the payment screen on top of itself: when the payment is done (or
// fails, or is left), Back lands on the order, which reads itself again —
// never on a cart that has already been turned into an order.
//
// The order screen also remembers the last payment started for each order
// in this session, so "Check payment" asks about that one before anyone
// presses Pay again (a second charge would be refunded, but nobody should
// have to wait for that).

const handoff = new Map<string, ShopPaymentStart>();
const lastAttempt = new Map<string, string>();

export function handOverPayment(start: ShopPaymentStart): void {
  handoff.set(start.code, start);
  lastAttempt.set(start.code, start.attemptId);
}

export function takeHandedPayment(code: string): ShopPaymentStart | null {
  const start = handoff.get(code) ?? null;
  handoff.delete(code);
  return start;
}

export function lastPaymentAttempt(code: string): string | null {
  return lastAttempt.get(code) ?? null;
}

export function forgetPaymentAttempt(code: string): void {
  lastAttempt.delete(code);
}

/** Opens the payment screen for a started shop payment. */
export function openShopPayment(
  router: Router,
  start: ShopPaymentStart,
  labels: {
    contextTitle: string;
    amountLabel: string;
    successNote: string;
    successCtaLabel: string;
  },
): void {
  lastAttempt.set(start.code, start.attemptId);
  const ps = start.payment;
  router.push({
    pathname: "/(app)/payment/[attemptId]",
    params: {
      attemptId: start.attemptId,
      kind: "shop_order",
      mode: ps.mode,
      deepLink: `abonten://orders/${start.code}`,
      contextTitle: labels.contextTitle,
      amountLabel: labels.amountLabel,
      successNote: labels.successNote,
      successBack: "1",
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
