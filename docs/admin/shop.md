---
title: Admin — Shop
purpose: How to check a seller's first products, pause a shop, follow an order through its full trace, cancel and refund one, deal with a problem a buyer reported or a refund that needs staff, and switch the Shop on in stages.
audience: Operations, moderators, finance, support
scope: Admin › Shop (Overview, First checks, Shops, Orders, Settings), the shop.view / shop.review / shop.manage permissions, the SHOP_KILL_SWITCH deploy flag and the shop-dispatch job
status: Review required
version: 1.0
lastReviewed: 2026-12-23
technicalOwner: Engineering (repository owner)
businessOwner: Abonten Hub founder
legalReviewRequired: yes
complianceReviewRequired: no
---

# Admin — Shop

Places and organizers sell goods: a catalogue that is also a menu, orders paid on Abonten, pickup with a code or the seller's own delivery. How it works: [architecture/shop.md](../architecture/shop.md). Decisions BT1–BT16 in [OPERATIONAL_DECISIONS_REQUIRED.md](../OPERATIONAL_DECISIONS_REQUIRED.md); legal items Q1–Q9 in [LEGAL_REVIEW_REQUIRED.md](../LEGAL_REVIEW_REQUIRED.md).

**Abonten is never the courier.** The seller hands the goods over or delivers them. Abonten takes the payment, keeps its service fee (paid by the buyer on top) and pays the seller the price and delivery fee 48 hours after the order is completed.

## Permissions

| Key | Lets you | Seeded to |
|---|---|---|
| `shop.view` | Overview, shops, products, orders and each order's full trace (every step, the payment, the refund) | operations, moderator, finance_admin, support_admin (super_admin always) |
| `shop.review` | Approve or reject a seller's first products; dismiss a problem a buyer reported | operations, moderator |
| `shop.manage` | Pause or reopen a shop; cancel and refund an order; ask the provider again for a refund or record one done by hand; the settings. Fresh step-up and a reason; audited | operations, finance_admin |

Hiding or removing a shop or a product goes through Reports & Moderation (targets `shop`, `shop_product`), with the moderation permissions.

## First checks

A seller's products wait for a check until the first one is approved; after that, new products show at once. Open **First checks** daily. For each product look at the name, photos, description, price and category:

* **Approve** when it is an ordinary good in an allowed category. The shop becomes trusted.
* **Reject** with a reason of at least five characters when it is a prohibited good (alcohol or tobacco, medicines, weapons, adult content, live animals, counterfeits, tickets to other events, gift cards or stored value, anything illegal), misleading, or not a product (a service belongs on the place's services list). The seller is told the reason and may fix and resubmit.

## Shops

Lists every shop with its seller, place, market, state and whether it is trusted. Open one to see its settings and products.

* **Pause** a shop (a reason is required): nothing of it shows and it takes no order. Orders already paid go on; cancel them one by one if they must not be fulfilled.
* **Reopen** lifts only a staff pause. A pause by the seller, or because the place changed hands, is the seller's to lift.

## Orders

Filter by **Open**, **Problems** and **Refunds** (start the day with the last two). An order shows its lines (names and prices as they were when ordered), the fulfilment, the buyer's delivery details, the money (price, delivery fee, service fee), every step with who made it, the payment with its provider reference, and the refund.

* **Cancel and refund** (`shop.manage`): any paid order, also a completed one before or after it settles. The buyer gets back everything they paid; the seller's sale is reversed (a balance already paid out goes negative and is netted against later earnings). Both are told. A Shop payment opened from Finance › Transactions has no refund button of its own: it links here, because only the order refunds it.
* **A problem a buyer reported** holds the seller's money. Talk to both sides (Support). If the buyer is right, **Cancel and refund**; if not, **Dismiss** (`shop.review`): the money settles as usual.
* **A refund that needs staff** appears when the provider refused it or the request may have reached the provider without an answer. **Check the provider's dashboard for that reference first**: asking twice can refund twice. Then **Ask again** (no refund there yet) or **Record as refunded** (the money reached the buyer another way; say how in the reason).

## Settings

One row for the whole Shop (`shop.manage`, step-up, audited):

| Setting | Default | |
|---|---|---|
| On, audience | off, staff | staff → beta (named accounts) → everyone. Everyone waits on legal Q1–Q9 (decision BT14). |
| Selling | on | off: shops show as menus, nobody can order |
| Delivery | on | off: only pickup |
| Hold while unpaid | 30 minutes | BT5 |
| Accept within | 24 hours | unaccepted paid orders are cancelled and refunded (BT9) |
| Uncollected pickup | 7 days | after Ready, the seller may cancel (BT13) |
| Payable after | 48 hours | after completion (BT8) |
| Products per shop, photos per product, lines per order | 200, 6, 20 | BT7 |

Switching the Shop off never strands a buyer's money: paid orders, refunds and the job go on. To stop new orders and payments at once without changing the row, set `SHOP_KILL_SWITCH=true` on the website's deployment.

## The job

`shop-dispatch` runs every 5 minutes while there is work: it releases unpaid orders, cancels unaccepted ones, asks for planned refunds and hands stuck ones to staff (it also does the refunds of boosts and featured shops, [tools.md](tools.md)). If refunds stay **Planned** for more than 15 minutes, check Admin › Monitoring (`cron`) and the website's logs for `maintenance/shop`.
