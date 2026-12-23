import { logger } from "@abonten/core/logger";
import { fromMajor } from "@abonten/core/money/money";
import { createNotificationCore } from "../notifications/createNotification";
import { getSupabaseServiceClient } from "../supabase/serviceClient";

// The notices of the paid business tools (docs/architecture/business-tools.md):
// to the person who paid, when a boost or a featured shop starts and
// when staff refunded it. Registry notices (`tool_*`), worded for the
// recipient; times in the market's zone. Best-effort: a notice that fails
// never undoes a payment or a refund.

type PurchaseContext = {
  id: string;
  kind: "announcement_boost" | "shop_feature";
  buyerId: string;
  currency: string;
  amountMinor: number;
  endsAt: string | null;
  timezone: string;
  shopName: string | null;
};

async function loadPurchase(id: string): Promise<PurchaseContext | null> {
  const svc = getSupabaseServiceClient();
  const { data, error } = await svc
    .from("tool_purchase")
    .select(
      "id, kind, buyer_id, currency, amount, ends_at, country_code, shop:shop_id(name, timezone)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error || !data) {
    if (error) logger.error(`toolNotices: load failed (${error.message})`);
    return null;
  }
  const shop = data.shop as unknown as {
    name: string;
    timezone: string;
  } | null;
  let timezone = shop?.timezone ?? null;
  if (!timezone) {
    const { data: market } = await svc
      .from("market")
      .select("default_timezone")
      .eq("country_code", data.country_code)
      .maybeSingle();
    timezone = market?.default_timezone ?? "UTC";
  }
  const currency = String(data.currency).trim();
  return {
    id: data.id,
    kind: data.kind as PurchaseContext["kind"],
    buyerId: data.buyer_id,
    currency,
    amountMinor: fromMajor(Number(data.amount), currency).amountMinor,
    endsAt: data.ends_at,
    timezone,
    shopName: shop?.name ?? null,
  };
}

/** A paid boost or feature has started (or is queued after the last one). */
export async function noticeToolPurchaseLive(
  purchaseId: string,
): Promise<void> {
  const ctx = await loadPurchase(purchaseId);
  if (!ctx) return;
  const id =
    ctx.kind === "announcement_boost" ? "tool_boost_live" : "tool_feature_live";
  await createNotificationCore(getSupabaseServiceClient(), {
    userId: ctx.buyerId,
    type: "tool_purchase",
    notice: {
      id,
      params: {
        shop: ctx.shopName ?? "",
        deadlineAt: ctx.endsAt,
        timezone: ctx.timezone,
      },
    },
    link:
      ctx.kind === "announcement_boost"
        ? "/tools/announcements"
        : "/manage/shop",
    data: { kind: "tool_purchase", purchaseId: ctx.id },
  }).catch((error) =>
    logger.error(`toolNotices: ${id} for ${ctx.id} failed (${error})`),
  );
}

/** Staff refunded a boost or a feature and the provider confirmed it. */
export async function noticeToolPurchaseRefunded(
  purchaseId: string,
): Promise<void> {
  const ctx = await loadPurchase(purchaseId);
  if (!ctx) return;
  await createNotificationCore(getSupabaseServiceClient(), {
    userId: ctx.buyerId,
    type: "tool_purchase",
    notice: {
      id: "tool_purchase_refunded",
      params: {
        kind: ctx.kind,
        amountMinor: ctx.amountMinor,
        currency: ctx.currency,
      },
    },
    link: "/tools/purchases",
    data: { kind: "tool_purchase", purchaseId: ctx.id },
  }).catch((error) =>
    logger.error(`toolNotices: refund notice for ${ctx.id} failed (${error})`),
  );
}
