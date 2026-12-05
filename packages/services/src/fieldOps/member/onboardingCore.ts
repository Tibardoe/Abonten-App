import {
  FOLLOW_UP_WINDOW_DAYS,
  canAddFollowUp,
} from "@abonten/core/fieldOps/followUp";
import { distanceMetres } from "@abonten/core/fieldOps/territory";
import { logger } from "@abonten/core/logger";
import { dialCodeFor } from "@abonten/core/phone/phone";
import type {
  FieldOpsOnboarding,
  FieldOpsOnboardingDetail,
  FieldOpsOnboardingDraft,
  FieldOpsOnboardingStatus,
  FieldOpsSimilarPlace,
} from "@abonten/types/fieldOps";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import type { FieldOpsPlaceDetailsInput } from "@abonten/validation/fieldOpsSchemas";
import { tr } from "../../i18n/requestLocale";
import { getDefaultMarket } from "../../markets/marketConfig";
import { postPlaceCore } from "../../places/postPlaceCore";
import { getResendCooldownRemainingMs } from "../../profile/phoneOtpStore";
import { isAccountRestricted } from "../../security/accountStatus";
import {
  type FieldOpsContext,
  FieldOpsForbiddenError,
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
  buildOnboardingDetail,
  confirmEvidenceUploads,
  findSimilarPlaces,
  loadEvidence,
  mapOnboarding,
  readProgramSettings,
} from "../shared/onboardingRows";
import { TIMELINE_NOTE } from "../shared/timelineNotes";
import { consentPathFor } from "./ownerOtpCore";

// The onboarding wizard, server side: start a draft, look for duplicates,
// submit (which creates the real place, owned by the OTP-verified owner),
// withdraw, and read back. The owner OTP steps live in ownerOtpCore, the
// evidence uploads in evidenceCore, the team lead's decision in
// lead/reviewCore. Every entry point re-derives the caller's membership.

const FIELD_ROLES = ["offline_member", "online_member"] as const;
const SUBMITTING_STATUSES = new Set(["active", "winding_down"]);

async function loadOwnOnboarding(
  supabase: ServiceRoleClient,
  userId: string,
  campaignId: string,
  onboardingId: string,
): Promise<OnboardingRow | null> {
  const { data } = await supabase
    .from("fieldops_onboarding")
    .select(ONBOARDING_COLUMNS)
    .eq("id", onboardingId)
    .eq("campaign_id", campaignId)
    .eq("member_user_id", userId)
    .maybeSingle();
  return (data as unknown as OnboardingRow | null) ?? null;
}

async function memberContext(
  supabase: ServiceRoleClient,
  userId: string,
  campaignId: string,
): Promise<{
  ctx: FieldOpsContext;
  membershipId: string;
  teamId: string;
  mode: "offline" | "online";
  campaignStatus: string;
  regionId: string;
}> {
  const ctx = await resolveFieldOpsContext(supabase, userId);
  const m = requireMembership(ctx, campaignId, FIELD_ROLES);
  return {
    ctx,
    membershipId: m.membershipId,
    teamId: m.teamId,
    mode: m.role === "offline_member" ? "offline" : "online",
    campaignStatus: m.campaignStatus,
    regionId: m.regionId,
  };
}

// ── Start ───────────────────────────────────────────────────

export type StartOnboardingInput = {
  campaignId: string;
  territoryId: string;
  prospectId?: string | null;
  /** A business listing, or an event an organiser is putting on. */
  kind?: "place" | "event";
  clientRequestId?: string;
};

/**
 * Opens a draft onboarding in a territory the member holds an open
 * assignment for (idempotent on clientRequestId). The daily submission cap
 * counts submissions, not drafts, so an abandoned draft costs nothing.
 */
