---
title: Tools and the business tools
purpose: How the Tools hub gathers what organizers and places can use, and how the new tools work — announcements to followers and their paid boost, waiting lists for sold-out events, page links and common questions, and featuring a shop — including their money, switches and limits.
audience: Engineering, operations, finance and support
scope: Migration 20261223100000_business_tools (tool_program_setting, page_link, page_faq, announcement, announcement_delivery, tool_price_tier, tool_purchase, announcement_boost, shop_feature, event_waitlist, event_waitlist_state, event_waitlist_release, their functions and the business-tools-tick job); @abonten/services/tools and admin/tools; the website, app and Admin › Tools screens.
status: Review required
version: 1.1
lastReviewed: 2026-12-23
technicalOwner: Engineering (repository owner)
businessOwner: Abonten Hub founder
legalReviewRequired: yes
complianceReviewRequired: no
---

# Tools and the business tools

**State (2026-12-23): built, every tool switched off** (`tool_program_setting`: one row per tool, `enabled = false`, audience `staff`, plus a kill switch per tool). Design and decisions: [../specifications/business-tools-and-shop.md](../specifications/business-tools-and-shop.md); the Shop has its own page, [shop.md](shop.md). Staff handbook: [../admin/tools.md](../admin/tools.md).

**Why.** The founder (2026-12-22): "why don't we have a tools feature, where users can go there and customize things how they want it, but with some of the features in tools maybe they will pay for it." Organizers and places already had many tools, each on its own screen; nobody saw them together, and some needs had no tool at all: telling followers news, catching demand when an event sells out, a page's links and common questions, and paying to be seen by more people nearby.

## 1. The Tools hub

- **Website** `/tools` (signed in, **Manage › Tools**), **app** **Account › Tools** (for anyone who hosts events, owns a place or belongs to a team) and a Tools row on both organizer dashboards. One read builds it: `toolsOverviewCore(svc, actor, role)` (`GET /api/mobile/tools`, web `getToolsOverview`) returns the acting account's name and handle, its counts (events and upcoming events, places, followers, shops, open shop orders, people waiting, announcements this week), the tools' programme switches, and one card per tool that account and the member's role may use, each with a state (`on`, `setup`, `off`, `soon`), whether it is paid, where it opens and a number worth showing.
- Cards are grouped by goal: **Reach more people**, **Sell more**, **Shop**, **Your page**, **Know how it's going**, **Money**, **Team and trust**. Each card links to the screen that already does the job (promotions, promo codes, Finances, Teams, Verification…) or to a new tool below. Nothing about an existing tool moved.
- Who you act for is resolved as everywhere else (`resolveActingAccount`: yourself, or the team you chose). A card is left out when your team role doesn't cover it, or when its programme is off for you (switched off, or you are not in its audience).
- **App screens** (`apps/mobile/app/(app)/organizer/tools/`): the hub, Updates (compose, list, delete, boost), Buy (Android only), Purchases, Page (links and questions), Waiting lists and one event's list. Each shows "Managing as" and, when the member's role doesn't cover it, says so instead. **Where people see the tools**, on the website and in the app: Updates, Links and Questions on profile and place pages (Questions on event pages too), the waiting-list card under "Sold out", Sponsored cards in Explore and For you, and the Featured row at the top of Shop.

## 2. Announcements to followers

| Rule | What |
|---|---|
| What | A short update (up to 500 characters), an optional photo from the account's own `announcement_photos/<account>/` upload folder, and an optional link to one of the account's own events, places or shop products. Posted as the account or as one of its places. |
| Who | `announcements.post` (Owner, Manager, Content and messages). |
| Allowance (BT10) | `freePerWeek` (2) per account in any 7 days. A deleted announcement still counts, so posting and deleting can't reset it. `announcement_publish()` takes an advisory lock per account, so two posts can't both take the last one. |
| Who is told | Every active person following the account (or that place), except the account itself and anyone either side has blocked: a notice (`announcement_posted`) each. |
| Push | Only to followers who had fewer than `pushesPerFollowerPerDay` (1) announcement pushes in the last 24 hours, across every account they follow (`announcement_delivery.pushed`). Never a push or a notice to someone who doesn't follow. |
| Updates | The announcement shows on the profile or place page under **Updates** for `updatesDays` (30); the page shows the 20 latest (`listUpdatesCore`), more than the allowance can produce in 30 days at the shipped settings. Deleted, hidden or removed announcements take their notices with them (`_announcement_withdrawn`). |
| Moderation | Report target `announcement`; staff hide or remove through `apply_moderation_action`. |

