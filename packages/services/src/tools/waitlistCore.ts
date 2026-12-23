import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import type {
  WaitlistEventRow,
  WaitlistOrganizerView,
  WaitlistStatus,
} from "@abonten/types/toolsType";
import { tr } from "../i18n/requestLocale";
import {
  isAccountRestricted,
  restrictedAccountMessage,
} from "../security/accountStatus";
import { checkRateLimit } from "../security/rateLimit";
import { actorReachesEvent } from "../teams/actingAccount";
import { resolveToolPrograms } from "./toolProgram";
import {
  type Envelope,
  type ToolActor,
  fail,
  notAvailable,
} from "./toolsShared";

// Waiting lists for sold-out events (docs/architecture/business-tools.md):
// a person joins while an event is sold out; when tickets come back
// (a cancellation, a refund, the organizer adding stock) the business-tools
// job tells the first people at once and everyone else after a head start.
// Nobody is promised a ticket: being told is all the list does. Free for
// every organizer; the organizer sees how many are waiting, never who.

const EMPTY: WaitlistStatus = {
  canJoin: false,
  joined: false,
  position: null,
  waiting: 0,
  soldOut: false,
};

async function readStatus(
  svc: ServiceRoleClient,
  userId: string | null,
  eventId: string,
): Promise<WaitlistStatus | "error" | null> {
  const { data, error } = await svc.rpc("event_waitlist_status", {
    p_event: eventId,
    p_user: userId,
    // The SQL takes null for a signed-out reader.
  } as never);
  if (error) return "error";
  const row = (data ?? {}) as {
    found?: boolean;
    soldOut?: boolean;
    waiting?: number;
    joined?: boolean;
    position?: number | null;
    canJoin?: boolean;
  };
  if (!row.found) return null;
  return {
    canJoin: !!row.canJoin,
    joined: !!row.joined,
    position: row.position ?? null,
    waiting: Number(row.waiting ?? 0),
    soldOut: !!row.soldOut,
  };
}

/** Whether the reader can wait for this event, and their place if they do. */
export async function getWaitlistStatusCore(
  svc: ServiceRoleClient,
  userId: string | null,
  input: { eventId: string },
): Promise<Envelope<WaitlistStatus>> {
  const programs = await resolveToolPrograms(svc, userId);
  // Switched off: nobody joins, but someone already waiting still sees it
  // (and can leave).
  if (!programs.waitlist.enabled && !userId)
    return { status: 200, data: EMPTY };
  const status = await readStatus(svc, userId, input.eventId);
  if (status === "error") return fail("waitlist status", input.eventId);
  if (!status) return { status: 404, message: tr("eventNotFound") };
  if (!programs.waitlist.enabled) {
    return {
      status: 200,
      data: status.joined ? { ...status, canJoin: false } : EMPTY,
    };
  }
  return { status: 200, data: status };
}

export async function joinWaitlistCore(
  svc: ServiceRoleClient,
  userId: string,
  input: { eventId: string },
): Promise<Envelope<WaitlistStatus>> {
  const programs = await resolveToolPrograms(svc, userId);
  if (!programs.waitlist.enabled) return notAvailable();
  if (await isAccountRestricted(userId)) {
    return { status: 403, message: restrictedAccountMessage() };
  }
  if (!(await checkRateLimit(`waitlist:${userId}`, 20, 60))) {
    return { status: 429, message: tr("tooManyAttemptsTryAgainLater") };
  }
  const { data, error } = await svc.rpc("event_waitlist_join", {
    p_event: input.eventId,
    p_user: userId,
  });
  if (error) return fail("event_waitlist_join", error.message);
  const result = (data ?? {}) as { error?: string };
  switch (result.error) {
    case undefined:
      break;
    case "not_found":
      return { status: 404, message: tr("eventNotFound") };
    case "closed":
      return { status: 409, message: tr("waitlistClosed") };
    case "own_event":
      return { status: 409, message: tr("waitlistOwnEvent") };
    case "has_ticket":
      return { status: 409, message: tr("waitlistHasTicket") };
    case "not_sold_out":
      return { status: 409, message: tr("waitlistNotSoldOut") };
    default:
      return fail("event_waitlist_join", result.error);
  }
  return getWaitlistStatusCore(svc, userId, input);
}

