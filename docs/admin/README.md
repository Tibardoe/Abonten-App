---
title: Admin console handbook
purpose: Explain the Abonten admin console (admin.abontenhub.com) — signing in, the permission model, every module, which actions are dangerous, and how everything is audited.
audience: Abonten staff with admin access; the founder; engineers supporting them
scope: apps/admin, the admin service layer in packages/services/src/admin, the RBAC tables
status: Approved
version: 1.6
lastReviewed: 2026-12-23
technicalOwner: Engineering (repository owner)
businessOwner: Abonten Hub founder
legalReviewRequired: no
complianceReviewRequired: no
---

# Admin console handbook

## Signing in

1. Open admin.abontenhub.com and sign in with **Google**. There is no phone or email option in the console.
2. Your email must be on `ADMIN_EMAIL_ALLOWLIST` (an environment variable on the admin deployment). If it is not, you see "No access" and the console does not reveal that it exists.
3. You must have an **active** `admin_user` row with at least one role. Roles and permissions are re-read on every request, so a change takes effect immediately.
4. **Step-up:** actions that move money, ban people, broadcast, change settings or edit the field programme require that you re-authenticated within the last **10 minutes**. The console sends you through Google again (`?stepup=1`); the result is a signed cookie bound to your account. Expect to do this before each sensitive action.

## Roles and what they can do

| Role | Intended for | Highlights | Cannot |
|---|---|---|---|
| `super_admin` | Founder | Everything, including granting roles and editing the permission matrix | — |
| `operations` | Day-to-day ops | Everything except money movement, broadcasts, admin/settings management, rewards configuration, field rules/approve/pay | refund, payout, adjust credit |
| `moderator` | Trust and safety | Reports (all actions), moderation (hide/remove/restore/restrict), users view + **suspend**, read events/places/reviews/organizers, monitoring view | ban, finance, claims review, notifications |
| `finance_admin` | Money | Finance view/refund/payout/adjust, transactions, tickets, rewards (view/review/freeze/goodwill/configure/withdrawals), field commissions approve/pay, audit, analytics | moderation, user suspension, settings |
| `support_admin` | Support desk | Users incl. PII, tickets, transactions, events, places, organizers, reports view+note, claims view, reviews view, **support queue**, rewards view + goodwill | any status change, refunds, moderation actions |
| `analyst` | Read-only | Every `*.view` permission | any write |
| `field_ops_manager` | Field programme | All six `fieldops.*`, read users/places/events/organizers/audit | finance, settings |

The live matrix is the `admin_role_permission` table (editable in Admin Settings for every role except `super_admin`); `@abonten/core/adminPermissions.ts` is the seed and fallback. Full key list: `settings-and-rbac.md`.

## Modules

| Sidebar entry | Permission to see it | Page |
|---|---|---|
| Dashboard | `dashboard.view` | [dashboard.md](dashboard.md) |
| Reports & Moderation | `reports.view` | [reports-and-moderation.md](reports-and-moderation.md) |
| Content | `reviews.view` | [content.md](content.md) |
| Claims | `claims.view` | [claims.md](claims.md) |
| Verification | `verification.view` | [verification.md](verification.md) |
| Discovery | `discovery.view` | [discovery.md](discovery.md) |
| Spotlight & Stories | `spotlight.view` | [spotlight.md](spotlight.md) |
| Abonten Weekly | `weekly.view` | [weekly.md](weekly.md) |
| Social | `social.view` | [social.md](social.md) |
| Showcase | `showcase.view` | [showcase.md](showcase.md) |
| Shop | `shop.view` | [shop.md](shop.md) |
| Tools | `tools.view` | [tools.md](tools.md) |
| Safety | `safety.view` | [safety.md](safety.md) |
| Identity | `identity.view` | [identity.md](identity.md) |
| Pay small small | `plans.view` | [ticket-plans.md](ticket-plans.md) |
| Support | `support.view` | [support.md](support.md) |
| Blocked users, Users | `users.view` | [users.md](users.md) |
| Organizers, Events, Places | `organizers.view`, `events.view`, `places.view` | [catalog.md](catalog.md) |
| Finance | `finance.view` | [finance.md](finance.md) |
| Rewards | `rewards.view` | [rewards.md](rewards.md) |
| Field Ops | `fieldops.view` | [field-ops.md](field-ops.md) |
| Notifications | `notifications.view` | [notifications.md](notifications.md) |
| Monitoring | `monitoring.view` | [monitoring-and-incidents.md](monitoring-and-incidents.md) |
| Analytics | `analytics.view` | [analytics.md](analytics.md) |
| Audit Logs | `audit.view` | [audit-logs.md](audit-logs.md) |
| Admin Settings | `settings.view` | [settings-and-rbac.md](settings-and-rbac.md) |

Every figure the console shows is defined in [metrics.md](metrics.md) — what it counts, the period it covers and the rows it is read from. The same wording appears beside the figure in the console.

## Reading a figure

- The **ⓘ** beside a label opens its definition: hover or focus shows it, a click or tap keeps it open, Escape closes it.
- Under the value: the **period** it covers. "Right now" is the state at page load; "All time" is everything ever recorded; a period name means the window chosen in the period control. Windows are whole calendar days in Africa/Accra, today included.
- A **trend** line compares the value with the equivalent earlier window (the caption says which). Green is good and red is bad for that metric — more refunds is red even though the number went up. "New" means the earlier window had nothing to compare against.
- A grey **0** says what it means: "None in last 30 days", "Nothing right now" or "Nothing yet". "Not enough data" means the figure exists but the sample is too small to state honestly (under five people). "Not available" means it is not collected.
- Statuses read as words everywhere — "Refund deducted", "Waiting on the applicant", "Clawed back" — with an icon, so colour is never the only signal.
- An amber **"Incomplete figures"** notice above a summary means the page read more rows than it was willing to add up; choose a shorter period for exact numbers.
- **Appearance**: the sun / moon / laptop button in the top bar switches the console between light, dark and the device's own setting. The choice is remembered on that browser.

The top-bar **search** (`/search?q=`) finds users, events, places, transactions and reports by name, title, event code, Paystack reference, email or exact UUID — you only see groups you have permission to open.

## Dangerous actions (step-up required)

Ban a user · refund · settle / create / send a payout · clear a payout review · adjust credit · broadcast a notification · grant or revoke admin roles · enable/disable an admin · edit the permission matrix · change rewards or field-programme settings and rules · approve / pay field commissions and payout batches. Each needs a written reason and writes an `admin_audit_log` row.

## The audit log

Every mutation records who, what, which record, and the reason in `admin_audit_log` (append-only — no update or delete is possible, even for engineers). Read it under Audit Logs. Reports and support threads also keep their own timelines (`report_event`, support conversation).

## Rules of the road

- Use the minimum permission needed; ask the founder for a role change rather than sharing accounts.
- Personal data (emails, phones, account numbers) is behind `users.view_pii`; open it only when the task needs it. It is not exported anywhere except the field-ops finance CSV, which is audited.
- Never act on a report or a refund without reading the record first; write reasons a colleague can understand a year later.
- Anything that looks like fraud, a breach or an outage: stop and follow `../incident-response/README.md`.

## Support scenarios

The most common requests, in **Situation → Diagnosis → Steps → Expected result → Escalation** form: [support-scenarios.md](support-scenarios.md).
