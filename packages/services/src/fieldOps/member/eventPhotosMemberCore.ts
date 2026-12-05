import type { EventPhoto } from "@abonten/core/eventPhotos";
import {
  FOLLOW_UP_WINDOW_DAYS,
  canAddFollowUp,
} from "@abonten/core/fieldOps/followUp";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import {
  type EventPhotoInput,
  visiblePhotosWithAuthors,
  writeEventPhotos,
} from "../../events/eventPhotosCore";
import { tr } from "../../i18n/requestLocale";
import { isAccountRestricted } from "../../security/accountStatus";
import {
  fieldOpsError,
  requireMembership,
  resolveFieldOpsContext,
} from "../shared/fieldOpsContext";
import type { FieldOpsEnvelope } from "../shared/fieldOpsRows";

// Field Ops: the member who listed an event adds the photos the organiser
// gave them after the event was submitted (docs/architecture/
// event-photos.md, "Field Ops after submission"). Allowed while the
// organiser's code still covers the member's work for them (the same 30
// days as adding more events, @abonten/core/fieldOps/followUp), on the
// member's own onboarding, while the event is still the organiser's. The
// member may remove only the photos they added: the organiser's own stay.

const FIELD_ROLES = ["offline_member", "online_member"] as const;

export type OnboardedEventPhotos = {
  photos: EventPhoto[];
  /** Public ids of the photos this member added (the ones they may remove). */
  removable: string[];
};

type Ref = { campaignId: string; onboardingId: string };

async function eventOfOwnOnboarding(
  svc: ServiceRoleClient,
  userId: string,
  input: Ref,
): Promise<
  { ok: true; eventId: string } | { ok: false; status: number; message: string }
> {
  try {
    const ctx = await resolveFieldOpsContext(svc, userId);
    requireMembership(ctx, input.campaignId, FIELD_ROLES);
  } catch (e) {
    const env = fieldOpsError(e);
    return { ok: false, status: env.status, message: env.message ?? "" };
  }
  const { data: row } = await svc
    .from("fieldops_onboarding")
    .select(
      "id, kind, status, event_id, owner_user_id, owner_phone_verified_at",
    )
    .eq("id", input.onboardingId)
    .eq("campaign_id", input.campaignId)
    .eq("member_user_id", userId)
    .maybeSingle();
  if (!row) {
    return { ok: false, status: 404, message: tr("onboardingNotFound") };
  }
  if (row.kind !== "event" || !row.event_id || !row.owner_user_id) {
    return {
      ok: false,
      status: 409,
      message: tr("thisOnboardingHasNoListedEvent"),
    };
  }
  if (
    !canAddFollowUp({
      status: row.status,
      ownerVerified: true,
      ownerPhoneVerifiedAt: row.owner_phone_verified_at,
    })
  ) {
    return {
      ok: false,
      status: 409,
      message: tr("photosCanBeAddedOnlyWithin", {
        days: FOLLOW_UP_WINDOW_DAYS,
      }),
    };
  }
  const { data: event } = await svc
    .from("event")
    .select("organizer_id")
    .eq("id", row.event_id)
    .maybeSingle();
  if (!event || event.organizer_id !== row.owner_user_id) {
    return {
      ok: false,
      status: 409,
      message: tr("thisEventIsNowManagedBySomeone"),
    };
  }
  if (await isAccountRestricted(row.owner_user_id)) {
    return { ok: false, status: 409, message: tr("theOwnerSAccountCanTTake") };
  }
  return { ok: true, eventId: row.event_id };
}

function view(
  rows: { photo: EventPhoto; addedBy: string | null }[],
  userId: string,
): OnboardedEventPhotos {
  return {
    photos: rows.map((r) => r.photo),
    removable: rows
      .filter((r) => r.addedBy === userId)
      .map((r) => r.photo.publicId),
  };
}

export async function listOnboardedEventPhotosCore(
  svc: ServiceRoleClient,
  userId: string,
  input: Ref,
): Promise<FieldOpsEnvelope<OnboardedEventPhotos>> {
  const target = await eventOfOwnOnboarding(svc, userId, input);
  if (!target.ok) return { status: target.status, message: target.message };
  const rows = await visiblePhotosWithAuthors(svc, target.eventId);
  if (!rows) return { status: 500, message: tr("somethingWentWrong") };
  return { status: 200, data: view(rows, userId) };
}

export async function saveOnboardedEventPhotosCore(
  svc: ServiceRoleClient,
  userId: string,
  input: Ref & { photos: EventPhotoInput[]; rightsConfirmed?: boolean },
): Promise<FieldOpsEnvelope<OnboardedEventPhotos>> {
  const target = await eventOfOwnOnboarding(svc, userId, input);
  if (!target.ok) return { status: target.status, message: target.message };
  const current = await visiblePhotosWithAuthors(svc, target.eventId);
  if (!current) return { status: 500, message: tr("somethingWentWrong") };
  const kept = new Set(input.photos.map((p) => p.publicId));
  if (
    current.some((r) => r.addedBy !== userId && !kept.has(r.photo.publicId))
  ) {
    return { status: 403, message: tr("youCanOnlyRemovePhotosYouAdded") };
  }
  const saved = await writeEventPhotos(svc, {
    eventId: target.eventId,
    personId: userId,
    uploaderFolderId: userId,
    photos: input.photos,
    rightsConfirmed: input.rightsConfirmed === true,
  });
  if (saved.status !== 200) {
    return { status: saved.status, message: saved.message };
  }
  const rows = await visiblePhotosWithAuthors(svc, target.eventId);
  return { status: 200, data: view(rows ?? [], userId) };
}
