export type OrganizerFinanceOverviewRow = {
  currency: string;
  pending_balance: number;
  available_balance: number;
  total_earnings: number;
};

export type OrganizerPendingEarningRow = {
  /** Null for a shop's pending money; event_title is then the shop's name. */
  event_id: string | null;
  event_title: string;
  currency: string;
  amount: number;
};

export type OrganizerRefundSummaryRow = {
  currency: string;
  refund_request_count: number;
  pending_refund_amount: number;
  completed_refund_amount: number;
};

export type OrganizerLedgerTransactionLine =
  | "ticket_sale"
  | "platform_fee"
  | "refund"
  | "refund_release"
  | "payout"
  | "payout_release"
  /** Paid to a promoter out of this sale (Rewards Phase 8), negative. */
  | "promoter_commission"
  /** A promoter commission given back (refund, cancellation, review). */
  | "promoter_commission_reversal"
  /** A shop order's money (items and delivery), event_title = the shop. */
  | "shop_sale"
  /** A shop order cancelled and refunded, negative. */
  | "shop_refund";

export type OrganizerLedgerTransactionRow = {
  entry_id: string;
  line: OrganizerLedgerTransactionLine;
  event_id: string | null;
  event_title: string | null;
  amount: number;
  currency: string;
  status: string;
  reference: string | null;
  created_at: string;
};

export type PayoutStatus = "processing" | "completed" | "failed" | "cancelled";

export type OrganizerPayoutRow = {
  id: string;
  amount: number;
  currency: string;
  status: PayoutStatus;
  reference: string;
  requested_at: string;
  processed_at: string | null;
};

export type PayoutAccountType = "mobile_money" | "bank";

export type PayoutAccountRow = {
  id: string;
  account_type: PayoutAccountType;
  account_holder_name: string;
  provider: string | null;
  /** Provider-side destination code (bank code / network code), when captured. */
  provider_code: string | null;
  account_number: string;
  /** The market the account belongs to and the currency it is paid in. */
  country_code: string;
  currency: string;
  /** Rail-specific fields (sort code, routing number, IBAN, BIC…). */
  details: Record<string, string>;
  is_default: boolean;
  created_at: string;
};

export type OrganizerPayoutDetail = {
  id: string;
  amount: number;
  currency: string;
  status: PayoutStatus;
  reference: string;
  failure_reason: string | null;
  requested_at: string;
  processed_at: string | null;
  payout_account: {
    account_type: PayoutAccountType;
    account_holder_name: string;
    provider: string | null;
    account_number: string;
  } | null;
};
