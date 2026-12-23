import type { Database } from "@abonten/types/database.types";
// The refund pipeline, factored out of the issueRefund.ts Server Action so
// it can run from two trust contexts without duplicating logic — same
// pattern as finalizePaystackPayment.ts:
//   - issueRefund.ts (buyer's own cookie session) passes expectedUserId so
//     the transaction fetch is scoped to the caller.
//   - cancelEvent.ts (organizer's session) passes a service-role client and
//     no expectedUserId: the cancel_event_and_release_tickets RPC already
//     verified event ownership and returned only that event's refundable
//     transactions, so identity is proven before this runs (the same
//     "identity already proven" precedent serviceClient.ts documents).
//
// Not a "use server" file — it takes an already-constructed Supabase client.

import { logger } from "@abonten/core/logger";
import { fromMajor, money } from "@abonten/core/money/money";
import { splitRefundTender } from "@abonten/core/rewards/refundTenderSplit";
import { createNotificationCore } from "@abonten/services/notifications/createNotification";
import { resolveProviderAccount } from "@abonten/services/payments/providers/registry";
import type { SupabaseClient } from "@supabase/supabase-js";
import { tr } from "../i18n/requestLocale";
import { PLAN_PROVIDER } from "../payments/finalizePayment";
import { getSupabaseServiceClient } from "../supabase/serviceClient";
import {
  planPurchaseRefund,
  requestPlannedPlanRefunds,
} from "../ticketPlans/ticketPlanRefunds";

export type IssueRefundResult = {
  status: 200 | 400 | 404 | 409 | 500;
  message: string;
};

type RefundTransactionRow = {
  id: string;
  status: string;
  provider: string;
  provider_reference: string | null;
  provider_transaction_id: string | null;
  currency: string;
  country_code: string | null;
  user_id: string;
  amount: number;
  credit_amount: number;
  credit_refunded_amount: number;
  reason: string | null;
};

// Payments refunded by their own flow, in full (docs/architecture/shop.md,
// business-tools.md): never by the ticket refund here.
const OWN_REFUND_REASONS = new Set(["Shop_Purchase", "Tool_Purchase"]);

/**
 * Gives back the Abonten Credit share of a refund (orders paid partly or
 * wholly with credit). Idempotent in the database, so it's safe to call on
 * every retry: it's what finishes a refund whose credit step failed after
 * the transaction had already moved to refund_pending.
 */
async function returnCreditShare(
  transaction: RefundTransactionRow,
  creditBackMinor: number,
): Promise<{ ok: boolean; returnedNow: boolean }> {
  if (creditBackMinor <= 0) return { ok: true, returnedNow: false };
  const { data, error } = await getSupabaseServiceClient().rpc(
    "credit_refund_redemption",
    { p_transaction_id: transaction.id, p_amount_minor: creditBackMinor },
  );
  if (error) {
    logger.error(
      `Failed returning ${creditBackMinor} pesewas of credit for transaction ${transaction.id}: ${error.message}`,
    );
    return { ok: false, returnedNow: false };
  }
  const row = Array.isArray(data) ? data[0] : data;
  return { ok: true, returnedNow: Boolean(row?.created) };
}

/**
 * How the refundable ticket revenue splits between credit and cash, pro rata
 * to how the order was paid. `refundableMinor` of 0 with linked tickets is
 * an accounting gap: then everything paid is returned. Also what the
 * cancel dialog quotes before anything moves (ticketCancelQuoteCore).
 */
export function tenderSplit(
  transaction: Pick<
    RefundTransactionRow,
    "amount" | "credit_amount" | "currency"
  >,
  refundableMinor: number,
) {
  const cashMinor = fromMajor(
    Number(transaction.amount ?? 0),
    transaction.currency,
  ).amountMinor;
  const creditMinor = fromMajor(
    Number(transaction.credit_amount ?? 0),
    transaction.currency,
  ).amountMinor;
  return splitRefundTender({
    refundMinor:
      refundableMinor > 0 ? refundableMinor : cashMinor + creditMinor,
    cashMinor,
    creditMinor,
  });
}

/**
 * Whether a payment is refunded ticket by ticket: paid in cash alone, by a
 * card or mobile-money charge. Abonten Credit came out of the credit ledger
 * and a Pay small small purchase through each part's own charge, each
 * refunded once per payment, so those still go back as a whole.
 */
export function refundsTicketByTicket(transaction: {
  provider: string;
  credit_amount: number | string | null;
}): boolean {
  return (
    Number(transaction.credit_amount ?? 0) === 0 &&
    transaction.provider !== PLAN_PROVIDER
  );
}

