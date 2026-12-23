---
title: The Shop
purpose: How places and organizers sell goods on Abonten (a catalogue that is also a menu, orders, pickup and the seller's own delivery), how the money is taken, settled to the seller and refunded, and what staff check.
audience: Engineering, operations, finance and support
scope: Migration 20261222100000_shop_foundation (shop_program_setting, shop, shop_product, shop_product_option, shop_order, shop_order_item, shop_order_event, payout_ready_shop_order, the shop_order_* functions, shop_order_settled, the shop-dispatch job, the shop pass of payout-notices); @abonten/services/shop and admin/shop; the website, app and Admin › Shop screens.
status: Review required
version: 1.0
lastReviewed: 2026-12-23
technicalOwner: Engineering (repository owner)
businessOwner: Abonten Hub founder
legalReviewRequired: yes
complianceReviewRequired: yes
---

# The Shop

**State (2026-12-23): built, switched off** (`shop_program_setting.enabled = false`, audience `staff`, plus `SHOP_KILL_SWITCH`). Opening it to everyone is decision BT14 and waits on legal items Q1–Q9 ([../LEGAL_REVIEW_REQUIRED.md](../LEGAL_REVIEW_REQUIRED.md) section Q). Design and decisions: [../specifications/business-tools-and-shop.md](../specifications/business-tools-and-shop.md). Staff handbook: [../admin/shop.md](../admin/shop.md).

**Why.** The founder (2026-12-22) wanted places and organizers to be able to "do a listing like a market place where people can actually come and buy stuff". A place gets a menu or a shop; an organizer gets merch, collected at an address or at one of their own events.

## 1. Shops

| Rule | What |
|---|---|
| Who sells | A person or a team (`shop.account_id`, never changes). A team member needs `shop.manage` to set the shop up and `orders.fulfil` to handle orders (section 8). |
| How many | One shop per place (`place_id`), and one of the account's own without a place. A closed shop frees its place for a new one. |
| Money | `country_code`, `currency` and `timezone` are fixed when the shop opens, from the place's (or the account's) market. Every price on it is in that currency. |
| State | `open`, `paused` (by the seller, by staff, or because the place changed hands: `paused_reason`), `closed`. A paused shop shows nothing and takes no order; orders already paid go on. |
| First check (BT3) | Until staff approve the shop's first product, every product waits for a check. The first approval sets `shop.trusted_at`; from then on new products show at once (staff can still hide them, and buyers can report them). |
| Moderation | `moderation_state` (`visible`, `restricted`, `hidden`, `removed`) through `apply_moderation_action`, as for events and places. Report targets `shop` and `shop_product`. |

The database keeps these honest with triggers (`_shop_guard`, `_shop_product_guard`, `_shop_product_option_guard`): the account, place, currency and country never change, a client can't touch moderation or `trusted_at`, and a place changing owner pauses its shop (`_shop_place_owner_changed`).

## 2. Products and the menu

- A product has a name, a description, up to 6 photos (`max_photos_per_product`) from the account's own `shop_photos/<account>/` upload folder, a price, a category from the fixed list in `packages/core/src/shop/rules.ts` (`SHOP_CATEGORIES`, decision BT6), optional options with their own price and stock (sizes, flavours), stock (empty = unlimited), a maximum per order, and **Sell online**.
- **Sell online off = a menu item**: shown with its price, never put in a cart. A place that does not want orders still gets a menu, and a shop whose programme has `selling_enabled` off shows every product that way.
- A product may be linked to one of the seller's own events (`event_id`): it shows on the event page under **Extras**, and an order picked up "at the event" is collected at the venue on the day (`shop_order.event_id`, pickup only).
- Prohibited goods (alcohol and tobacco until there is an age check, medicines, weapons, adult content, live animals, counterfeits, tickets to other events, gift cards and stored value) are refused by staff at the first check and by reports; legal Q4 decides the final list.
- At most 200 products per shop (`max_products_per_shop`, BT7).

## 3. Ordering and paying

