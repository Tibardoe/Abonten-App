import { MAX_EVENT_PHOTOS, isUploadedBy } from "@abonten/core/eventPhotos";
import { distanceMetres } from "@abonten/core/fieldOps/territory";
import { logger } from "@abonten/core/logger";
import type { FieldOpsOnboarding } from "@abonten/types/fieldOps";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import {
  type EventPhotoInput,
  addFieldOpsEventPhotosCore,
} from "../../events/eventPhotosCore";
import { postEventCore } from "../../events/postEventCore";
import { tr } from "../../i18n/requestLocale";
import {
  fieldOpsError,
  requireMembership,
  resolveFieldOpsContext,
} from "../shared/fieldOpsContext";
import {
  type FieldOpsEnvelope,
  dbErr,
  notifyFieldOps,
  pointWkt,
  todayIso,
} from "../shared/fieldOpsRows";
import {
  ONBOARDING_COLUMNS,
  type OnboardingRow,
  appendTimeline,
  confirmEvidenceUploads,
  mapOnboarding,
  readProgramSettings,
} from "../shared/onboardingRows";
import { textOwnerAboutAddedEvent } from "../shared/ownerListingText";
import { TIMELINE_NOTE } from "../shared/timelineNotes";

// Onboarding an event works exactly like a place: the organiser proves the
// number is theirs with an OTP, and the event is created through the same
// create_event path everyone else uses, owned by the organiser from the
// first second. The one real difference is when the money is earned -- an
// event that never happens pays nothing, so the commission waits until
// `starts_at` has passed and the event was neither cancelled nor moderated
// away (release_policy `event_started`, checked by the sweep).

const SUBMITTING = new Set(["active", "winding_down"]);

export type SubmitEventOnboardingInput = {
  campaignId: string;
  onboardingId: string;
  event: {
    title: string;
    description: string;
    category: string;
    types: string[];
    address: string;
    location: { lat: number; lng: number };
    startsAt: string;
    endsAt: string;
    capacity?: number | null;
    websiteUrl?: string | null;
    requireRegistration: boolean;
    /** Every date of an event on several days, the first included. */
    specificDates?: { startsAt: string; endsAt: string }[] | null;
    freeEvent: boolean;
    /** Booked directly with the organiser (docs/architecture/book-directly.md). */
    bookDirectly?: { url: string; priceFrom: number } | null;
    singleTicket?: { price: number; quantity: number | null } | null;
    multipleTickets?:
      | { type: string; price: number; quantity: number | null }[]
      | null;
    flyer: { publicId: string; version: string };
    /** Photos besides the flyer the organiser gave (docs/architecture/event-photos.md). */
    photos?: EventPhotoInput[] | null;
    /** The member confirms the organiser may share those photos. */
    photosRightsConfirmed?: boolean;
  };
  submissionLocation?: { lat: number; lng: number } | null;
  submissionAccuracyM?: number | null;
};

