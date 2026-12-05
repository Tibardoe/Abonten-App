import { logger } from "@abonten/core/logger";
import type { AdminContext } from "@abonten/types/adminTypes";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import {
  type AdminEnvelope,
  assertPermission,
  recordAdminAudit,
} from "../adminContext";

// Staff take one photo off an event without touching the rest of the
// listing (docs/architecture/event-photos.md): hide it (it can come back),
// remove it (the organizer cannot put it back by saving it again), or
// restore it. The file stays in Cloudinary as the record; the organizer
// deleting the event deletes it. Audited like every moderation action.

export type EventPhotoModerationAction = "hide" | "remove" | "restore";

const PERMISSION_FOR: Record<
  EventPhotoModerationAction,
  AdminContext["permissions"][number]
> = {
  hide: "moderation.hide",
  remove: "moderation.remove",
  restore: "moderation.restore",
};

const STATE_FOR: Record<EventPhotoModerationAction, string> = {
  hide: "hidden",
  remove: "removed",
  restore: "visible",
};

export async function moderateEventPhotoCore(
  supabase: ServiceRoleClient,
  ctx: AdminContext,
  input: {
    photoId: string;
    action: EventPhotoModerationAction;
    reason: string;
  },
  requestMeta?: Record<string, unknown>,
): Promise<AdminEnvelope<{ moderationState: string }>> {
  try {
    assertPermission(ctx, PERMISSION_FOR[input.action]);
  } catch (e) {
    return { status: 403, message: (e as Error).message };
  }
  const reason = input.reason.trim();
  if (reason.length < 3) {
    return { status: 400, message: "Give a reason (at least 3 characters)." };
  }

  const { data: before, error: readError } = await supabase
    .from("event_photo")
    .select("id, event_id, moderation_state")
    .eq("id", input.photoId)
    .maybeSingle();
  if (readError) {
    logger.error(`moderateEventPhotoCore read failed: ${readError.message}`);
    return { status: 500, message: "Something went wrong" };
  }
  if (!before) return { status: 404, message: "Photo not found" };

  const next = STATE_FOR[input.action];
  const { error } = await supabase
    .from("event_photo")
    .update({
      moderation_state: next,
      moderated_by: ctx.userId,
      moderated_at: new Date().toISOString(),
      moderation_reason: input.action === "restore" ? null : reason,
    } as never)
    .eq("id", input.photoId);
  if (error) {
    logger.error(`moderateEventPhotoCore update failed: ${error.message}`);
    return { status: 500, message: "Something went wrong" };
  }

  await recordAdminAudit(supabase, {
    actorId: ctx.userId,
    actorRoles: ctx.roles,
    action: `moderation.${input.action}`,
    targetType: "event_photo",
    targetId: input.photoId,
    summary: `${input.action} event photo of event ${before.event_id}`,
    reason,
    before: { moderation_state: before.moderation_state },
    after: { moderation_state: next, event_id: before.event_id },
    requestMeta: { ...(requestMeta ?? {}), roles: ctx.roles },
  });

  return {
    status: 200,
    message:
      input.action === "restore"
        ? "Photo restored."
        : input.action === "hide"
          ? "Photo hidden."
          : "Photo removed.",
    data: { moderationState: next },
  };
}
