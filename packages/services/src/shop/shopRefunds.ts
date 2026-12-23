import { logger } from "@abonten/core/logger";
import { money } from "@abonten/core/money/money";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import { resolveProviderAccount } from "../payments/providers/registry";
import { PaymentProviderError } from "../payments/providers/types";
import { getSupabaseServiceClient } from "../supabase/serviceClient";
import { noticeShopRefundProblem, noticeShopRefunded } from "./shopNotices";

// A cancelled shop order is refunded in full (docs/architecture/shop.md
// §3.3): the database plans it with the cancellation (the seller's sale and
// the fee reversed, the payment refund_pending, the order's refund_status
// 'planned'), and here the provider is asked, once.
//
// Asking twice could refund twice, so the order is CLAIMED ('planned' →
// 'requesting') before the provider is called, and a failure that might
// have reached the provider is never retried automatically: it goes to
// staff (Admin › Shop › Orders) with an incident. Only an answer that says
// the provider did nothing (rate limited, unavailable) puts the order back
// to be asked again by the next run of the shop job.

const BATCH = 50;
/** An order still 'requesting' after this long is handed to staff. */
export const SHOP_STUCK_REQUESTING_MINUTES = 15;

type PlannedRefund = {
  id: string;
  code: string;
  currency: string;
  country_code: string;
  refund_minor: number | null;
  refund_attempts: number;
  transaction: {
    id: string;
    provider: string | null;
    provider_reference: string | null;
    provider_transaction_id: string | null;
  } | null;
};

function provablyNotProcessed(error: unknown): boolean {
  return (
    error instanceof PaymentProviderError &&
    (error.httpStatus === 429 || error.httpStatus === 503)
  );
}

async function openIncident(summary: string): Promise<void> {
  const { error } = await getSupabaseServiceClient().rpc(
    "open_reconciliation_incident",
    {
      p_component: "shop.refund",
      p_title: "A shop refund needs a person",
      p_summary: summary,
      p_severity: "high",
    },
  );
  if (error) {
    logger.error(`shopRefunds: incident not opened (${error.message})`);
  }
}

/**
 * Asks the provider for every planned refund (of one order, or of all),
 * each at most once.
 */
export async function requestPlannedShopRefunds(
  filter: { orderId?: string } = {},
): Promise<{ requested: number; handedToStaff: number; retryLater: number }> {
  const supabase = getSupabaseServiceClient();
  let query = supabase
    .from("shop_order")
    .select(
      "id, code, currency, country_code, refund_minor, refund_attempts, transaction:transaction_id(id, provider, provider_reference, provider_transaction_id)",
    )
    .eq("refund_status", "planned")
    .order("cancelled_at", { ascending: true })
    .limit(BATCH);
  if (filter.orderId) query = query.eq("id", filter.orderId);
  const { data, error } = await query;
  if (error) {
    logger.error(`shopRefunds: listing refunds failed (${error.message})`);
    return { requested: 0, handedToStaff: 0, retryLater: 0 };
  }

  let requested = 0;
  let handedToStaff = 0;
  let retryLater = 0;

  for (const order of (data ?? []) as unknown as PlannedRefund[]) {
    const txn = order.transaction;
    const amountMinor = Number(order.refund_minor ?? 0);
    if (!txn?.provider || !txn.provider_reference || amountMinor <= 0) {
      // Nothing the provider could be asked for: staff look.
      await supabase
        .from("shop_order")
        .update({
          refund_status: "failed",
          refund_failure: "No provider charge to refund",
        })
        .eq("id", order.id)
        .eq("refund_status", "planned");
      await openIncident(
        `Shop order ${order.code} has a planned refund but no provider charge to refund. Check it in Admin › Shop › Orders.`,
      );
      handedToStaff += 1;
      continue;
    }

    const { data: claimed } = await supabase
      .from("shop_order")
      .update({
        refund_status: "requesting",
        refund_claimed_at: new Date().toISOString(),
        refund_attempts: order.refund_attempts + 1,
      })
      .eq("id", order.id)
      .eq("refund_status", "planned")
      .select("id")
      .maybeSingle();
    if (!claimed) continue; // another run took it

    try {
      const { provider, account } = await resolveProviderAccount({
        countryCode: order.country_code,
        currency: order.currency.trim(),
        providerCode: txn.provider,
      });
      await provider.refund(account, {
        reference: txn.provider_reference,
        providerTransactionId: txn.provider_transaction_id,
        amount: money(amountMinor, order.currency.trim()),
      });
      // The webhook may already have marked it refunded: only an order
      // still being requested moves on.
      await supabase
        .from("shop_order")
        .update({
          refund_status: "requested",
          refund_requested_at: new Date().toISOString(),
          refund_failure: null,
        })
        .eq("id", order.id)
        .eq("refund_status", "requesting");
      await supabase.from("shop_order_event").insert({
        order_id: order.id,
        kind: "refund_requested",
        detail: { amountMinor },
      });
      requested += 1;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : String(error ?? "unknown");
      if (provablyNotProcessed(error)) {
        await supabase
          .from("shop_order")
          .update({
            refund_status: "planned",
            refund_claimed_at: null,
            refund_failure: message.slice(0, 500),
          })
          .eq("id", order.id)
          .eq("refund_status", "requesting");
        retryLater += 1;
      } else {
        logger.error(
          `shopRefunds: refund of order ${order.code} failed: ${message}`,
        );
        await supabase
          .from("shop_order")
          .update({
            refund_status: "failed",
            refund_failure: message.slice(0, 500),
          })
          .eq("id", order.id)
          .eq("refund_status", "requesting");
        await openIncident(
          `The refund of ${amountMinor} minor units on ${txn.provider} reference ${txn.provider_reference} (shop order ${order.code}) failed: ${message}. Check the provider's dashboard before retrying in Admin › Shop › Orders.`,
        );
        await noticeShopRefundProblem(order.id);
        handedToStaff += 1;
      }
    }
  }

  return { requested, handedToStaff, retryLater };
}

