// Event photos (docs/architecture/event-photos.md): up to MAX_EVENT_PHOTOS
// pictures besides the flyer, each about this event or from a past
// edition. The flyer stays the event's one picture everywhere else (lists,
// cards, share images, Weekly); the photos show only on the event page.
// One rule for the website, the app and the services.

/** Photos an event may carry besides its flyer (event_photos_set agrees). */
export const MAX_EVENT_PHOTOS = 8;

/** A code, never shown: the screens word it. */
export const EVENT_PHOTO_KINDS = ["event", "past_edition"] as const;
export type EventPhotoKind = (typeof EVENT_PHOTO_KINDS)[number];

/** Cloudinary folder root of event photo uploads (+ "/<uploader id>"). */
export const EVENT_PHOTO_FOLDER = "event_photos";

export type EventPhoto = {
  publicId: string;
  version: string;
  kind: EventPhotoKind;
  width: number | null;
  height: number | null;
};

export function isEventPhotoKind(value: unknown): value is EventPhotoKind {
  return (
    typeof value === "string" &&
    (EVENT_PHOTO_KINDS as readonly string[]).includes(value)
  );
}

/**
 * Whether an upload sits in the folder its uploader was allowed to fill
 * (the signature binds the folder to them): event_photos/<uploader id>/…
 */
export function isUploadedBy(publicId: string, uploaderId: string): boolean {
  return publicId.startsWith(`${EVENT_PHOTO_FOLDER}/${uploaderId}/`);
}

type PhotoRow = {
  public_id: string;
  version: string;
  kind: string;
  position: number | null;
  width?: number | null;
  height?: number | null;
};

/** An event's photo rows as the screens show them: in order, known kinds. */
export function readEventPhotos(
  rows: readonly PhotoRow[] | null | undefined,
): EventPhoto[] {
  return [...(rows ?? [])]
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map((r) => ({
      publicId: r.public_id,
      version: r.version,
      kind: isEventPhotoKind(r.kind) ? r.kind : "event",
      width: r.width ?? null,
      height: r.height ?? null,
    }))
    .slice(0, MAX_EVENT_PHOTOS);
}