export async function startOnboardingCore(
  supabase: ServiceRoleClient,
  userId: string,
  input: StartOnboardingInput,
): Promise<FieldOpsEnvelope<FieldOpsOnboarding>> {
  let m: Awaited<ReturnType<typeof memberContext>>;
  try {
    m = await memberContext(supabase, userId, input.campaignId);
  } catch (e) {
    return fieldOpsError(e);
  }
  if (m.campaignStatus !== "active") {
    return {
      status: 409,
      message: tr("theCampaignIsnTTakingNew4"),
    };
  }
  if (input.clientRequestId) {
    const { data: existing } = await supabase
      .from("fieldops_onboarding")
      .select(ONBOARDING_COLUMNS)
      .eq("client_request_id", input.clientRequestId)
      .eq("member_user_id", userId)
      .maybeSingle();
    if (existing) {
      return {
        status: 200,
        data: mapOnboarding(existing as unknown as OnboardingRow),
      };
    }
  }
  const { data: assignment } = await supabase
    .from("fieldops_assignment")
    .select("id")
    .eq("campaign_id", input.campaignId)
    .eq("member_user_id", userId)
    .eq("territory_id", input.territoryId)
    .in("status", ["assigned", "started"])
    .order("starts_on", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!assignment) {
    return {
      status: 409,
      message: tr("youNeedAnOpenAssignmentIn"),
    };
  }
  let prospect: {
    id: string;
    name: string;
    contact_phone_e164: string | null;
    onboarding_id: string | null;
  } | null = null;
  if (input.prospectId) {
    const { data } = await supabase
      .from("fieldops_prospect")
      .select(
        "id, name, contact_phone_e164, onboarding_id, member_user_id, territory_id",
      )
      .eq("id", input.prospectId)
      .eq("campaign_id", input.campaignId)
      .maybeSingle();
    if (
      !data ||
      data.member_user_id !== userId ||
      data.territory_id !== input.territoryId
    ) {
      return {
        status: 404,
        message: tr("businessNotFoundInThisTerritory"),
      };
    }
    if (data.onboarding_id) {
      const { data: open } = await supabase
        .from("fieldops_onboarding")
        .select(ONBOARDING_COLUMNS)
        .eq("id", data.onboarding_id)
        .maybeSingle();
      if (
        open &&
        !["rejected", "withdrawn"].includes(
          (open as unknown as OnboardingRow).status,
        )
      ) {
        return {
          status: 200,
          message: tr("continuingTheOnboardingYouAlreadyStarted"),
          data: mapOnboarding(open as unknown as OnboardingRow),
        };
      }
    }
    prospect = data;
  }

  const { data, error } = await supabase
    .from("fieldops_onboarding")
    .insert({
      ...(input.clientRequestId
        ? { client_request_id: input.clientRequestId }
        : {}),
      campaign_id: input.campaignId,
      team_id: m.teamId,
      member_id: m.membershipId,
      member_user_id: userId,
      assignment_id: assignment.id,
      territory_id: input.territoryId,
      prospect_id: prospect?.id ?? null,
      mode: m.mode,
      kind: input.kind ?? "place",
      business_name: prospect?.name ?? null,
      business_phone_e164: prospect?.contact_phone_e164 ?? null,
    } as never)
    .select(ONBOARDING_COLUMNS)
    .single();
  if (error || !data) {
    return dbErr(
      error ?? { message: tr("insertFailed") },
      tr("couldNotStartTheOnboarding"),
    );
  }
  const row = data as unknown as OnboardingRow;
  if (prospect) {
    await supabase
      .from("fieldops_prospect")
      .update({ onboarding_id: row.id } as never)
      .eq("id", prospect.id);
  }
  await appendTimeline(supabase, {
    onboardingId: row.id,
    status: "draft",
    actorUserId: userId,
    actorKind: "member",
    note: TIMELINE_NOTE.started,
  });
  return { status: 200, data: mapOnboarding(row) };
}

// ── More events with one code ───────────────────────────────

export type StartFollowUpOnboardingInput = {
  campaignId: string;
  /** The member's onboarding whose owner already entered their code. */
  fromOnboardingId: string;
  clientRequestId?: string;
};

/**
 * Opens an event onboarding for the owner of one of the member's own
 * onboardings, without a new code (@abonten/core/fieldOps/followUp): the
 * owner entered theirs on the first listing and agreed to list with
 * Abonten. Allowed for FOLLOW_UP_WINDOW_DAYS after that code, in the same
 * territory, while the member still holds an assignment there. The new row
 * names the onboarding whose code was entered; the owner is texted when the
 * event is submitted (submitEventOnboardingCore) and the review gives it no
 * commission rule (lead/reviewCore).
 */
