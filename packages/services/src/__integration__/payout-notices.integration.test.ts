import type { Database } from "@abonten/types/database.types";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import type { SupabaseClient } from "@supabase/supabase-js";
// Requires a local Supabase stack (npm run test:db:up at the repo root).
//
// Payout notices (migration 20261212100000, docs/architecture/
// payout-notices.md): an organizer is told when an event's ticket money is
// ready to withdraw (48 hours after it ends), reminded 7 and 30 days later
// while it waits, and told what became of every payout; finance staff are
// told when one is asked for. The job takes the time as a parameter, so the
// clock is moved instead of waited for.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  type MoneyEmail,
  deliverQueuedNotificationsCore,
} from "../notifications/deliveryCore";
import {
  answerTeamInviteCore,
  createTeamCore,
  inviteTeamMemberCore,
} from "../teams/teamCore";
import { resetTeamSettingsCache } from "../teams/teamProgram";
import {
  type TestUser,
  createTestEventWithTicketType,
  createTestUser,
  deleteTestEvent,
  deleteTestUser,
  getServiceClient,
} from "./setupClient";

type Notice = {
  id: string;
  type: string;
  title: string;
  data: { kind?: string; team_id?: string; notice?: { params?: object } };
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const noText = { canTextNumber: async () => false };

describe("payout notices", () => {
  let service: SupabaseClient<Database>;
  let svc: ServiceRoleClient;
  let buyer: TestUser;
  const users: TestUser[] = [];
  const events: string[] = [];
  const accounts: string[] = [];

  process.env.NEXT_PUBLIC_SUPABASE_URL = process.env.SUPABASE_TEST_URL;
  process.env.SUPABASE_SERVICE_ROLE_KEY =
    process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;

  async function person(): Promise<TestUser> {
    const u = await createTestUser(service);
    users.push(u);
    accounts.push(u.id);
    await service
      .from("user_info")
      .update({ username: `pn_${u.id.slice(0, 8)}`, full_name: "Pay Person" })
      .eq("id", u.id);
    return u;
  }

  /** An event of `account` that ended at `endsAt`, with `amount` earned. */
  async function soldEvent(
    account: string,
    endsAt: Date,
    amount: number,
  ): Promise<string> {
    const { eventId, ticketTypeId } = await createTestEventWithTicketType(
      service,
      account,
      { quantity: 10, price: amount },
    );
    events.push(eventId);
    const startsAt = new Date(endsAt.getTime() - 3 * HOUR).toISOString();
    await service
      .from("event")
      .update({ starts_at: startsAt, ends_at: endsAt.toISOString() })
      .eq("id", eventId);
    await service
      .from("event_occurrence")
      .update({ starts_at: startsAt, ends_at: endsAt.toISOString() })
      .eq("event_id", eventId);
    const { data: checkout, error: checkoutError } = await service
      .from("ticket_checkout")
      .insert({
        user_id: buyer.id,
        event_id: eventId,
        ticket_type_id: ticketTypeId,
        quantity: 1,
        unit_price: amount,
        total_price: amount,
        status: "paid",
      })
      .select("id")
      .single();
    if (checkoutError || !checkout) throw new Error(checkoutError?.message);
    const { error } = await service.from("organizer_ledger_entry").insert({
      organizer_id: account,
      event_id: eventId,
      ticket_checkout_id: checkout.id,
      entry_type: "earning",
      amount,
      gross_amount: amount,
      fee_amount: 0,
      currency: "GHS",
    });
    if (error) throw new Error(error.message);
    return eventId;
  }

  /** The first moment at `hour`:00 UTC (Accra time) at or after `from`. */
  function nextAt(from: Date, hour: number): Date {
    const d = new Date(from);
    d.setUTCMinutes(0, 0, 0);
    if (d.getTime() < from.getTime()) d.setUTCHours(d.getUTCHours() + 1);
    while (d.getUTCHours() !== hour) d.setUTCHours(d.getUTCHours() + 1);
    return d;
  }

  async function run(at: Date) {
    const { data, error } = await service.rpc("payout_notices_run", {
      p_now: at.toISOString(),
    });
    if (error) throw new Error(error.message);
    return data as Record<string, number>;
  }

  async function notices(userId: string): Promise<Notice[]> {
    const { data } = await service
      .from("notification")
      .select("id, type, title, data")
      .eq("user_id", userId)
      .like("type", "payout_%")
      .order("created_at");
    return (data ?? []) as Notice[];
  }

  const paramsOf = (n: Notice) =>
    (n.data.notice?.params ?? {}) as Record<string, unknown>;

  beforeAll(async () => {
    service = getServiceClient();
    svc = service as unknown as ServiceRoleClient;
    buyer = await createTestUser(service);
    users.push(buyer);
  });

  afterAll(async () => {
    await service
      .from("team_program_setting")
      .update({ enabled: false })
      .eq("id", 1);
    resetTeamSettingsCache();
    await service
      .from("organizer_ledger_entry")
      .delete()
      .in("organizer_id", accounts);
    await service.from("payout").delete().in("organizer_id", accounts);
    await service.from("payout_account").delete().in("organizer_id", accounts);
    await service.from("ticket_checkout").delete().in("event_id", events);
    await Promise.all(events.map((id) => deleteTestEvent(service, id)));
    await service.from("notification").delete().in("user_id", accounts);
    await Promise.all(users.map((u) => deleteTestUser(service, u.id)));
  });

  it("tells an organizer once, in the daytime, when their money is ready", async () => {
    const organizer = await person();
    const ended = new Date(Date.now() - 3 * DAY);
    await soldEvent(organizer.id, ended, 300);
    const settled = new Date(ended.getTime() + 48 * HOUR);

    // Ready at night: nothing is sent until the morning.
    await run(nextAt(settled, 2));
    expect(await notices(organizer.id)).toEqual([]);

    const morning = nextAt(settled, 10);
    await run(morning);
    const [ready, ...more] = await notices(organizer.id);
    expect(more).toEqual([]);
    expect(ready.type).toBe("payout_funds_ready");
    expect(ready.title).toBe("GH₵ 300.00 is ready to withdraw");
    expect(ready.data.kind).toBe("payout");
    expect(paramsOf(ready)).toMatchObject({
      amountMinor: 30000,
      availableMinor: 30000,
      currency: "GHS",
      others: 0,
      hasAccount: "no",
      team: null,
    });

    // A push and an email, the email never held behind the 12-hour gap.
    const { data: deliveries } = await service
      .from("notification_delivery")
      .select("channel, source")
      .eq("notification_id", ready.id)
      .order("channel");
    expect(deliveries).toEqual([
      { channel: "email", source: "money" },
      { channel: "push", source: "app" },
    ]);

    // Announced once.
    await run(new Date(morning.getTime() + 2 * HOUR));
    expect(await notices(organizer.id)).toHaveLength(1);

    // Reminded after 7 days and after 30, then never again.
    await run(new Date(morning.getTime() + 7 * DAY));
    await run(new Date(morning.getTime() + 8 * DAY));
    await run(new Date(morning.getTime() + 30 * DAY));
    await run(new Date(morning.getTime() + 30 * DAY + HOUR));
    const all = await notices(organizer.id);
    expect(all.map((n) => n.type)).toEqual([
      "payout_funds_ready",
      "payout_funds_reminder",
      "payout_funds_reminder",
    ]);
    expect(all[1].title).toBe("GH₵ 300.00 is waiting for you");
  });

  it("sends the email when due even right after another email", async () => {
    const organizer = await person();
    const ended = new Date(Date.now() - 3 * DAY);
    await soldEvent(organizer.id, ended, 120);
    await run(nextAt(new Date(ended.getTime() + 48 * HOUR), 11));
    const [ready] = await notices(organizer.id);

    // A reward email went out an hour ago.
    const { data: other } = await service
      .from("notification")
      .insert({ user_id: organizer.id, type: "reward_available", title: "x" })
      .select("id")
      .single();
    await service.from("notification_delivery").insert({
      notification_id: (other as { id: string }).id,
      user_id: organizer.id,
      channel: "email",
      source: "rewards",
      status: "sent",
      finished_at: new Date(Date.now() - HOUR).toISOString(),
    });

    const sendMoneyEmail = vi.fn(async (_: MoneyEmail) => ({
      ok: true as const,
    }));
    await deliverQueuedNotificationsCore({
      sendEmail: async () => ({ ok: true }),
      sendMoneyEmail,
      sendPush: async () => "sent",
    });
    const mine = sendMoneyEmail.mock.calls
      .map(([email]) => email)
      .filter((email) => email.userId === organizer.id);
    expect(mine).toEqual([
      expect.objectContaining({
        to: organizer.email,
        notificationId: ready.id,
        title: "GH₵120.00 is ready to withdraw",
        body: "From Integration Test Event. Add where it should go in Finances, then request it.",
        team: null,
      }),
    ]);
  });

  it("waits for the rest of a run of shows, then tells it all at once", async () => {
    const organizer = await person();
    const first = new Date(Date.now() - 4 * DAY);
    const second = new Date(first.getTime() + 24 * HOUR);
    await soldEvent(organizer.id, first, 200);
    await soldEvent(organizer.id, second, 100);

    const out = await run(nextAt(new Date(first.getTime() + 48 * HOUR), 10));
    expect(out.held).toBeGreaterThanOrEqual(1);
    expect(await notices(organizer.id)).toEqual([]);

    await run(nextAt(new Date(second.getTime() + 48 * HOUR), 10));
    const [ready, ...more] = await notices(organizer.id);
    expect(more).toEqual([]);
    expect(paramsOf(ready)).toMatchObject({ amountMinor: 30000, others: 1 });
  });

  it("stops reminding once a payout is asked for, and tells what became of it", async () => {
    const organizer = await person();
    const ended = new Date(Date.now() - 3 * DAY);
    await soldEvent(organizer.id, ended, 500);
    const morning = nextAt(new Date(ended.getTime() + 48 * HOUR), 10);
    await run(morning);

    const { data: account } = await service
      .from("payout_account")
      .insert({
        country_code: "GH",
        currency: "GHS",
        organizer_id: organizer.id,
        account_type: "mobile_money",
        provider: "MTN",
        account_holder_name: "Pay Person",
        account_number: "0241234567",
        status: "active",
        is_default: true,
      })
      .select("id")
      .single();
    const payoutOf = async (amount: number) => {
      const { data, error } = await service
        .from("payout")
        .insert({
          organizer_id: organizer.id,
          payout_account_id: (account as { id: string }).id,
          amount,
          currency: "GHS",
          status: "processing",
          reference: `PO-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
          requested_at: new Date(morning.getTime() + DAY).toISOString(),
          created_at: new Date(morning.getTime() + DAY).toISOString(),
          requested_by: organizer.id,
        })
        .select("id, reference")
        .single();
      if (error || !data) throw new Error(error?.message);
      return data as { id: string; reference: string };
    };
    const sent = await payoutOf(300);
    const failed = await payoutOf(200);

    // Staff hear about both requests, once.
    const { data: claimed } = await service.rpc("payout_staff_alert_claim", {
      p_limit: 50,
    });
    const ours = (claimed ?? []).filter((c) =>
      [sent.id, failed.id].includes(c.payout_id),
    );
    expect(ours).toHaveLength(2);
    expect(ours[0]).toMatchObject({ provider: "MTN", last4: "4567" });
    await service.rpc("payout_staff_alert_finish", {
      p_ids: ours.map((c) => c.payout_id),
      p_sent: true,
    });
    const { data: again } = await service.rpc("payout_staff_alert_claim", {
      p_limit: 50,
    });
    expect(
      (again ?? []).filter((c) => [sent.id, failed.id].includes(c.payout_id)),
    ).toEqual([]);

    // No reminder: a payout was asked for after the notice.
    await run(new Date(morning.getTime() + 7 * DAY));

    const settle = async (id: string, status: string) => {
      const { error } = await service.rpc("admin_settle_payout", {
        p_payout_id: id,
        p_status: status,
        p_failure_reason: status === "failed" ? "Wrong number" : null,
      } as never);
      if (error) throw new Error(error.message);
    };
    await settle(sent.id, "completed");
    await settle(failed.id, "failed");

    const all = await notices(organizer.id);
    expect(all.map((n) => n.type)).toEqual([
      "payout_funds_ready",
      "payout_sent",
      "payout_failed",
    ]);
    expect(all[1].title).toBe("We sent you GH₵ 300.00");
    expect(paramsOf(all[1])).toMatchObject({
      amountMinor: 30000,
      provider: "MTN",
      last4: "4567",
      reference: sent.reference,
    });
    expect(all[2].title).toBe("Your payout of GH₵ 200.00 didn't go through");
  });

  it("tells a team's Owners and Finance, never its other members", async () => {
    await service
      .from("team_program_setting")
      .update({ enabled: true, audience: "all" })
      .eq("id", 1);
    resetTeamSettingsCache();
    const [owner, finance, content] = await Promise.all([
      person(),
      person(),
      person(),
    ]);
    const made = await createTeamCore(svc, owner.id, {
      adult: true,
      name: "Pay Crew",
      username: `pnt_${crypto.randomUUID().slice(0, 8)}`,
    });
    if (made.status !== 200) throw new Error(made.message);
    const teamId = made.data.id;
    accounts.push(teamId);
    for (const [who, role] of [
      [finance, "finance"],
      [content, "content"],
    ] as const) {
      const invited = await inviteTeamMemberCore(
        svc,
        owner.id,
        {
          teamId,
          role,
          target: { kind: "username", username: `pn_${who.id.slice(0, 8)}` },
        },
        noText,
      );
      if (invited.status !== 200) throw new Error(invited.message);
      const joined = await answerTeamInviteCore(svc, who.id, {
        adult: true,
        inviteId: invited.data.id,
        action: "accept",
      });
      if (joined.status !== 200) throw new Error(joined.message);
    }

    const ended = new Date(Date.now() - 3 * DAY);
    await soldEvent(teamId, ended, 900);
    await run(nextAt(new Date(ended.getTime() + 48 * HOUR), 10));

    const [teamNotice] = await notices(teamId);
    expect(paramsOf(teamNotice)).toMatchObject({ team: "Pay Crew" });
    // The team's own email row is handed to its members; it has no push.
    const { data: teamRows } = await service
      .from("notification_delivery")
      .select("channel, status, detail")
      .eq("notification_id", teamNotice.id);
    expect(teamRows).toEqual([
      { channel: "email", status: "skipped", detail: "sent_to_members" },
    ]);

    for (const member of [owner, finance]) {
      const [copy, ...more] = await notices(member.id);
      expect(more).toEqual([]);
      expect(copy.type).toBe("payout_funds_ready");
      expect(copy.data.team_id).toBe(teamId);
      const { data: rows } = await service
        .from("notification_delivery")
        .select("channel, source")
        .eq("notification_id", copy.id)
        .order("channel");
      expect(rows).toEqual([
        { channel: "email", source: "money" },
        { channel: "push", source: "app" },
      ]);
    }
    expect(await notices(content.id)).toEqual([]);
  });
});
