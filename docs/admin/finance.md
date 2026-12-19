---
title: Admin › Finance
purpose: Map of the Finance module — what each screen shows and which procedure in docs/finance applies.
audience: finance_admin, analyst (view), super_admin
scope: /finance, /finance/transactions, /finance/transactions/[id], /finance/attempts, /finance/refunds, /finance/payouts, /finance/organizers/[id]
status: Approved
version: 1.6
lastReviewed: 2026-12-19
technicalOwner: Engineering (repository owner)
businessOwner: Abonten Hub founder
legalReviewRequired: no
complianceReviewRequired: yes
---

# Admin › Finance

Source: `packages/services/src/admin/finance/financeAdminCore.ts` and `paymentAttemptsAdminCore.ts` (reads), `financeActionsCore.ts` (writes). Procedures: `../finance/`.

| Screen | Shows | Actions |
|---|---|---|
| **Overview** (period control: today, 7/30/90 days, this year, custom; a currency switcher once a second currency has activity — figures are one currency at a time) | Customer payments in the period with the change against the period before — total charged, gross ticket sales, service-fee revenue, net platform revenue (`platform_fee_entry` rows of type `fee`, before refunds); refunds awaiting action (right now) and cash refunded in the period; organizer money as it stands — earnings booked, refunds deducted, paid out, still owed with **payable today** against **still settling**, payouts in flight (`admin_finance_overview()` → `admin_organizer_balance()`); the fee rate in force. Every figure carries its definition behind the ⓘ | none |
| **Transactions** | Search by status, provider reference, email (PII), date. Detail = full trace: transaction, every payment attempt, **refund parts** (a cash payment is refunded ticket by ticket: one `transaction_refund` row per part, its status, amount and ticket count), fee entry, ledger entries, tickets, checkouts, refundable amount now (less the parts already refunded) | **Refund** (`finance.refund`, step-up, reason) — `../finance/refunds-and-cancellations.md` §C |
| **Payment attempts** (`transactions.view`) | Every try at paying (`payment_attempt`), newest first, including the ones that never became a transaction: tabs **Failed** (declined or abandoned at the provider; nothing charged), **Cancelled** (closed before it was paid; money taken later is refunded in full as a charge with no order), **Not confirmed yet** (initiated / pending / processing), **Paid, not issued** (`fulfillment_failed`, retried by the reconcile sweep) and **Paid**. Each row: buyer, what it was for (the event for tickets), amount, method and provider, the provider's or Abonten's reason, and the provider reference, linked to the transaction once it became one. Search by provider reference or the buyer's username / name. A failed or cancelled try notes **Order paid on another try** when a later try paid the same order (the buyer paid another way), and **Charged after it closed** with the refund's state when the provider took money for it anyway (a late approval; refunded in full, listed under Refunds › Charges with no order). Use it for "I paid but got nothing" (an open or paid-not-issued attempt) and "it keeps failing" (the reasons) | none |
| **Refunds** | Transactions in `refund_pending` / `refunded` — a payment refunded one ticket at a time joins the list when its last tickets are refunded — charged vs refundable; the **Ticket refunds** tab lists every refund part (amount, tickets, status, the provider's failure reason) newest first, linked to its transaction (the refundable amounts for the whole page come from one call to `admin_transaction_refundable_amounts()`, which evaluates the same `get_transaction_refundable_amount()` per row) | none (retry via Transactions › Refund). Below it, **Charges with no order** (`payment_orphan_capture`): money a provider took after its checkout closed, refunded in full automatically — `markets.md` |
| **Payouts** | Every payout with organizer, masked destination, status, review status, transfer status. Each payout an organizer asks for is also emailed to every active admin holding `finance.payout` (production only, about two minutes after the request, once; [../architecture/payout-notices.md](../architecture/payout-notices.md) §5) | **Show full number** of a processing payout (`finance.payout` + `users.view_pii`, step-up, a reason; audited `finance.payout.destination_view` before it shows); **Settle…** completed / failed / cancelled (`finance.payout`, step-up): the organizer is told the outcome in the app, by push and by email; **Clear review**; (Send via Paystack — not built, flag off) — `../finance/settlement-ledger-and-payouts.md` |
| **Organizers › [id]** | Earnings booked, refunds deducted, paid out, **payable today** (what a payout is checked against) with the amount still settling, still owed; other currencies listed separately; payout accounts, recent ledger and payouts with human status labels | **Create payout** (`finance.payout`, step-up); **Show full number** under each processing payout, as in Payouts |

## Reading the numbers

- "Refunds deducted" is the magnitude of negative `refund_hold` rows. The deduction happens the moment a refund is requested and is reversed only if the refund fails (`refund_release`), so a confirmed refund stays deducted — it is not "money held pending confirmation".
- "Earnings booked" is ticket sales before refunds; "still owed" = booked − refunds deducted − paid out. It can be negative for an organizer whose refunds were confirmed after a payout, and the console shows that rather than hiding it at zero.
- Not everything still owed is payable today: earnings become available 48 hours after the event ends (`is_event_settled`). The console shows the split — "payable today" and "still settling" — from `admin_organizer_balance()`, which uses the same entry families and settlement rule as the organizer's `get_organizer_finance_overview()` and the payout guard `admin_create_payout()`. An integration test asserts the two agree; if they ever differ, the console is wrong and the organizer function is the reference.
- "Paid out" is the payout ledger (holds minus releases): money sent plus money reserved for a payout still in flight. It is not the sum of completed payouts, which would show reserved money as still owed.
- Money sums are rounded to the currency's own minor unit in SQL (`money_round`; pesewa for GHS, whole francs for XOF, three places for KWD). Summing `numeric` columns as JavaScript floats had produced values like 6.999999999999886.
- "Gross ticket sales" and "Total charged" are before refunds (`platform_fee_entry` rows of type `fee`). "Refunds issued" counts the `fee_refund_adjustment` mirror rows and reports the cash sent back — ticket price only, since the service fee is retained.
- Processing cost is the payment provider's fee as reported at verify time; NULL means the provider did not report it — never assume zero.
- Console dates and times are UTC (labelled), for every market.

## Before any write

Fresh step-up; read the trace; write a reason a future auditor will understand; check `../finance/reconciliation.md` daily review first if anything looks off.
