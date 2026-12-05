import { rankPreviousEditions } from "@abonten/core/eventEditions";
import { logger } from "@abonten/core/logger";
import { userFacingError } from "@abonten/core/userFacingError";
import type { Database } from "@abonten/types/database.types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { tr } from "../i18n/requestLocale";
import {
  isAccountRestricted,
  restrictedAccountMessage,
} from "../security/accountStatus";
import { getSupabaseServiceClient } from "../supabase/serviceClient";

// "Last time" (docs/architecture/event-videos-and-last-time.md): the
// organizer names one of their earlier events as this event's previous
// edition. Both events are read with the caller's own client and must be
// the acting account's; the link is written with the service role and the
// database checks it again (guard_event_previous_edition).

type Envelope<T> = { status: number; message?: string; data?: T };

export type PreviousEditionOption = {
  id: string;
  title: string;
  eventCode: string;
  /** The event's first start (its first date when it has several). */
  startsAt: string | null;
  /** The event's zone, to read that start on the venue's clock. */
  timezone: string | null;
};

export type PreviousEditionChoice = {
  current: string | null;
  options: PreviousEditionOption[];
};

const MAX_OPTIONS = 20;

type EventRow = {
  id: string;
  title: string;
  event_code: string;
  status: string;
  starts_at: string | null;
  timezone: string | null;
  previous_edition_id?: string | null;
  event_occurrence?: { starts_at: string }[] | null;
};

function firstStart(row: EventRow): string | null {
  if (row.starts_at) return row.starts_at;
  const dates = (row.event_occurrence ?? [])
    .map((o) => o.starts_at)
    .filter(Boolean)
    .sort();
  return dates[0] ?? null;
}

/** The organizer's earlier events this one may follow, likeliest first. */
export async function previousEditionOptionsCore(
  supabase: SupabaseClient<Database>,
  accountId: string,
  eventId: string,
): Promise<Envelope<PreviousEditionChoice>> {
  const columns =
    "id, title, event_code, status, starts_at, timezone, previous_edition_id, event_occurrence(starts_at)";
  const { data: current, error } = await supabase
    .from("event")
    .select(columns)
    .eq("id", eventId)
    .eq("organizer_id", accountId)
    .maybeSingle();
  if (error) {
    logger.error(`eventEditions: event read failed (${error.message})`);
    return { status: 500, message: tr("somethingWentWrong") };
  }
  if (!current) {
    return { status: 404, message: tr("eventNotFoundOrUnauthorized") };
  }
  const { data: others, error: othersError } = await supabase
    .from("event")
    .select(columns)
    .eq("organizer_id", accountId)
    .neq("id", eventId)
    .in("status", ["published", "archived"])
    .order("created_at", { ascending: false })
    .limit(300);
  if (othersError) {
    logger.error(`eventEditions: list failed (${othersError.message})`);
    return { status: 500, message: tr("somethingWentWrong") };
  }
  const row = current as unknown as EventRow;
  const ranked = rankPreviousEditions(
    { id: row.id, title: row.title, startsAt: firstStart(row) },
    ((others ?? []) as unknown as EventRow[]).map((e) => ({
      id: e.id,
      title: e.title,
      eventCode: e.event_code,
      startsAt: firstStart(e),
      timezone: e.timezone,
    })),
  ).slice(0, MAX_OPTIONS);
  return {
    status: 200,
    data: { current: row.previous_edition_id ?? null, options: ranked },
  };
}

/** Names (or clears, with null) the event's previous edition. */
export async function setPreviousEditionCore(
  supabase: SupabaseClient<Database>,
  accountId: string,
  input: { eventId: string; previousEventId: string | null },
): Promise<Envelope<{ previousEditionId: string | null }>> {
  if (await isAccountRestricted(accountId)) {
    return { status: 403, message: restrictedAccountMessage() };
  }
  const ids = [input.eventId, input.previousEventId].filter(
    (id): id is string => !!id,
  );
  const { data, error } = await supabase
    .from("event")
    .select("id")
    .in("id", ids)
    .eq("organizer_id", accountId);
  if (error) {
    logger.error(`eventEditions: ownership read failed (${error.message})`);
    return { status: 500, message: tr("somethingWentWrong") };
  }
  if ((data ?? []).length !== new Set(ids).size) {
    return { status: 404, message: tr("eventNotFoundOrUnauthorized") };
  }
  const { error: updateError } = await getSupabaseServiceClient()
    .from("event")
    .update({ previous_edition_id: input.previousEventId } as never)
    .eq("id", input.eventId)
    .eq("organizer_id", accountId);
  if (updateError) {
    return {
      status:
        updateError.code === "23514" || updateError.code === "check_violation"
          ? 400
          : 500,
      message: userFacingError("eventEditions: save failed", updateError),
    };
  }
  return {
    status: 200,
    data: { previousEditionId: input.previousEventId },
  };
}
