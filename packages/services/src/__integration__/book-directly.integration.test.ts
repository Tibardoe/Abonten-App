import type { Database } from "@abonten/types/database.types";
import type { SupabaseClient } from "@supabase/supabase-js";
// Requires a local Supabase stack (npm run test:db:up at the repo root).
//
// Book directly with the organiser (migration 20261203100000,
// docs/architecture/book-directly.md):
//   1. a listing booked with the organiser carries its "from" price in every
//      list, search result and price filter, never "free";
//   2. the database never lets it sell on Abonten as well (no ticket types,
//      no registration, link and price together, https only);
//   3. the ticket editor switches a listing to it and back, before anyone
//      holds a ticket.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { postEventCore } from "../events/postEventCore";
import { updateEventTicketTypesCore } from "../events/updateEventTicketTypesCore";
import {
  type TestUser,
  createSessionClient,
  createTestUser,
  deleteTestUser,
  getServiceClient,
} from "./setupClient";

// A spot of its own, so no other suite's listings are in these lists.
const LAT = 5.9312;
const LNG = -0.9871;
const TOKEN = `bkd${Date.now().toString(36).slice(-5)}`;

describe("book directly with the organiser", () => {
  let service: SupabaseClient<Database>;
  let organizer: TestUser;
  let organizerSession: SupabaseClient<Database>;
  const eventIds: string[] = [];

  async function makeEvent(opts: {
    title: string;
    booking?: { url: string; priceFrom: number } | null;
    tickets?: boolean;
  }): Promise<string> {
    const startsAt = new Date(Date.now() + 5 * 86_400_000);
    const { data, error } = await service.rpc("create_event", {
      p_client_request_id: crypto.randomUUID(),
      p_organizer_id: organizer.id,
      p_title: opts.title,
      p_slug: `${TOKEN}-${crypto.randomUUID()}`,
      p_description:
        "An integration test event with a long enough description to count as complete.",
      p_event_code: crypto.randomUUID().slice(0, 8).toUpperCase(),
      p_event_category: "Music & Concerts",
      p_event_type: ["Live Concerts"],
      p_latitude: LAT,
      p_longitude: LNG,
      p_address: { full_address: "Test spot, Ghana" },
      p_capacity: opts.booking ? null : 100,
      p_website_url: null,
      p_flyer_public_id: "test/flyer",
      p_flyer_version: "1",
      p_starts_at: startsAt.toISOString(),
      p_ends_at: new Date(startsAt.getTime() + 4 * 3_600_000).toISOString(),
      // Asked for, and refused by the guard for a book-directly listing.
      p_require_registration: true,
      p_featured: false,
      p_specific_dates: null,
      p_ticket_types: opts.tickets
        ? [
            {
              type: "General",
              price: 40,
              currency: "GHS",
              quantity: 20,
              available_from: null,
              available_until: null,
            },
          ]
        : null,
      p_promo_codes: null,
      p_receiving_account: null,
      p_place_id: null,
      p_booking_url: opts.booking?.url ?? null,
      p_booking_price_from: opts.booking?.priceFrom ?? null,
    } as unknown as Database["public"]["Functions"]["create_event"]["Args"]);
    if (error || !data) throw new Error(`create_event: ${error?.message}`);
    const id = data as unknown as string;
    eventIds.push(id);
    return id;
  }

  async function listed(args: {
    p_min_price?: number;
    p_max_price?: number;
  }): Promise<Map<string, number | null>> {
    const { data, error } = await service.rpc("get_filtered_events", {
      p_user_lat: LAT,
      p_user_lng: LNG,
      p_max_distance_km: 2,
      p_page_size: 50,
      ...args,
    } as never);
    if (error) throw new Error(error.message);
    return new Map(
      ((data ?? []) as { id: string; min_price: number | null }[]).map((r) => [
        r.id,
        r.min_price == null ? null : Number(r.min_price),
      ]),
    );
  }

  async function searched(args: {
    p_min_price?: number;
    p_max_price?: number;
  }): Promise<Map<string, number | null>> {
    const { data, error } = await service.rpc("search_events", {
      p_query: TOKEN,
      p_page_size: 50,
      ...args,
    } as never);
    if (error) throw new Error(error.message);
    return new Map(
      ((data ?? []) as { id: string; min_price: number | null }[]).map((r) => [
        r.id,
        r.min_price == null ? null : Number(r.min_price),
      ]),
    );
  }

  let priced: string;
  let free: string;

  beforeAll(async () => {
    service = getServiceClient();
    organizer = await createTestUser(service);
    organizerSession = await createSessionClient(organizer);
    priced = await makeEvent({
      title: `${TOKEN} Detty December Tour`,
      booking: { url: "https://tours.example.com/book", priceFrom: 120 },
    });
    free = await makeEvent({
      title: `${TOKEN} Beach Clean Up`,
      booking: { url: "https://wa.me/233200000000", priceFrom: 0 },
    });
  });

  afterAll(async () => {
    if (eventIds.length) {
      await service.from("ticket_type").delete().in("event_id", eventIds);
      await service.from("event").delete().in("id", eventIds);
    }
    await deleteTestUser(service, organizer.id);
  });

  it("is stored with its link and price, no registration and no capacity", async () => {
    const { data } = await service
      .from("event")
      .select("booking_url, booking_price_from, require_registration, capacity")
      .eq("id", priced)
      .single();
    expect(data?.booking_url).toBe("https://tours.example.com/book");
    expect(Number(data?.booking_price_from)).toBe(120);
    expect(data?.require_registration).toBe(false);
    expect(data?.capacity).toBeNull();
  });

  it("lists with its from price and answers price filters by it", async () => {
    const all = await listed({});
    expect(all.get(priced)).toBe(120);
    expect(all.get(free)).toBe(0);

    const freeOnly = await listed({ p_max_price: 0 });
    expect(freeOnly.has(priced)).toBe(false);
    expect(freeOnly.has(free)).toBe(true);

    expect(
      (await listed({ p_min_price: 100, p_max_price: 150 })).has(priced),
    ).toBe(true);
    expect((await listed({ p_min_price: 200 })).has(priced)).toBe(false);
  });

  it("is found by search with the same price", async () => {
    const all = await searched({});
    expect(all.get(priced)).toBe(120);
    const freeOnly = await searched({ p_max_price: 0 });
    expect(freeOnly.has(priced)).toBe(false);
    expect(freeOnly.has(free)).toBe(true);
  });

  it("never sells on Abonten as well", async () => {
    const { error } = await service.from("ticket_type").insert({
      event_id: priced,
      type: "General",
      price: 50,
      currency: "GHS",
      quantity: 10,
    } as never);
    expect(error?.code).toBe("23514");

    // Also from the organizer's own session (the guards see the event
    // whoever writes), and no promo code to discount a ticket not sold here.
    const own = await organizerSession.from("ticket_type").insert({
      event_id: priced,
      type: "General",
      price: 50,
      currency: "GHS",
      quantity: 10,
    } as never);
    expect(own.error).not.toBeNull();
    const promo = await organizerSession.from("promo_code").insert({
      event_id: priced,
      promo_code: "DIRECT",
      discount_percentage: 10,
      max_uses: 5,
      expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      is_active: true,
    } as never);
    expect(promo.error?.message).toMatch(/booked directly with the organizer/);

    const withTickets = await makeEvent({
      title: `${TOKEN} Sells Here`,
      tickets: true,
    });
    const { error: switchError } = await service
      .from("event")
      .update({
        booking_url: "https://example.com/book",
        booking_price_from: 10,
      })
      .eq("id", withTickets);
    expect(switchError?.code).toBe("23514");
  });

  it("keeps the link and price together, and the link on https", async () => {
    const noPrice = await service
      .from("event")
      .update({ booking_price_from: null })
      .eq("id", priced);
    expect(noPrice.error?.code).toBe("23514");
    const http = await service
      .from("event")
      .update({ booking_url: "http://example.com/book" })
      .eq("id", priced);
    expect(http.error?.code).toBe("23514");
  });

  it("switches a listing to booking with the organiser and back, before any sale", async () => {
    const id = await makeEvent({ title: `${TOKEN} Switcher`, tickets: true });

    const toDirect = await updateEventTicketTypesCore(
      organizerSession,
      organizer.id,
      {
        eventId: id,
        currency: "GHS",
        freeEvent: false,
        singleTicket: null,
        multipleTickets: [],
        bookDirectly: { url: "example.com/tickets", priceFrom: 75 },
      },
    );
    expect(toDirect.status).toBe(200);
    const direct = await service
      .from("event")
      .select("booking_url, booking_price_from, capacity, ticket_type(id)")
      .eq("id", id)
      .single();
    expect(direct.data?.booking_url).toBe("https://example.com/tickets");
    expect(Number(direct.data?.booking_price_from)).toBe(75);
    expect(direct.data?.capacity).toBeNull();
    expect(direct.data?.ticket_type).toEqual([]);

    const back = await updateEventTicketTypesCore(
      organizerSession,
      organizer.id,
      {
        eventId: id,
        currency: "GHS",
        freeEvent: false,
        singleTicket: { price: 60, quantity: null },
        multipleTickets: [],
      },
    );
    expect(back.status).toBe(200);
    const selling = await service
      .from("event")
      .select("booking_url, booking_price_from, ticket_type(price)")
      .eq("id", id)
      .single();
    expect(selling.data?.booking_url).toBeNull();
    expect(selling.data?.booking_price_from).toBeNull();
    expect(selling.data?.ticket_type?.map((t) => Number(t.price))).toEqual([
      60,
    ]);
  });

  it("is created through the service like any listing, and refused with tickets", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = process.env.SUPABASE_TEST_URL;
    process.env.SUPABASE_SERVICE_ROLE_KEY =
      process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
    const start = new Date(Date.now() + 3 * 86_400_000);
    const base = {
      title: `${TOKEN} Service Created`,
      description: "Created by the book directly suite through postEventCore.",
      category: "Music & Concerts",
      types: ["Live Concerts"],
      address: "Independence Avenue, Accra",
      addressDetails: { country_code: "GH", city: "Accra" },
      latitude: 5.5566,
      longitude: -0.1969,
      capacity: null,
      requireRegistration: false,
      startsAt: start.toISOString(),
      endsAt: new Date(start.getTime() + 3 * 3_600_000).toISOString(),
      singleTicket: null,
      flyerPublicId: "test/flyer",
      flyerVersion: "1",
    };

    const created = await postEventCore(organizer.client, organizer.id, {
      ...base,
      clientRequestId: crypto.randomUUID(),
      bookDirectly: { url: "wa.me/233200000000", priceFrom: 99.999 },
    });
    expect(created.status, created.message).toBe(200);
    if (created.status !== 200) return;
    eventIds.push(created.eventId);
    const { data } = await service
      .from("event")
      .select("booking_url, booking_price_from, status, ticket_type(id)")
      .eq("id", created.eventId)
      .single();
    expect(data?.booking_url).toBe("https://wa.me/233200000000");
    // Rounded with the currency's precision (GHS: 2 places).
    expect(Number(data?.booking_price_from)).toBe(100);
    expect(data?.status).toBe("published");
    expect(data?.ticket_type).toEqual([]);

    const both = await postEventCore(organizer.client, organizer.id, {
      ...base,
      clientRequestId: crypto.randomUUID(),
      singleTicket: { price: 20, quantity: 10 },
      bookDirectly: { url: "example.com/book", priceFrom: 20 },
    });
    expect(both.status).toBe(400);
  });

  it("refuses a link it cannot use, in the organiser's words", async () => {
    const id = await makeEvent({ title: `${TOKEN} Bad Link`, tickets: true });
    const res = await updateEventTicketTypesCore(
      organizerSession,
      organizer.id,
      {
        eventId: id,
        currency: "GHS",
        freeEvent: false,
        singleTicket: null,
        multipleTickets: [],
        bookDirectly: { url: "not a link", priceFrom: 10 },
      },
    );
    expect(res.status).toBe(400);
    expect(res.message.length).toBeGreaterThan(0);
  });
});
