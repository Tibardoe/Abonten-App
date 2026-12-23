---
title: Specification — Tools, the Shop and the other business tools
purpose: Design the Tools hub where organizers and places set up and pay for what helps their business, including a Shop where places and organizers sell goods, and record the founder's decisions and the open legal items.
audience: Founder, engineering, operations, legal counsel
scope: The Tools hub (web and app), the Shop (catalogue, menu, orders, pickup and seller delivery, payments, settlement, refunds, staff checks), announcements to followers and their paid boost, the sold-out waiting list, page extras (links and questions), featuring a shop, seller insights, the team capabilities they need, decisions BT1–BT16 and legal items Q1–Q9
status: Draft
version: 1.1
lastReviewed: 2026-12-23
technicalOwner: Engineering (repository owner)
businessOwner: Abonten Hub founder
legalReviewRequired: yes
complianceReviewRequired: yes
---

# Specification — Tools, the Shop and the other business tools

The founder (2026-12-22): "why don't we have a tools feature, where users can go there and customize things how they want it, but with some of the features in tools maybe they will pay for it. Like an event wants to reach a wider audience, or a place wants to reach a wider audience, or a place wants to do a listing like a marketplace where people can actually come and buy stuff… explore and expand on that and implement all."

**Approved for building on 2026-12-22**: the founder chose the recommended answer to the four questions that shape it (BT1–BT4). Everything new ships **switched off** (audience staff) behind its own programme setting and kill switch; opening the Shop to everyone waits on legal items Q1–Q9.

**Built 2026-12-22/23.** How it was built, and where it differs from this design: [../architecture/shop.md](../architecture/shop.md) and [../architecture/business-tools.md](../architecture/business-tools.md). The main difference: boosts and featured shops share one price table and one purchase table (`tool_price_tier`, `tool_purchase`) instead of one set each, and a team's purchase is paid by the member with their own card or wallet.

## 1. What exists today (verified against code, 2026-12-22)

Organizers and places already have many tools, but each sits on its own screen and nobody sees them together:

| Goal | Already built | Where today |
|---|---|---|
| Reach more people | Feature an event / a place (paid tiers), promote a Spotlight video (paid), share kit images with QR, promoter commission, event referral links, Abonten Weekly, showcase wall (staff-picked) | Manage › event / place › Promotion; Spotlight › Promote; share buttons |
| Sell more tickets | Promo codes, group prices, complimentary tickets, Pay small small, passes, runs of shows, assigned seats, same-day sales, refund policy, book directly | Manage › event |
| Run the place | Opening hours, special dates, services list with prices, booking requests, visit QR, reviews and replies | Manage › place |
| Know how it is going | Event and place insights (views, `?src=` sources), organizer dashboard, Monday views note | Dashboard; Insights tabs |
| Money | Finances, payout accounts, payouts, payout notices | Finances |
| Trust and team | Team accounts, verification, ID check | Settings › Teams; Manage › Verification |

**Missing**: one place that lists them; a way to sell goods; a way to tell followers news; a way to catch demand when an event sells out; a menu or price list a buyer can browse; a way to put a page's links and common questions in one place.

## 2. The Tools hub

- **Web** `/tools`; **app** Tools screen (Profile › Tools and the organizer area). Signed in only.
- Tool cards grouped by goal — **Reach more people**, **Sell more**, **Shop**, **Your page**, **Know how it's going**, **Money**, **Team and trust** — each with a short line, a state ("On", "Set up", "Off for your account", "Coming soon") and, for a paid tool, "Paid" with where the price is shown.
- The hub reads who you act for (yourself or a team you chose, `resolveActingAccount`) and shows only the tools that account and your role can use (team capabilities, section 6). A tool switched off by its programme is hidden unless you are in its audience.
- Cards link to the existing screens; nothing about an existing tool moves.
- One read builds the hub: `toolsOverviewCore(service, actor)` returns the account's listings count, shop state, follower count, waiting lists and which programmes the account may use. It is the same for web and app (`GET /api/mobile/tools`).

## 3. The Shop

### 3.1 What a seller does

- **Open a shop**: a place's shop (pickup at the place) or an organizer's shop (merch, pickup at an address or at one of their events). One shop per place; one shop per account without a place.
- **Catalogue**: products with up to 6 photos, a description, a price in the shop's currency, a category from a fixed list (BT6), optional options with their own price and stock (for example sizes), stock (empty = unlimited), a maximum per order, and **Sell online** on or off. A product with Sell online off is a **menu item**: shown with its price, never put in a cart. So a place that does not want orders still gets a menu.
- A product may be **linked to one of the seller's events**: it shows on that event's page under "Extras" and, when picked up at the event, is collected at the venue on the day.
- **Fulfilment** (BT2): pickup (code and QR) and/or the seller's own delivery — a flat delivery fee, the areas they cover (free text) and a note. Abonten is never the courier.
- **Orders**: New → Accepted → Ready (pickup) or On the way (delivery) → Completed; or Declined / Cancelled (refunded in full). A setting accepts paid orders automatically. Completing a pickup = scanning the buyer's QR or typing the code; completing a delivery = "Delivered" (the buyer can report a problem during the settlement wait).
- **First check** (BT3): a seller's products stay "Waiting for a check" until staff approve the first ones in Admin › Shop; after a seller's first approved product, new products show at once (staff can still hide them, and buyers can report them).

