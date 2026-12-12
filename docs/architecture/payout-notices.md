---
title: Payout notices
purpose: How organizers are told that their ticket money is ready to withdraw, reminded while it waits, and told what became of each payout, and how finance staff hear that a payout was asked for.
audience: Engineering, operations, finance and support
scope: payout_notices_run and the payout-notices job, payout_notice / payout_ready_event / payout_staff_alert, the payout status trigger, the money delivery source (migration 20261212100000); deliveryCore's money email; payoutRequestAlertsCore; the notices payout_funds_ready, payout_funds_reminder, payout_sent, payout_failed, payout_cancelled, payout_reversed.
status: Review required
version: 1.0
lastReviewed: 2026-12-12
technicalOwner: Engineering (repository owner)
businessOwner: Abonten Hub founder
legalReviewRequired: no
complianceReviewRequired: no
---

# Payout notices

**State (2026-12-12): built, on for every organizer once the migration is applied.** Nothing to switch on; there is no programme setting.

**Why.** An event's ticket money becomes available 48 hours after the event ends ([finance/settlement-ledger-and-payouts.md](../finance/settlement-ledger-and-payouts.md)), but nothing told the organizer: an organizer with money waiting for over ten days had not asked for it. Once a payout was asked for, nobody was told either way: not the organizer when it was sent (the help page said they would be), not finance staff, who pay out by hand while a market's automatic transfers are off.

## 1. "Your money is ready"

The `payout-notices` job (hourly at :17) runs `payout_notices_run()`:

| Rule | What |
|---|---|
| What counts | Per account and currency, every event whose earnings (`earning`, `refund_*`, `promoter_commission*` ledger entries) were never looked at and whose settlement time (`_event_settles_at`) has passed. A cancelled event, or one whose net is not positive, is recorded with nothing to say. |
| How much | The new events' net, capped by what is really available now (`_payout_available`: settled earnings plus payout holds and releases, the same sums as `get_organizer_finance_overview`). When more is available than the new events made (older money never asked for), the notice also says the available balance. |
| A run of shows | While another of the account's events with sales settles within 36 hours, the notice waits, but never more than 72 hours after the first one settled. A weekend of shows is one notice. |
| How often | At most one "ready" notice per account in 20 hours. |
| When | Between 09:00 and 19:59 on the account's clock (`_user_timezone`). Outside it the events wait for the next run. A paused team waits until it is resumed; a closed or restricted account is recorded and told nothing. |
| Words | Says the first event's title and how many more, and whether a payout account must be added first (`hasAccount`). |

Every event looked at goes into `payout_ready_event` (primary key event + account + currency), told or not, so it is never announced twice. Events that had settled more than 21 days before the migration were written there as `baseline`, so switching this on told nobody about old money (or test-mode money from before the live cutover).

## 2. Reminders

7 days after a ready notice, and again 30 days after it, the job sends "{amount} is waiting for you" while money is still available, unless a payout was created since the notice. Two at most per ready notice, same hours rule.

## 3. The payout itself

A trigger on `payout.status` (`payout_status_notice`) tells the account, whichever path changed it (Admin › Finance › Payouts, `admin_settle_payout`, the transfer webhook, `record_payout_reversal`):

| Change | Notice |
|---|---|
| processing → completed | `payout_sent`: amount, the account's provider and last four digits, the reference |
| processing → failed | `payout_failed`: the money is back in the balance |
| processing → cancelled | `payout_cancelled` |
| completed → reversed | `payout_reversed`: the transfer came back |

The failure reason staff type is never put in the notice (it may be internal).

## 4. Who gets it, and how

- Every notice is a `notification` row with `link = '/finances'` and `data = { kind: 'payout', notice: { id, params } }`, worded on screen, in the push and in the email in the reader's language (`@abonten/core/notifications/notices`, messages `core:notices.payout_*`). The English title and body stored on the row are a fallback for older app builds.
- A person gets a push (`notification_delivery` source `app`) and an email (source **`money`**). Money notices are transactional: no preference switches them off, and `_notification_delivery_due` does not hold a `money` email behind the 12-hour gap between a person's emails. Pushes still keep the 08:00–20:59 quiet hours.
- A team's notice reaches its Owners and Finance members (`team_notice_capability`: `payout_%` → `payout.view`) through `notification_fan_out_to_team` (their copy carries `team_id` and its push), and its email through `notification_delivery_copy_to_team`; the team's own email row is closed `sent_to_members`. The words name the team (`params.team`).
- **Opening one**: a member's copy opens Finances managing as the team (as every team notice does). A person's own payout notice opens their own Finances: the website's bell switches "Managing as" back to the person (`setActingTeam({ teamId: null })`), `/notifications/open` clears the `abn_team` cookie, and the app's `manageAsNoticeTeam` chooses the person. App route `/(app)/organizer/finance`.
- **The email** (`apps/web/src/utils/sendMoneyNoticeEmail.ts`, `MoneyNoticeEmailTemplate.tsx`, words `emails:money.*`): one email per notice, from the `payouts@` sender, subject = the notice's title, a button through `/notifications/open?id=…&to=/finances`. No unsubscribe link. Injected into `deliverQueuedNotificationsCore` as `sendMoneyEmail` by `POST /api/notifications/deliver`; without it, money emails are skipped (`email_disabled`).

## 5. Finance staff

Every payout inserted with `requested_by` (an organizer's own request; staff-made payouts have none) is queued in `payout_staff_alert`. After every health check run (every 2 minutes, **production only**, `config.sendAlertEmail`), `alertPayoutRequestsCore` claims up to 20 (`payout_staff_alert_claim`, rows claimed more than 10 minutes ago are claimable again, at most 5 attempts), emails the active admins whose role holds `finance.payout` (`payout_alert_recipients`, the live `admin_role_permission` matrix) in plain English: amount, account name and handle (and who asked, for a team), provider and last four digits, reference, and whether it is held for review, with a link to Admin › Finance › Payouts. `payout_staff_alert_finish` marks them sent, or releases them for the next run.

## 6. Data and rights

`payout_notice` (kind `ready` | `reminder`, amount, available, notification), `payout_ready_event`, `payout_staff_alert`: RLS on, no anon or authenticated rights, service role only. `_payout_available`, `payout_notices_run`, `payout_staff_alert_claim`, `payout_staff_alert_finish`, `payout_alert_recipients`: `SECURITY DEFINER`, executable by the service role only. The migration's own checks refuse to finish if any of that is not so, if the money email exemption is missing, or if the team capability mapping changed.

## 7. Operating it

- Run by hand: `select public.payout_notices_run();` (answers `{ ready, reminders, held, quiet }`). It takes a time (`payout_notices_run('2026-12-20 10:00+00')`) for tests; never pass a future time on production, it would record events as looked at.
- See what was said: `payout_notice` (newest first) and the account's `notification` rows of type `payout_%`.
- Stop it: `select cron.unschedule('payout-notices');` (the payout status notices and staff emails are separate: drop the trigger `payout_status_notice` or leave the health route's email sender unset).

## 8. Tests

- `packages/core/src/notifications/notices.test.ts` — the six notices in English and French.
- `packages/services/src/admin/observability/payoutRequestAlertsCore.test.ts` — the staff email and its claim / release.
- `packages/services/src/__integration__/payout-notices.integration.test.ts` — night then morning, once only, reminders at 7 and 30 days, the email not held by the gap, a run of shows told at once, no reminder after a request, staff alert once, sent and failed notices, a team's Owners and Finance (not Content) told.
