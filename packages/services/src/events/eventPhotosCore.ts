import {
  type EventPhoto,
  type EventPhotoKind,
  MAX_EVENT_PHOTOS,
  isUploadedBy,
  readEventPhotos,
} from "@abonten/core/eventPhotos";
import { logger } from "@abonten/core/logger";
import type { Database } from "@abonten/types/database.types";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import type { SupabaseClient } from "@supabase/supabase-js";
import { tr } from "../i18n/requestLocale";
import { destroyAssetIfUnused } from "../media/assetReferences";
import {
  isAccountRestricted,
  restrictedAccountMessage,
} from "../security/accountStatus";
import { getSupabaseServiceClient } from "../supabase/serviceClient";

// Event photos (docs/architecture/event-photos.md): up to 8 pictures
// besides the flyer, each about this event or from a past edition, shown
// only on the event page. The organizer (or a team member with
// events.manage) edits them; Field Ops adds them when listing an event.
// The list is written whole by event_photos_set (service role) after this
// module has checked who is asking; a photo taken off is deleted from
// Cloudinary once nothing else uses it.

export type EventPhotoInput = {
  publicId: string;
  version: string;
  kind: EventPhotoKind;
  width?: number | null;
  height?: number | null;
};

type Envelope<T> = { status: number; message?: string; data?: T };

const PHOTO_COLUMNS = "public_id, version, kind, position, width, height";

async function visiblePhotos(
  client: SupabaseClient<Database> | ServiceRoleClient,
  eventId: string,
): Promise<EventPhoto[] | null> {
  const { data, error } = await client
    .from("event_photo")
    .select(PHOTO_COLUMNS)
    .eq("event_id", eventId)
    .eq("moderation_state", "visible")
    .order("position", { ascending: true });
  if (error) {
    logger.error(`eventPhotos: read failed (${error.message})`);
    return null;
  }
  return readEventPhotos(data);
}

/** Whether the acting account runs this event (read with the caller's own client). */
async function managesEvent(
  supabase: SupabaseClient<Database>,
  accountId: string,
  eventId: string,
): Promise<boolean | null> {
  const { data, error } = await supabase
    .from("event")
    .select("id")
    .eq("id", eventId)
    .eq("organizer_id", accountId)
    .maybeSingle();
  if (error) {
    logger.error(`eventPhotos: event read failed (${error.message})`);
    return null;
  }
  return !!data;
}

/** The event's photos, for the organizer's editor. */
export async function listEventPhotosForManageCore(
  supabase: SupabaseClient<Database>,
  accountId: string,
  eventId: string,
): Promise<Envelope<EventPhoto[]>> {
  const manages = await managesEvent(supabase, accountId, eventId);
  if (manages === null)
    return { status: 500, message: tr("somethingWentWrong") };
  if (!manages)
    return { status: 404, message: tr("eventNotFoundOrUnauthorized") };
  const photos = await visiblePhotos(getSupabaseServiceClient(), eventId);
  if (!photos) return { status: 500, message: tr("somethingWentWrong") };
  return { status: 200, data: photos };
}

/**
 * Writes the photo list (order = the order given) and deletes the files of
 * photos taken off. A photo not on the event yet must come from the
 * uploader's own folder, and the person must confirm they may use it.
 */