export async function startFollowUpOnboardingCore(
  supabase: ServiceRoleClient,
  userId: string,
  input: StartFollowUpOnboardingInput,
): Promise<FieldOpsEnvelope<FieldOpsOnboarding>> {
  let m: Awaited<ReturnType<typeof memberContext>>;
  try {
    m = await memberContext(supabase, userId, input.campaignId);
  } catch (e) {
    return fieldOpsError(e);
  }
  if (m.campaignStatus !== "active") {
    return { status: 409, message: tr("theCampaignIsnTTakingNew4") };
  }
  if (input.clientRequestId) {
    const { data: existing } = await supabase
      .from("fieldops_onboarding")
      .select(ONBOARDING_COLUMNS)
      .eq("client_request_id", input.clientRequestId)
      .eq("member_user_id", userId)
      .maybeSingle();
    if (existing) {
      return {
        status: 200,
        data: mapOnboarding(existing as unknown as OnboardingRow),
      };
    }
  }
  const source = await loadOwnOnboarding(
    supabase,
    userId,
    input.campaignId,
    input.fromOnboardingId,
  );
  if (!source) return { status: 404, message: tr("onboardingNotFound") };
  if (!source.owner_user_id || !source.owner_phone_verified_at) {
    return { status: 409, message: tr("theOwnerHasnTEnteredTheirCode") };
  }
  if (source.status === "rejected" || source.status === "withdrawn") {
    return { status: 409, message: tr("thisOnboardingWasWithdrawnOrRejected") };
  }
  if (
    !canAddFollowUp({
      status: source.status,
      ownerVerified: true,
      ownerPhoneVerifiedAt: source.owner_phone_verified_at,
    })
  ) {
    return {
      status: 409,
      message: tr("moreEventsCanBeAddedOnly", { days: FOLLOW_UP_WINDOW_DAYS }),
    };
  }
  const ownerId = source.owner_user_id;
  // The owner's account must still take listings, and must not have joined
  // a Field Ops team since (the same rule attachOwnerCore applies).
  if (await isAccountRestricted(ownerId)) {
    return { status: 409, message: tr("theOwnerSAccountCanTTake") };
  }
  const { data: memberRow } = await supabase
    .from("fieldops_team_member")
    .select("id")
    .eq("user_id", ownerId)
    .in("status", ["invited", "active", "suspended"])
    .limit(1)
    .maybeSingle();
  if (memberRow) {
    return { status: 409, message: tr("thatAccountBelongsToAField") };
  }
  if (!source.territory_id) {
    return { status: 409, message: tr("youNeedAnOpenAssignmentIn") };
  }
  const { data: assignment } = await supabase
    .from("fieldops_assignment")
    .select("id")
    .eq("campaign_id", input.campaignId)
    .eq("member_user_id", userId)
    .eq("territory_id", source.territory_id)
    .in("status", ["assigned", "started"])
    .order("starts_on", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!assignment) {
    return { status: 409, message: tr("youNeedAnOpenAssignmentIn") };
  }
  const { count: priorEvents } = await supabase
    .from("event")
    .select("id", { count: "exact", head: true })
    .eq("organizer_id", ownerId);
  const { count: priorPlaces } = await supabase
    .from("place")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", ownerId);

  const rootId = source.consent_from_onboarding_id ?? source.id;
  const { data, error } = await supabase
    .from("fieldops_onboarding")
    .insert({
      ...(input.clientRequestId
        ? { client_request_id: input.clientRequestId }
        : {}),
      campaign_id: input.campaignId,
      team_id: m.teamId,
      member_id: m.membershipId,
      member_user_id: userId,
      assignment_id: assignment.id,
      territory_id: source.territory_id,
      mode: m.mode,
      kind: "event",
      owner_full_name: source.owner_full_name,
      owner_phone_e164: source.owner_phone_e164,
      owner_user_id: ownerId,
      owner_phone_verified_at: source.owner_phone_verified_at,
      owner_is_new_account: false,
      owner_prior_places: priorPlaces ?? 0,
      owner_prior_events: priorEvents ?? 0,
      consent_from_onboarding_id: rootId,
    } as never)
    .select(ONBOARDING_COLUMNS)
    .single();
  if (error || !data) {
    return dbErr(
      error ?? { message: tr("insertFailed") },
      tr("couldNotStartTheOnboarding"),
    );
  }
  const row = data as unknown as OnboardingRow;
  await appendTimeline(supabase, {
    onboardingId: row.id,
    status: "draft",
    actorUserId: userId,
    actorKind: "member",
    note: TIMELINE_NOTE.addedUnderOwnerCode,
    details: { consent_from_onboarding_id: rootId },
  });
  return { status: 200, data: mapOnboarding(row) };
}

