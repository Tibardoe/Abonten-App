import type { AdminContext } from "@abonten/types/adminTypes";
import type { Database } from "@abonten/types/database.types";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import type { SupabaseClient } from "@supabase/supabase-js";
// Requires a local Supabase stack (npm run test:db:up at the repo root).
//
// The Shop (migration 20261222100000_shop_foundation, docs/architecture/
// shop.md) end to end through the real services, with Paystack's HTTP calls
// mocked:
//   - nothing of it is reachable from the apps (tables and functions are
//     service-role only);
//   - a seller's first item waits for staff (BT3); once one is approved the
//     shop is trusted and later items show at once;
//   - the server prices every order (service fee on top, BT1), holds the
//     stock while it is unpaid and gives it back when the hold runs out;
//   - a verified payment makes the order paid, records the seller's sale
//     (organizer_ledger_entry shop_sale) and Abonten's fee;
//   - a pickup is handed over only with the buyer's 6-digit code, and its
//     money becomes payable 48 hours after (BT8), never while a problem the
//     buyer reported is open;
//   - a cancelled paid order is refunded in full through the provider,
//     reverses the sale and puts the stock back;
//   - a payment that arrives for a closed shop is refunded as an orphan;
//   - a place's shop disappears with its place.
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
  adminShopOrderActionCore,
  listShopReviewQueueCore,
  reviewShopProductCore,
} from "../admin/shop/shopAdminCore";
import { issueRefundCore } from "../organizer/issueRefundCore";
import { finalizePayment } from "../payments/finalizePayment";
import type { PaymentFulfillmentDeps } from "../payments/fulfillmentDeps";
import {
  cancelBuyerOrderCore,
  getBuyerOrderCore,
  getShopPageCore,
  placeShopOrderCore,
  quoteShopOrderCore,
  reportShopProblemCore,
} from "../shop/shopBuyerCore";
import { runShopMaintenanceCore } from "../shop/shopMaintenanceCore";
import { resetShopSettingsCache } from "../shop/shopProgram";
import { recordShopRefundOutcome } from "../shop/shopRefunds";
import {
  getSellerOrderCore,
  saveProductCore,
  saveShopCore,
  sellerOrderActionCore,
  setShopStatusCore,
} from "../shop/shopSellerCore";
import {
  type TestUser,
  createTestUser,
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

type SettingRow = Database["public"]["Tables"]["shop_program_setting"]["Row"];

const HOUR = 3_600_000;
const ACCRA = { lat: 5.556, lng: -0.1969 };

const unused: PaymentFulfillmentDeps = {
  issueTickets: async () => ({ status: 500, message: "not used" }),
  activatePlacePromotion: async () => ({ status: 500, message: "not used" }),
  activateEventPromotion: async () => ({ status: 500, message: "not used" }),
};

describe("Shop", () => {
  let service: ServiceRoleClient;
  let seller: TestUser;
  let buyer: TestUser;
  let staff: TestUser;
  let original: SettingRow;
  let methodId: string;
  let placeId: string;
  let shopId: string;
  let shopSlug: string;
  let staffCtx: AdminContext;
  const actor = () => ({
    personId: seller.id,
    accountId: seller.id,
    placeIds: null,
  });

  async function stockOf(productId: string): Promise<number | null> {
    const { data } = await service
      .from("shop_product")
      .select("stock")
      .eq("id", productId)
      .single();
    return data?.stock ?? null;
  }

  async function order(code: string) {
    const { data } = await service
      .from("shop_order")
      .select("*")
      .eq("code", code)
      .single();
    return data as Database["public"]["Tables"]["shop_order"]["Row"];
  }

  /** An approved item (the shop is trusted after the first approval). */
  async function item(
    over: Partial<{
      name: string;
      priceMinor: number;
      stock: number | null;
      maxPerOrder: number | null;
    }> = {},
  ): Promise<string> {
    const saved = await saveProductCore(service, actor(), {
      shopId,
      name: over.name ?? `Kente scarf ${crypto.randomUUID().slice(0, 6)}`,
      description: "Hand woven in Bonwire.",
      category: "clothing",
      priceMinor: over.priceMinor ?? 10_000,
      photos: [],
      stock: over.stock === undefined ? 5 : over.stock,
      maxPerOrder: over.maxPerOrder ?? null,
      sellOnline: true,
    });
    expect(saved.status, saved.message).toBe(200);
    if (saved.status !== 200 || !saved.data) throw new Error("item not saved");
    if (saved.data.reviewState === "waiting") {
      const reviewed = await reviewShopProductCore(service, staffCtx, {
        productId: saved.data.id,
        decision: "approved",
      });
      expect(reviewed.status, reviewed.message).toBe(200);
    }
    return saved.data.id;
  }

  /** Places an order and confirms its payment as Paystack would. */
  async function buy(
    lines: { productId: string; quantity: number }[],
    opts: { fulfilment?: "pickup" | "delivery"; pay?: boolean } = {},
  ) {
    const placed = await placeShopOrderCore(
      buyer.client,
      buyer.id,
      buyer.email,
      {
        shopId,
        lines,
        fulfilment: opts.fulfilment ?? "pickup",
        delivery:
          opts.fulfilment === "delivery"
            ? { address: "12 Oxford Street, Osu", phone: "+233200000000" }
            : null,
        paymentMethodId: methodId,
      },
      (code, attempt) =>
        `https://example.test/orders/${code}?attempt=${attempt}`,
    );
    expect(placed.status, placed.message).toBe(200);
    if (placed.status !== 200 || !placed.data) throw new Error("not placed");
    const started = placed.data;
    if (opts.pay === false) return { started, result: null };
    paystack.verifyTransaction.mockResolvedValueOnce({
      id: Math.floor(Math.random() * 1e9),
      status: "success",
      reference: started.payment.reference,
      amount: started.totalMinor,
      currency: "GHS",
      gateway_response: "Approved",
      fees: 150,
      paid_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      channel: "card",
      customer: { email: buyer.email },
      authorization: { signature: `SIG_${crypto.randomUUID()}`, last4: "4081" },
    });
    const result = await finalizePayment(started.attemptId, unused);
    return { started, result };
  }

  beforeAll(async () => {
    service = getServiceClient() as unknown as ServiceRoleClient;
    [seller, buyer, staff] = await Promise.all([
      createTestUser(service),
      createTestUser(service),
      createTestUser(service),
    ]);
    staffCtx = {
      userId: staff.id,
      email: staff.email,
      roles: ["super_admin"],
      permissions: ["shop.view", "shop.review", "shop.manage"],
      reauthenticatedAt: Date.now(),
    };
    const { data: setting } = await service
      .from("shop_program_setting")
      .select("*")
      .eq("id", 1)
      .single();
    original = setting as SettingRow;
    await service
      .from("shop_program_setting")
      .update({
        enabled: true,
        audience: "all",
        selling_enabled: true,
        delivery_enabled: true,
      })
      .eq("id", 1);
    resetShopSettingsCache();

    const { data: method } = await service
      .from("payment_method")
      .insert({
        user_id: buyer.id,
        method_type: "card",
        details: { brand: "visa", last4: "4081" },
        status: "active",
        is_default: true,
      })
      .select("id")
      .single();
    methodId = method?.id as string;

    const { data: place, error: placeError } = await service
      .from("place")
      .insert({
        country_code: "GH",
        timezone: "Africa/Accra",
        owner_id: seller.id,
        name: `Shop Test Lounge ${crypto.randomUUID().slice(0, 6)}`,
        slug: `shop-test-lounge-${crypto.randomUUID()}`,
        description: "Integration test place",
        category_id: 1,
        location: `SRID=4326;POINT(${ACCRA.lng} ${ACCRA.lat})`,
        address: { full_address: "Osu, Accra", city: "Osu" },
        cover_public_id: "test/cover",
        cover_version: "1",
        status: "published",
      } as never)
      .select("id")
      .single();
    expect(placeError, placeError?.message).toBeNull();
    placeId = (place as { id: string }).id;
  });

  afterAll(async () => {
    await service
      .from("shop_program_setting")
      .update({
        enabled: original.enabled,
        audience: original.audience,
        selling_enabled: original.selling_enabled,
        delivery_enabled: original.delivery_enabled,
      })
      .eq("id", 1);
    resetShopSettingsCache();
    // Orders keep their seller's account (restrict): remove them first.
    const { data: orders } = await service
      .from("shop_order")
      .select("id, transaction_id")
      .eq("seller_account_id", seller.id);
    const orderIds = (orders ?? []).map((o) => o.id);
    if (orderIds.length) {
      await service
        .from("organizer_ledger_entry")
        .delete()
        .in("shop_order_id", orderIds);
      await service
        .from("platform_fee_entry")
        .delete()
        .in("shop_order_id", orderIds);
      await service
        .from("payment_attempt")
        .delete()
        .in("shop_order_id", orderIds);
      await service.from("shop_order").delete().in("id", orderIds);
    }
    await service.from("shop").delete().eq("account_id", seller.id);
    await service.from("place").delete().eq("id", placeId);
    await service.from("payment_method").delete().eq("id", methodId);
    await Promise.all(
      [seller, buyer, staff].map((u) => deleteTestUser(service, u.id)),
    );
  });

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

  it("gives the apps no way in: every shop table and function is the service's", async () => {
    for (const table of [
      "shop_program_setting",
      "shop",
      "shop_product",
      "shop_product_option",
      "shop_order",
      "shop_order_item",
      "shop_order_event",
    ] as const) {
      const { data, error } = await buyer.client
        .from(table)
        .select("*")
        .limit(1);
      expect(error, `${table} readable`).not.toBeNull();
      expect(data).toBeNull();
    }
    const { error } = await buyer.client.rpc("shop_order_transition", {
      p_order: crypto.randomUUID(),
      p_action: "accept",
      p_actor: buyer.id,
      p_actor_account: buyer.id,
    } as never);
    expect(error).not.toBeNull();
  });

  it("opens a place's shop and holds a new seller's first item for staff", async () => {
    const opened = await saveShopCore(service, actor(), {
      placeId,
      name: "Lounge Shop",
      about: "Merch from the lounge.",
      pickupEnabled: true,
      deliveryEnabled: true,
      deliveryFeeMinor: 2_000,
      deliveryAreas: "Osu, Labone",
    });
    expect(opened.status, opened.message).toBe(200);
    if (opened.status !== 200 || !opened.data) return;
    shopId = opened.data.id;
    shopSlug = opened.data.slug;
    expect(opened.data.currency).toBe("GHS");
    // The pickup address defaults to the place's own.
    expect(opened.data.pickupAddress).toBe("Osu, Accra");

    const second = await saveShopCore(service, actor(), {
      placeId,
      name: "Another",
      pickupEnabled: true,
      deliveryEnabled: false,
    });
    expect(second.status).toBe(409);

    const first = await saveProductCore(service, actor(), {
      shopId,
      name: "First tee",
      category: "merch",
      priceMinor: 8_000,
      photos: [],
      stock: 3,
      sellOnline: true,
    });
    expect(first.status, first.message).toBe(200);
    if (first.status !== 200 || !first.data) return;
    expect(first.data.reviewState).toBe("waiting");

    const before = await getShopPageCore(service, buyer.id, { slug: shopSlug });
    expect(
      before.status === 200 && before.data.products.items.map((p) => p.id),
    ).toEqual([]);

    const queue = await listShopReviewQueueCore(service, staffCtx);
    expect(queue.data?.some((q) => q.productId === first.data?.id)).toBe(true);
    const rejectWithoutReason = await reviewShopProductCore(service, staffCtx, {
      productId: first.data.id,
      decision: "rejected",
    });
    expect(rejectWithoutReason.status).toBe(400);
    const approved = await reviewShopProductCore(service, staffCtx, {
      productId: first.data.id,
      decision: "approved",
    });
    expect(approved.status, approved.message).toBe(200);

    // Trusted now: the next item shows at once.
    const next = await saveProductCore(service, actor(), {
      shopId,
      name: "Second tee",
      category: "merch",
      priceMinor: 8_000,
      photos: [],
      sellOnline: true,
    });
    expect(next.status === 200 && next.data?.reviewState).toBe("approved");

    const listed = await getShopPageCore(service, buyer.id, { slug: shopSlug });
    expect(listed.status).toBe(200);
    expect(
      listed.status === 200 &&
        listed.data.products.items.map((p) => p.id).sort(),
    ).toEqual(
      [first.data.id, next.status === 200 ? next.data.id : null].sort(),
    );
    const { data: audit } = await service
      .from("admin_audit_log")
      .select("action")
      .eq("target_id", first.data.id);
    expect(audit?.map((a) => a.action)).toContain("shop.product.approve");
  });

  it("prices on the server with the service fee on top, and holds stock only while unpaid", async () => {
    const productId = await item({ priceMinor: 10_000, stock: 5 });
    const quote = await quoteShopOrderCore(service, buyer.id, {
      shopId,
      lines: [{ productId, quantity: 2 }],
      fulfilment: "delivery",
    });
    expect(quote.status, quote.message).toBe(200);
    // 2 × 100.00 + 20.00 delivery = 220.00; 5% on top = 11.00.
    expect(quote.status === 200 && quote.data).toMatchObject({
      currency: "GHS",
      subtotalMinor: 20_000,
      deliveryFeeMinor: 2_000,
      serviceFeeMinor: 1_100,
      totalMinor: 23_100,
    });

    const own = await placeShopOrderCore(
      seller.client,
      seller.id,
      seller.email,
      {
        shopId,
        lines: [{ productId, quantity: 1 }],
        fulfilment: "pickup",
        paymentMethodId: null,
        method: "card",
      },
      () => "https://example.test",
    );
    expect(own.status).toBe(403);

    const tooMany = await placeShopOrderCore(
      buyer.client,
      buyer.id,
      buyer.email,
      {
        shopId,
        lines: [{ productId, quantity: 6 }],
        fulfilment: "pickup",
        paymentMethodId: methodId,
      },
      () => "https://example.test",
    );
    expect(tooMany.status).toBe(409);

    const { started } = await buy([{ productId, quantity: 2 }], { pay: false });
    expect(started.totalMinor).toBe(21_000);
    expect(await stockOf(productId)).toBe(3);

    // The hold runs out (and the 30 minutes a charge still waiting for
    // the buyer's approval is given): the job gives the stock back.
    await service
      .from("shop_order")
      .update({ expires_at: new Date(Date.now() - 31 * 60_000).toISOString() })
      .eq("code", started.code);
    await runShopMaintenanceCore();
    expect((await order(started.code)).status).toBe("expired");
    expect(await stockOf(productId)).toBe(5);
  });

  it("records a verified payment, hands a pickup over only with the buyer's code, and pays out 48 hours later", async () => {
    const productId = await item({ priceMinor: 5_000, stock: 10 });
    const { started, result } = await buy([{ productId, quantity: 3 }]);
    expect(result).toEqual({ status: "succeeded" });

    const paid = await order(started.code);
    expect(paid.status).toBe("paid");
    expect(paid.transaction_id).not.toBeNull();
    expect(await stockOf(productId)).toBe(7);

    const { data: sale } = await service
      .from("organizer_ledger_entry")
      .select("entry_type, amount, organizer_id")
      .eq("shop_order_id", paid.id);
    expect(sale).toEqual([
      { entry_type: "shop_sale", amount: 150, organizer_id: seller.id },
    ]);
    const { data: fee } = await service
      .from("platform_fee_entry")
      .select("entry_type, service_fee, total_customer_payment")
      .eq("shop_order_id", paid.id);
    expect(fee).toEqual([
      { entry_type: "fee", service_fee: 7.5, total_customer_payment: 157.5 },
    ]);
    const { data: notices } = await service
      .from("notification")
      .select("user_id, type, data")
      .in("user_id", [seller.id, buyer.id])
      .like("type", "shop_%");
    const sent = (notices ?? []).map(
      (n) =>
        `${n.user_id === seller.id ? "seller" : "buyer"}:${(n.data as { notice?: { id?: string } }).notice?.id}`,
    );
    expect(sent).toContain("seller:shop_order_new");
    expect(sent).toContain("buyer:shop_purchase_paid");

    // The ticket refund never touches a Shop payment (it would return
    // nothing and record a refund): Admin's transaction page points to the
    // order, which refunds everything.
    const viaTickets = await issueRefundCore(
      service,
      paid.transaction_id as string,
    );
    expect(viaTickets.status).toBe(409);
    expect(paystack.refundTransaction).not.toHaveBeenCalled();
    const detail = await getTransactionDetailCore(
      service,
      { ...staffCtx, permissions: ["transactions.view"] },
      paid.transaction_id as string,
    );
    expect(detail.status === 200 && detail.data?.ownRefund).toEqual({
      kind: "shop_order",
      id: paid.id,
      code: started.code,
    });

    // The buyer sees the pickup code once it is paid.
    const mine = await getBuyerOrderCore(service, buyer.id, started.code);
    expect(mine.status === 200 && mine.data.pickupCode).toBe(paid.pickup_code);

    expect(
      (
        await sellerOrderActionCore(service, actor(), {
          code: started.code,
          action: "accept",
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await sellerOrderActionCore(service, actor(), {
          code: started.code,
          action: "ready",
        })
      ).status,
    ).toBe(200);
    const wrong = paid.pickup_code === "000000" ? "111111" : "000000";
    const refused = await sellerOrderActionCore(service, actor(), {
      code: started.code,
      action: "complete",
      pickupCode: wrong,
    });
    expect(refused.status).toBe(400);
    const done = await sellerOrderActionCore(service, actor(), {
      code: started.code,
      action: "complete",
      pickupCode: paid.pickup_code,
    });
    expect(done.status, done.message).toBe(200);

    const completed = await order(started.code);
    expect(completed.status).toBe("completed");
    const settles = new Date(completed.settles_at as string).getTime();
    expect(settles - new Date(completed.completed_at as string).getTime()).toBe(
      48 * HOUR,
    );

    const settled = async () => {
      const { data } = await service.rpc("shop_order_settled", {
        p_order: completed.id,
      });
      return data;
    };
    expect(await settled()).toBe(false);
    await service
      .from("shop_order")
      .update({ settles_at: new Date(Date.now() - 60_000).toISOString() })
      .eq("id", completed.id);
    expect(await settled()).toBe(true);

    const history = await getSellerOrderCore(service, actor(), started.code);
    expect(
      history.status === 200 && history.data.history.map((h) => h.kind),
    ).toEqual(["created", "paid", "accepted", "ready", "completed"]);
  });

  it("holds the money while a reported problem is open, and staff refund it in full", async () => {
    const productId = await item({ priceMinor: 4_000, stock: 4 });
    const { started } = await buy([{ productId, quantity: 1 }]);
    await sellerOrderActionCore(service, actor(), {
      code: started.code,
      action: "ready",
    });
    const paid = await order(started.code);
    await sellerOrderActionCore(service, actor(), {
      code: started.code,
      action: "complete",
      pickupCode: paid.pickup_code,
    });
    await service
      .from("shop_order")
      .update({ settles_at: new Date(Date.now() + HOUR).toISOString() })
      .eq("id", paid.id);

    const reported = await reportShopProblemCore(service, buyer.id, {
      code: started.code,
      note: "The scarf was torn when I opened it.",
    });
    expect(reported.status, reported.message).toBe(200);
    await service
      .from("shop_order")
      .update({ settles_at: new Date(Date.now() - 60_000).toISOString() })
      .eq("id", paid.id);
    const { data: frozen } = await service.rpc("shop_order_settled", {
      p_order: paid.id,
    });
    expect(frozen).toBe(false);

    const cancelled = await adminShopOrderActionCore(service, staffCtx, {
      orderId: paid.id,
      action: "staff_cancel",
      reason: "Buyer's photos show the damage.",
    });
    expect(cancelled.status, cancelled.message).toBe(200);
    const after = await order(started.code);
    expect(after).toMatchObject({
      status: "cancelled",
      cancelled_by: "staff",
      cancel_reason: "problem_refund",
      problem_resolution: "refunded",
      refund_status: "requested",
    });
    // The whole payment goes back, the fee with it.
    expect(paystack.refundTransaction).toHaveBeenCalledTimes(1);
    expect(paystack.refundTransaction.mock.calls[0][2]).toBe(4_200);
    expect(await stockOf(productId)).toBe(4);
    const { data: lines } = await service
      .from("organizer_ledger_entry")
      .select("entry_type, amount")
      .eq("shop_order_id", paid.id)
      .order("entry_type");
    expect(lines).toEqual([
      { entry_type: "shop_refund", amount: -40 },
      { entry_type: "shop_sale", amount: 40 },
    ]);

    // The provider confirms.
    expect(
      await recordShopRefundOutcome(service, {
        transactionId: after.transaction_id as string,
        outcome: "processed",
        detail: null,
      }),
    ).toBe("matched");
    expect((await order(started.code)).refund_status).toBe("refunded");
    const { data: txn } = await service
      .from("transaction")
      .select("status")
      .eq("id", after.transaction_id as string)
      .single();
    expect(txn?.status).toBe("refunded");
  });

  it("lets the buyer cancel before the seller accepts, and cancels what the seller never accepted", async () => {
    const productId = await item({ priceMinor: 3_000, stock: 6 });
    const { started } = await buy([{ productId, quantity: 2 }]);
    const cancelled = await cancelBuyerOrderCore(
      service,
      buyer.id,
      started.code,
    );
    expect(cancelled.status, cancelled.message).toBe(200);
    expect((await order(started.code)).refund_status).toBe("requested");
    expect(await stockOf(productId)).toBe(6);

    const second = await buy([{ productId, quantity: 1 }]);
    await sellerOrderActionCore(service, actor(), {
      code: second.started.code,
      action: "accept",
    });
    const late = await cancelBuyerOrderCore(
      service,
      buyer.id,
      second.started.code,
    );
    expect(late.status).toBe(409);

    const third = await buy([{ productId, quantity: 1 }]);
    await service
      .from("shop_order")
      .update({ accept_by: new Date(Date.now() - 60_000).toISOString() })
      .eq("code", third.started.code);
    await runShopMaintenanceCore();
    expect(await order(third.started.code)).toMatchObject({
      status: "cancelled",
      cancelled_by: "system",
      cancel_reason: "not_accepted",
      refund_status: "requested",
    });
  });

  it("refunds a payment that arrives after the shop closed", async () => {
    const productId = await item({ priceMinor: 2_000, stock: null });
    const { started } = await buy([{ productId, quantity: 1 }], { pay: false });
    await service.from("shop").update({ status: "closed" }).eq("id", shopId);
    paystack.verifyTransaction.mockResolvedValueOnce({
      id: Math.floor(Math.random() * 1e9),
      status: "success",
      reference: started.payment.reference,
      amount: started.totalMinor,
      currency: "GHS",
      gateway_response: "Approved",
      fees: 50,
      paid_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      channel: "card",
      customer: { email: buyer.email },
      authorization: { signature: `SIG_${crypto.randomUUID()}`, last4: "4081" },
    });
    const result = await finalizePayment(started.attemptId, unused);
    expect(result.status).toBe("failed");
    expect(paystack.refundTransaction).toHaveBeenCalledTimes(1);
    expect((await order(started.code)).transaction_id).toBeNull();
    const reopen = await setShopStatusCore(service, actor(), {
      shopId,
      status: "open",
    });
    expect(reopen.status).not.toBe(200);
  });

  it("hides a place's shop while the place is not listed", async () => {
    const opened = await saveShopCore(
      service,
      { personId: buyer.id, accountId: buyer.id, placeIds: null },
      { name: "Buyer's own shop", pickupEnabled: true, deliveryEnabled: false },
    );
    expect(opened.status, opened.message).toBe(200);
    if (opened.status !== 200 || !opened.data) return;
    const page = await getShopPageCore(service, null, {
      slug: opened.data.slug,
    });
    expect(page.status).toBe(200);

    // The closed place shop from the last test: re-open a fresh one at a
    // second place, then unpublish the place.
    const { data: place } = await service
      .from("place")
      .insert({
        country_code: "GH",
        timezone: "Africa/Accra",
        owner_id: seller.id,
        name: `Shop Test Bar ${crypto.randomUUID().slice(0, 6)}`,
        slug: `shop-test-bar-${crypto.randomUUID()}`,
        description: "Integration test place",
        category_id: 1,
        location: `SRID=4326;POINT(${ACCRA.lng} ${ACCRA.lat})`,
        address: { full_address: "Labone, Accra", city: "Labone" },
        cover_public_id: "test/cover",
        cover_version: "1",
        status: "published",
      } as never)
      .select("id")
      .single();
    const barId = (place as { id: string }).id;
    const bar = await saveShopCore(service, actor(), {
      placeId: barId,
      name: "Bar Shop",
      pickupEnabled: true,
      deliveryEnabled: false,
    });
    expect(bar.status, bar.message).toBe(200);
    if (bar.status !== 200 || !bar.data) return;
    expect(
      (await getShopPageCore(service, null, { slug: bar.data.slug })).status,
    ).toBe(200);
    await service
      .from("place")
      .update({ status: "draft" } as never)
      .eq("id", barId);
    expect(
      (await getShopPageCore(service, null, { slug: bar.data.slug })).status,
    ).toBe(404);

    await service.from("shop").delete().eq("id", opened.data.id);
    await service.from("shop").delete().eq("id", bar.data.id);
    await service.from("place").delete().eq("id", barId);
  });
});
