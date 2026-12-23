import type { Database } from "@abonten/types/database.types";
// Shared "reuse an open attempt for the same method, else cancel the old one
// and insert a fresh row" logic for payment_attempt, extracted out of
// createPaymentAttempt.ts so createMultiCheckoutPaymentAttempt.ts (paying for
// several checkout sessions at once) doesn't duplicate it. Deliberately NOT a
// "use server" Server Action — same category as ticketInventory.ts/
// promoUsage.ts: it accepts an arbitrary userId with no session binding of
// its own, so it must only ever be reached through actions that already
// resolved userId from the caller's own session.
//
// payment_attempt is written only on the server (clients lost INSERT/UPDATE
// in migration lock_money_path_client_writes), so the upsert below runs on
// the service-role client and scopes every query to `userId` itself.

import { logger } from "@abonten/core/logger";
import type { SupabaseClient } from "@supabase/supabase-js";
import { tr } from "../i18n/requestLocale";
import { getSupabaseServiceClient } from "../supabase/serviceClient";

export type PaymentAttemptRow = {
  id: string;
  provider: string;
  country_code: string | null;
  status:
    | "initiated"
    | "pending"
    | "processing"
    | "succeeded"
    | "failed"
    | "cancelled"
    | "refunded";
  amount: number;
  currency: string;
  payment_method_id: string | null;
  provider_reference: string | null;
  metadata: Record<string, unknown> | null;
};

const PAYMENT_ATTEMPT_ROW_SELECT =
  "id, provider, country_code, status, amount, currency, payment_method_id, provider_reference, metadata";

type UpsertPaymentAttemptResult =
  | { status: 409 | 500; message: string }
  | { status: 200; data: PaymentAttemptRow };

/**
 * Records that the user has chosen a saved payment method to pay for one
 * still-pending checkout (ticket, place promotion, or event promotion) or
 * one part of a Pay small small plan — it does NOT complete the purchase. Retrying with the same method reuses the
 * still-open attempt
 * instead of spawning duplicates; switching methods cancels the old attempt
 * and opens a new one. When paymentGroupId is given, it tags the row (new or
 * reused) as belonging to that combined pay action, so several sessions paid
 * together stay traceable as one group without merging their rows.
 */
