"use server";

import { createClient } from "@/config/supabase/server";
import { withActionLocale } from "@/i18n/withActionLocale";
import { actingFor } from "@/utils/teamActor";
import type { EventPhoto } from "@abonten/core/eventPhotos";
import { listEventPhotosForManageCore } from "@abonten/services/events/eventPhotosCore";
import { tr } from "@abonten/services/i18n/requestLocale";
import { eventPhotosRefSchema } from "@abonten/validation/eventPhotoSchemas";

/**
 * The event's photos for the organizer's editor. Same service as
 * GET /api/mobile/organizer/events/:id/photos.
 */
export default withActionLocale(async function listEventPhotos(
  input: unknown,
): Promise<{ status: number; message?: string; data?: EventPhoto[] }> {
  const parsed = eventPhotosRefSchema.safeParse(input);
  if (!parsed.success)
    return { status: 400, message: tr("invalidRequestBody") };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: 401, message: tr("userNotAuthenticated") };
  const actor = await actingFor(user.id, "events.manage");
  if (actor.error) return actor.error;
  return listEventPhotosForManageCore(
    supabase,
    actor.accountId,
    parsed.data.eventId,
  );
});