export async function leaveWaitlistCore(
  svc: ServiceRoleClient,
  userId: string,
  input: { eventId: string },
): Promise<Envelope<WaitlistStatus>> {
  // Leaving works even with the tool switched off: the people already
  // waiting are still told, so they must be able to stop it.
  const { error } = await svc
    .from("event_waitlist")
    .delete()
    .eq("event_id", input.eventId)
    .eq("user_id", userId);
  if (error) return fail("waitlist leave", error.message);
  return getWaitlistStatusCore(svc, userId, input);
}

/** The organizer's view: how many wait, and when tickets came back. */
export async function getWaitlistOrganizerCore(
  svc: ServiceRoleClient,
  actor: ToolActor,
  input: { eventId: string },
): Promise<Envelope<WaitlistOrganizerView>> {
  const programs = await resolveToolPrograms(svc, actor.personId);
  if (!programs.waitlist.enabled) return notAvailable();
  const { data: event, error: eventError } = await svc
    .from("event")
    .select("organizer_id, event_code, title, starts_at, timezone")
    .eq("id", input.eventId)
    .maybeSingle();
  if (eventError) return fail("waitlist event", eventError.message);
  if (
    !event ||
    event.organizer_id !== actor.accountId ||
    !(await actorReachesEvent(svc, actor, input.eventId))
  ) {
    return { status: 404, message: tr("eventNotFound") };
  }
  const [status, releases] = await Promise.all([
    readStatus(svc, null, input.eventId),
    svc
      .from("event_waitlist_release")
      .select("released_at, told_early, told_rest")
      .eq("event_id", input.eventId)
      .order("released_at", { ascending: false })
      .limit(10),
  ]);
  if (status === "error") return fail("waitlist status", input.eventId);
  if (!status) return { status: 404, message: tr("eventNotFound") };
  if (releases.error) return fail("waitlist releases", releases.error.message);
  return {
    status: 200,
    data: {
      eventId: input.eventId,
      eventCode: event.event_code,
      title: event.title,
      startsAt: event.starts_at,
      timezone: event.timezone,
      waiting: status.waiting,
      soldOut: status.soldOut,
      releases: (releases.data ?? []).map((r) => ({
        releasedAt: r.released_at,
        toldEarly: r.told_early,
        toldRest: r.told_rest,
      })),
    },
  };
}

/**
 * The organizer's Waiting lists screen: their upcoming events, with how
 * many people wait for each and whether it is sold out now. A member
 * limited to some places sees only those places' events.
 */
export async function listWaitlistsOrganizerCore(
  svc: ServiceRoleClient,
  actor: ToolActor,
): Promise<Envelope<WaitlistEventRow[]>> {
  const programs = await resolveToolPrograms(svc, actor.personId);
  if (!programs.waitlist.enabled) return notAvailable();
  const now = new Date().toISOString();
  let query = svc
    .from("event")
    .select("id, event_code, title, starts_at, timezone, place_id")
    .eq("organizer_id", actor.accountId)
    .eq("status", "published")
    .is("archived_at", null)
    .is("postponed_at", null)
    .or(`ends_at.gt.${now},and(ends_at.is.null,starts_at.gt.${now})`)
    .order("starts_at", { ascending: true, nullsFirst: false })
    .limit(200);
  if (actor.placeIds) {
    if (!actor.placeIds.length) return { status: 200, data: [] };
    query = query.in("place_id", actor.placeIds);
  }
  const { data: events, error } = await query;
  if (error) return fail("waitlist events", error.message);
  if (!events?.length) return { status: 200, data: [] };
  const { data: counts, error: countError } = await svc.rpc(
    "event_waitlist_overview",
    { p_events: events.map((e) => e.id) },
  );
  if (countError) return fail("event_waitlist_overview", countError.message);
  const byEvent = new Map((counts ?? []).map((c) => [c.event_id, c]));
  return {
    status: 200,
    data: events.map((e) => ({
      eventId: e.id,
      eventCode: e.event_code,
      title: e.title,
      startsAt: e.starts_at,
      timezone: e.timezone,
      waiting: Number(byEvent.get(e.id)?.waiting ?? 0),
      soldOut: !!byEvent.get(e.id)?.sold_out,
    })),
  };
}