### 3.2 What a buyer does

- Finds products on the place page (Shop / Menu tab), the organizer's profile, the event page (Extras) and **Shop** in Explore (products near the reader, by category, searchable; one live market at a time; hidden, removed, unapproved, paused-shop and unlisted-market items never show).
- Adds to a cart (one shop per order), chooses pickup or delivery (address, phone, note), sees the price, delivery fee and **Abonten's service fee on top** (BT1, the ticket rate from `platform_fee_config`), pays by MoMo or card through the ordinary payment flow (saved methods, market methods, `paymentChoice.ts`).
- Follows the order (in-app, push, email receipt); shows the pickup QR; may cancel until the seller accepts (refunded in full); may report a problem.

### 3.3 Money

- An order holds its stock for 30 minutes while unpaid (`shop_order.expires_at`); the expiry sweep releases it, like a ticket checkout.
- A payment attempt names the order (`payment_attempt.shop_order_id`). `finalizePayment` records it through `shop_order_record_payment()` (service role): the order becomes paid; a `transaction` (reason `Shop_Purchase`) is written; `platform_fee_entry` records the service fee; the seller's `organizer_ledger_entry` gets a **`shop_sale`** row for the price plus delivery fee, naming the order.
- **Settlement**: a shop sale becomes available **48 hours after the order is completed** (BT8). `_payout_available`, `get_organizer_finance_overview`, `get_organizer_pending_earnings`, `get_organizer_ledger_transactions`, `request_organizer_payout`, `admin_organizer_balance` and `admin_create_payout` count `shop_sale` / `shop_refund` with one rule, `public.shop_order_settled(order)`, beside `is_event_settled(event)`. Payout notices tell the seller when shop money is ready (the run includes completed orders).
- **Refunds**: decline, cancel, auto-cancel (BT9) and staff refunds return everything the buyer paid — price, delivery fee and service fee — through the order's own provider charge (`shopRefundCore`), writing a `shop_refund` row (negative) and reversing the fee entry. A refund after the money was paid out leaves the seller's balance negative, netted against future earnings, as for tickets.
- Paid only in live markets; the shop's currency is fixed at creation from its market; amounts are minor-unit safe (`money_round`, `formatMoney`).
- **iOS**: goods are physical, so paying in the iPhone app is allowed (App Review 3.1.3(e)); featuring a shop is a digital good and stays off the iPhone app like other promotions (`storePolicy.ts`, decision D6).

### 3.4 Safety and moderation

- Prohibited categories (BT6): alcohol and tobacco (no age check yet, legal B7), medicines, weapons, adult content, live animals, counterfeit goods, tickets for other events, gift cards and stored value (legal M5/M6), anything illegal in the market.
- Reports: `shop_product` and `shop` join the report targets; staff hide or remove with `apply_moderation_action` semantics (`moderation_state`).
- Admin › Shop: first checks (approve / reject with a reason), shops (pause, close), orders with the full trace, refund an order (`finance.refund`, step-up, audited), programme settings. Permissions `shop.view`, `shop.review`, `shop.manage`.

## 4. The other new tools

### 4.1 Announcements to followers

- An organizer or place posts a short update (up to 500 characters, an optional photo, an optional link to one of their own events, places or products). Followers get it in Notifications and as a push (quiet hours, at most one announcement push per follower per day across all accounts), and it shows on the profile or place page under **Updates** for 30 days.
- **Free**: up to 2 announcements a week per account (BT10).
- **Boost** (paid, BT4): show the announcement as a card labelled **Sponsored** in Explore and For you to people near the account's area for 3 or 7 days (tiers in `tool_price_tier`). No push to non-followers, ever. Paid like other promotions; not sold in the iPhone app.

### 4.2 Waiting list for sold-out events

- When every ticket type of an event is sold out, buyers can **Join the waiting list**. When tickets come back (a refund, a cancellation, the organizer adds more), everyone on the list is told once per release (in-app, push) in the order they joined, with a 15-minute head start for the first 50 (BT11). The organizer sees how many are waiting.

### 4.3 Your page

- **Links**: up to 6 labelled links (https only, WhatsApp numbers as `wa.me`) on a profile or place page.
- **Questions people ask**: up to 10 question-and-answer pairs on an event, a place or a profile.

### 4.4 Feature your shop (paid)

- The Featured row of Shop in Explore, bought like a featured place (tiers, checkout, activation), never in the iPhone app.

### 4.5 Insights

- Shop: orders, sales, top products, pickup vs delivery, cancellations, over 7/30/90 days. Announcements: sent, opened. Waiting lists: people waiting per event.

## 5. Data model (summary)

All new tables are **service-role only** (no client grants); every write goes through `@abonten/services` after the service checks who acts.

