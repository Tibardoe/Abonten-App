import { z } from "zod";

// "Last time" (docs/architecture/event-videos-and-last-time.md): the shape
// the website and the app's API accept. Who may set it is proved by the
// transport (events.manage) and checked again by the service and the
// database.

export const eventEditionRefSchema = z.object({
  eventId: z.string().uuid(),
});

export const setPreviousEditionSchema = z.object({
  eventId: z.string().uuid(),
  /** Null clears it. */
  previousEventId: z.string().uuid().nullable(),
});
export type SetPreviousEditionInput = z.infer<typeof setPreviousEditionSchema>;
