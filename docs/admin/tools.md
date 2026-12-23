---
title: Admin — Tools
purpose: How to switch the business tools on in stages, set the prices of boosts and featured shops, look over announcements, and refund a boost or a featured shop.
audience: Operations, finance, moderators, support
scope: Admin › Tools (Overview, Settings, Prices, Updates, Purchases), the tools.view / tools.manage permissions, the ANNOUNCEMENTS_ / WAITLIST_ / PAGE_EXTRAS_ / PAID_TOOLS_KILL_SWITCH deploy flags and the business-tools-tick job
status: Review required
version: 1.0
lastReviewed: 2026-12-23
technicalOwner: Engineering (repository owner)
businessOwner: Abonten Hub founder
legalReviewRequired: yes
complianceReviewRequired: no
---

# Admin — Tools

Organizers and places find everything that helps their business in **Tools** (website and app). Four of those tools are new and are set up here: announcements to followers, waiting lists for sold-out events, page links and common questions, and the paid tools (boosting an announcement, featuring a shop). How they work: [architecture/business-tools.md](../architecture/business-tools.md). The Shop has its own section: [shop.md](shop.md).

## Permissions

| Key | Lets you | Seeded to |
|---|---|---|
| `tools.view` | Overview, settings, prices, announcements and purchases | operations, moderator, finance_admin, support_admin (super_admin always) |
| `tools.manage` | Change a tool's settings or a price; refund a boost or a featured shop; ask the provider again for a refund or record one done by hand. Fresh step-up and a reason; audited | operations, finance_admin |

Hiding or removing an announcement goes through Reports & Moderation (target `announcement`), with the moderation permissions.

## Overview

What the tools are doing now: refunds that need staff, boosts and featured shops running, updates posted in the last 7 days and those staff hid or removed, people on waiting lists, and money taken for paid tools in the last 30 days (per currency, never added across currencies).

## Settings

One card per tool, each with **On**, an **audience** (staff → beta, named accounts → everyone) and its numbers. Every save needs a reason (kept in the audit log); if someone else saved the same card since you opened it, you are asked to reload first. Opening a tool to everyone asks you to confirm.

| Tool | Numbers (default) |
|---|---|
| Announcements | free per week (2, decision BT10), days shown under Updates (30), announcement pushes per follower per day (1) |
| Waiting lists | head start in minutes (15) for the first people (50) (BT11) |
| Page extras | links per page (6), questions per page (10) |
| Paid tools | minutes a purchase is held while it is paid (30), boost radius in km (50) |

Switching a tool off never strands anyone: posted updates show until they expire, people already waiting are still told, and boosts or featured shops already paid run to their end. To stop a tool at once without changing its row, set its kill switch to `true` on the website's deployment: `ANNOUNCEMENTS_KILL_SWITCH`, `WAITLIST_KILL_SWITCH`, `PAGE_EXTRAS_KILL_SWITCH`, `PAID_TOOLS_KILL_SWITCH`.

Opening announcements and boosts to everyone waits on legal Q7 (the "Sponsored" label) and Q8 (announcements as marketing messages).

## Prices

The price of each paid tool per market and length (in that market's currency): boosting an announcement for 3 or 7 days, featuring a shop for 7 or 30 days (decision BT12). Change a price (typed in minor units, the amount shown beside it) or stop selling a length, each with a reason; purchases already started keep the price they were given. A market without an active price sells nothing of that kind.

## Updates

Every announcement, newest first, with who posted it (the place or account, and the team member), how many followers were told and pushed, a boost's views and taps, and its state. Filter **Boosted** or **Hidden or removed**. Hide or remove one right there or from its report (the moderation permissions, a reason); **Reports about updates** opens Reports & Moderation for updates only.

## Purchases

Every boost and featured shop with its buyer, account, price, window and payment. Views: **All**, **Paid**, **Running now**, **Refunds not finished**, each for boosts, featured shops or both. Open one for its payment trace.

* **Refund** (`tools.manage`, a reason): in full, and only here (a Tools payment opened from Finance › Transactions links to this page instead of offering a refund). The boost or feature stops at once; the money goes back through the purchase's own charge; the buyer is told. Use it for a payment taken for something that never ran, a duplicate, or a boost staff removed through no fault of the buyer.
* **A refund that needs staff** appears when the provider refused it or the request may have reached the provider without an answer. **Check the provider's dashboard for that reference first**: asking twice can refund twice. Then **Ask again** or **Record as refunded** (say how in the reason).

## The jobs

`business-tools-tick` (every 2 minutes) ends unpaid purchases whose hold ran out and tells waiting lists when tickets come back. Refunds are asked for by `shop-dispatch` (every 5 minutes, [shop.md](shop.md)). Both show in Admin › Monitoring (`cron`).