/**
 * Refunds claimed but never confirmed as asked (the request died between
 * the claim and the provider's answer): the provider may or may not have
 * them, so staff decide.
 */
export async function handOverStuckShopRefunds(): Promise<number> {
  const supabase = getSupabaseServiceClient();
  const before = new Date(
    Date.now() - SHOP_STUCK_REQUESTING_MINUTES * 60_000,
  ).toISOString();
  const { data, error } = await supabase
    .from("shop_order")
    .update({
      refund_status: "failed",
      refund_failure:
        "The refund request did not finish; check the provider before retrying",
    })
    .eq("refund_status", "requesting")
    .lt("refund_claimed_at", before)
    .select("id, code");
  if (error) {
    logger.error(
      `shopRefunds: stuck refunds not handed over (${error.message})`,
    );
    return 0;
  }
  for (const row of data ?? []) {
    await openIncident(
      `A refund request for shop order ${row.code} never finished. Check the provider's dashboard, then mark it done or retry in Admin › Shop › Orders.`,
    );
    await noticeShopRefundProblem(row.id);
  }
  return data?.length ?? 0;
}

/**
 * The provider's refund webhook for a shop payment (reason Shop_Purchase).
 * The database moves the order, the payment and the attempt together.
 */
export async function recordShopRefundOutcome(
  supabase: ServiceRoleClient,
  input: {
    transactionId: string;
    outcome: "processed" | "failed";
    detail: string | null;
  },
): Promise<"matched" | "unmatched" | "error"> {
  const { data, error } = await supabase.rpc("shop_order_refund_outcome", {
    p_transaction_id: input.transactionId,
    p_outcome: input.outcome,
    p_detail: input.detail,
    // The SQL takes null for the detail; the generated types say string.
  } as never);
  if (error) {
    logger.error(`shopRefunds: outcome not recorded (${error.message})`);
    return "error";
  }
  const result = (data ?? {}) as {
    matched?: boolean;
    changed?: boolean;
    orderId?: string;
    refundStatus?: string;
    external?: boolean;
  };
  if (!result.matched) return "unmatched";
  if (result.external) {
    // Refunded in the provider's dashboard, not through Abonten: the
    // order and the seller's balance still show the sale.
    logger.error(
      `shopRefunds: transaction ${input.transactionId} (shop order ${result.orderId}) was refunded outside Abonten; the ledger was not adjusted`,
      {
        payment: {
          transactionId: input.transactionId,
          failure: "external_refund",
        },
      },
    );
    await openIncident(
      `The payment for shop order ${result.orderId} was refunded in the provider's dashboard, not through Abonten. Cancel the order in Admin › Shop › Orders (staff cancel) so the seller's balance matches, then mark the refund done.`,
    );
    return "matched";
  }
  if (result.changed && result.orderId) {
    if (result.refundStatus === "refunded") {
      await noticeShopRefunded(result.orderId);
    } else if (result.refundStatus === "failed") {
      await openIncident(
        `The provider refused the refund of shop order ${result.orderId}${input.detail ? ` (${input.detail})` : ""}. Check the provider's dashboard, then retry or mark it done in Admin › Shop › Orders.`,
      );
      await noticeShopRefundProblem(result.orderId);
    }
  }
  return "matched";
}