| Table | Purpose |
|---|---|
| `shop_program_setting` | enabled, audience (staff, beta, all), selling on/off, delivery on/off, auto-cancel hours, max products per shop |
| `shop` | account, optional place, name, slug, about, country, currency, status (open, paused, closed), pickup settings, delivery settings, auto-accept, moderation state, first-check state |
| `shop_product` (+ `shop_product_option`) | catalogue and menu; review state (waiting, approved, rejected), moderation state, stock, options |
| `shop_order`, `shop_order_item`, `shop_order_event` | orders, their lines (name and price copied), and every change with who made it |
| `organizer_ledger_entry.shop_order_id` + entry types `shop_sale`, `shop_refund` | seller money |
| `payment_attempt.shop_order_id` | payment |
| `announcement`, `announcement_delivery` | updates to followers, and who was told and pushed |
| `event_waitlist`, `event_waitlist_state`, `event_waitlist_release` | people waiting for a sold-out event, whether each event was sold out when last looked at, and each time tickets came back |
| `page_link`, `page_faq` | links and questions (owner: event, place or account) |
| `tool_program_setting` | the switches and numbers of announcements, waiting lists, page extras and the paid tools (one row each) |
| `tool_price_tier`, `tool_purchase` | prices per market and length, and each purchase of a paid tool (a boost or a featured shop) |
| `announcement_boost`, `shop_feature` | when and where a boosted announcement or a featured shop shows |
| `payment_attempt.tool_purchase_id` + transaction reason `Tool_Purchase` | paying for a paid tool (Abonten's money: no seller ledger row) |

## 6. Team capabilities

New capabilities, in `@abonten/core/teams/roles` **and** `public.team_role_can()` together:

| Capability | Owner | Finance | Manager | Content | Door | Front desk |
|---|---|---|---|---|---|---|
| `shop.manage` (shop settings, products) | ✓ | | ✓ | | | |
| `orders.fulfil` (accept, ready, complete, decline) | ✓ | | ✓ | | | ✓ |
| `announcements.post` | ✓ | | ✓ | ✓ | | |
| `refunds.issue` (already exists; a shop refund) | ✓ | ✓ | | | | |
| `promotions.buy` (already exists; boost, feature a shop) | ✓ | ✓ | | | | |

Front desk limited to some places fulfils only those places' shops (`acting_places`).

## 7. Decisions

| # | Decision | Status |
|---|---|---|
| BT1 | Shop fee: the buyer pays Abonten's service fee on top (the ticket rate in `platform_fee_config`); the seller gets 100% of their price and delivery fee | **Decided 2026-12-22 (founder)** |
| BT2 | Fulfilment: pickup with a code, and the seller's own delivery (flat fee, their areas); Abonten is never the courier | **Decided 2026-12-22 (founder)** |
| BT3 | Sellers: places and organizers (people and teams); a seller's first products are checked by staff before they show; buyers can report | **Decided 2026-12-22 (founder)** |
| BT4 | Paid tools are pay per use (featuring, boosts); no monthly plan | **Decided 2026-12-22 (founder)** |
| BT5 | Stock hold while unpaid | Default 30 minutes (as ticket checkout) |
| BT6 | Allowed and prohibited categories | Default list in section 3.4; staff can tighten |
| BT7 | Most products per shop / photos per product | Default 200 / 6 |
| BT8 | When a sale becomes payable | Default 48 hours after the order is completed (the ticket rule's wait) |
| BT9 | Paid orders the seller never accepts | Default: cancelled and refunded in full after 24 hours |
| BT10 | Free announcements per account | Default 2 a week; at most one announcement push per follower a day |
| BT11 | Waiting-list head start | Default 15 minutes for the first 50 people |
| BT12 | Boost and featuring prices | Default tiers: boost 3 days GH₵30, 7 days GH₵60; featured shop 7 days GH₵50, 30 days GH₵150 (editable in Admin) |
| BT13 | Pickup not collected | The seller may cancel (full refund) 7 days after Ready |
| BT14 | When to open the Shop to everyone | Open — after legal Q1–Q9 |
| BT15 | Selling in markets other than Ghana | Follows the market's live state and payment methods; no extra work |
| BT16 | Tipping, gift cards, stored value | Not built (legal M5/M6) |

## 8. Legal items (counsel)

Listed in [../LEGAL_REVIEW_REQUIRED.md](../LEGAL_REVIEW_REQUIRED.md) section Q: marketplace terms for sellers (Q1) and buyers (Q2) and Abonten's role as an intermediary, consumer rights on goods (returns, faulty goods) under Ghanaian law (Q3), prohibited goods and food sellers' licences (Q4), giving a buyer's name, phone and address to the seller for delivery (Q5), tax on the service fee for goods (Q6), the "Sponsored" label on boosted announcements (Q7), announcements as marketing messages to followers (Q8), and the seller's liability for delivery (Q9).

## 9. Stages

1. Tools hub (web, app) over the existing tools.
2. Shop data, money and services (migration, ledger, payments, refunds, jobs, integration tests).
3. Shop on the website (seller and buyer) and in the admin console.
4. Shop in the app (seller and buyer).
5. Announcements and boosts; waiting lists.
6. Page links and questions; featured shops; insights; help pages in five languages.