export async function writeEventPhotos(
  svc: ServiceRoleClient,
  input: {
    eventId: string;
    personId: string;
    uploaderFolderId: string;
    photos: EventPhotoInput[];
    rightsConfirmed: boolean;
  },
): Promise<Envelope<EventPhoto[]>> {
  if (input.photos.length > MAX_EVENT_PHOTOS) {
    return {
      status: 400,
      message: tr("anEventCanHaveAtMostPhotos", { max: MAX_EVENT_PHOTOS }),
    };
  }
  const current = await visiblePhotos(svc, input.eventId);
  if (!current) return { status: 500, message: tr("somethingWentWrong") };
  const known = new Set(current.map((p) => p.publicId));
  const added = input.photos.filter((p) => !known.has(p.publicId));
  if (added.some((p) => !isUploadedBy(p.publicId, input.uploaderFolderId))) {
    return { status: 403, message: tr("thatPhotoWasnTUploadedHere") };
  }
  if (added.length > 0 && !input.rightsConfirmed) {
    return { status: 400, message: tr("confirmYouMayUseThesePhotos") };
  }

  const { data, error } = await svc.rpc("event_photos_set", {
    p_event_id: input.eventId,
    p_photos: input.photos.map((p) => ({
      public_id: p.publicId,
      version: p.version,
      kind: p.kind,
      width: p.width ?? null,
      height: p.height ?? null,
    })),
    p_actor: input.personId,
  });
  if (error) {
    logger.error(`eventPhotos: save failed (${error.message})`);
    return {
      status:
        error.code === "check_violation" || error.code === "23514" ? 400 : 500,
      message:
        error.code === "check_violation" || error.code === "23514"
          ? tr("anEventCanHaveAtMostPhotos", { max: MAX_EVENT_PHOTOS })
          : tr("couldNotSaveThePhotos"),
    };
  }
  const removed =
    (data as { removed?: { public_id: string }[] } | null)?.removed ?? [];
  for (const photo of removed) {
    // Kept when another listing still uses the same file.
    await destroyAssetIfUnused(photo.public_id).catch((e) =>
      logger.error(
        `eventPhotos: destroy failed (${e instanceof Error ? e.message : JSON.stringify(e)})`,
      ),
    );
  }
  const saved = await visiblePhotos(svc, input.eventId);
  return { status: 200, data: saved ?? [] };
}

/** The organizer (or a team member with events.manage) saves the list. */
export async function saveEventPhotosCore(
  supabase: SupabaseClient<Database>,
  accountId: string,
  personId: string,
  input: {
    eventId: string;
    photos: EventPhotoInput[];
    rightsConfirmed?: boolean;
  },
): Promise<Envelope<EventPhoto[]>> {
  if (await isAccountRestricted(accountId)) {
    return { status: 403, message: restrictedAccountMessage() };
  }
  const manages = await managesEvent(supabase, accountId, input.eventId);
  if (manages === null)
    return { status: 500, message: tr("somethingWentWrong") };
  if (!manages)
    return { status: 404, message: tr("eventNotFoundOrUnauthorized") };
  return writeEventPhotos(getSupabaseServiceClient(), {
    eventId: input.eventId,
    personId,
    // Uploads are signed into the acting account's folder.
    uploaderFolderId: accountId,
    photos: input.photos,
    rightsConfirmed: input.rightsConfirmed === true,
  });
}

/**
 * Field Ops: the member adds the photos the organizer gave them, right
 * after the event was created under the organizer (eventOnboardingCore).
 * The member's own upload folder; the member confirmed the organizer may
 * share them.
 */
export async function addFieldOpsEventPhotosCore(
  svc: ServiceRoleClient,
  input: {
    eventId: string;
    memberId: string;
    photos: EventPhotoInput[];
    rightsConfirmed: boolean;
  },
): Promise<Envelope<EventPhoto[]>> {
  if (input.photos.length === 0) return { status: 200, data: [] };
  return writeEventPhotos(svc, {
    eventId: input.eventId,
    personId: input.memberId,
    uploaderFolderId: input.memberId,
    photos: input.photos,
    rightsConfirmed: input.rightsConfirmed,
  });
}

/** The event's visible photos with who added each (Field Ops edits). */
export async function visiblePhotosWithAuthors(
  svc: ServiceRoleClient,
  eventId: string,
): Promise<{ photo: EventPhoto; addedBy: string | null }[] | null> {
  const { data, error } = await svc
    .from("event_photo")
    .select(`${PHOTO_COLUMNS}, added_by`)
    .eq("event_id", eventId)
    .eq("moderation_state", "visible")
    .order("position", { ascending: true });
  if (error) {
    logger.error(`eventPhotos: read failed (${error.message})`);
    return null;
  }
  const rows = data ?? [];
  const photos = readEventPhotos(rows);
  return photos.map((photo) => ({
    photo,
    addedBy: rows.find((r) => r.public_id === photo.publicId)?.added_by ?? null,
  }));
}

/** Every photo file of an event, whatever its state (event deletion). */
export async function eventPhotoAssetIds(eventId: string): Promise<string[]> {
  const { data, error } = await getSupabaseServiceClient()
    .from("event_photo")
    .select("public_id")
    .eq("event_id", eventId);
  if (error) {
    logger.error(`eventPhotos: asset read failed (${error.message})`);
    return [];
  }
  return (data ?? []).map((r) => r.public_id);
}