// The dial code the worker's numbers should be read against: the campaign's
// region decides it, so "024..." typed in Ashanti becomes "+23324...". Falls
// back to Ghana, the only country the programme runs in today.
async function regionDialCode(
  supabase: ServiceRoleClient,
  regionId: string,
): Promise<string> {
  const { data } = await supabase
    .from("fieldops_region")
    .select("country_code")
    .eq("id", regionId)
    .maybeSingle();
  const code = (
    data?.country_code ?? (await getDefaultMarket()).countryCode
  ).toUpperCase();
  return dialCodeFor(code) ?? (await getDefaultMarket()).dialCode;
}

// ── Read back ───────────────────────────────────────────────

export async function getOnboardingDraftCore(
  supabase: ServiceRoleClient,
  userId: string,
  input: { campaignId: string; onboardingId: string },
): Promise<FieldOpsEnvelope<FieldOpsOnboardingDraft>> {
  let m: Awaited<ReturnType<typeof memberContext>>;
  try {
    m = await memberContext(supabase, userId, input.campaignId);
  } catch (e) {
    return fieldOpsError(e);
  }
  const row = await loadOwnOnboarding(
    supabase,
    userId,
    input.campaignId,
    input.onboardingId,
  );
  if (!row) return { status: 404, message: tr("onboardingNotFound") };
  const [evidence, settings, cooldownMs, dialCode] = await Promise.all([
    loadEvidence(supabase, row.id, { sign: true }),
    readProgramSettings(supabase),
    row.owner_phone_e164 && !row.owner_user_id
      ? getResendCooldownRemainingMs("fieldops-owner", row.owner_phone_e164)
      : Promise.resolve(0),
    regionDialCode(supabase, m.regionId),
  ]);
  return {
    status: 200,
    data: {
      onboarding: mapOnboarding(row),
      evidence,
      ownerOtp: {
        resendInSeconds: Math.ceil(cooldownMs / 1000),
        consentPath:
          row.mode === "online" && row.owner_phone_e164 && !row.owner_user_id
            ? consentPathFor(row.id, row.owner_phone_e164)
            : null,
      },
      duplicateRadiusM: Number(settings.duplicate_radius_m) || 300,
      dialCode,
    },
  };
}

