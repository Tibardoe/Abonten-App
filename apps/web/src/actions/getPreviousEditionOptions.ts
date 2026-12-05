"use server";

import { createClient } from "@/config/supabase/server";
import { withActionLocale } from "@/i18n/withActionLocale";
import { actingFor } from "@/utils/teamActor";
import {
  type PreviousEditionChoice,
  previousEditionOptionsCore,
} from "@abonten/services/events/eventEditionsCore";
import { tr } from "@abonten/services/i18n/requestLocale";
import { eventEditionRefSchema } from "@abonten/validation/eventEditionSchemas";

/**
 * The organizer's earlier events this one may follow ("Last time"), the
 * likeliest first. Same service as GET /api/mobile/organizer/events/:id/last-time.
 */
export default withActionLocale(async function getPreviousEditionOptions(
  input: unknown,
): Promise<{ status: number; message?: string; data?: PreviousEditionChoice }> {
  const parsed = eventEditionRefSchema.safeParse(input);
  if (!parsed.success)
    return { status: 400, message: tr("invalidRequestBody") };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: 401, message: tr("userNotAuthenticated") };
  const actor = await actingFor(user.id, "events.manage");
  if (actor.error) return actor.error;
  return previousEditionOptionsCore(
    supabase,
    actor.accountId,
    parsed.data.eventId,
  );
});