`announcement_delivery` (who was told, and pushed or not) is kept 90 days by the job, then deleted.

## 3. Waiting lists for sold-out events

- **Sold out** follows the app's rule (`_event_sold_out`, the same as `getEventSoldOutStatus` in `@abonten/core`): the capacity is used up, or no ticket type has enough left for one purchase. An event without ticket types (free, or booked directly) is never sold out, so it has no list.
- A buyer joins only when the event is sold out and still open (`_event_waitlist_open`: published, not archived, postponed, hidden or removed, not over), not for their own event, and not while they hold a ticket to it (`event_waitlist_join`).
- The job (`event_waitlist_dispatch`, every 2 minutes) notices an event going from sold out to not (`event_waitlist_state`) and writes a release (`event_waitlist_release`). The first `headStartPeople` (50) on the list are told at once, in the order they joined; everyone else `headStartMinutes` (15) later (BT11). Each person is told once per release (`waitlist_tickets_back`, notice and push).
- People who now hold a ticket leave the list, and lists of events that can no longer be waited for are cleared.
- The organizer sees how many wait per event (`event_waitlist_overview`, `listWaitlistsOrganizerCore`; `events.manage` or `attendees.view`), and for one event (`getWaitlistOrganizerCore`) its name, date and the last 10 releases, all on the event's own clock. Never who is waiting. Waiting is never a reservation: tickets go to whoever buys first.