export async function listMyOnboardingsCore(
  supabase: ServiceRoleClient,
  userId: string,
  input: { campaignId: string; status?: FieldOpsOnboardingStatus },
): Promise<FieldOpsEnvelope<FieldOpsOnboarding[]>> {
  try {
    const ctx = await resolveFieldOpsContext(supabase, userId);
    requireMembership(ctx, input.campaignId);
  } catch (e) {
    return fieldOpsError(e);
  }
  let q = supabase
    .from("fieldops_onboarding")
    .select(ONBOARDING_COLUMNS)
    .eq("campaign_id", input.campaignId)
    .eq("member_user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(200);
  if (input.status) q = q.eq("status", input.status);
  const { data, error } = await q;
  if (error) return dbErr(error, tr("couldNotLoadYourOnboardings"));
  return {
    status: 200,
    data: ((data ?? []) as unknown as OnboardingRow[]).map((r) =>
      mapOnboarding(r),
    ),
  };
}

/** Full detail for the member who owns it or the lead of its team. */
export async function getOnboardingDetailCore(
  supabase: ServiceRoleClient,
  userId: string,
  input: { campaignId: string; onboardingId: string },
): Promise<FieldOpsEnvelope<FieldOpsOnboardingDetail>> {
  let isLead = false;
  let teamId = "";
  try {
    const ctx = await resolveFieldOpsContext(supabase, userId);
    const m = requireMembership(ctx, input.campaignId);
    isLead = m.role === "team_lead";
    teamId = m.teamId;
  } catch (e) {
    return fieldOpsError(e);
  }
  const { data } = await supabase
    .from("fieldops_onboarding")
    .select(ONBOARDING_COLUMNS)
    .eq("id", input.onboardingId)
    .eq("campaign_id", input.campaignId)
    .maybeSingle();
  const row = data as unknown as OnboardingRow | null;
  if (!row) return { status: 404, message: tr("onboardingNotFound") };
  const allowed = isLead
    ? row.team_id === teamId
    : row.member_user_id === userId;
  if (!allowed) return { status: 404, message: tr("onboardingNotFound") };
  return {
    status: 200,
    data: await buildOnboardingDetail(supabase, row, {
      revealOwnerPhone: false,
    }),
  };
}

// ── Duplicate search ────────────────────────────────────────

export async function searchSimilarPlacesCore(
  supabase: ServiceRoleClient,
  userId: string,
  input: {
    campaignId: string;
    onboardingId: string;
    name: string;
    location: { lat: number; lng: number };
    phoneE164?: string | null;
    whatsappE164?: string | null;
  },
): Promise<FieldOpsEnvelope<FieldOpsSimilarPlace[]>> {
  try {
    await memberContext(supabase, userId, input.campaignId);
  } catch (e) {
    return fieldOpsError(e);
  }
  const row = await loadOwnOnboarding(
    supabase,
    userId,
    input.campaignId,
    input.onboardingId,
  );
  if (!row) return { status: 404, message: tr("onboardingNotFound") };
  const settings = await readProgramSettings(supabase);
  const matches = await findSimilarPlaces(
    supabase,
    {
      ...input,
      lat: input.location.lat,
      lng: input.location.lng,
      excludePlaceId: row.place_id,
    },
    settings,
  );
  return { status: 200, data: matches };
}

// ── Submit ──────────────────────────────────────────────────

export type SubmitOnboardingInput = {
  campaignId: string;
  onboardingId: string;
  place: FieldOpsPlaceDetailsInput;
  submissionLocation?: { lat: number; lng: number } | null;
  submissionAccuracyM?: number | null;
  duplicateAcknowledged?: boolean;
};

/**
 * Creates the real place (owned by the verified owner, through the same
 * postPlaceCore every place goes through), records where the member was,
 * snapshots the duplicate search, and hands the onboarding to the team
 * lead. Retry-safe: the place is keyed by the onboarding's
 * client_request_id, so a second call after a partial failure finds it.
 */
export async function submitOnboardingCore(
  supabase: ServiceRoleClient,
  userId: string,
  input: SubmitOnboardingInput,
): Promise<FieldOpsEnvelope<FieldOpsOnboarding>> {
  let m: Awaited<ReturnType<typeof memberContext>>;
  try {
    m = await memberContext(supabase, userId, input.campaignId);
  } catch (e) {
    return fieldOpsError(e);
  }
  const row = await loadOwnOnboarding(
    supabase,
    userId,
    input.campaignId,
    input.onboardingId,
  );
  if (!row) return { status: 404, message: tr("onboardingNotFound") };
  if (row.status !== "draft" && row.status !== "needs_changes") {
    return {
      status: 409,
      message: tr("thisOnboardingHasAlreadyBeenSubmitted"),
    };
  }
  if (!SUBMITTING_STATUSES.has(m.campaignStatus)) {
    return {
      status: 409,
      message: tr("theCampaignIsnTTakingSubmissions"),
    };
  }
  if (m.campaignStatus === "winding_down" && row.status !== "needs_changes") {
    return {
      status: 409,
      message: tr("theCampaignIsWindingDownOnly"),
    };
  }
  if (!row.owner_user_id) {
    return {
      status: 409,
      message: tr("theOwnerHasToVerifyTheir2"),
    };
  }
  const settings = await readProgramSettings(supabase);

  // Daily cap on submissions per member.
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

  // Photos must have been uploaded under this member's own signed folder.
  const folder = `place_photos/${userId}/`;
  const photoIds = [
    input.place.cover.publicId,
    ...(input.place.photos ?? []).map((p) => p.publicId),
  ];
  if (photoIds.some((id) => !id.startsWith(folder))) {
    return {
      status: 403,
      message: tr("oneOfThePhotosWasnT"),
    };
  }

  // Offline work: the member's position is required.
  if (row.mode === "offline" && !input.submissionLocation) {
    return {
      status: 400,
      message: tr("turnOnLocationSoWeCan3"),
    };
  }

  // Evidence: offline needs a storefront and an interior photo.
  const evidence = await confirmEvidenceUploads(
    supabase,
    row.campaign_id,
    row.id,
  );
  if (row.mode === "offline") {
    const kinds = new Set(evidence.map((e) => e.kind));
    if (!kinds.has("storefront") || !kinds.has("interior")) {
      return {
        status: 400,
        message: tr("addAStorefrontPhotoAndAn"),
      };
    }
  }

  // Duplicate guard, re-run server-side with the final details.
  const matches = await findSimilarPlaces(
    supabase,
    {
      name: input.place.name,
      lat: input.place.location.lat,
      lng: input.place.location.lng,
      phoneE164: input.place.phoneE164 ?? null,
      whatsappE164: input.place.whatsappE164 ?? null,
      excludePlaceId: row.place_id,
    },
    settings,
  );
  const strong = matches.filter((x) => x.strong);
  if (strong.length > 0 && !input.duplicateAcknowledged) {
    return {
      status: 409,
      message: tr("thisLooksLikeWhichIsAlready", {
        name: strong[0]?.name ?? "",
      }),
    };
  }
  if (strong.some((x) => x.phoneMatch)) {
    // The same phone as an existing listing is never a "different business".
    // The member's way forward is claim assistance, not a second listing.
    return {
      status: 409,
      message: tr("alreadyUsesThisPhoneNumberOn", {
        name: strong.find((x) => x.phoneMatch)?.name ?? "",
      }),
    };
  }

  // Create (or find) the place under the OWNER's id.
  let placeId = row.place_id;
  if (!placeId) {
    const { data: existing } = await supabase
      .from("place")
      .select("id")
      .eq("client_request_id", row.client_request_id)
      .maybeSingle();
    placeId = existing?.id ?? null;
  }
  if (!placeId) {
    const created = await postPlaceCore(supabase, row.owner_user_id, {
      name: input.place.name,
      categoryId: input.place.categoryId,
      description: input.place.description,
      address: input.place.address,
      latitude: input.place.location.lat,
      longitude: input.place.location.lng,
      websiteUrl: input.place.websiteUrl ?? null,
      phone: input.place.phoneE164 ?? null,
      whatsapp: input.place.whatsappE164 ?? null,
      coverPublicId: input.place.cover.publicId,
      coverVersion: input.place.cover.version,
      openingHours: input.place.openingHours ?? [],
      clientRequestId: row.client_request_id,
    });
    if (created.status !== 200) {
      return { status: created.status, message: created.message };
    }
    placeId = created.placeId;
    const photos = input.place.photos ?? [];
    if (photos.length > 0) {
      const { error: photoErr } = await supabase.from("place_photo").insert(
        photos.map((p, i) => ({
          place_id: placeId,
          public_id: p.publicId,
          version: p.version,
          position: i,
        })) as never,
      );
      if (photoErr) logger.error(`fieldOps place photos: ${photoErr.message}`);
    }
  }

  // Where the member was, and whether the pin is in the territory.
  const distance = input.submissionLocation
    ? Math.round(distanceMetres(input.submissionLocation, input.place.location))
    : null;
  let inside: boolean | null = null;
  if (row.territory_id) {
    const { data } = await supabase.rpc("fieldops_territory_contains", {
      p_territory_id: row.territory_id,
      p_lat: input.place.location.lat,
      p_lng: input.place.location.lng,
    });
    inside = data === true;
  }

  const { error: updErr } = await supabase
    .from("fieldops_onboarding")
    .update({
      activity_key:
        row.mode === "offline"
          ? "place_onboarding_offline"
          : "place_onboarding_online",
      business_name: input.place.name,
      business_phone_e164: input.place.phoneE164 ?? null,
      business_whatsapp_e164: input.place.whatsappE164 ?? null,
      place_id: placeId,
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
      similar_matches: matches,
      duplicate_acknowledged: Boolean(input.duplicateAcknowledged),
    } as never)
    .eq("id", row.id);
  if (updErr) {
    if (updErr.code === "23505") {
      return {
        status: 409,
        message: tr("thisBusinessHasAlreadyBeenOnboarded"),
      };
    }
    return dbErr(updErr, tr("couldNotSaveTheSubmission"));
  }

  const { data: moved, error: trErr } = await supabase.rpc(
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
      },
    },
  );
  if (trErr) return dbErr(trErr, tr("couldNotSubmit"));

  if (row.prospect_id) {
    await supabase
      .from("fieldops_prospect")
      .update({ status: "converted", onboarding_id: row.id } as never)
      .eq("id", row.prospect_id);
  }
  const { data: leads } = await supabase
    .from("fieldops_team_member")
    .select("user_id")
    .eq("team_id", row.team_id)
    .eq("role", "team_lead")
    .eq("status", "active");
  await notifyFieldOps(
    supabase,
    (leads ?? []).map((l) => l.user_id).filter((id): id is string => !!id),
    {
      type: "fieldops_submission_received",
      template: {
        id: "fieldops_onboarding_received",
        params: {
          place: input.place.name,
          member: row.fieldops_team_member?.full_name_snapshot ?? null,
        },
      },
      route: `/field/lead/review/${row.id}`,
    },
  );

  const fresh = await loadOwnOnboarding(
    supabase,
    userId,
    input.campaignId,
    row.id,
  );
  return {
    status: 200,
    message: tr("submittedYourTeamLeadWillReview"),
    data: mapOnboarding(
      (fresh ?? (moved as unknown as OnboardingRow)) as OnboardingRow,
    ),
  };
}