1. The buyer fills a cart from **one shop** (at most `max_lines_per_order` lines) and chooses pickup or delivery. `quoteShopOrderCore` prices it for the screen.
2. `placeShopOrderCore` → `shop_order_create()` (service role) prices it again **from the rows, never from the client**: the products' and options' prices, the shop's delivery fee, and Abonten's service fee on top at the ticket rate (`get_active_platform_fee_rate()`, decision BT1). It holds the stock for `hold_minutes` (30, BT5) and gives the order a code and a six-digit pickup code.
3. `payShopOrderCore` checks the payment choice server-side (`payments/paymentChoice.ts`), writes a `payment_attempt` naming the order (`shop_order_id`, at most one open attempt per order) and starts the charge. Only live markets take payments.
4. `finalizePayment` (the app's verification and the webhook both) records a successful charge with **`shop_order_record_payment()` only**: the order becomes `paid` (`accept_by` set), one `transaction` (reason `Shop_Purchase`), its `platform_fee_entry`, and the seller's `organizer_ledger_entry` row of type **`shop_sale`** for the price plus the delivery fee, naming the order. A charge for an order that already closed (expired, cancelled) is refunded in full (`refundOrphanCapture`).
5. An unpaid order whose hold ran out is released by the job (`shop_order_expire_due()`), and its stock comes back.

The buyer's name, phone and delivery address go to the seller only for that order (legal Q5).

## 4. Order states

`shop_order_transition()` is the only state change after payment (service role; the services check who acts first). Every change writes a `shop_order_event` row (append-only).

| Action | Who | From → to |
|---|---|---|
| accept | seller | paid → accepted (or automatically when the shop has `auto_accept`) |
| ready | seller | paid, accepted → ready (pickup) |
| out_for_delivery | seller | paid, accepted → out_for_delivery (delivery) |
| complete | seller | pickup: paid, accepted, ready → completed with the buyer's code (QR scan or typed); delivery: accepted, out_for_delivery → completed ("Delivered") |
| decline | seller | paid → cancelled, refunded (reason optional, default "can't fulfil") |
| cancel_seller | seller | accepted, ready, out_for_delivery → cancelled, refunded, with a reason; "not collected" only 7 days after Ready (`uncollected_cancel_days`, BT13) |
| cancel_buyer | buyer | pending_payment → cancelled; paid (not yet accepted) → cancelled, refunded |
| auto_cancel | job | paid past `accept_by` (24 h, `accept_within_hours`, BT9) → cancelled, refunded |
| staff_cancel | staff | any paid state, or completed → cancelled, refunded |
| report_problem | buyer | ready, out_for_delivery, completed (before the money settles): holds the money |
| resolve_problem | staff | dismisses an open problem (a refund goes through staff_cancel) |

Buyers and sellers are told at each step (notices `shop_purchase_*` to the buyer and `shop_order_*` to the seller, in `packages/core/src/notifications/notices.ts`; push and email through `notification_delivery`).

## 5. Refunds

Every cancellation of a paid order refunds **everything the buyer paid** (price, delivery fee and service fee) through the order's own charge:

- `_shop_order_plan_refund()` (inside the transition) writes the seller's negative `shop_refund` ledger row and the fee adjustment, puts the stock back, and marks the order `refund_status = 'planned'`.
- The job asks the provider once per planned refund (`requestPlannedShopRefunds` in `packages/services/src/shop/shopRefunds.ts`); the webhook confirms it (`recordShopRefundOutcome`, `shop_order_refund_outcome()`). A request that stalls mid-way is handed to staff, never retried automatically (it may have reached the provider).
- A refund after the seller was paid out leaves the seller's balance negative, netted against later earnings, as for tickets.
- The ticket refund (`issueRefundCore`) refuses a `Shop_Purchase` payment (409): a part refund there would skip the order, its stock and the seller's ledger. Admin › Finance › Transactions shows such a payment with a link to its order instead of the refund panel (`TransactionDetail.ownRefund`).

## 6. When the seller's money is payable

- A sale is payable once **`public.shop_order_settled(order)`** holds: completed, `settle_hours` (48, BT8) after completion, no open problem. `settles_at` is copied onto the order when it completes.
- `ledger_entry_settled()` is the one rule the balance functions use for every ledger row: `is_event_settled()` for ticket money and `shop_order_settled()` for `shop_sale` / `shop_refund`. `_payout_available`, `get_organizer_finance_overview`, `get_organizer_ledger_transactions`, `get_organizer_pending_earnings`, `request_organizer_payout`, `admin_create_payout` and `admin_organizer_balance` all read it.
- The hourly `payout-notices` job also runs `shop_payout_notices_run()`: the seller is told when shop money is ready (`payout_shop_funds_ready`), once per order (`payout_ready_shop_order`). See [payout-notices.md](payout-notices.md).
- Shop money is the seller's cash, like ticket money, never Abonten Credit. An order is paid in cash (mobile money or card); credit can't pay for it.

## 7. The job

`shop-dispatch` (pg_cron, every 5 minutes) runs `run_shop_dispatch()`, which posts to `POST /api/maintenance/shop` (the payment-reconcile address and token, `payment_reconcile_config`) only while `shop_work_due()` finds work. The route runs `runShopMaintenanceCore`: release unpaid orders whose hold ran out, auto-cancel and refund paid orders nobody accepted, ask the provider for planned refunds, hand stuck refunds to staff. Since the business tools (migration `20261223100000`) the same job also asks for refunds of boosts and featured shops ([business-tools.md](business-tools.md) section 4). Every step locks what it touches, so an overlapping run is harmless.

## 8. Teams

Capabilities (in `packages/core/src/teams/roles.ts` **and** `public.team_role_can()`): `shop.manage` (Owner, Manager), `orders.fulfil` (Owner, Manager, Front desk), `refunds.issue` and `promotions.buy` as before (Owner, Finance). Front desk limited to some places fulfils only those places' shops. Shop notices to a team reach the members who can act on them (`team_notice_capability`: `shop_order_*` → `orders.fulfil`, other `shop_*` → `shop.manage`).

## 9. Where people see it

| Who | Website | App |
|---|---|---|
| Buyers | **Shop** in Explore (`/shop`: near the reader, by category, searchable), a shop's page (`/shop/<slug>`), a product, checkout, **Orders** (`/orders`, `/orders/<code>` with the pickup QR); the place page's Shop / Menu tab; the event page's Extras | the same screens under `shop/` and `orders/` |
| Sellers | Manage › Shop (`/manage/shop`: products, orders, settings, insights) and the order page | Organizer area › Shop (open, products, orders, settings) |
| Staff | Admin › Shop: first checks, shops, orders with the full trace, settings ([../admin/shop.md](../admin/shop.md)) | — |

A buyer sees only what can be bought: hidden, removed, unchecked and paused-shop products, and products of a market that isn't live, never show (`shop_products_list`).

## 10. Switches

| Switch | What it stops |
|---|---|
| `enabled` off, or a person outside the audience (staff, the beta list, everyone) | No new shop, product, listing or order. Paid orders keep working: the seller completes or cancels them, and refunds go out. |
| `selling_enabled` off | Shops show as menus; nobody can order. |
| `delivery_enabled` off | Only pickup is offered. |
| `SHOP_KILL_SWITCH=true` (web env) | No new order and no new payment. Paid orders, refunds and the job keep working. |

The numbers (hold, accept window, uncollected days, settle hours, product, photo and line limits) are on the same row and edited in Admin › Shop › Settings (`shop.manage`, step-up).

## 11. iPhone

Shop goods are physical goods, which Apple lets an app sell with its own payments (App Review 3.1.3(e)), so ordering works in the iPhone app. **Featuring a shop** is a digital good and is never sold there (decision D6, `apps/mobile/src/lib/storePolicy.ts`, [business-tools.md](business-tools.md)).

## 12. Data and access

Every Shop table and function is **service-role only** (no client grants, RLS on with no policy); the website's Server Actions and the `/api/mobile/shop/**` routes call `@abonten/services/shop` with the service client after resolving who acts (`resolveActingAccount`). A shop shows only while its seller's account is active and, for a team, the team is not paused (`shop_products_list`); orders keep the names and prices copied when they were placed (`shop_order_item`).

## 13. Tests

`packages/services/src/__integration__/shop.integration.test.ts` (ordering, holds, payment, transitions, refunds, settlement, the balance functions, team capabilities, lock-down) and the Shop entries of `function-grants.integration.test.ts`.
