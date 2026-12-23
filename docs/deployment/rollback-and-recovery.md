---
title: Rollback and recovery
purpose: How to undo a bad release on each layer, use the kill switches, and recover data.
audience: Engineers, founder
scope: Vercel, EAS, Supabase, feature flags/kill switches, backups
status: Approved
version: 1.4
lastReviewed: 2026-12-23
technicalOwner: Engineering (repository owner)
businessOwner: Abonten Hub founder
legalReviewRequired: no
complianceReviewRequired: no
---

# Rollback and recovery

## Web / admin (Vercel)

Vercel → Deployments → previous production deployment → **Promote to Production** (instant). Also revert the commit on `main` so the next push does not redeploy the bad code. Server Actions and API routes roll back with the deployment; the database does not.

## Mobile (EAS Update)

`eas update --republish --group <previous update group> --channel production` (or roll back the branch/channel mapping). Native builds cannot be rolled back on users' devices; ship a fixed build or an update that disables the feature.

## Database

Forward-only: write and apply a new migration that reverts. If data was destroyed, recover from Supabase backups (dashboard → Backups; PITR if the plan includes it) into a **new** project or table and copy rows back through audited RPCs — never restore over production wholesale without the founder's decision. Backup retention: confirm in the dashboard (privacy decision).

## Kill switches and flags (no deploy needed unless noted)

| Lever | Where | Effect |
|---|---|---|
| Rewards programme | Admin › Rewards › Settings "Program switched on"; or `REWARDS_KILL_SWITCH=true` (web env, redeploy) | UI hidden, no credit posted / spent |
| Field programme | Admin › Field Ops › Settings (programme / worker UI / commission generation / payouts); or `FIELD_OPS_KILL_SWITCH=true` (web + admin env) | `/field` 404, sweep no-op, batches blocked |
| Spotlight & Stories | Admin › Spotlight & Stories › Programme settings (Spotlight / Stories / promotions switches); or `SPOTLIGHT_KILL_SWITCH=true` / `STORIES_KILL_SWITCH=true` (web + admin env) | Every entry point hidden; posts, follows and promotions kept; pause running promotions separately |
| Abonten Safety | Admin › Safety › Settings "Abonten Safety switched on"; or `SAFETY_KILL_SWITCH=true` (web env, redeploy; admin env too for its warning) | No new SOS, check-in or share; open sessions finish normally (switching off never strands someone mid-alert) |
| Identity verification | Admin › Identity › Settings "Identity verification switched on" (or untick one requirement); or `IDENTITY_KILL_SWITCH=true` (web **and** admin env, redeploy) | No new checks; every requirement lifted (payouts, claims, badges, paid events); approved checks keep their badge |
| Pay small small | Admin › Pay small small › Settings "Pay small small switched on"; or `TICKET_PLANS_KILL_SWITCH=true` (web env, redeploy) | Off: no new plans, organizers cannot switch it on, running plans carry on. Kill switch: no new plans **or parts**; running plans can be cancelled and the job keeps ending and refunding them |
| Sending tickets | Admin › Ticket transfers "Sending tickets switched on"; or `TICKET_TRANSFERS_KILL_SWITCH=true` (web env, redeploy) | Off: no new offers; open ones can still be accepted, declined or taken back. Kill switch: no new offers **or accepting**; declining, taking back and the expiry job still work |
| Texts when an event moves | `RESCHEDULE_TEXTS_KILL_SWITCH=true` (web env, redeploy) | No text queued or sent; the notice, push and email still go out |
| Team accounts | Admin › Teams "Team accounts switched on"; or `TEAMS_KILL_SWITCH=true` (web env, redeploy) | Off: no new teams or invitations; members of existing teams can still answer invitations, leave and be removed. Kill switch: also no accepting |
| The Shop | Admin › Shop › Settings (on, selling, delivery); or `SHOP_KILL_SWITCH=true` (web env, redeploy) | Off: no new shop, product, listing or order; the kill switch stops new orders and payments. Paid orders, refunds and the `shop-dispatch` job go on |
| Business tools | Admin › Tools › Settings (one row per tool); or `ANNOUNCEMENTS_KILL_SWITCH` / `WAITLIST_KILL_SWITCH` / `PAGE_EXTRAS_KILL_SWITCH` / `PAID_TOOLS_KILL_SWITCH` `=true` (web env, redeploy) | Off: no new announcement or boost / nobody new joins a waiting list (those waiting are still told) / links and questions hidden / no boost or featured shop sold (paid windows run to their end) |
| Provider transfers (payouts) | Admin › Markets › the market's provider: untick "Automated payouts" (`market_payment_provider.payouts_enabled = false`) | Send-payout action returns 409; manual transfers |
| Reward notifications | Admin › Rewards › Settings › Notifications switches | Stop reward pushes/emails |
| Campaign | Pause / wind down in Admin › Field Ops | Stops field work per region |
| Account | Users › Suspend | Revokes sessions |
| Admin | Admin Settings › Disable | Locks out an admin |
| Cron job | `select cron.unschedule('<name>')` via MCP (record it; re-schedule with a migration) | Stops a job |

## Recovery verification

Health green, reconciliation clean, a signed-out page load, a sign-in, a test payment on preview, one push, one email; incident row resolved with the timeline.
