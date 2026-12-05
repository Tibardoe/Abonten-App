import type { AdminContext } from "@abonten/types/adminTypes";
import type { Database } from "@abonten/types/database.types";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import { type SupabaseClient, createClient } from "@supabase/supabase-js";
// Requires a local Supabase stack (npm run test:db:up at the repo root).
//
// Event photos (migration 20261205150000, docs/architecture/event-photos.md):
//   1. the organizer saves up to 8 photos besides the flyer, in order, each
//      about this event or from a past edition; new ones must come from the
//      organizer's own upload folder, with the rights confirmed;
//   2. anyone who can see the event reads its visible photos; nobody writes
//      the table directly;
//   3. a photo taken off is deleted from Cloudinary (faked here);
//   4. staff hide or remove one photo; the organizer's next save neither
//      deletes a hidden one nor brings a removed one back.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { moderateEventPhotoCore } from "../admin/moderation/eventPhotoModerationCore";
import {
  type EventPhotoInput,
  listEventPhotosForManageCore,
  saveEventPhotosCore,
} from "../events/eventPhotosCore";
import { cloudinary } from "../media/cloudinaryClient";
import {
  type TestUser,
  createTestUser,
  deleteTestUser,
  getServiceClient,
} from "./setupClient";

const adminCtx = (userId: string): AdminContext => ({
  userId,
  email: null,
  roles: ["moderator"],
  permissions: ["moderation.hide", "moderation.remove", "moderation.restore"],
  reauthenticatedAt: Date.now(),
});