type PreparedRefund = {
  id: string;
  amount: number | string;
  currency: string;
  completes_payment: boolean;
};

/**
 * Refunds the cancelled tickets of a cash payment that no refund covers
 * yet: refund_prepare picks and prices them (that ticket's share of its
 * checkout line, never the service fee) under a lock on the payment, the
 * provider is asked for that amount, refund_mark_requested holds the
 * organizer's share. Cancelling one of three tickets gives back that
 * ticket's price; the last tickets of a payment move it to refund_pending,
 * then refunded, as a whole refund always did. The webhook settles each
 * part (refund_mark_outcome); a refused part leaves its tickets uncovered,
 * so calling this again (Retry refund) asks again.
 */
async function refundCancelledTickets(
  transaction: RefundTransactionRow,
): Promise<IssueRefundResult> {
  const service = getSupabaseServiceClient();
  const { data: prepared, error: prepareError } = await service.rpc(
    "refund_prepare",
    { p_transaction_id: transaction.id },
  );
  if (prepareError) {
    if (prepareError.code === "55P03") {
      return { status: 409, message: tr("aRefundForThisPaymentWas") };
    }
    logger.error(
      `Failed preparing a refund for transaction ${transaction.id}: ${prepareError.message}`,
    );
    return { status: 500, message: tr("somethingWentWrongTryAgain") };
  }
  const refund = ((prepared ?? []) as PreparedRefund[])[0];
  if (!refund) {
    return { status: 200, message: tr("thereIsNothingLeftToRefund") };
  }

  const amountMinor = fromMajor(
    Number(refund.amount),
    refund.currency,
  ).amountMinor;
  let providerRefundId: string | null = null;
  if (amountMinor > 0) {
    try {
      const { provider, account } = await resolveProviderAccount({
        countryCode: transaction.country_code,
        currency: transaction.currency,
        providerCode: transaction.provider,
      });
      const result = await provider.refund(account, {
        reference: transaction.provider_reference as string,
        providerTransactionId: transaction.provider_transaction_id,
        amount: money(amountMinor, transaction.currency),
        refundKey: refund.id,
      });
      providerRefundId = result?.providerRefundId ?? null;
    } catch (error) {
      logger.error(
        `Refund ${refund.id} of transaction ${transaction.id} failed: ${error}`,
      );
      // Its tickets are uncovered again, so Retry refund asks again.
      const { error: outcomeError } = await service.rpc("refund_mark_outcome", {
        p_refund_id: refund.id,
        p_outcome: "failed",
        p_detail: "The provider refused the refund request",
      });
      if (outcomeError) {
        logger.error(
          `Failed recording refused refund ${refund.id}: ${outcomeError.message}`,
        );
      }
      return { status: 500, message: tr("refundCouldNotBeProcessedPlease") };
    }
  }

  const { error: requestedError } = await service.rpc("refund_mark_requested", {
    p_refund_id: refund.id,
    p_provider_refund_id: providerRefundId,
  });
  if (requestedError) {
    logger.error(
      `Refund ${refund.id} was requested but not recorded: ${requestedError.message}`,
    );
    return { status: 500, message: tr("refundWasRequestedButCouldnT") };
  }

  // A ticket that cost nothing (a 100% promo unit) has nothing to send.
  if (amountMinor === 0) {
    await service.rpc("refund_mark_outcome", {
      p_refund_id: refund.id,
      p_outcome: "processed",
      p_detail: null,
    });
    return { status: 200, message: tr("nothingWasPaidForThisTicket") };
  }

  await createNotificationCore(service, {
    userId: transaction.user_id,
    type: "refund_requested",
    notice: { id: "refund_requested" },
    link: "/transactions",
    data: { kind: "ticket" },
  }).catch((error) => {
    logger.error(
      `Failed sending refund-requested notification for refund ${refund.id}: ${error}`,
    );
  });

  return { status: 200, message: tr("refundRequestedYouLlBeNotified") };
}

/**
 * Requests a partial Paystack refund of the ticket revenue only (the
 * customer-paid Abonten service fee is retained) and records the organizer-
 * ledger hold + fee audit row. An order paid with Abonten Credit gets the
 * credit share back as credit and only the cash share through Paystack; one
 * paid entirely with credit never touches Paystack and is refunded at once.
 * Idempotent: re-checks transaction.status before doing anything, so a
 * retry never double-refunds.
 */
