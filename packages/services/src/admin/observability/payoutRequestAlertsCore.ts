import { logger } from "@abonten/core/logger";
import { isKnownCurrency } from "@abonten/core/money/currencies";
import { formatMoney } from "@abonten/core/money/formatMoney";
import { tryFromMajor } from "@abonten/core/money/money";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import type { SendAlertEmail } from "./incidentAlertsCore";

// Telling finance staff that an organizer asked for a payout (migration
// 20261212100000, docs/architecture/payout-notices.md).
//
// While a market's automatic transfers are off, a requested payout waits
// for someone to send the money by hand and mark it paid, and nobody was
// told one had been asked for. Every payout an organizer requests is queued
// (payout_staff_alert, by a trigger); this runs after every health check
// (every 2 minutes, production only), claims what is queued and emails the
// admins who can settle payouts (finance.payout) once. A failed send is
// released and tried again on the next run, five times at most.

export type ClaimedPayoutRequest = {
  payout_id: string;
  reference: string;
  amount: number | string;
  currency: string;
  requested_at: string | null;
  account_name: string | null;
  account_handle: string | null;
  account_kind: string | null;
  requested_by_handle: string | null;
  account_type: string | null;
  provider: string | null;
  last4: string | null;
  review_status: string | null;
};

const PAYOUTS_URL = "https://admin.abontenhub.com/finance/payouts";

function amountText(p: ClaimedPayoutRequest): string {
  const code = p.currency?.toUpperCase();
  if (!isKnownCurrency(code)) return `${p.currency} ${p.amount}`;
  const m = tryFromMajor(p.amount, code);
  return m ? formatMoney(m) : `${code} ${p.amount}`;
}

function whoText(p: ClaimedPayoutRequest): string {
  const handle = p.account_handle ? `@${p.account_handle}` : null;
  const name = p.account_name?.trim() || null;
  const who =
    name && handle ? `${name} (${handle})` : (name ?? handle ?? p.payout_id);
  const team = p.account_kind === "team" ? ", a team" : "";
  const asker =
    p.account_kind === "team" && p.requested_by_handle
      ? `, asked by @${p.requested_by_handle}`
      : "";
  return `${who}${team}${asker}`;
}

function destinationText(p: ClaimedPayoutRequest): string {
  const kind =
    p.account_type === "mobile_money"
      ? "mobile money"
      : p.account_type === "bank"
        ? "bank account"
        : "payout account";
  const parts = [p.provider?.trim() || null, kind].filter(Boolean).join(" ");
  return p.last4 ? `${parts} ending ${p.last4}` : parts;
}

export function payoutRequestAlertText(requests: ClaimedPayoutRequest[]): {
  subject: string;
  text: string;
} {
  const first = requests[0];
  const subject =
    requests.length === 1
      ? `[Abonten] Payout request: ${amountText(first)} from ${
          first.account_handle ? `@${first.account_handle}` : "an organizer"
        }`
      : `[Abonten] ${requests.length} payout requests`;
  const lines = requests.map((p) =>
    [
      `- ${amountText(p)} for ${whoText(p)}`,
      `  To: ${destinationText(p)}`,
      `  Reference: ${p.reference}${
        p.requested_at ? `, requested ${p.requested_at}` : ""
      }`,
      p.review_status && p.review_status !== "none"
        ? `  Held for review (${p.review_status}): approve it before paying.`
        : null,
    ]
      .filter(Boolean)
      .join("\n"),
  );
  const text = [
    requests.length === 1
      ? "An organizer asked for a payout on Abonten."
      : "Organizers asked for payouts on Abonten.",
    "",
    ...lines,
    "",
    "Where automatic transfers are off, send the money by hand, then mark the payout paid (or failed) in Admin › Finance › Payouts. The organizer is told either way.",
    PAYOUTS_URL,
    "",
    "You get this because you can settle payouts. Each request is emailed once.",
  ].join("\n");
  return { subject, text };
}

export async function alertPayoutRequestsCore(
  client: ServiceRoleClient,
  sendAlert?: SendAlertEmail,
): Promise<{ alerted: number }> {
  if (!sendAlert) return { alerted: 0 };

  const claimed = await client.rpc("payout_staff_alert_claim", {
    p_limit: 20,
  });
  if (claimed.error) {
    logger.error(`payout_staff_alert_claim: ${claimed.error.message}`);
    return { alerted: 0 };
  }
  const requests = (claimed.data ?? []) as ClaimedPayoutRequest[];
  if (requests.length === 0) return { alerted: 0 };
  const ids = requests.map((r) => r.payout_id);

  const finish = async (sent: boolean, why?: string) => {
    if (!sent) {
      logger.warn(`Payout request alert not sent (${why}); retrying next run`, {
        requests: ids.length,
      });
    }
    const done = await client.rpc("payout_staff_alert_finish", {
      p_ids: ids,
      p_sent: sent,
    });
    if (done.error) {
      // The claim lapses after 10 minutes and the rows are tried again.
      logger.error(`payout_staff_alert_finish: ${done.error.message}`);
    }
  };

  const recipients = await client.rpc("payout_alert_recipients");
  const to = ((recipients.data ?? []) as { email: string | null }[])
    .map((r) => r.email)
    .filter((e): e is string => !!e);
  if (recipients.error || to.length === 0) {
    await finish(false, recipients.error?.message ?? "no finance admin");
    return { alerted: 0 };
  }

  const { subject, text } = payoutRequestAlertText(requests);
  let sent = false;
  try {
    sent = await sendAlert({ to, subject, text });
  } catch (error) {
    logger.error("Payout request alert email failed", error);
  }
  await finish(sent, sent ? undefined : "email send failed");
  return { alerted: sent ? requests.length : 0 };
}
