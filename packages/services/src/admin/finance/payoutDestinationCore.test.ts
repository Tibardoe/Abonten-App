import type { AdminContext } from "@abonten/types/adminTypes";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import { describe, expect, it, vi } from "vitest";
import {
  localMobileMoneyNumber,
  revealPayoutDestinationCore,
} from "./payoutDestinationCore";

const payoutRow = {
  id: "11111111-1111-4111-8111-111111111111",
  organizer_id: "22222222-2222-4222-8222-222222222222",
  amount: "900.000",
  currency: "GHS",
  status: "processing",
  reference: "PYT-1A2B3C4D5E",
  payout_account: {
    account_type: "mobile_money",
    provider: "MTN",
    account_holder_name: "Ama Mensah",
    account_number: "+233241234567",
  },
};

function ctx(permissions: string[]): AdminContext {
  return {
    userId: "33333333-3333-4333-8333-333333333333",
    email: null,
    roles: ["finance_admin"],
    permissions: permissions as AdminContext["permissions"],
    reauthenticatedAt: Date.now(),
  };
}

function client(opts: {
  row?: unknown;
  readError?: string;
  auditError?: string;
}) {
  const inserted: unknown[] = [];
  const supabase = {
    from: vi.fn((table: string) => {
      if (table === "payout") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: opts.row ?? null,
                error: opts.readError ? { message: opts.readError } : null,
              }),
            }),
          }),
        };
      }
      if (table === "admin_audit_log") {
        return {
          insert: async (row: unknown) => {
            inserted.push(row);
            return {
              error: opts.auditError ? { message: opts.auditError } : null,
            };
          },
        };
      }
      throw new Error(`unexpected table ${table}`);
    }),
  };
  return { supabase: supabase as unknown as ServiceRoleClient, inserted };
}

const both = ["finance.payout", "users.view_pii"];

describe("revealPayoutDestinationCore", () => {
  it("returns the full destination and writes the audit row first", async () => {
    const { supabase, inserted } = client({ row: payoutRow });
    const res = await revealPayoutDestinationCore(supabase, ctx(both), {
      payoutId: payoutRow.id,
      reason: "Paying PYT-1A2B3C4D5E",
    });
    expect(res.status).toBe(200);
    expect(res.data).toMatchObject({
      reference: "PYT-1A2B3C4D5E",
      amount: 900,
      currency: "GHS",
      provider: "MTN",
      holderName: "Ama Mensah",
      accountNumber: "+233241234567",
      localNumber: "024 123 4567",
    });
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({
      action: "finance.payout.destination_view",
      target_type: "payout",
      target_id: payoutRow.id,
      reason: "Paying PYT-1A2B3C4D5E",
    });
  });

  it("needs both the payout and the personal-details permission", async () => {
    for (const perms of [["finance.payout"], ["users.view_pii"], []]) {
      const { supabase, inserted } = client({ row: payoutRow });
      const res = await revealPayoutDestinationCore(supabase, ctx(perms), {
        payoutId: payoutRow.id,
        reason: "Paying it",
      });
      expect(res.status).toBe(403);
      expect(res.data).toBeUndefined();
      expect(inserted).toHaveLength(0);
    }
  });

  it("keeps the number hidden when the audit row cannot be written", async () => {
    const { supabase } = client({ row: payoutRow, auditError: "down" });
    const res = await revealPayoutDestinationCore(supabase, ctx(both), {
      payoutId: payoutRow.id,
      reason: "Paying it",
    });
    expect(res.status).toBe(503);
    expect(res.data).toBeUndefined();
  });

  it("says when the payout or its destination is missing", async () => {
    const missing = client({});
    expect(
      (
        await revealPayoutDestinationCore(missing.supabase, ctx(both), {
          payoutId: payoutRow.id,
          reason: "Paying it",
        })
      ).status,
    ).toBe(404);
    const noAccount = client({ row: { ...payoutRow, payout_account: null } });
    const res = await revealPayoutDestinationCore(
      noAccount.supabase,
      ctx(both),
      { payoutId: payoutRow.id, reason: "Paying it" },
    );
    expect(res.status).toBe(404);
    expect(noAccount.inserted).toHaveLength(0);
  });
});

describe("localMobileMoneyNumber", () => {
  it("gives a mobile money number the way it is dialled at home", () => {
    expect(localMobileMoneyNumber("mobile_money", "+233241234567")).toBe(
      "024 123 4567",
    );
  });

  it("leaves bank accounts and odd numbers alone", () => {
    expect(localMobileMoneyNumber("bank", "+233241234567")).toBeNull();
    expect(localMobileMoneyNumber("mobile_money", "12345")).toBeNull();
  });
});
