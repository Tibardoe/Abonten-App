import { EVENT_PHOTO_KINDS, MAX_EVENT_PHOTOS } from "@abonten/core/eventPhotos";
import { z } from "zod";

// Event photos (docs/architecture/event-photos.md): the shape the website,
// the app's API and Field Ops accept. Who may save them is proved by the
// transport (events.manage) and re-checked by the service.

export const eventPhotoInputSchema = z.object({
  // A Cloudinary public id: the folder and the file, nothing else.
  publicId: z
    .string()
    .min(1)
    .max(300)
    .regex(/^[A-Za-z0-9_/-]+$/),
  version: z.string().min(1).max(40),
  kind: z.enum(EVENT_PHOTO_KINDS),
  width: z.number().int().positive().max(20000).nullish(),
  height: z.number().int().positive().max(20000).nullish(),
});

export const saveEventPhotosSchema = z.object({
  eventId: z.string().uuid(),
  photos: z.array(eventPhotoInputSchema).max(MAX_EVENT_PHOTOS),
  /** The person confirms they may use any photo they are adding. */
  rightsConfirmed: z.boolean().optional(),
});
export type SaveEventPhotosInput = z.infer<typeof saveEventPhotosSchema>;

export const eventPhotosRefSchema = z.object({
  eventId: z.string().uuid(),
});
