---
title: Event photos
purpose: How an event shows up to eight photos besides its flyer (about this event or from a past edition), who may add them, how they are stored, shown and moderated.
audience: Engineering, operations and support
scope: public.event_photo and public.event_photos_set (migration 20261205150000); @abonten/core/eventPhotos; @abonten/services/events/eventPhotosCore; the website's Manage page, event page and Field Ops event wizard; the app's event screen and organizer Photos screen; Admin › Events.
status: Review required
version: 1.2
lastReviewed: 2026-12-05
technicalOwner: Engineering (repository owner)
businessOwner: Abonten Hub founder
legalReviewRequired: yes
complianceReviewRequired: no
---

# Event photos

**State (2026-12-05): built, open to every organizer.** Asked for by the founder: an event page had one flyer, but what makes people book a night they have not been to is seeing what it looks like. Paint Boire sent two flyers and three photos of past sessions; only the flyers had anywhere to go.

## 1. What it does

- Besides its flyer, an event can carry up to **8 photos** (`MAX_EVENT_PHOTOS`), each marked **About this event** (`event`: the venue, the lineup, another flyer) or **From a past edition** (`past_edition`).
- The **event page** (website and app) opens on the **poster stage**: the flyer whole, at its own shape, on a blurred copy of itself (Cloudinary `e_blur`, `buildCloudinaryUrl({ blur: true })`), beside the title, when, where, price and who's going (website `EventPosterStage` + `EventHeroFlyer`, app `features/events/EventPosterStage`). Nearly every flyer is a tall poster (45 of 48 sampled on 2026-12-05, none wide), so the old banner crop showed about a third of it. A tap on the flyer opens it full screen followed by the photos; an "N photos" pill opens the photos.
- Below, a **Photos** section when there is at least one: a row of the photos shown whole at their own shape and one height (website `PhotoStrip`, app `PhotoGallery`), in the organizer's order, past-edition ones tagged; the flyer is not repeated there. A tap opens the full-screen viewer (website: `ReviewPhotoLightbox`, now with "3 of 6", each photo's tag and small copies to jump to, drawn on `document.body`; app: `MediaViewer`). Place pages and "Last time" use the same row.
- **Everywhere else the flyer stays the event's one picture**: lists, cards, search, share images, structured data and Abonten Weekly do not read photos. Lists stay as light as before.
- Photos never change what was sold, so they are **not locked by ticket sales**.

## 2. Who adds them

| Who | Where | Upload folder |
|---|---|---|
| The organizer, or a team member with `events.manage` | Website: Manage › the event › Details › **Photos besides the flyer**. App: Organizer › the event › **Photos besides the flyer** (`organizer/events/[eventId]/photos`). | `event_photos/<acting account>/` |
| A Field Ops member, for the organizer | Website Field Ops event wizard, Flyer step › **More photos (optional)** | `event_photos/<member>/` |
| The same member, after the event is live | Field Ops › Submissions › the event onboarding › **Photos besides the flyer** (`FieldOpsEventPhotosCard`), while the organizer's code still covers the member's work (30 days, `canAddFollowUp`), on the member's own onboarding, while the event is still the organizer's. The member may remove only the photos they added; the organizer's own stay. | `event_photos/<member>/` |

Uploads go straight from the device to Cloudinary with a signed upload (kind `event_photo`: `getEventPhotoUploadSignature`, the app's `/api/mobile/uploads/signature`, images only, 10 MB checked on the device). The person adding photos must tick that they may use them and that the people in them would be happy to see them on Abonten (Field Ops: that the organizer gave them and agreed). The event creation forms do not take photos yet: they are added once the event exists.

## 3. Storage

| Piece | What |
|---|---|
| `event_photo` | `event_id` (cascade), `public_id`, `version`, `kind`, `position`, `width`/`height`, `added_by` (the person), `rights_acknowledged_at`, `moderation_state` (`visible`/`hidden`/`removed`) with `moderated_by/at`, `moderation_reason`. Unique `(event_id, public_id)`. |
| Read rule | `event_photo_select_visible`: anyone may read a **visible** photo of an event they may see (the event's own rules decide inside the subquery). No client writes: grants are SELECT only. |
| `event_photos_set(p_event_id, p_photos, p_actor)` | Service role only. Locks the event row, refuses more than 8, replaces the **visible** photos with the list in order (insert or move; a photo staff hid or removed is left alone and cannot come back by being sent again) and returns the photos taken off. |

The legacy `event_media` table is unused and untouched.

## 4. The services

`@abonten/services/events/eventPhotosCore`:

- `listEventPhotosForManageCore(callerClient, accountId, eventId)` and `saveEventPhotosCore(callerClient, accountId, personId, { eventId, photos, rightsConfirmed })`: the event is read with the caller's own client and `organizer_id = acting account` (like complimentary tickets), the account must not be restricted, a photo not yet on the event must be in the acting account's folder (`isUploadedBy`), and adding one needs `rightsConfirmed`. The list is written by `event_photos_set`; each photo taken off is deleted from Cloudinary through `destroyAssetIfUnused` (`event_photo.public_id` is in `media/assetReferences`).
- `addFieldOpsEventPhotosCore`: `submitEventOnboardingCore` checks the photos before creating the event (folder, count, rights) and saves them right after; a failure there is logged and the organizer can add them from Manage.
- `fieldOps/member/eventPhotosMemberCore` (`listOnboardedEventPhotosCore`, `saveOnboardedEventPhotosCore`): the member adds photos after submission through the same `writeEventPhotos`; a save that drops a photo someone else added is refused. Web actions `listFieldOpsEventPhotos` / `saveFieldOpsEventPhotos`; `GET`/`PUT /api/mobile/field-ops/onboardings/:id/photos`.
- Deleting an event (`deleteEvent`) deletes its photo files with the flyer.

Transports: web actions `listEventPhotos`, `saveEventPhotos`, `getEventPhotoUploadSignature`; `GET`/`PUT /api/mobile/organizer/events/:eventId/photos` (`api.organizer.eventPhotos` / `saveEventPhotos`).

## 5. Moderation

People report the event as before (there is no per-photo report target). Staff see every photo, whatever its state, on **Admin › Events › the event** and can **hide**, **remove** or **restore** one with a reason (`moderateEventPhotoCore`, permissions `moderation.hide` / `.remove` / `.restore`, audited as `moderation.*` on `event_photo`). The file stays in Cloudinary as the record; the organizer's next save neither deletes a hidden photo nor brings back a removed one.

Videos and the previous edition's photos are in [event-videos-and-last-time.md](event-videos-and-last-time.md).

## 6. Open questions

Legal register **F7** (consent of people in crowd photos, photos of children, the rights promise wording, takedowns). The app caches the event screen offline: the cache version went to 7 when `event_photo` joined the detail query.

## 7. Tests

- `packages/core/src/eventPhotos.test.ts` — order, kinds, the limit, the uploader's folder.
- `packages/services/src/__integration__/event-photos.integration.test.ts` — saving in order and the public read, rights / folder / organizer / limit refusals, no direct writes, reorder and the file of a removed photo, staff hide / remove / restore and what the organizer's save does around them.
- `fieldops-events-claims.integration.test.ts` — Field Ops photos saved with the event, refused without the rights or from another folder; added after the event is live, never removing the organizer's, refused to another member and past the window.
