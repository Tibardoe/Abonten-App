import { logger } from "@abonten/core/logger";
import { formatPhoneNational, isValidPhone } from "@abonten/core/phone/phone";
import type {
  AdminContext,
  AdminPermissionKey,
  PayoutDestination,
} from "@abonten/types/adminTypes";
import type { Json } from "@abonten/types/database.types";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import { type AdminEnvelope, assertPermission } from "../adminContext";

// Where a payout's money has to go, in full. Payouts are still sent by hand
// (docs/finance/settlement-ledger-and-payouts.md), so the admin who sends
// one needs the whole number, and every page shows it masked. Seeing it
// takes both the payout permission and the personal-details one, a fresh
// step-up (checked by the transport) and a reason, and is written to the
// audit log BEFORE the number is returned: if the audit row cannot be
// written, the number stays hidden.

export const PAYOUT_DESTINATION_PERMISSIONS: AdminPermissionKey[] = [
  "finance.payout",
  "users.view_pii",
];

type PayoutRow = {
  id: string;
  organizer_id: string;
  amount: number | string | null;
  currency: string | null;
  status: string | null;
  reference: string | null;
  payout_account: {
    account_type: string | null;
    provider: string | null;
    account_holder_name: string | null;
    account_number: string | null;
  } | null;
};

export function localMobileMoneyNumber(
  accountType: string | null,
  accountNumber: string,
): string | null {
  if (accountType !== "mobile_money") return null;
  return isValidPhone(accountNumber)
    ? formatPhoneNational(accountNumber)
    : null;
}

export async function revealPayoutDestinationCore(
  supabase: ServiceRoleClient,
  ctx: AdminContext,
  input: { payoutId: string; reason: string },
  requestMeta?: Record<string, unknown>,
): Promise<AdminEnvelope<PayoutDestination>> {
  try {
    for (const p of PAYOUT_DESTINATION_PERMISSIONS) assertPermission(ctx, p);
  } catch (e) {
    return { status: 403, message: (e as Error).message };
  }

  const { data, error } = await supabase
    .from("payout")
    .select(
      "id, organizer_id, amount, currency, status, reference, payout_account:payout_account_id(account_type, provider, account_holder_name, account_number)",
    )
    .eq("id", input.payoutId)
    .maybeSingle();
  if (error) {
    logger.error(`revealPayoutDestinationCore: ${error.message}`);
    return { status: 500, message: "Couldn't load the payout." };
  }
  const row = data as PayoutRow | null;
  if (!row) return { status: 404, message: "Payout not found." };
  const account = row.payout_account;
  if (!account?.account_number) {
    return {
      status: 404,
      message: "This payout has no destination on file.",
    };
  }

  const { error: auditError } = await supabase.from("admin_audit_log").insert({
    actor_id: ctx.userId,
    actor_roles: ctx.roles,
    action: "finance.payout.destination_view",
    target_type: "payout",
    target_id: row.id,
    summary: `Full payout destination viewed (organizer ${row.organizer_id})`,
    reason: input.reason,
    request_meta: { ...(requestMeta ?? {}), roles: ctx.roles } as Json,
  });
  if (auditError) {
    logger.error(
      `AUDIT WRITE FAILED for finance.payout.destination_view on payout ${row.id}: ${auditError.message}`,
    );
    return {
      status: 503,
      message:
        "Couldn't write this to the audit log, so the number stays hidden. Try again.",
    };
  }

  return {
    status: 200,
    data: {
      payoutId: row.id,
      reference: row.reference,
      amount: Number(row.amount ?? 0),
      currency: row.currency ?? "",
      status: row.status ?? "unknown",
      accountType: account.account_type,
      provider: account.provider,
      holderName: account.account_holder_name,
      accountNumber: account.account_number,
      localNumber: localMobileMoneyNumber(
        account.account_type,
        account.account_number,
      ),
    },
  };
}
