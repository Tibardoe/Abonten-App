"use server";

import { createClient } from "@/config/supabase/server";
import { withActionLocale } from "@/i18n/withActionLocale";
import { revalidateAppPath } from "@/lib/revalidateAppPath";
import { actingFor } from "@/utils/teamActor";
import type { EventPhoto } from "@abonten/core/eventPhotos";
import { saveEventPhotosCore } from "@abonten/services/events/eventPhotosCore";
import { tr } from "@abonten/services/i18n/requestLocale";
import { saveEventPhotosSchema } from "@abonten/validation/eventPhotoSchemas";

/**
 * Saves the event's photos in the order given (docs/architecture/
 * event-photos.md). Thin wrapper over saveEventPhotosCore, shared with
 * PUT /api/mobile/organizer/events/:id/photos.
 */
export default withActionLocale(async function saveEventPhotos(
  input: unknown,
): Promise<{ status: number; message?: string; data?: EventPhoto[] }> {
  const parsed = saveEventPhotosSchema.safeParse(input);
  if (!parsed.success)
    return { status: 400, message: tr("invalidRequestBody") };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: 401, message: tr("userNotAuthenticated") };
  // Managing as a team: the chosen team, if the person's role covers this.
  const actor = await actingFor(user.id, "events.manage");
  if (actor.error) return actor.error;
  const result = await saveEventPhotosCore(
    supabase,
    actor.accountId,
    user.id,
    parsed.data,
  );
  if (result.status === 200) revalidateAppPath("/manage/events");
  return result;
});