describe("event photos", () => {
  let service: SupabaseClient<Database>;
  let organizer: TestUser;
  let stranger: TestUser;
  let staff: TestUser;
  let anon: SupabaseClient<Database>;
  let eventId: string;
  const destroyed: string[] = [];

  const photo = (
    n: number,
    kind: EventPhotoInput["kind"] = "event",
    owner = () => organizer.id,
  ): EventPhotoInput => ({
    publicId: `event_photos/${owner()}/p${n}`,
    version: "1",
    kind,
  });

  beforeAll(async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = process.env.SUPABASE_TEST_URL;
    process.env.SUPABASE_SERVICE_ROLE_KEY =
      process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
    service = getServiceClient();
    [organizer, stranger, staff] = await Promise.all([
      createTestUser(service),
      createTestUser(service),
      createTestUser(service),
    ]);
    anon = createClient<Database>(
      process.env.SUPABASE_TEST_URL as string,
      process.env.SUPABASE_TEST_ANON_KEY as string,
      { auth: { persistSession: false } },
    );
    vi.spyOn(cloudinary.uploader, "destroy").mockImplementation((async (
      publicId: string,
    ) => {
      destroyed.push(publicId);
      return { result: "ok" };
    }) as never);

    const startsAt = new Date(Date.now() + 6 * 86_400_000);
    const { data, error } = await service.rpc("create_event", {
      p_client_request_id: crypto.randomUUID(),
      p_organizer_id: organizer.id,
      p_title: "Photos test night",
      p_slug: `photos-${crypto.randomUUID()}`,
      p_description:
        "An integration test event with a long enough description to count as complete.",
      p_event_code: crypto.randomUUID().slice(0, 8).toUpperCase(),
      p_event_category: "Music & Concerts",
      p_event_type: ["Live Concerts"],
      p_latitude: 5.61,
      p_longitude: -0.21,
      p_address: { full_address: "Test spot, Ghana" },
      p_capacity: 50,
      p_website_url: null,
      p_flyer_public_id: "test/flyer",
      p_flyer_version: "1",
      p_starts_at: startsAt.toISOString(),
      p_ends_at: new Date(startsAt.getTime() + 3 * 3_600_000).toISOString(),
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
    eventId = data as unknown as string;
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    if (eventId) await service.from("event").delete().eq("id", eventId);
    await Promise.all(
      [organizer, stranger, staff].map((u) => deleteTestUser(service, u.id)),
    );
  });

  const publicPhotos = async () => {
    const { data, error } = await anon
      .from("event")
      .select("id, event_photo(public_id, kind, position)")
      .eq("id", eventId)
      .single();
    expect(error, error?.message).toBeNull();
    return [...(data?.event_photo ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((p) => `${p.public_id}:${p.kind}`);
  };

  it("saves the organizer's photos in order and shows them to anyone", async () => {
    const res = await saveEventPhotosCore(
      organizer.client,
      organizer.id,
      organizer.id,
      {
        eventId,
        photos: [photo(1), photo(2, "past_edition"), photo(3)],
        rightsConfirmed: true,
      },
    );
    expect(res.status, res.message).toBe(200);
    expect(res.data?.map((p) => p.publicId)).toEqual([
      photo(1).publicId,
      photo(2).publicId,
      photo(3).publicId,
    ]);
    expect(await publicPhotos()).toEqual([
      `${photo(1).publicId}:event`,
      `${photo(2).publicId}:past_edition`,
      `${photo(3).publicId}:event`,
    ]);
    const listed = await listEventPhotosForManageCore(
      organizer.client,
      organizer.id,
      eventId,
    );
    expect(listed.data).toHaveLength(3);
  });

  it("needs the rights, the uploader's own folder, the organizer and at most 8", async () => {
    const noRights = await saveEventPhotosCore(
      organizer.client,
      organizer.id,
      organizer.id,
      { eventId, photos: [photo(1), photo(4)] },
    );
    expect(noRights.status).toBe(400);

    const borrowed = await saveEventPhotosCore(
      organizer.client,
      organizer.id,
      organizer.id,
      {
        eventId,
        photos: [photo(5, "event", () => stranger.id)],
        rightsConfirmed: true,
      },
    );
    expect(borrowed.status).toBe(403);

    const notTheirs = await saveEventPhotosCore(
      stranger.client,
      stranger.id,
      stranger.id,
      {
        eventId,
        photos: [photo(6, "event", () => stranger.id)],
        rightsConfirmed: true,
      },
    );
    expect(notTheirs.status).toBe(404);

    const tooMany = await saveEventPhotosCore(
      organizer.client,
      organizer.id,
      organizer.id,
      {
        eventId,
        photos: Array.from({ length: 9 }, (_, i) => photo(10 + i)),
        rightsConfirmed: true,
      },
    );
    expect(tooMany.status).toBe(400);
    // Nothing changed on the way.
    expect(await publicPhotos()).toHaveLength(3);
  });

  it("nobody writes the table directly", async () => {
    const { error } = await organizer.client.from("event_photo").insert({
      event_id: eventId,
      public_id: photo(7).publicId,
      version: "1",
    } as never);
    expect(error).not.toBeNull();
    const { error: rpcError } = await organizer.client.rpc("event_photos_set", {
      p_event_id: eventId,
      p_photos: [],
      p_actor: organizer.id,
    });
    expect(rpcError).not.toBeNull();
  });

  it("reorders, changes a kind and deletes the file of a photo taken off", async () => {
    destroyed.length = 0;
    const res = await saveEventPhotosCore(
      organizer.client,
      organizer.id,
      organizer.id,
      {
        eventId,
        photos: [photo(3, "past_edition"), photo(1)],
      },
    );
    expect(res.status, res.message).toBe(200);
    expect(await publicPhotos()).toEqual([
      `${photo(3).publicId}:past_edition`,
      `${photo(1).publicId}:event`,
    ]);
    expect(destroyed).toEqual([photo(2).publicId]);
  });

  it("staff take one photo off; the organizer can't bring it back by saving", async () => {
    const { data: rows } = await service
      .from("event_photo")
      .select("id, public_id")
      .eq("event_id", eventId);
    const third = rows?.find((r) => r.public_id === photo(3).publicId);
    const first = rows?.find((r) => r.public_id === photo(1).publicId);
    expect(third && first).toBeTruthy();

    const hidden = await moderateEventPhotoCore(
      service as ServiceRoleClient,
      adminCtx(staff.id),
      {
        photoId: third?.id as string,
        action: "hide",
        reason: "Not this event",
      },
    );
    expect(hidden.status, hidden.message).toBe(200);
    expect(await publicPhotos()).toEqual([`${photo(1).publicId}:event`]);

    // The organizer saves what they see: the hidden one stays (staff decide).
    destroyed.length = 0;
    const saved = await saveEventPhotosCore(
      organizer.client,
      organizer.id,
      organizer.id,
      { eventId, photos: [photo(1)] },
    );
    expect(saved.status).toBe(200);
    expect(destroyed).toEqual([]);
    const { count: stillThere } = await service
      .from("event_photo")
      .select("id", { count: "exact", head: true })
      .eq("id", third?.id as string);
    expect(stillThere).toBe(1);

    const removed = await moderateEventPhotoCore(
      service as ServiceRoleClient,
      adminCtx(staff.id),
      {
        photoId: first?.id as string,
        action: "remove",
        reason: "Rights claim",
      },
    );
    expect(removed.status).toBe(200);
    const again = await saveEventPhotosCore(
      organizer.client,
      organizer.id,
      organizer.id,
      { eventId, photos: [photo(1)], rightsConfirmed: true },
    );
    expect(again.status).toBe(200);
    expect(await publicPhotos()).toEqual([]);

    const restored = await moderateEventPhotoCore(
      service as ServiceRoleClient,
      adminCtx(staff.id),
      {
        photoId: third?.id as string,
        action: "restore",
        reason: "Checked, fine",
      },
    );
    expect(restored.status).toBe(200);
    expect(await publicPhotos()).toEqual([`${photo(3).publicId}:past_edition`]);

    // Without the permission, nothing happens.
    const refused = await moderateEventPhotoCore(
      service as ServiceRoleClient,
      { ...adminCtx(staff.id), permissions: [] },
      {
        photoId: third?.id as string,
        action: "hide",
        reason: "No rights here",
      },
    );
    expect(refused.status).toBe(403);
  });
});