export async function submitEventOnboardingCore(
  supabase: ServiceRoleClient,
  userId: string,
  input: SubmitEventOnboardingInput,
): Promise<FieldOpsEnvelope<FieldOpsOnboarding>> {
  let teamId: string;
  let campaignStatus: string;
  let mode: string;
  try {
    const ctx = await resolveFieldOpsContext(supabase, userId);
    const m = requireMembership(ctx, input.campaignId, [
      "offline_member",
      "online_member",
    ]);
    teamId = m.teamId;
    campaignStatus = m.campaignStatus;
    mode = m.role === "offline_member" ? "offline" : "online";
  } catch (e) {
    return fieldOpsError(e);
  }
  if (!SUBMITTING.has(campaignStatus)) {
    return {
      status: 409,
      message: tr("theCampaignIsnTTakingSubmissions"),
    };
  }

  const { data } = await supabase
    .from("fieldops_onboarding")
    .select(ONBOARDING_COLUMNS)
    .eq("id", input.onboardingId)
    .eq("campaign_id", input.campaignId)
    .eq("member_user_id", userId)
    .maybeSingle();
  const row = data as unknown as OnboardingRow | null;
  if (!row) return { status: 404, message: tr("onboardingNotFound") };
  if (row.kind !== "event") {
    return {
      status: 409,
      message: tr("thisOnboardingIsForABusiness"),
    };
  }
  if (row.status !== "draft" && row.status !== "needs_changes") {
    return {
      status: 409,
      message: tr("thisOnboardingHasAlreadyBeenSent"),
    };
  }
  if (!row.owner_user_id) {
    return {
      status: 409,
      message: tr("theOrganiserHasToVerifyTheir"),
    };
  }

  const settings = await readProgramSettings(supabase);
  const today = todayIso();
  const { count: submittedToday } = await supabase
    .from("fieldops_onboarding")
    .select("id", { count: "exact", head: true })
    .eq("member_user_id", userId)
    .gte("submitted_at", `${today}T00:00:00Z`)
    .neq("id", row.id);
  if ((submittedToday ?? 0) >= Number(settings.daily_submission_cap)) {
    return {
      status: 429,
      message: tr("youVeReachedTodaySSubmission"),
    };
  }

  // The flyer must have come from this member's own signed upload folder.
  if (!input.event.flyer.publicId.startsWith(`event_flyers/${userId}/`)) {
    return {
      status: 403,
      message: tr("theFlyerWasnTUploadedFrom"),
    };
  }

  // Photos besides the flyer: from the member's own upload folder, with
  // the organiser's permission, checked before anything is created.
  const photos = input.event.photos ?? [];
  if (photos.length > MAX_EVENT_PHOTOS) {
    return {
      status: 400,
      message: tr("anEventCanHaveAtMostPhotos", { max: MAX_EVENT_PHOTOS }),
    };
  }
  if (photos.some((p) => !isUploadedBy(p.publicId, userId))) {
    return { status: 403, message: tr("thatPhotoWasnTUploadedHere") };
  }
  if (photos.length > 0 && input.event.photosRightsConfirmed !== true) {
    return { status: 400, message: tr("confirmYouMayUseThesePhotos") };
  }

  // Several dates: every one of them has to be ahead, not just the first.
  const dates =
    input.event.specificDates && input.event.specificDates.length > 1
      ? input.event.specificDates
      : null;
  const firstStart = dates
    ? Math.min(...dates.map((d) => new Date(d.startsAt).getTime()))
    : new Date(input.event.startsAt).getTime();
  if (Number.isNaN(firstStart) || firstStart <= Date.now()) {
    return {
      status: 400,
      message: tr("anEventHasToStartIn"),
    };
  }

  if (mode === "offline" && !input.submissionLocation) {
    return {
      status: 400,
      message: tr("turnOnLocationSoWeCan2"),
    };
  }
  const evidence = await confirmEvidenceUploads(
    supabase,
    row.campaign_id,
    row.id,
  );

  // Create (or find) the event under the ORGANISER's id, through the same
  // RPC the organiser would use themselves.
  let eventId = row.event_id;
  if (!eventId) {
    const { data: existing } = await supabase
      .from("event")
      .select("id")
      .eq("client_request_id", row.client_request_id)
      .maybeSingle();
    eventId = existing?.id ?? null;
  }
  if (!eventId) {
    const created = await postEventCore(supabase, row.owner_user_id, {
      title: input.event.title,
      description: input.event.description,
      category: input.event.category,
      types: input.event.types,
      address: input.event.address,
      latitude: input.event.location.lat,
      longitude: input.event.location.lng,
      capacity: input.event.capacity ?? null,
      websiteUrl: input.event.websiteUrl ?? null,
      requireRegistration: input.event.requireRegistration,
      ...(dates
        ? {
            specificDates: dates.map((d) => ({
              start: d.startsAt,
              end: d.endsAt,
            })),
          }
        : { startsAt: input.event.startsAt, endsAt: input.event.endsAt }),
      freeEvent: input.event.bookDirectly ? false : input.event.freeEvent,
      ...(input.event.bookDirectly
        ? { bookDirectly: input.event.bookDirectly, singleTicket: null }
        : input.event.freeEvent
          ? { singleTicket: null }
          : input.event.multipleTickets &&
              input.event.multipleTickets.length > 1
            ? { multipleTickets: input.event.multipleTickets }
            : { singleTicket: input.event.singleTicket ?? null }),
      flyerPublicId: input.event.flyer.publicId,
      flyerVersion: input.event.flyer.version,
      clientRequestId: row.client_request_id,
    });
    if (created.status !== 200) {
      return { status: created.status, message: created.message };
    }
    eventId = created.eventId;
  }

  if (photos.length > 0) {
    // The event exists either way: a photo that fails to save is logged and
    // can be added again from the organiser's Manage page.
    const saved = await addFieldOpsEventPhotosCore(supabase, {
      eventId,
      memberId: userId,
      photos,
      rightsConfirmed: true,
    });
    if (saved.status !== 200) {
      logger.error(
        `fieldOps event photos not saved for ${eventId}: ${saved.message}`,
      );
    }
  }

  const distance = input.submissionLocation
    ? Math.round(distanceMetres(input.submissionLocation, input.event.location))
    : null;
  let inside: boolean | null = null;
  if (row.territory_id) {
    const { data: contains } = await supabase.rpc(
      "fieldops_territory_contains",
      {
        p_territory_id: row.territory_id,
        p_lat: input.event.location.lat,
        p_lng: input.event.location.lng,
      },
    );
    inside = contains === true;
  }

  const { error: updErr } = await supabase
    .from("fieldops_onboarding")
    .update({
      activity_key:
        mode === "offline"
          ? "event_onboarding_offline"
          : "event_onboarding_online",
      business_name: input.event.title,
      event_id: eventId,
      entity_created_at: row.entity_created_at ?? new Date().toISOString(),
      submission_location: input.submissionLocation
        ? pointWkt(input.submissionLocation)
        : null,
      submission_accuracy_m:
        input.submissionAccuracyM === null ||
        input.submissionAccuracyM === undefined
          ? null
          : Math.round(input.submissionAccuracyM),
      submission_distance_m: distance,
      inside_territory: inside,
    } as never)
    .eq("id", row.id);
  if (updErr) {
    if (updErr.code === "23505") {
      return {
        status: 409,
        message: tr("thisEventHasAlreadyBeenOnboarded"),
      };
    }
    return dbErr(updErr, tr("couldNotSaveTheSubmission"));
  }

  const { error: trErr } = await supabase.rpc(
    "fieldops_transition_onboarding",
    {
      p_onboarding_id: row.id,
      p_to: "submitted",
      p_actor: userId,
      p_actor_kind: "member",
      p_note: undefined,
      p_details: {
        distance_m: distance,
        inside_territory: inside,
        evidence: evidence.length,
        starts_at: input.event.startsAt,
      },
    },
  );
  if (trErr) return dbErr(trErr, tr("couldNotSubmit"));

  await appendTimeline(supabase, {
    onboardingId: row.id,
    status: "submitted",
    actorUserId: userId,
    actorKind: "member",
    note: TIMELINE_NOTE.eventListedFor(
      new Date(firstStart).toISOString().slice(0, 10),
    ),
    details: { eventId },
  });

  const { data: leads } = await supabase
    .from("fieldops_team_member")
    .select("user_id")
    .eq("team_id", teamId)
    .eq("role", "team_lead")
    .eq("status", "active");
  await notifyFieldOps(
    supabase,
    (leads ?? [])
      .map((l) => l.user_id)
      .filter((id): id is string => Boolean(id)),
    {
      type: "fieldops_submission_received",
      template: {
        id: "fieldops_event_received",
        params: { title: input.event.title },
      },
      route: `/field/lead/review/${row.id}`,
    },
  );
  // Added under the owner's earlier code: they get a text with the link, as
  // no code told them about this one. Only on the first submission, not on
  // a resubmission after the lead asked for changes.
  if (row.consent_from_onboarding_id && row.status === "draft") {
    await textOwnerAboutAddedEvent(supabase, {
      onboardingId: row.id,
      ownerUserId: row.owner_user_id,
      ownerPhoneE164: row.owner_phone_e164,
      eventId,
    });
  }
  logger.info(`fieldOps event onboarding submitted: ${eventId}`);

  const { data: fresh } = await supabase
    .from("fieldops_onboarding")
    .select(ONBOARDING_COLUMNS)
    .eq("id", row.id)
    .maybeSingle();
  return {
    status: 200,
    // An event added under the owner's earlier code earns nothing.
    message: row.consent_from_onboarding_id
      ? tr("submittedTheOrganiserGetsA")
      : tr("submittedYourCommissionIsConfirmedAfter"),
    data: mapOnboarding((fresh ?? row) as unknown as OnboardingRow),
  };
}
