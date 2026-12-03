---
title: Book directly with the organizer
purpose: How a listing sends people to the organizer's own booking page (a website or WhatsApp) with a "from" price, selling nothing on Abonten, and the rules that keep it apart from ticket sales.
audience: Engineering, operations and support
scope: event.booking_url / booking_price_from and the two guard triggers (migration 20261203100000); the price in _event_cards, _explore_event_candidates, search_events, weekly_edition_document; create_event and event_add_show; @abonten/core/bookDirectly; postEventCore, updateEventTicketTypesCore, the Field Ops event wizard; the event page button on the website and in the app; share images and structured data.
status: Review required
version: 1.0
lastReviewed: 2026-12-03
technicalOwner: Engineering (repository owner)
businessOwner: Abonten Hub founder
legalReviewRequired: no
complianceReviewRequired: no
---

# Book directly with the organizer

**State (2026-12-03): built, open to every organizer on the website, in the app and in Field Ops.** Built at the founder's request for organizers who already sell elsewhere and cannot or will not sell on Abonten: a multi-day tour priced in dollars, a brunch booked on WhatsApp, an event whose gate runs on another ticketing system. Before this, such a listing had no ticket types and every list, card, filter and share image called it **Free**, which was wrong.

## 1. What it does

1. When creating or editing an event, the organizer picks the fourth ticket option, **Book directly with the organizer** (beside Free, One price and Several ticket types), and gives:
   - the **booking link**: their website, a ticketing page elsewhere, or a WhatsApp link (`wa.me/…`). A bare address gets `https://`; `http://` is raised to `https://`.
   - the **"from" price**: the lowest price people pay, in the event's currency. 0 means free.
2. The event page shows the price as "From GH₵ 120" (or "Free" for 0) and, in place of the ticket button, **Book on WhatsApp** or **Book on {site}** (the host without `www.`). It opens the link in a new tab (website, `rel="noopener noreferrer nofollow"`) or the phone's browser / WhatsApp (app). Under it: "Booked directly with the organizer. Abonten doesn't sell tickets, take payment or give refunds for this event."
3. Every list, card, search result and weekly edition shows the "from" price, and the price filters answer by it: "Free" finds only those at 0, "Under 50" those from 50 or less.
4. Share images say "Tickets from {price}" (or "Free entry") with the button "See it on Abonten"; structured data offers the price at the organizer's link.

Abonten takes no money for these listings and handles no refunds, check-in, transfers or reminders about tickets: there are no tickets. The organizer's Manage page (website) and event screen (app) leave out what only applies to tickets sold here: promo codes, free tickets, seating, passes, promoter commission, Pay small small and ticket transfers. People can still save, share, follow, review and message the organizer, and the organizer can still pay to feature the listing.

## 2. How it is stored

| Piece | What |
|---|---|
| `event.booking_url` | The link, https only (`event_booking_url_format`: `^https://host.tld(/…)?$`, at most 500 characters). Set = the listing is booked with the organizer. |
| `event.booking_price_from` | The lowest price in the event's currency, major units, 0 to 1e9 (`event_booking_price_from_check`). |
| `event_booking_pair` | The two are set together or not at all. |
| `trg_event_booking_mode` | When the link is set, `require_registration` is forced false (nobody registers on Abonten). Switching an existing event to it while it still has ticket types is refused. |
| `trg_ticket_type_booking_mode` | No ticket type may be added to an event with a link. |
| `trg_promo_code_booking_mode` | No active promo code on an event with a link (switching to it retires the codes first). |

The guards are `SECURITY DEFINER` (they must see the event whoever writes) and raise `check_violation` with a message the services pass on through `userFacingError` (translated in `server.json` `db`). `capacity` is written null for these listings: nobody is counted on Abonten.

## 3. The price everywhere

The "from" price is the listing's price wherever a lowest ticket price was read before:

- `_event_cards` — `min_price = coalesce(lowest tier, booking_price_from)`, so every event list (Explore rows, "See all", nearby, similar, a place's events, profiles) carries it.
- `_explore_event_candidates` — the price filter: a booking listing is inside the bounds when its "from" price is; "an event with no tier is free" now holds only for an event without a link ([explore-lists.md](explore-lists.md)).
- `search_events` — the same price and the same filter.
- `weekly_edition_document` — the item's price and currency, plus `booking_url`.
- The website's profile and favourites lists (`getUserPosts`, `getUserFavoritePosts`) and the app's profile tabs fall back to it the same way.

`create_event` takes `p_booking_url` / `p_booking_price_from` (service role only, like before); `event_add_show` copies both to a new show of a run ([show-runs.md](show-runs.md)).

## 4. The one rule in code

`@abonten/core/bookDirectly` answers every question the same way on every platform:

- `readBookDirectly({ url, priceFrom })` → the stored link and price, or a problem (`link_missing`, `link_invalid`, `link_too_long`, `price_missing`, `price_invalid`; `with_tickets` is the services' own); `bookDirectlyProblemMessage` words it.
- `normaliseBookingUrl`, `bookingUrlProblem` (the database's own pattern), `bookingPriceProblem`, `isBookDirectly`.
- `bookingDestination(url)` → `whatsapp` or `site` with the host, for the button's words.
- `resolveEventCtaKind` (`@abonten/core/eventCta`) returns `book_direct` ahead of "sold out" / "no tickets", after "canceled", "ended" and "under way".
- `eventShareOffer(tiers, booking)` and `eventShareAction(offer, requireRegistration, bookDirectly)` (`@abonten/core/shareKit/shareKit`) and `eventJsonLd` (`@abonten/core/seo`) read the booking fields.

The services:

- `postEventCore` takes `bookDirectly: { url, priceFrom }`. It is refused together with free, single or multiple tickets, promo codes or group prices (`with_tickets`); the price is rounded with the currency's precision; capacity and registration are not written.
- `updateEventTicketTypesCore` switches an event to it (deletes the tiers, retires promo codes, removes group prices, writes the link and price, clears capacity) or back (clears the link and price before writing the tiers). Like any ticket change it is refused once people hold tickets.
- `updateEventCore` keeps `capacity` null for these listings.
- Field Ops (`eventOnboardingCore`, the website's event wizard) offers it as a checkbox, "People book directly with the organiser".

Transports: the website's create form, Manage › Details ticket editor and Field Ops wizard; the app's event wizard and edit screen; `POST /api/mobile/events` and `PUT /api/mobile/organizer/events/:id/ticket-types` (`bookDirectly` in the body, typed in `@abonten/api-client`).

## 5. What it is not

- Not a resale or affiliate link: Abonten earns nothing on these bookings and records nothing about them.
- Not a way to sell some tickets here and some elsewhere: one or the other, enforced by the database.
- Not a gate connector: an organizer whose door runs on another system and who wants Abonten sales too needs the partner/gate connector work (not built).

## 6. Tests

- `packages/core/src/bookDirectly.test.ts` — links, prices, destination, the button, share offer and action, structured data.
- `packages/services/src/__integration__/book-directly.integration.test.ts` — storage (no registration, no capacity), list and search prices and price filters, the guards, the https and pair constraints, switching an event to it and back with `updateEventTicketTypesCore`.
