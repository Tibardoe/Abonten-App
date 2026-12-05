"use server";

import { createClient } from "@/config/supabase/server";
import { withActionLocale } from "@/i18n/withActionLocale";
import { revalidateAppPath } from "@/lib/revalidateAppPath";
import { actingFor } from "@/utils/teamActor";
import { setPreviousEditionCore } from "@abonten/services/events/eventEditionsCore";
import { tr } from "@abonten/services/i18n/requestLocale";
import { setPreviousEditionSchema } from "@abonten/validation/eventEditionSchemas";

/**
 * Names (or clears) the event's previous edition. Same service as
 * PUT /api/mobile/organizer/events/:id/last-time.
 */
export default withActionLocale(async function setPreviousEdition(
  input: unknown,
): Promise<{
  status: number;
  message?: string;
  data?: { previousEditionId: string | null };
}> {
  const parsed = setPreviousEditionSchema.safeParse(input);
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
  const result = await setPreviousEditionCore(
    supabase,
    actor.accountId,
    parsed.data,
  );
  if (result.status === 200) revalidateAppPath("/manage/events");
  return result;
});