Switching the tool off stops new people joining; people already waiting are still told (the job doesn't read the switch).

## 4. Paid tools: boosting an announcement, featuring a shop

| Rule | What |
|---|---|
| What is sold | **Boost** an announcement: shown as a card labelled **Sponsored** in Explore and For you to people near the account's area, for 3 or 7 days. **Feature** a shop: the Featured row of Shop in Explore, for 7 or 30 days. Pay per use, no monthly plan (BT4). |
| Prices (BT12) | `tool_price_tier`, per kind, market and number of days, in minor units of the market's currency (seeded for Ghana: boost 3 days GH₵30, 7 days GH₵60; feature 7 days GH₵50, 30 days GH₵150). Edited in Admin › Tools › Prices. The server prices every purchase from the tier, never from the caller. |
| Who buys | `promotions.buy` (Owner, Finance). The member pays with their own card or wallet (`tool_purchase.buyer_id`); the purchase is for the account (`account_id`). |
| Paying | `startToolPurchaseCore` → `tool_purchase_create()` (held `holdMinutes`, 30; the purchases list shows "Pay by" until `expires_at`, then "Not paid" and that it lapsed; a paid one reads "Starts soon", "Running now" or "Ended" by its window) → `payToolPurchaseCore` → a `payment_attempt` naming the purchase (`tool_purchase_id`, at most one open) → `finalizePayment` → **`tool_purchase_record_payment()` only**: one `transaction` (reason `Tool_Purchase`) and the boost or feature window, in one database transaction. A charge for a purchase that already closed is refunded (`refundOrphanCapture`). |
| Whose money | Abonten's, like a featured place: no seller ledger row and no service fee. Credit can't pay for it. |
| Where a boost shows | Around the place it was posted as, else the account's next published event, else one of its places, else the middle of its market (`_announcement_area`), within `boostRadiusKm` (50), in that market only (`announcement_boosts_near`). The poster never sees their own boost as Sponsored. Impressions and clicks are counted (`announcement_boost`). |
| Refunds | Staff only, in full (Admin › Tools › Purchases, `tools.manage`, step-up): `tool_purchase_refund_plan()` ends the window and plans the refund; the shop job asks the provider once (`requestPlannedToolRefunds` in `packages/services/src/tools/toolRefunds.ts`); the webhook confirms it (`recordToolRefundOutcome`). A request that stalls mid-way goes to staff, never retried automatically. The ticket refund (`issueRefundCore`) refuses a `Tool_Purchase` payment (409), and Admin › Finance › Transactions links such a payment to its purchase instead of offering the refund panel. |
| iPhone | Digital goods: never sold in the iPhone app (App Review 3.1.1, decision D6; `paidToolsSoldOn` in `@abonten/core/tools/rules`, `purchasable: false` for `ios`). The app still shows what is running. |

Notices: `tool_boost_live`, `tool_feature_live`, `tool_purchase_refunded` (to the person who paid). A purchase's times are shown on the shop's clock, else its market's (`ToolPurchaseView.timezone`), like its notices.

## 5. Your page: links and common questions

- **Links**: up to `maxLinks` (6) labelled links on a profile or a place page, https only; a WhatsApp number (or a `wa.me` / `whatsapp://` link) is stored as its `wa.me` address (`normalizePageLink` in `@abonten/core/tools/rules`, the same check in SQL).
- **Questions people ask**: up to `maxFaqs` (10) question-and-answer pairs on a profile, a place or an event.
- `page_extras_set()` replaces a page's links and/or questions in one step. Who may edit: the account (`team.profile`), the place (`places.manage`) or the event (`events.manage`). A deleted account's links and questions are deleted (`_business_tools_forget_account`, also its waiting-list places and published announcements); a deleted place or event takes its own (`_page_extras_forget`).

## 6. The job

`business-tools-tick` (pg_cron, every 2 minutes) runs `business_tools_tick()`: expires unpaid purchases whose hold ran out (`tool_purchase_expire_due`), runs the waiting-list dispatch, and deletes `announcement_delivery` rows older than 90 days. Refunds of paid tools are asked by the `shop-dispatch` job ([shop.md](shop.md) section 7), whose `shop_work_due()` also looks for planned tool refunds.

## 7. Switches

| Tool | Row | Kill switch (web env) | Off stops | Never stranded |
|---|---|---|---|---|
| Announcements | `announcements` | `ANNOUNCEMENTS_KILL_SWITCH` | new announcements and new boosts | Updates already posted show until they expire |
| Waiting lists | `waitlist` | `WAITLIST_KILL_SWITCH` | new people joining | people waiting are still told |
| Page extras | `page_extras` | `PAGE_EXTRAS_KILL_SWITCH` | editing and showing links and questions | — |
| Paid tools | `paid_tools` | `PAID_TOOLS_KILL_SWITCH` | selling boosts and featured shops | windows already paid run to their end; refunds go out |

Each row has `enabled`, an audience (`staff`, `beta` with `beta_user_ids`, `all`) and its numbers in `config` (validated by `@abonten/services/tools/toolProgram`). They are edited in Admin › Tools › Settings (`tools.manage`, step-up). The public reads (`GET /api/mobile/tools/programs`) tell screens which tools to show.

## 8. Data and access

Every table and function here is **service-role only** (no client grants, RLS on with no policy). The website's Server Actions (`apps/web/src/actions/tools/`) and the `/api/mobile/tools/**` routes resolve who acts, then call `@abonten/services/tools`. Staff use `@abonten/services/admin/tools` with `tools.view` / `tools.manage`.

## 9. Tests

`packages/services/src/__integration__/business-tools.integration.test.ts` (lock-down of the twelve tables; page links; announcements, the weekly allowance and Updates; photo folder; waiting lists end to end; a boost bought, shown, refunded and confirmed) and the entries in `function-grants.integration.test.ts`; unit tests in `packages/core/src/tools/rules.test.ts`.