// ── Withdraw ────────────────────────────────────────────────

export async function withdrawOnboardingCore(
  supabase: ServiceRoleClient,
  userId: string,
  input: { campaignId: string; onboardingId: string; reason?: string | null },
): Promise<FieldOpsEnvelope<FieldOpsOnboarding>> {
  try {
    await memberContext(supabase, userId, input.campaignId);
  } catch (e) {
    return fieldOpsError(e);
  }
  const row = await loadOwnOnboarding(
    supabase,
    userId,
    input.campaignId,
    input.onboardingId,
  );
  if (!row) return { status: 404, message: tr("onboardingNotFound") };
  if (!["draft", "submitted", "needs_changes"].includes(row.status)) {
    return {
      status: 409,
      message: tr("thisOnboardingCanNoLongerBe"),
    };
  }
  const { data, error } = await supabase.rpc("fieldops_transition_onboarding", {
    p_onboarding_id: row.id,
    p_to: "withdrawn",
    p_actor: userId,
    p_actor_kind: "member",
    p_note: input.reason ?? undefined,
    p_details: {},
  });
  if (error) return dbErr(error, tr("couldNotWithdraw"));
  if (row.prospect_id) {
    await supabase
      .from("fieldops_prospect")
      .update({ onboarding_id: null } as never)
      .eq("id", row.prospect_id)
      .eq("onboarding_id", row.id);
  }
  const fresh = await loadOwnOnboarding(
    supabase,
    userId,
    input.campaignId,
    row.id,
  );
  return {
    status: 200,
    message: tr("withdrawn"),
    data: mapOnboarding(
      (fresh ?? (data as unknown as OnboardingRow)) as OnboardingRow,
    ),
  };
}

export { FieldOpsForbiddenError };
