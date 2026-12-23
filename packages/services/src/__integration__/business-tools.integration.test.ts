import type { AdminContext } from "@abonten/types/adminTypes";
import type { Database } from "@abonten/types/database.types";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
// Requires a local Supabase stack (npm run test:db:up at the repo root).
//
// The business tools (migration 20261223100000_business_tools,
// docs/architecture/business-tools.md) end to end through the real
// services, with Paystack's HTTP calls mocked:
//   - nothing of them is reachable from the apps (tables and functions are
//     service-role only);
//   - page links are https (a WhatsApp number becomes its wa.me link), only
//     who acts for a page may change it, and anyone may read it;
//   - an update reaches the account's followers as a notice, two a week are
//     free (BT10), and it shows under Updates until it is taken down;
//   - a sold-out event's waiting list: an organizer cannot wait for their
//     own event, the organizer sees how many wait (never who), and when
//     tickets come back the people waiting are told once;
//   - a paid boost is priced from the tier row, goes live on a verified
//     payment, shows as a Sponsored card to other people (never to its own
//     account), and a staff refund goes back through the provider and ends
//     the boost;
//   - a second boost of the same update starts when the first ends, and
//     refunding it before it starts takes its window away whole while the
//     first keeps running.
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { getTransactionDetailCore } from "../admin/finance/financeAdminCore";
import {
  listToolPurchasesAdminCore,
  refundToolPurchaseAdminCore,
} from "../admin/tools/toolsAdminCore";
import { setFollowCore } from "../content/followCore";
import { issueRefundCore } from "../organizer/issueRefundCore";
import { finalizePayment } from "../payments/finalizePayment";
import type { PaymentFulfillmentDeps } from "../payments/fulfillmentDeps";
import {
  deleteAnnouncementCore,
  getAnnouncementsManageCore,
  listUpdatesCore,
  postAnnouncementCore,
  sponsoredAnnouncementsCore,
} from "../tools/announcementsCore";
import { getPageExtrasCore, savePageExtrasCore } from "../tools/pageExtrasCore";
import { resetToolSettingsCache } from "../tools/toolProgram";
import {
  getToolPurchaseOptionsCore,
  startToolPurchaseCore,
} from "../tools/toolPurchaseCore";
import { recordToolRefundOutcome } from "../tools/toolRefunds";
import {
  getWaitlistOrganizerCore,
  getWaitlistStatusCore,
  joinWaitlistCore,
  leaveWaitlistCore,
  listWaitlistsOrganizerCore,
} from "../tools/waitlistCore";
import {
  type TestUser,
  createTestEventWithTicketType,
  createTestUser,
  deleteTestEvent,
  deleteTestUser,
  getServiceClient,
} from "./setupClient";

const paystack = vi.hoisted(() => ({
  verifyTransaction: vi.fn(),
  initializeTransaction: vi.fn(),
  refundTransaction: vi.fn(),
}));

vi.mock("../payments/providers/paystackApi", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  verifyTransaction: paystack.verifyTransaction,
  initializeTransaction: paystack.initializeTransaction,
  refundTransaction: paystack.refundTransaction,
}));

type SettingRow = Database["public"]["Tables"]["tool_program_setting"]["Row"];

const unused: PaymentFulfillmentDeps = {
  issueTickets: async () => ({ status: 500, message: "not used" }),
  activatePlacePromotion: async () => ({ status: 500, message: "not used" }),
  activateEventPromotion: async () => ({ status: 500, message: "not used" }),
};

