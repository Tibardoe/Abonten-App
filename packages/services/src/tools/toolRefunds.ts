import { logger } from "@abonten/core/logger";
import { fromMajor } from "@abonten/core/money/money";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import { resolveProviderAccount } from "../payments/providers/registry";
import { PaymentProviderError } from "../payments/providers/types";
import { getSupabaseServiceClient } from "../supabase/serviceClient";
import { noticeToolPurchaseRefunded } from "./toolNotices";

// A boost or a featured shop is refunded in full, by staff only
// (docs/architecture/business-tools.md): tool_purchase_refund_plan ends
// the window and marks the payment refund_pending, and here the provider is
// asked, once. Like shop refunds, the purchase is CLAIMED ('planned' →
// 'requesting') before the provider is called, and an answer that might
// have reached the provider is never retried automatically: it goes back to
// staff (Admin › Tools › Purchases) with an incident.

const BATCH = 50;
/** A purchase still 'requesting' after this long is handed to staff. */
export const TOOL_STUCK_REQUESTING_MINUTES = 15;

type PlannedRefund = {
  id: string;
  amount: number | string;
  currency: string;
  country_code: string;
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
      p_component: "tools.refund",
      p_title: "A business-tool refund needs a person",
      p_summary: summary,
      p_severity: "high",
    },
  );
  if (error) {
    logger.error(`toolRefunds: incident not opened (${error.message})`);
  }
}

/** Asks the provider for every planned refund (of one purchase, or all). */
export async function requestPlannedToolRefunds(
  filter: { purchaseId?: string } = {},
): Promise<{ requested: number; handedToStaff: number; retryLater: number }> {
  const supabase = getSupabaseServiceClient();
  let query = supabase
    .from("tool_purchase")
    .select(
      "id, amount, currency, country_code, refund_attempts, transaction:transaction_id(id, provider, provider_reference, provider_transaction_id)",
    )
    .eq("refund_status", "planned")
    .order("updated_at", { ascending: true })
    .limit(BATCH);
  if (filter.purchaseId) query = query.eq("id", filter.purchaseId);
  const { data, error } = await query;
  if (error) {
    logger.error(`toolRefunds: listing refunds failed (${error.message})`);
    return { requested: 0, handedToStaff: 0, retryLater: 0 };
  }

  let requested = 0;
  let handedToStaff = 0;
  let retryLater = 0;

  for (const p of (data ?? []) as unknown as PlannedRefund[]) {
    const txn = p.transaction;
    const currency = p.currency.trim();
    const amount = fromMajor(Number(p.amount), currency);
    if (!txn?.provider || !txn.provider_reference || amount.amountMinor <= 0) {
      await supabase
        .from("tool_purchase")
        .update({
          refund_status: "failed",
          refund_failure: "No provider charge to refund",
        })
        .eq("id", p.id)
        .eq("refund_status", "planned");
      await openIncident(
        `Tool purchase ${p.id} has a planned refund but no provider charge to refund. Check it in Admin › Tools › Purchases.`,
      );
      handedToStaff += 1;
      continue;
    }

    const { data: claimed } = await supabase
      .from("tool_purchase")
      .update({
        refund_status: "requesting",
        refund_claimed_at: new Date().toISOString(),
        refund_attempts: p.refund_attempts + 1,
      })
      .eq("id", p.id)
      .eq("refund_status", "planned")
      .select("id")
      .maybeSingle();
    if (!claimed) continue; // another run took it

    try {
      const { provider, account } = await resolveProviderAccount({
        countryCode: p.country_code,
        currency,
        providerCode: txn.provider,
      });
      await provider.refund(account, {
        reference: txn.provider_reference,
        providerTransactionId: txn.provider_transaction_id,
        amount,
      });
      await supabase
        .from("tool_purchase")
        .update({ refund_status: "requested", refund_failure: null })
        .eq("id", p.id)
        .eq("refund_status", "requesting");
      requested += 1;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : String(error ?? "unknown");
      if (provablyNotProcessed(error)) {
        await supabase
          .from("tool_purchase")
          .update({
            refund_status: "planned",
            refund_claimed_at: null,
            refund_failure: message.slice(0, 500),
          })
          .eq("id", p.id)
          .eq("refund_status", "requesting");
        retryLater += 1;
      } else {
        logger.error(`toolRefunds: refund of ${p.id} failed: ${message}`);
        await supabase
          .from("tool_purchase")
          .update({
            refund_status: "failed",
            refund_failure: message.slice(0, 500),
          })
          .eq("id", p.id)
          .eq("refund_status", "requesting");
        await openIncident(
          `The refund of ${amount.amountMinor} minor units on ${txn.provider} reference ${txn.provider_reference} (tool purchase ${p.id}) failed: ${message}. Check the provider's dashboard before retrying in Admin › Tools › Purchases.`,
        );
        handedToStaff += 1;
      }
    }
  }
  return { requested, handedToStaff, retryLater };
}

/** Refunds claimed but never confirmed as asked go to staff. */
export async function handOverStuckToolRefunds(): Promise<number> {
  const supabase = getSupabaseServiceClient();
  const before = new Date(
    Date.now() - TOOL_STUCK_REQUESTING_MINUTES * 60_000,
  ).toISOString();
  const { data, error } = await supabase
    .from("tool_purchase")
    .update({
      refund_status: "failed",
      refund_failure:
        "The refund request did not finish; check the provider before retrying",
    })
    .eq("refund_status", "requesting")
    .lt("refund_claimed_at", before)
    .select("id");
  if (error) {
    logger.error(
      `toolRefunds: stuck refunds not handed over (${error.message})`,
    );
    return 0;
  }
  for (const row of data ?? []) {
    await openIncident(
      `A refund request for tool purchase ${row.id} never finished. Check the provider's dashboard, then mark it done or retry in Admin › Tools › Purchases.`,
    );
  }
  return data?.length ?? 0;
}

/** The provider's refund webhook for a tool payment (reason Tool_Purchase). */
export async function recordToolRefundOutcome(
  supabase: ServiceRoleClient,
  input: {
    transactionId: string;
    outcome: "processed" | "failed";
    detail: string | null;
  },
): Promise<"matched" | "unmatched" | "error"> {
  const { data, error } = await supabase.rpc("tool_purchase_refund_outcome", {
    p_transaction_id: input.transactionId,
    p_outcome: input.outcome,
    p_detail: input.detail,
    // The SQL takes null for the detail; the generated types say string.
  } as never);
  if (error) {
    logger.error(`toolRefunds: outcome not recorded (${error.message})`);
    return "error";
  }
  const result = (data ?? {}) as {
    matched?: boolean;
    changed?: boolean;
    purchaseId?: string;
    refundStatus?: string;
    external?: boolean;
  };
  if (!result.matched) return "unmatched";
  if (result.external) {
    await openIncident(
      `The payment for tool purchase ${result.purchaseId} was refunded in the provider's dashboard, not through Abonten. Its boost or feature is still running: refund it in Admin › Tools › Purchases (it ends the window), then mark the refund done.`,
    );
    return "matched";
  }
  if (result.changed && result.purchaseId) {
    if (result.refundStatus === "refunded") {
      await noticeToolPurchaseRefunded(result.purchaseId);
    } else if (result.refundStatus === "failed") {
      await openIncident(
        `The provider refused the refund of tool purchase ${result.purchaseId}${input.detail ? ` (${input.detail})` : ""}. Check the provider's dashboard, then retry or mark it done in Admin › Tools › Purchases.`,
      );
    }
  }
  return "matched";
}
