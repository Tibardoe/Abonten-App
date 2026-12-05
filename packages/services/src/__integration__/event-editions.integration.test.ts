import type { Database } from "@abonten/types/database.types";
import { type SupabaseClient, createClient } from "@supabase/supabase-js";
// Requires a local Supabase stack (npm run test:db:up at the repo root).
//
// "Last time" (migration 20261205190000, docs/architecture/
// event-videos-and-last-time.md):
//   1. the organizer names one of their own earlier events as an event's
//      previous edition; never someone else's, never a later one, never
//      itself; the database checks it for every writer;
//   2. the earlier events are offered with the likeliest first;
//   3. event_edition_links, read as anyone, shows the previous edition's
//      date, rating, photos and reviews' photos, and on the old event the
//      newer one ("This event is back"), never a postponed one.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  previousEditionOptionsCore,
  setPreviousEditionCore,
} from "../events/eventEditionsCore";
import {
  type TestUser,
  createTestUser,
  deleteTestUser,
  getServiceClient,
} from "./setupClient";

describe("event editions", () => {
  let service: SupabaseClient<Database>;
  let organizer: TestUser;
  let other: TestUser;
  let reviewer: TestUser;
  let anon: SupabaseClient<Database>;
  const eventIds: string[] = [];
  let past: string;
  let next: string;
  let unrelated: string;
  let theirs: string;

  async function makeEvent(
    owner: string,
    title: string,
    startsInDays: number,
  ): Promise<string> {
    const startsAt = new Date(Date.now() + startsInDays * 86_400_000);
    const { data, error } = await service.rpc("create_event", {
      p_client_request_id: crypto.randomUUID(),
      p_organizer_id: owner,
      p_title: title,
      p_slug: `edition-${crypto.randomUUID()}`,
      p_description:
        "An integration test event with a long enough description to count as complete.",
      p_event_code: crypto.randomUUID().slice(0, 8).toUpperCase(),
      p_event_category: "Music & Concerts",
      p_event_type: ["Live Concerts"],
      p_latitude: 5.6,
      p_longitude: -0.2,
      p_address: { full_address: "Test spot, Ghana" },
      p_capacity: 50,
      p_website_url: null,
      p_flyer_public_id: "test/flyer",
      p_flyer_version: "1",
      p_starts_at: new Date(Date.now() + 86_400_000).toISOString(),
      p_ends_at: new Date(Date.now() + 86_400_000 + 3_600_000).toISOString(),
      p_require_registration: false,
      p_featured: false,
      p_specific_dates: null,
      p_ticket_types: null,
      p_promo_codes: null,
      p_receiving_account: null,
      p_place_id: null,
      p_booking_url: null,
      p_booking_price_from: null,
    } as unknown as Database["public"]["Functions"]["create_event"]["Args"]);
    if (error || !data) throw new Error(`create_event: ${error?.message}`);
    const id = data as unknown as string;
    eventIds.push(id);
    // Past dates are refused on creation; move it where the test needs it.
    await service
      .from("event")
      .update({
        starts_at: startsAt.toISOString(),
        ends_at: new Date(startsAt.getTime() + 3_600_000).toISOString(),
      } as never)
      .eq("id", id);
    return id;
  }

  beforeAll(async () => {
    service = getServiceClient();
    [organizer, other, reviewer] = await Promise.all([
      createTestUser(service),
      createTestUser(service),
      createTestUser(service),
    ]);
    anon = createClient<Database>(
      process.env.SUPABASE_TEST_URL as string,
      process.env.SUPABASE_TEST_ANON_KEY as string,
      { auth: { persistSession: false } },
    );
    past = await makeEvent(organizer.id, "Osu Paint Night 2025", -30);
    unrelated = await makeEvent(organizer.id, "Jazz Brunch", -10);
    next = await makeEvent(organizer.id, "Osu Paint Night 2026", 20);
    theirs = await makeEvent(other.id, "Osu Paint Night", -40);
  });

  afterAll(async () => {
    await service.from("event_review").delete().in("event_id", eventIds);
    await service.from("event_photo").delete().in("event_id", eventIds);
    await service.from("event").delete().in("id", eventIds);
    await Promise.all(
      [organizer, other, reviewer].map((u) => deleteTestUser(service, u.id)),
    );
  });

  it("offers the organizer's earlier events, the likeliest first", async () => {
    const res = await previousEditionOptionsCore(
      organizer.client,
      organizer.id,
      next,
    );
    expect(res.status, res.message).toBe(200);
    expect(res.data?.current).toBeNull();
    expect(res.data?.options.map((o) => o.id)).toEqual([past, unrelated]);
  });

  it("links only one of the organizer's own earlier events", async () => {
    const ok = await setPreviousEditionCore(organizer.client, organizer.id, {
      eventId: next,
      previousEventId: past,
    });
    expect(ok.status, ok.message).toBe(200);

    // Someone else's event: not found from the organizer's side.
    const borrowed = await setPreviousEditionCore(
      organizer.client,
      organizer.id,
      { eventId: next, previousEventId: theirs },
    );
    expect(borrowed.status).toBe(404);
    // A later event can't be the last edition.
    const later = await setPreviousEditionCore(organizer.client, organizer.id, {
      eventId: past,
      previousEventId: next,
    });
    expect(later.status).toBe(400);
    // Nor can anyone write around the service: the database checks too.
    const direct = await organizer.client
      .from("event")
      .update({ previous_edition_id: theirs } as never)
      .eq("id", next);
    expect(direct.error).not.toBeNull();
    const self = await service
      .from("event")
      .update({ previous_edition_id: next } as never)
      .eq("id", next);
    expect(self.error).not.toBeNull();
  });

  it("shows how the last edition went, and points the old page to the new one", async () => {
    await service.rpc("event_photos_set", {
      p_event_id: past,
      p_photos: [
        {
          public_id: `event_photos/${organizer.id}/crowd`,
          version: "1",
          kind: "past_edition",
        },
      ],
      p_actor: organizer.id,
    });
    const { data: review, error: reviewError } = await service
      .from("event_review")
      .insert({
        event_id: past,
        reviewer_id: reviewer.id,
        rating: 4,
        comment: "Great night",
        status: "approved",
      } as never)
      .select("id")
      .single();
    expect(reviewError, reviewError?.message).toBeNull();
    await service.from("event_review_photo").insert({
      event_review_id: review?.id,
      public_id: `event_review_photos/${reviewer.id}/canvas`,
      version: "1",
      position: 0,
    } as never);

    const { data: forNew, error } = await anon.rpc("event_edition_links", {
      p_event_id: next,
    });
    expect(error, error?.message).toBeNull();
    const links = forNew as {
      previous: {
        id: string;
        total_ratings: number;
        photos: { public_id: string }[];
        review_photos: { public_id: string }[];
      } | null;
      next: unknown;
    };
    expect(links.previous?.id).toBe(past);
    expect(links.previous?.total_ratings).toBe(1);
    expect(links.previous?.photos.map((p) => p.public_id)).toEqual([
      `event_photos/${organizer.id}/crowd`,
    ]);
    expect(links.previous?.review_photos.map((p) => p.public_id)).toEqual([
      `event_review_photos/${reviewer.id}/canvas`,
    ]);

    const { data: forOld } = await anon.rpc("event_edition_links", {
      p_event_id: past,
    });
    expect((forOld as { next: { id: string } | null }).next?.id).toBe(next);

    // A postponed new edition isn't pointed at.
    await service
      .from("event")
      .update({ postponed_at: new Date().toISOString() } as never)
      .eq("id", next);
    const { data: postponed } = await anon.rpc("event_edition_links", {
      p_event_id: past,
    });
    expect((postponed as { next: unknown }).next).toBeNull();
    await service
      .from("event")
      .update({ postponed_at: null } as never)
      .eq("id", next);

    // Cleared, there is no last time.
    const cleared = await setPreviousEditionCore(
      organizer.client,
      organizer.id,
      { eventId: next, previousEventId: null },
    );
    expect(cleared.status).toBe(200);
    const { data: none } = await anon.rpc("event_edition_links", {
      p_event_id: next,
    });
    expect((none as { previous: unknown }).previous).toBeNull();
  });
});
