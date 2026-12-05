---
title: Event videos and "Last time"
purpose: How an event page shows the Spotlights linked to the event, and how an organizer links an event to its previous edition so the new page shows how the last one went and the old page points to the new one.
audience: Engineering, operations and support
scope: listEventPostsCore and the event page Videos row; the composer's preselected event; event.previous_edition_id, guard_event_previous_edition, _event_first_start and event_edition_links (migration 20261205190000); @abonten/core/eventEditions; eventEditionsCore; the website's and the app's event page, Manage page and organizer screens.
status: Review required
version: 1.0
lastReviewed: 2026-12-05
technicalOwner: Engineering (repository owner)
businessOwner: Abonten Hub founder
legalReviewRequired: no
complianceReviewRequired: no
---

# Event videos and "Last time"

**State (2026-12-05): built, open to every organizer.** Parts 2 and 3 of the founder's "more than one flyer" idea; part 1 is [event-photos.md](event-photos.md). Videos reuse Spotlight (no second video uploader); "Last time" turns an earlier edition's reviews, photos and videos into proof for the next one.

## 1. Videos on the event page

- The event page (website and app) shows a **Videos** row: the public Spotlights linked to the event (`content_post.event_id`), newest first, at most 12 (`listEventPostsCore`). Only the organizer, the venue posting as the place, or Abonten can link one (`content_post_publish`), and only while the event is live, so these are the event's own videos. The row is hidden while Spotlight is off for the visitor (`resolveContentAccess`), while it loads and when there are none.
- Same visibility as a profile's Spotlight tab: published, `visible` or `restricted`, and `loadPostDocuments` drops posts by closed accounts and by people the viewer blocked.
- **Post a video for this event**: website Manage › Promotion card opens `/manage/spotlight?new=spotlight&event=<id>`; app Organizer › the event row opens `spotlight/new?kind=spotlight&eventId=<id>`. The composer starts with that event linked and drops it if the event can't be linked (ended, not this account's). Shown only while posting is open to the person.
- Transports: web action `listEventContent`, `GET /api/mobile/content/event?eventId=` (`api.content.eventPosts`).

## 2. "Last time"

| Piece | What |
|---|---|
| `event.previous_edition_id` | The previous edition, one of the same organizer's earlier events (`on delete set null`, never itself). |
| `guard_event_previous_edition` | On every insert or change of the column, for every writer: the previous event must have the same `organizer_id` and its first start (`_event_first_start`: `starts_at`, or the first date of an event with several) must be before this event's. |
| `event_edition_links(event_id)` | Security invoker (every row through its own read rules), executable by anyone. `previous`: the edition with its first start, zone, `review_summary` rating and count, its visible photos and up to 8 photos from its approved, visible reviews. `next`: the newest published, unarchived, **not postponed** event that names this one as its previous edition. |

- **Organizer**: website Manage › Details › **Last edition** card; app Organizer › the event › **Last edition** screen. The earlier events come likeliest first (`rankPreviousEditions` in `@abonten/core/eventEditions`: shared title words, years, numbers and "edition"-like words left out, then the most recent). `eventEditionsCore` reads both events with the caller's own client (`organizer_id` = acting account) and writes with the service role; the database checks again. Transports: web actions `getPreviousEditionOptions` / `setPreviousEdition`; `GET`/`PUT /api/mobile/organizer/events/:id/last-time`.
- **Visitors**: the new event's page shows **Last time** (the old title linked, its date in its zone, "4.5 from 12 reviews", its photos then its reviews' photos, its videos); the old event's page shows **This event is back!** linking to the new one. `readEditionLinks` turns the answer into the screens' shape; a failed read hides both.

## 3. Tests

- `packages/core/src/eventEditions.test.ts` — title matching, ranking, reading the links.
- `packages/services/src/__integration__/event-editions.integration.test.ts` — options, only the organizer's own earlier event (service and direct writes), the links as anyone, a postponed new edition not pointed at, clearing.
- `content-platform.integration.test.ts` — an event's Spotlights listed only while Spotlight is open to the viewer.