describe("Business tools", () => {
  let service: ServiceRoleClient;
  let organizer: TestUser;
  let fan: TestUser;
  let stranger: TestUser;
  let staff: TestUser;
  let staffCtx: AdminContext;
  let originals: SettingRow[] = [];
  let methodId: string;
  let eventId: string;
  let ticketTypeId: string;
  const actor = (u: TestUser) => ({
    personId: u.id,
    accountId: u.id,
    placeIds: null,
  });

  beforeAll(async () => {
    service = getServiceClient() as unknown as ServiceRoleClient;
    [organizer, fan, stranger, staff] = await Promise.all([
      createTestUser(service),
      createTestUser(service),
      createTestUser(service),
      createTestUser(service),
    ]);
    staffCtx = {
      userId: staff.id,
      email: staff.email,
      roles: ["super_admin"],
      permissions: ["tools.view", "tools.manage"],
      reauthenticatedAt: Date.now(),
    };
    await service
      .from("user_info")
      .update({ country_code: "GH", full_name: "Tools Test Organizer" })
      .in("id", [organizer.id, fan.id, stranger.id]);

    const { data: settings } = await service
      .from("tool_program_setting")
      .select("*");
    originals = (settings ?? []) as SettingRow[];
    await service
      .from("tool_program_setting")
      .update({ enabled: true, audience: "all" })
      .in("tool", ["announcements", "waitlist", "page_extras", "paid_tools"]);
    resetToolSettingsCache();

    const { data: method } = await service
      .from("payment_method")
      .insert({
        user_id: organizer.id,
        method_type: "card",
        details: { brand: "visa", last4: "4081" },
        status: "active",
        is_default: true,
      })
      .select("id")
      .single();
    methodId = method?.id as string;

    const fixture = await createTestEventWithTicketType(
      service as never,
      organizer.id,
      { quantity: 10 },
    );
    eventId = fixture.eventId;
    ticketTypeId = fixture.ticketTypeId;

    const followed = await setFollowCore(service, fan.id, {
      targetKind: "organizer",
      targetId: organizer.id,
      following: true,
    });
    expect(followed.status, followed.message).toBe(200);
  }, 60_000);

  afterAll(async () => {
    for (const row of originals) {
      await service
        .from("tool_program_setting")
        .update({ enabled: row.enabled, audience: row.audience })
        .eq("tool", row.tool);
    }
    resetToolSettingsCache();
    const { data: purchases } = await service
      .from("tool_purchase")
      .select("id, transaction_id")
      .eq("account_id", organizer.id);
    const purchaseIds = (purchases ?? []).map((p) => p.id);
    if (purchaseIds.length) {
      await service
        .from("announcement_boost")
        .delete()
        .in("purchase_id", purchaseIds);
      await service
        .from("payment_attempt")
        .delete()
        .in("tool_purchase_id", purchaseIds);
      await service.from("tool_purchase").delete().in("id", purchaseIds);
      const txIds = (purchases ?? [])
        .map((p) => p.transaction_id)
        .filter((id): id is string => !!id);
      if (txIds.length) {
        await service.from("transaction").delete().in("id", txIds);
      }
    }
    await service.from("announcement").delete().eq("account_id", organizer.id);
    await service.from("page_link").delete().eq("owner_id", organizer.id);
    await service.from("page_faq").delete().eq("owner_id", organizer.id);
    await service.from("event_waitlist").delete().eq("event_id", eventId);
    await deleteTestEvent(service as never, eventId);
    await service.from("payment_method").delete().eq("id", methodId);
    await Promise.all(
      [organizer, fan, stranger, staff].map((u) =>
        deleteTestUser(service as never, u.id),
      ),
    );
  }, 60_000);

  beforeEach(() => {
    paystack.verifyTransaction.mockReset();
    paystack.initializeTransaction.mockReset();
    paystack.refundTransaction.mockReset();
    paystack.initializeTransaction.mockImplementation(
      async (_account: unknown, p: { reference: string }) => ({
        reference: p.reference,
        access_code: "test-access",
        authorization_url: "https://checkout.paystack.test/x",
      }),
    );
    paystack.refundTransaction.mockResolvedValue({ status: "pending" });
  });

  it("gives the apps no way in: every tool table is the service's", async () => {
    for (const table of [
      "tool_program_setting",
      "page_link",
      "page_faq",
      "announcement",
      "announcement_delivery",
      "announcement_boost",
      "tool_price_tier",
      "tool_purchase",
      "shop_feature",
      "event_waitlist",
      "event_waitlist_state",
      "event_waitlist_release",
    ] as const) {
      const read = await fan.client
        .from(table as never)
        .select("*")
        .limit(1);
      expect(read.data ?? [], `${table} readable`).toHaveLength(0);
      const write = await fan.client.from(table as never).insert({} as never);
      expect(write.error, `${table} writable`).not.toBeNull();
    }
  });

  it("keeps page links to https, lets only the page's account change them, and shows them to anyone", async () => {
    const saved = await savePageExtrasCore(service, actor(organizer), {
      ownerKind: "account",
      ownerId: organizer.id,
      links: [
        { label: "Website", url: "example.com/tickets" },
        { label: "WhatsApp", url: "+233 24 123 4567" },
      ],
      faqs: [
        { question: "Is there parking?", answer: "Yes, beside the gate." },
      ],
    });
    expect(saved.status, saved.message).toBe(200);

    const refused = await savePageExtrasCore(service, actor(organizer), {
      ownerKind: "account",
      ownerId: organizer.id,
      links: [{ label: "Old site", url: "http://example.com" }],
    });
    expect(refused.status).toBe(400);

    const notYours = await savePageExtrasCore(service, actor(stranger), {
      ownerKind: "account",
      ownerId: organizer.id,
      links: [],
    });
    expect(notYours.status).toBe(403);

    const read = await getPageExtrasCore(service, null, {
      ownerKind: "account",
      ownerId: organizer.id,
    });
    expect(read.status).toBe(200);
    if (read.status !== 200) return;
    expect(read.data.links).toEqual([
      { label: "Website", url: "https://example.com/tickets" },
      { label: "WhatsApp", url: "https://wa.me/233241234567" },
    ]);
    expect(read.data.faqs).toEqual([
      { question: "Is there parking?", answer: "Yes, beside the gate." },
    ]);
  });

  it("tells followers about an update, allows two free a week, and shows it under Updates", async () => {
    const first = await postAnnouncementCore(service, actor(organizer), {
      body: "Doors open at 7 tonight. Come early for the first set.",
    });
    expect(first.status, first.message).toBe(200);

    const { data: notices } = await service
      .from("notification")
      .select("type, data")
      .eq("user_id", fan.id)
      .eq("type", "announcement");
    expect(notices ?? []).toHaveLength(1);
    expect(
      (notices?.[0]?.data as { notice?: { id?: string } }).notice?.id,
    ).toBe("announcement_posted");

    const second = await postAnnouncementCore(service, actor(organizer), {
      body: "Parking is free on Saturday.",
    });
    expect(second.status, second.message).toBe(200);
    const third = await postAnnouncementCore(service, actor(organizer), {
      body: "One more thing.",
    });
    expect(third.status).toBe(409);

    const manage = await getAnnouncementsManageCore(service, actor(organizer));
    expect(manage.status).toBe(200);
    if (manage.status !== 200) return;
    expect(manage.data.items.length).toBe(2);

    const updates = await listUpdatesCore(service, null, {
      accountId: organizer.id,
    });
    expect(updates.status).toBe(200);
    if (updates.status !== 200) return;
    expect(updates.data.map((u) => u.body)).toContain(
      "Parking is free on Saturday.",
    );

    // Taken down: it stops showing; deleting does not give the week back.
    const parking = manage.data.items.find((i) => i.body.startsWith("Parking"));
    const removed = await deleteAnnouncementCore(service, actor(organizer), {
      id: parking?.id as string,
    });
    expect(removed.status, removed.message).toBe(200);
    const after = await listUpdatesCore(service, null, {
      accountId: organizer.id,
    });
    if (after.status !== 200) throw new Error("updates not read");
    expect(after.data.map((u) => u.body)).not.toContain(
      "Parking is free on Saturday.",
    );
    const stillLimited = await postAnnouncementCore(service, actor(organizer), {
      body: "Trying again after deleting.",
    });
    expect(stillLimited.status).toBe(409);
  });

  it("refuses a photo from someone else's folder", async () => {
    const res = await postAnnouncementCore(service, actor(stranger), {
      body: "Look at this.",
      photo: {
        publicId: `announcement_photos/${organizer.id}/stolen`,
        version: "1",
      },
    });
    expect(res.status).toBe(400);
  });

  it("runs a sold-out event's waiting list and tells the people waiting once", async () => {
    // Not sold out yet: nobody can join.
    const early = await joinWaitlistCore(service, fan.id, { eventId });
    expect(early.status).toBe(409);

    await service
      .from("ticket_type")
      .update({ quantity: 0 })
      .eq("id", ticketTypeId);

    const own = await joinWaitlistCore(service, organizer.id, { eventId });
    expect(own.status).toBe(409);

    const joined = await joinWaitlistCore(service, fan.id, { eventId });
    expect(joined.status, joined.message).toBe(200);
    if (joined.status !== 200) return;
    expect(joined.data.joined).toBe(true);
    expect(joined.data.position).toBe(1);

    const stranger1 = await joinWaitlistCore(service, stranger.id, { eventId });
    expect(stranger1.status, stranger1.message).toBe(200);
    const left = await leaveWaitlistCore(service, stranger.id, { eventId });
    expect(left.status).toBe(200);

    const seen = await getWaitlistStatusCore(service, null, { eventId });
    expect(seen.status).toBe(200);
    if (seen.status !== 200) return;
    expect(seen.data.waiting).toBe(1);
    expect(seen.data.joined).toBe(false);

    const organizerView = await getWaitlistOrganizerCore(
      service,
      actor(organizer),
      { eventId },
    );
    expect(organizerView.status).toBe(200);
    if (organizerView.status !== 200) return;
    expect(organizerView.data.waiting).toBe(1);
    const notTheirs = await getWaitlistOrganizerCore(service, actor(stranger), {
      eventId,
    });
    expect(notTheirs.status).toBe(404);
    const list = await listWaitlistsOrganizerCore(service, actor(organizer));
    expect(list.status).toBe(200);
    if (list.status !== 200) return;
    expect(list.data.find((e) => e.eventId === eventId)).toMatchObject({
      waiting: 1,
      soldOut: true,
    });

    // The job sees it sold out, then the organizer adds tickets.
    await service.rpc("event_waitlist_dispatch");
    await service
      .from("ticket_type")
      .update({ quantity: 5 })
      .eq("id", ticketTypeId);
    await service.rpc("event_waitlist_dispatch");
    await service.rpc("event_waitlist_dispatch");

    const { data: told } = await service
      .from("notification")
      .select("data")
      .eq("user_id", fan.id)
      .eq("type", "waitlist_release");
    expect(told ?? []).toHaveLength(1);
    const { data: strangerTold } = await service
      .from("notification")
      .select("id")
      .eq("user_id", stranger.id)
      .eq("type", "waitlist_release");
    expect(strangerTold ?? []).toHaveLength(0);
  }, 60_000);

  it("sells a boost from the tier price, shows it as Sponsored to others, and refunds it through the provider", async () => {
    // A fresh week for the boosted update.
    await service
      .from("announcement")
      .update({
        created_at: new Date(Date.now() - 8 * 86_400_000).toISOString(),
      })
      .eq("account_id", organizer.id);
    const posted = await postAnnouncementCore(service, actor(organizer), {
      body: "Our biggest night of the year is this Friday.",
    });
    expect(posted.status, posted.message).toBe(200);
    if (posted.status !== 200) return;
    const announcement = posted.data.items.find((i) =>
      i.body.startsWith("Our biggest night"),
    );
    expect(announcement).toBeTruthy();

    const options = await getToolPurchaseOptionsCore(
      service,
      actor(organizer),
      {
        kind: "announcement_boost",
        subjectId: announcement?.id as string,
        platform: "web",
      },
    );
    expect(options.status, options.message).toBe(200);
    if (options.status !== 200) return;
    const tier = options.data.tiers.find((t) => t.days === 3);
    expect(tier).toBeTruthy();

    const notOnIphone = await getToolPurchaseOptionsCore(
      service,
      actor(organizer),
      {
        kind: "announcement_boost",
        subjectId: announcement?.id as string,
        platform: "ios",
      },
    );
    expect(notOnIphone.status === 200 && notOnIphone.data.purchasable).toBe(
      false,
    );

    const started = await startToolPurchaseCore(
      organizer.client,
      actor(organizer),
      organizer.email,
      {
        kind: "announcement_boost",
        subjectId: announcement?.id as string,
        tierId: tier?.id as number,
        paymentMethodId: methodId,
        platform: "web",
      },
      (purchaseId, attemptId) =>
        `https://example.test/tools/purchases?purchase=${purchaseId}&attempt=${attemptId}`,
    );
    expect(started.status, started.message).toBe(200);
    if (started.status !== 200) return;
    expect(started.data.totalMinor).toBe(tier?.priceMinor);

    paystack.verifyTransaction.mockResolvedValueOnce({
      id: Math.floor(Math.random() * 1e9),
      status: "success",
      reference: started.data.payment.reference,
      amount: started.data.totalMinor,
      currency: "GHS",
      gateway_response: "Approved",
      fees: 50,
      paid_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      channel: "card",
      customer: { email: organizer.email },
      authorization: { signature: `SIG_${crypto.randomUUID()}`, last4: "4081" },
    });
    const result = await finalizePayment(started.data.attemptId, unused);
    expect(result.status).toBe("succeeded");

    const { data: purchase } = await service
      .from("tool_purchase")
      .select("status, transaction_id, ends_at")
      .eq("id", started.data.purchaseId)
      .single();
    expect(purchase?.status).toBe("paid");
    expect(purchase?.transaction_id).toBeTruthy();

    const seen = await sponsoredAnnouncementsCore(service, fan.id, {
      countryCode: "GH",
    });
    expect(seen.status).toBe(200);
    if (seen.status !== 200) return;
    expect(seen.data.map((s) => s.id)).toContain(announcement?.id);
    const ownView = await sponsoredAnnouncementsCore(service, organizer.id, {
      countryCode: "GH",
    });
    if (ownView.status !== 200) throw new Error("sponsored not read");
    expect(ownView.data.map((s) => s.id)).not.toContain(announcement?.id);

    // The ticket refund refuses a tool payment; Admin's transaction page
    // points to the purchase instead.
    const viaTickets = await issueRefundCore(
      service,
      purchase?.transaction_id as string,
    );
    expect(viaTickets.status).toBe(409);
    expect(paystack.refundTransaction).not.toHaveBeenCalled();
    const detail = await getTransactionDetailCore(
      service,
      { ...staffCtx, permissions: ["transactions.view"] },
      purchase?.transaction_id as string,
    );
    expect(detail.status === 200 && detail.data?.ownRefund).toEqual({
      kind: "tool_purchase",
      id: started.data.purchaseId,
    });

    // Staff refund it: the provider is asked, then its webhook confirms.
    const refund = await refundToolPurchaseAdminCore(service, staffCtx, {
      purchaseId: started.data.purchaseId,
      reason: "Posted to the wrong area",
    });
    expect(refund.status, refund.message).toBe(200);
    expect(paystack.refundTransaction).toHaveBeenCalledTimes(1);
    const outcome = await recordToolRefundOutcome(service, {
      transactionId: purchase?.transaction_id as string,
      outcome: "processed",
      detail: null,
    });
    expect(outcome).toBe("matched");

    const { data: refunded } = await service
      .from("tool_purchase")
      .select("status, refund_status")
      .eq("id", started.data.purchaseId)
      .single();
    expect(refunded?.refund_status).toBe("refunded");
    expect(refunded?.status).toBe("refunded");

    const afterRefund = await sponsoredAnnouncementsCore(service, fan.id, {
      countryCode: "GH",
    });
    if (afterRefund.status !== 200) throw new Error("sponsored not read");
    expect(afterRefund.data.map((s) => s.id)).not.toContain(announcement?.id);

    const staffList = await listToolPurchasesAdminCore(service, staffCtx, {
      view: "refunds",
    });
    expect(staffList.status).toBe(200);
  }, 60_000);

  it("queues a second boost after the first and refunds it before it starts", async () => {
    // The earlier tests used up this hour's posting limit (5 an hour).
    await service
      .from("rate_limit_bucket")
      .delete()
      .eq("key", `announcement:${organizer.id}`);
    await service
      .from("announcement")
      .update({
        created_at: new Date(Date.now() - 8 * 86_400_000).toISOString(),
      })
      .eq("account_id", organizer.id);
    const posted = await postAnnouncementCore(service, actor(organizer), {
      body: "Two weekends of late shows, starting Friday.",
    });
    expect(posted.status, posted.message).toBe(200);
    if (posted.status !== 200) return;
    const announcementId = posted.data.items.find((i) =>
      i.body.startsWith("Two weekends"),
    )?.id as string;
    expect(announcementId).toBeTruthy();

    const options = await getToolPurchaseOptionsCore(
      service,
      actor(organizer),
      {
        kind: "announcement_boost",
        subjectId: announcementId,
        platform: "web",
      },
    );
    if (options.status !== 200) throw new Error("no options");
    const tier = options.data.tiers.find((t) => t.days === 3);

    const buy = async () => {
      const started = await startToolPurchaseCore(
        organizer.client,
        actor(organizer),
        organizer.email,
        {
          kind: "announcement_boost",
          subjectId: announcementId,
          tierId: tier?.id as number,
          paymentMethodId: methodId,
          platform: "web",
        },
        (purchaseId, attemptId) =>
          `https://example.test/tools/purchases?purchase=${purchaseId}&attempt=${attemptId}`,
      );
      expect(started.status, started.message).toBe(200);
      if (started.status !== 200) throw new Error("not started");
      paystack.verifyTransaction.mockResolvedValueOnce({
        id: Math.floor(Math.random() * 1e9),
        status: "success",
        reference: started.data.payment.reference,
        amount: started.data.totalMinor,
        currency: "GHS",
        gateway_response: "Approved",
        fees: 50,
        paid_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
        channel: "card",
        customer: { email: organizer.email },
        authorization: {
          signature: `SIG_${crypto.randomUUID()}`,
          last4: "4081",
        },
      });
      const result = await finalizePayment(started.data.attemptId, unused);
      expect(result.status).toBe("succeeded");
      return started.data.purchaseId;
    };

    const first = await buy();
    const second = await buy();
    const { data: windows } = await service
      .from("announcement_boost")
      .select("purchase_id, starts_at, ends_at")
      .eq("announcement_id", announcementId);
    const firstWindow = windows?.find((w) => w.purchase_id === first);
    const secondWindow = windows?.find((w) => w.purchase_id === second);
    expect(firstWindow && secondWindow).toBeTruthy();
    expect(new Date(secondWindow?.starts_at as string).getTime()).toBe(
      new Date(firstWindow?.ends_at as string).getTime(),
    );

    const refund = await refundToolPurchaseAdminCore(service, staffCtx, {
      purchaseId: second,
      reason: "Bought twice by mistake",
    });
    expect(refund.status, refund.message).toBe(200);

    const { data: left } = await service
      .from("announcement_boost")
      .select("purchase_id")
      .eq("announcement_id", announcementId);
    expect((left ?? []).map((w) => w.purchase_id)).toEqual([first]);
    const { data: secondRow } = await service
      .from("tool_purchase")
      .select("refund_status, starts_at, ends_at")
      .eq("id", second)
      .single();
    expect(secondRow?.refund_status).not.toBe("none");
    expect(secondRow?.ends_at).toBe(secondRow?.starts_at);

    const seen = await sponsoredAnnouncementsCore(service, fan.id, {
      countryCode: "GH",
    });
    if (seen.status !== 200) throw new Error("sponsored not read");
    expect(seen.data.map((x) => x.id)).toContain(announcementId);
  }, 60_000);
});