export async function issueRefundCore(
  supabase: SupabaseClient<Database>,
  transactionId: string,
  opts?: { expectedUserId?: string },
): Promise<IssueRefundResult> {
  let query = supabase
    .from("transaction")
    .select(
      "id, status, provider, provider_reference, provider_transaction_id, currency, country_code, user_id, amount, credit_amount, credit_refunded_amount, reason",
    )
    .eq("id", transactionId);

  if (opts?.expectedUserId) {
    query = query.eq("user_id", opts.expectedUserId);
  }

  const { data: transaction, error: transactionError } =
    await query.maybeSingle<RefundTransactionRow>();

  if (transactionError || !transaction) {
    logger.error(
      `Failed fetching transaction for refund: ${transactionError?.message}`,
    );
    return { status: 404, message: tr("transactionNotFound") };
  }

  if (transaction.reason && OWN_REFUND_REASONS.has(transaction.reason)) {
    return { status: 409, message: tr("refundThisFromItsOrder") };
  }

  const hasCredit = Number(transaction.credit_amount ?? 0) > 0;

  if (
    transaction.status === "refunded" ||
    transaction.status === "refund_pending"
  ) {
    // A retry after the credit step failed: finish it (idempotent).
    if (hasCredit && Number(transaction.credit_refunded_amount ?? 0) === 0) {
      const [{ data: refundableAgain }, { data: feeAgain }] = await Promise.all(
        [
          getSupabaseServiceClient().rpc("get_transaction_refundable_amount", {
            p_transaction_id: transaction.id,
          }),
          getSupabaseServiceClient().rpc("whole_payment_fee", {
            p_transaction_id: transaction.id,
            p_require_flags: true,
          }),
        ],
      );
      const again = tenderSplit(
        transaction,
        fromMajor(
          Number(refundableAgain ?? 0) + Number(feeAgain ?? 0),
          transaction.currency,
        ).amountMinor,
      );
      if (!(await returnCreditShare(transaction, again.creditBackMinor)).ok) {
        return {
          status: 500,
          message: tr("yourRefundIsInProgressBut"),
        };
      }
    }
    return transaction.status === "refunded"
      ? { status: 200, message: tr("thisPaymentWasAlreadyRefunded") }
      : {
          status: 200,
          message: tr("yourRefundIsAlreadyBeingProcessed"),
        };
  }

  if (transaction.status !== "successful") {
    return {
      status: 400,
      message: tr("onlySuccessfulPaymentsCanBeRefunded"),
    };
  }

  if (!transaction.provider_reference) {
    return {
      status: 400,
      message: tr("noPaymentReferenceOnThisTransaction"),
    };
  }

  // Paid in cash alone: refunded ticket by ticket (refundCancelledTickets).
  // Credit and Pay small small payments keep the whole-payment path below.
  if (refundsTicketByTicket(transaction)) {
    return refundCancelledTickets(transaction);
  }

  // A whole-payment refund returns every ticket's price, so it waits until
  // none of them is still valid (the buyer, Admin and event cancellation
  // all cancel first). Called directly before that, it used to refund
  // tickets that stayed usable.
  const { count: stillActive, error: activeError } =
    await getSupabaseServiceClient()
      .from("ticket")
      .select("id", { count: "exact", head: true })
      .eq("transaction_id", transaction.id)
      .eq("status", "active");
  if (activeError) {
    logger.error(
      `Failed checking tickets before refunding transaction ${transaction.id}: ${activeError.message}`,
    );
    return { status: 500, message: tr("somethingWentWrongTryAgain") };
  }
  if ((stillActive ?? 0) > 0) {
    return {
      status: 409,
      message: tr("thisTicketWasPaidForTogether", { count: stillActive ?? 0 }),
    };
  }

  // One request at a time. Paystack is asked for the refund BEFORE
  // record_refund_hold moves the transaction to refund_pending, so two
  // callers arriving together (a double-tapped cancel, or a customer and an
  // admin at once) could otherwise both pass the status check above and
  // both send Paystack a partial refund -- and Paystack accepts several
  // partial refunds up to the full charge. claim_transaction_refund is an
  // atomic compare-and-set on refund_claimed_at (service role only); the
  // loser stops here. The claim is released when the Paystack call fails
  // (below) or when a refund fails after acceptance (webhook), and expires
  // after two minutes in any case.
  const { data: claimed, error: claimError } =
    await getSupabaseServiceClient().rpc("claim_transaction_refund", {
      p_transaction_id: transaction.id,
    });
  if (claimError) {
    logger.error(
      `Failed claiming refund for transaction ${transaction.id}: ${claimError.message}`,
    );
    return { status: 500, message: tr("somethingWentWrongTryAgain") };
  }
  if (!claimed) {
    return {
      status: 409,
      message: tr("aRefundForThisPaymentWas"),
    };
  }

  // Ticket-revenue-only amount to send back — the service fee stays with
  // Abonten. Service role: the function is EXECUTE-revoked from clients
  // (migration refundable_amount_service_only) because it answers for any
  // transaction id; this caller has already authorised the refund above.
  const { data: refundableAmount, error: refundableError } =
    await getSupabaseServiceClient().rpc("get_transaction_refundable_amount", {
      p_transaction_id: transaction.id,
    });

  if (refundableError) {
    logger.error(
      `Failed computing refundable amount for transaction ${transaction.id}: ${refundableError.message}`,
    );
  }

  const refundable = Number(refundableAmount ?? 0);
  let refundableMinor = 0;

  if (Number.isFinite(refundable) && refundable > 0) {
    refundableMinor = fromMajor(refundable, transaction.currency).amountMinor;
  } else {
    // refundable resolved to 0. Distinguish a genuine accounting gap (a
    // real ticket-backed purchase whose earning rows are missing) from an
    // orphan transaction with no tickets at all (early test data). Only the
    // former should fall back to a full refund; refunding an orphan would
    // move money for a purchase that has no tickets to cancel.
    const { count: ticketCount } = await supabase
      .from("ticket")
      .select("id", { count: "exact", head: true })
      .eq("transaction_id", transaction.id);

    if (!ticketCount || ticketCount === 0) {
      logger.error(
        `Refund requested for transaction ${transaction.id} with no linked tickets — refusing`,
      );
      return {
        status: 400,
        message: tr("noTicketsAreLinkedToThis"),
      };
    }

    logger.error(
      `Refundable amount for transaction ${transaction.id} resolved to ${refundableAmount} despite ${ticketCount} linked ticket(s); falling back to full refund`,
    );
  }

  // Tickets given back after the organizer moved the event bring the
  // service fee back too (decision RS1): every ticket of a whole payment is
  // flagged ticket.refund_includes_fee, and the fee is split between cash
  // (or the plan's parts) and credit like the ticket price.
  if (refundableMinor > 0) {
    const { data: fee, error: feeError } = await getSupabaseServiceClient().rpc(
      "whole_payment_fee",
      { p_transaction_id: transaction.id, p_require_flags: true },
    );
    if (feeError) {
      logger.error(
        `Failed reading the fee of transaction ${transaction.id}: ${feeError.message}`,
      );
    } else if (Number(fee ?? 0) > 0) {
      refundableMinor += fromMajor(
        Number(fee),
        transaction.currency,
      ).amountMinor;
    }
  }

  const split = tenderSplit(transaction, refundableMinor);

  // A purchase paid small small was paid by several charges, one per part:
  // its cash goes back through those charges, each its proportional share
  // (ticketPlanRefunds), not through one refund of the internal settlement.
  // Once planned the shares are asked of the provider below, after the
  // hold, and the job asks again for any that could not be sent now.
  const paidInParts = transaction.provider === PLAN_PROVIDER;
  let planId: string | null = null;
  if (paidInParts && split.cashBackMinor > 0) {
    const planned = await planPurchaseRefund(
      transaction.id,
      split.cashBackMinor,
    );
    if (!planned.ok) {
      await getSupabaseServiceClient().rpc("release_transaction_refund_claim", {
        p_transaction_id: transaction.id,
      });
      return { status: 500, message: tr("refundCouldNotBeProcessedPlease") };
    }
    planId = planned.planId;
  }

  // Cash goes back through Paystack -- only the cash share of an order paid
  // partly with credit, and nothing at all for one paid entirely with
  // credit. A cash-only order with no computable refundable amount keeps the
  // old full-refund fallback (amount omitted).
  if (split.cashBackMinor > 0 && !paidInParts) {
    try {
      const { provider, account } = await resolveProviderAccount({
        countryCode: transaction.country_code,
        currency: transaction.currency,
        providerCode: transaction.provider,
      });
      await provider.refund(account, {
        reference: transaction.provider_reference,
        providerTransactionId: transaction.provider_transaction_id,
        amount:
          hasCredit || refundableMinor > 0
            ? money(split.cashBackMinor, transaction.currency)
            : null,
      });
    } catch (error) {
      logger.error(`Refund failed for transaction ${transaction.id}: ${error}`);

      // The claim above stamped refund_requested_at, which is what lets the
      // UI tell "attempted and failed" apart from "not requested yet" for a
      // transaction stuck at status=successful. The in-flight lock itself
      // is released so the customer or an admin can retry at once.
      await getSupabaseServiceClient()
        .rpc("release_transaction_refund_claim", {
          p_transaction_id: transaction.id,
        })
        .then(({ error: releaseError }) => {
          if (releaseError) {
            logger.error(
              `Failed releasing refund claim for transaction ${transaction.id}: ${releaseError.message}`,
            );
          }
        });

      return {
        status: 500,
        message: tr("refundCouldNotBeProcessedPlease"),
      };
    }
  }

  // Paystack accepting the refund request doesn't mean the refund is
  // complete — it's asynchronous. The webhook's refund.processed/refund.failed
  // events (src/app/api/paystack/webhook/route.ts) confirm completion and
  // move this to `refunded`.
  //
  // record_refund_hold does the status transition AND the organizer ledger
  // deduction atomically in one Postgres function — the money is reserved
  // the instant Paystack accepts the request, not once it's confirmed.
  //
  // Run on the service-role client, never the caller's: this and
  // record_fee_refund_adjustment below mutate ledger / transaction state
  // that is not the caller's own row, and are EXECUTE-revoked from
  // `authenticated` (migration 20260903200000). Authorisation is already
  // proven upstream — issueRefund.ts checks admin/organizer, cancelEvent
  // passes only its own event's refundable transactions.
  const privileged = getSupabaseServiceClient();
  const { error: holdError } = await privileged.rpc("record_refund_hold", {
    p_transaction_id: transaction.id,
  });

  if (holdError) {
    logger.error(
      `Failed recording refund hold for transaction ${transaction.id}: ${holdError.message}`,
    );
    return {
      status: 500,
      message: tr("refundWasRequestedButCouldnT"),
    };
  }

  // The credit share comes back straight away. A failure here is retried by
  // calling this again (see the refund_pending branch above). On a retry
  // after Paystack failed the cash part, the credit is already back: the
  // call is a no-op and record_refund_hold above only re-held the cash share.
  const credit = await returnCreditShare(transaction, split.creditBackMinor);
  const creditReturned = credit.ok;

  // Nothing went to Paystack, so no refund.processed webhook will arrive:
  // the refund is complete now.
  if (split.cashBackMinor === 0 && creditReturned) {
    await privileged
      .from("transaction")
      .update({ status: "refunded", updated_at: new Date().toISOString() })
      .eq("id", transaction.id)
      .eq("status", "refund_pending");
    await privileged
      .from("payment_attempt")
      .update({ status: "refunded", updated_at: new Date().toISOString() })
      .eq("transaction_id", transaction.id)
      .eq("status", "succeeded");
  }

  if (planId) {
    await requestPlannedPlanRefunds({ planId }).catch((error) =>
      logger.error(
        `Plan refund shares for transaction ${transaction.id} not requested yet: ${error}`,
      ),
    );
  }

  // Audit-only row: records that the ticket revenue was returned and the
  // Abonten service fee was retained. Best-effort — the money movement and
  // the organizer-ledger hold already happened.
  const { error: feeAdjustmentError } = await privileged.rpc(
    "record_fee_refund_adjustment",
    { p_transaction_id: transaction.id },
  );

  if (feeAdjustmentError) {
    logger.error(
      `Failed recording fee refund adjustment for transaction ${transaction.id}: ${feeAdjustmentError.message}`,
    );
  }

  // Best-effort — the hold above is already the source of truth; a failed
  // notification never undoes a real refund request. Completion/failure is
  // notified separately by the webhook once Paystack actually confirms it.
  // The amount as minor units: the notice says it the way the reader's
  // language writes money.
  const creditBack = credit.returnedNow
    ? { creditMinor: split.creditBackMinor, currency: transaction.currency }
    : null;
  const completed = split.cashBackMinor === 0;
  await createNotificationCore(privileged, {
    userId: transaction.user_id,
    type: completed ? "refund_completed" : "refund_requested",
    notice: completed
      ? creditBack
        ? { id: "refund_completed_credit", params: creditBack }
        : { id: "refund_completed_plain" }
      : creditBack
        ? { id: "refund_requested_credit", params: creditBack }
        : { id: "refund_requested" },
    link: "/transactions",
    data: { kind: "ticket" },
  }).catch((error) => {
    logger.error(
      `Failed sending refund-requested notification for transaction ${transaction.id}: ${error}`,
    );
  });

  if (!creditReturned) {
    return {
      status: 500,
      message: tr("yourRefundWasStartedButWe"),
    };
  }

  return {
    status: 200,
    message: completed
      ? tr("refundedToYourAbontenCredit")
      : tr("refundRequestedYouLlBeNotified"),
  };
}
