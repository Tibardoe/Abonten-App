import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import { describe, expect, it, vi } from "vitest";
import {
  type ClaimedPayoutRequest,
  alertPayoutRequestsCore,
  payoutRequestAlertText,
} from "./payoutRequestAlertsCore";

const request: ClaimedPayoutRequest = {
  payout_id: "p1",
  reference: "PO-1A2B3C4D",
  amount: "900.000",
  currency: "GHS",
  requested_at: "2026-12-12T10:00:00Z",
  account_name: "Ama Mensah",
  account_handle: "amamensah",
  account_kind: "person",
  requested_by_handle: "amamensah",
  account_type: "mobile_money",
  provider: "MTN",
  last4: "4567",
  review_status: "none",
};

describe("payoutRequestAlertText", () => {
  it("names the amount and the organizer in the subject", () => {
    const { subject, text } = payoutRequestAlertText([request]);
    expect(subject).toBe("[Abonten] Payout request: GH₵900.00 from @amamensah");
    expect(text).toContain("GH₵900.00 for Ama Mensah (@amamensah)");
    expect(text).toContain("To: MTN mobile money ending 4567");
    expect(text).toContain("Reference: PO-1A2B3C4D");
    expect(text).toContain("https://admin.abontenhub.com/finance/payouts");
    expect(text).not.toContain("Held for review");
  });

  it("says who asked for a team, and flags a payout held for review", () => {
    const { subject, text } = payoutRequestAlertText([
      request,
      {
        ...request,
        payout_id: "p2",
        amount: 1250,
        account_name: "Kente Nights Collective",
        account_handle: "kentenights",
        account_kind: "team",
        requested_by_handle: "amamensah",
        account_type: "bank",
        provider: null,
        last4: null,
        review_status: "required",
      },
    ]);
    expect(subject).toBe("[Abonten] 2 payout requests");
    expect(text).toContain(
      "GH₵1,250.00 for Kente Nights Collective (@kentenights), a team, asked by @amamensah",
    );
    expect(text).toContain("To: bank account");
    expect(text).toContain("Held for review (required)");
  });
});

function fakeClient(responses: Record<string, unknown>) {
  const calls: { fn: string; args: unknown }[] = [];
  const client = {
    rpc: vi.fn(async (fn: string, args?: unknown) => {
      calls.push({ fn, args });
      return { data: responses[fn] ?? null, error: null };
    }),
  } as unknown as ServiceRoleClient;
  return { client, calls };
}

describe("alertPayoutRequestsCore", () => {
  it("does nothing without an email sender (a preview deployment)", async () => {
    const { client, calls } = fakeClient({});
    expect(await alertPayoutRequestsCore(client, undefined)).toEqual({
      alerted: 0,
    });
    expect(calls).toEqual([]);
  });

  it("emails the finance admins once and marks the requests alerted", async () => {
    const { client, calls } = fakeClient({
      payout_staff_alert_claim: [request],
      payout_alert_recipients: [{ email: "finance@example.test" }],
    });
    const send = vi.fn(async () => true);
    expect(await alertPayoutRequestsCore(client, send)).toEqual({
      alerted: 1,
    });
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ to: ["finance@example.test"] }),
    );
    expect(calls.at(-1)).toEqual({
      fn: "payout_staff_alert_finish",
      args: { p_ids: ["p1"], p_sent: true },
    });
  });

  it("releases the requests for the next run when nobody can be emailed", async () => {
    const { client, calls } = fakeClient({
      payout_staff_alert_claim: [request],
      payout_alert_recipients: [],
    });
    const send = vi.fn(async () => true);
    expect(await alertPayoutRequestsCore(client, send)).toEqual({
      alerted: 0,
    });
    expect(send).not.toHaveBeenCalled();
    expect(calls.at(-1)).toEqual({
      fn: "payout_staff_alert_finish",
      args: { p_ids: ["p1"], p_sent: false },
    });
  });
});
