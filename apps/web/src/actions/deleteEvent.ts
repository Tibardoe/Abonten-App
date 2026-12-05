"use server";

import { createClient } from "@/config/supabase/server";
import { getSupabaseServiceClient } from "@/config/supabase/serviceClient";
import { withActionLocale } from "@/i18n/withActionLocale";
import { actingFor } from "@/utils/teamActor";
import { logger } from "@abonten/core/logger";
import { userFacingError } from "@abonten/core/userFacingError";
import { eventPhotoAssetIds } from "@abonten/services/events/eventPhotosCore";
import { tr } from "@abonten/services/i18n/requestLocale";
import { destroyAssetIfUnused } from "@abonten/services/media/assetReferences";

export const deleteEvent = withActionLocale(async function deleteEvent(
  eventId: string,
) {
  const supabase = await createClient();

  const { data: user, error: userError } = await supabase.auth.getUser();

  if (!user || userError) {
    return { status: 401, message: tr("userNotLoggedIn2") };
  }

  // Managing as a team: the chosen team, if the person's role covers this.

  const actor = await actingFor(user.user.id, "events.manage");

  if (actor.error) return actor.error;

  const { data: event, error: fetchError } = await supabase
    .from("event")
    .select("flyer_public_id")
    .eq("id", eventId)
    .eq("organizer_id", actor.accountId)
    .single();

  if (fetchError || !event) {
    return {
      status: 404,
      message: tr("eventNotFoundOrUnauthorized"),
    };
  }

  const flyerPublicId = event.flyer_public_id;

  const hasHistory = await eventHasRealHistory(supabase, eventId);

  if (hasHistory) {
    return {
      status: 409,
      message: tr("thisEventHasTicketSalesAttendance"),
    };
  }

  // The photos go with the event (the rows cascade); their files are
  // deleted below, like the flyer.
  const photoPublicIds = await eventPhotoAssetIds(eventId);

  const { error: deleteError } = await supabase
    .from("event")
    .delete()
    .eq("id", eventId)
    .eq("organizer_id", actor.accountId); // make sure you delete the correct favorite

  if (deleteError) {
    return {
      status: 500,
      message: userFacingError("Failed to delete event", deleteError),
    };
  }

  try {
    if (flyerPublicId) {
      // Kept when another listing or draft still uses it.
      await destroyAssetIfUnused(flyerPublicId, {});
    }
    for (const publicId of photoPublicIds) {
      await destroyAssetIfUnused(publicId, {});
    }
  } catch (cloudError) {
    logger.error("Cloudinary deletion failed:", cloudError);
    // Not failing the whole function if cloudinary deletion fails
  }

  return { status: 200, message: tr("eventDeletedSuccessfully") };
});

// Hard delete cascades to ticket_checkout/attendance/event_review (and,
// transitively, ticket) via their existing FKs -- fine for an event nobody
// has interacted with yet, destructive for one that has. Cancel (status ->
// 'canceled', see cancelEvent.ts) is the non-destructive alternative for
// removing an event with real history from discovery, and is already
// exposed in the same menu as Delete (EventCardMenuModal.tsx). A Pay small
// small plan, open or ended, is money history too (and its row keeps the
// event); plans are service-only, read after the ownership check above.
async function eventHasRealHistory(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
) {
  const [
    { count: attendanceCount },
    { count: paidCheckoutCount },
    { count: reviewCount },
    { count: planCount },
  ] = await Promise.all([
    supabase
      .from("attendance")
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId),
    supabase
      .from("ticket_checkout")
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId)
      .eq("status", "paid"),
    supabase
      .from("event_review")
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId),
    getSupabaseServiceClient()
      .from("ticket_plan")
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId),
  ]);

  return (
    (attendanceCount ?? 0) > 0 ||
    (paidCheckoutCount ?? 0) > 0 ||
    (reviewCount ?? 0) > 0 ||
    (planCount ?? 0) > 0
  );
}