export async function upsertPaymentAttemptForSession(
  userId: string,
  matchColumn:
    | "checkout_session_id"
    | "place_promotion_checkout_id"
    | "event_promotion_checkout_id"
    | "content_campaign_checkout_id"
    | "ticket_plan_id"
    | "shop_order_id"
    | "tool_purchase_id",
  matchValue: string,
  amount: number,
  currency: string,
  paymentMethodId: string | null,
  paymentGroupId: string | undefined,
  market: { countryCode: string; provider: string },
  extra: { taxMinor?: number; method?: string } = {},
): Promise<UpsertPaymentAttemptResult> {
  const supabase = getSupabaseServiceClient();
  const { data: existingAttempt, error: existingError } = await supabase
    .from("payment_attempt")
    .select(PAYMENT_ATTEMPT_ROW_SELECT)
    .eq(matchColumn, matchValue)
    .eq("user_id", userId)
    .in("status", ["initiated", "pending", "processing"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingError) {
    logger.error(`Failed checking existing attempt: ${existingError.message}`);
    return { status: 500, message: tr("somethingWentWrong") };
  }

  if (existingAttempt) {
    // The same choice again reuses the open attempt (and its provider
    // reference): same saved instrument, same way to pay, same provider.
    // Two hosted methods (card vs bank transfer) both have no saved
    // instrument, so the method and provider are compared too.
    const existingMethod = (
      existingAttempt.metadata as Record<string, unknown> | null
    )?.method;
    // …and the same amount: an attempt is bound to what it costs. A changed
    // price (quantity, promo, fee) gets a fresh attempt, so a provider page
    // opened for the old amount can never be handed back for the new one.
    const sameAmount =
      existingAttempt.currency === currency.toUpperCase() &&
      Math.round(Number(existingAttempt.amount) * 1000) ===
        Math.round(amount * 1000);
    const sameChoice =
      sameAmount &&
      existingAttempt.payment_method_id === paymentMethodId &&
      existingAttempt.provider === market.provider &&
      (paymentMethodId !== null ||
        (typeof existingMethod === "string" &&
          existingMethod === extra.method));
    if (sameChoice) {
      if (!paymentGroupId) {
        return { status: 200, data: existingAttempt as PaymentAttemptRow };
      }

      const { data: updated, error: updateError } = await supabase
        .from("payment_attempt")
        .update({
          payment_group_id: paymentGroupId,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingAttempt.id)
        .eq("user_id", userId)
        .select(PAYMENT_ATTEMPT_ROW_SELECT)
        .single();

      if (updateError) {
        logger.error(
          `Failed grouping existing attempt: ${updateError.message}`,
        );
        return { status: 500, message: tr("somethingWentWrong") };
      }

      return { status: 200, data: updated as PaymentAttemptRow };
    }

    // A payment being confirmed right now is never cancelled from under
    // the finalizer.
    if (existingAttempt.status === "processing") {
      return {
        status: 409,
        message: tr("aPaymentForThisOrderIs"),
      };
    }
    await supabase
      .from("payment_attempt")
      .update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("id", existingAttempt.id)
      .eq("user_id", userId)
      .in("status", ["initiated", "pending"]);
  }

  const { data: attempt, error: insertError } = await supabase
    .from("payment_attempt")
    .insert({
      user_id: userId,
      [matchColumn]: matchValue,
      payment_method_id: paymentMethodId,
      amount,
      currency: currency.toUpperCase(),
      provider: market.provider,
      country_code: market.countryCode,
      status: "initiated",
      payment_group_id: paymentGroupId ?? null,
      metadata:
        extra.taxMinor || extra.method
          ? {
              ...(extra.taxMinor ? { tax_minor: extra.taxMinor } : {}),
              ...(extra.method ? { method: extra.method } : {}),
            }
          : null,
      // matchColumn is a dynamic (CheckoutMatchColumn) key -- the typed
      // insert's excess-property check can't be validated against a
      // computed property name.
    } as unknown as Database["public"]["Tables"]["payment_attempt"]["Insert"])
    .select(PAYMENT_ATTEMPT_ROW_SELECT)
    .single();

  if (insertError?.code === "23505") {
    // Another request opened this checkout's attempt at the same moment
    // (a double-tapped Pay); one open attempt per checkout is enforced by
    // the database, so this one stands down instead of starting a second
    // charge.
    return {
      status: 409,
      message: tr("thisPaymentIsAlreadyBeingStarted"),
    };
  }
  if (insertError) {
    logger.error(`Failed creating payment attempt: ${insertError.message}`);
    return { status: 500, message: tr("somethingWentWrong") };
  }

  return { status: 200, data: attempt as PaymentAttemptRow };
}

type CheckoutMatchColumn =
  | "checkout_session_id"
  | "place_promotion_checkout_id"
  | "event_promotion_checkout_id"
  | "content_campaign_checkout_id"
  | "ticket_plan_id"
  | "shop_order_id"
  | "tool_purchase_id";

/**
 * The Phase 12 payment-race guard: is a payment currently in flight for this
 * checkout? Cancelling a checkout while Paystack is mid-confirmation could
 * orphan a successful charge (a paid payment_attempt pointing at a checkout
 * that was cancelled out from under it), so every checkout-cancellation path
 * must check this before flipping a checkout to 'cancelled'.
 */
export async function hasOpenPaymentAttempt(
  supabase: SupabaseClient<Database>,
  matchColumn: CheckoutMatchColumn,
  matchValue: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("payment_attempt")
    .select("id")
    .eq(matchColumn, matchValue)
    .in("status", ["initiated", "pending", "processing"])
    .limit(1)
    .maybeSingle();

  if (error) {
    logger.error(`Failed checking open payment attempts: ${error.message}`);
    // Fail closed: if this can't be verified, don't risk cancelling a
    // checkout that might actually be mid-payment.
    return true;
  }

  return !!data;
}

export type LatestPaymentAttemptStatus = {
  id: string;
  status: PaymentAttemptRow["status"] | "fulfillment_failed";
  failureReason: string | null;
};

/**
 * The most recent payment_attempt for a checkout, regardless of state —
 * used purely for display (e.g. showing a "payment succeeded, we're
 * completing your purchase" recovery banner on a checkout page revisit,
 * instead of relying only on the live component's in-memory state).
 */
export async function getLatestPaymentAttemptStatus(
  supabase: SupabaseClient<Database>,
  matchColumn: CheckoutMatchColumn,
  matchValue: string,
): Promise<LatestPaymentAttemptStatus | null> {
  const { data, error } = await supabase
    .from("payment_attempt")
    .select("id, status, failure_reason")
    .eq(matchColumn, matchValue)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    if (error) {
      logger.error(`Failed fetching latest payment attempt: ${error.message}`);
    }
    return null;
  }

  return {
    id: data.id,
    status: data.status as LatestPaymentAttemptStatus["status"],
    failureReason: data.failure_reason ?? null,
  };
}
