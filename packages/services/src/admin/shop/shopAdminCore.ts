import { logger } from "@abonten/core/logger";
import type { AdminContext } from "@abonten/types/adminTypes";
import type {
  ShopAdminOrderDetail,
  ShopAdminOrderRow,
  ShopAdminOverview,
  ShopAdminProductRow,
  ShopAdminReviewItem,
  ShopAdminSettings,
  ShopAdminShopDetail,
  ShopAdminShopRow,
  ShopCategory,
  ShopProductStatus,
  ShopReviewState,
  ShopStatus,
} from "@abonten/types/shopType";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import type { ShopSettingsSchemaInput } from "@abonten/validation/shopSchemas";
import {
  noticeShopOrderCancelled,
  noticeShopProblemResolved,
  noticeShopProductReviewed,
} from "../../shop/shopNotices";
import {
  isShopKillSwitchOn,
  readShopSettings,
  resetShopSettingsCache,
} from "../../shop/shopProgram";
import { requestPlannedShopRefunds } from "../../shop/shopRefunds";
import {
  ORDER_COLUMNS,
  type OrderRow,
  minor,
  orderViewFrom,
  photosFrom,
} from "../../shop/shopShared";
import {
  type AdminEnvelope,
  adminError,
  assertPermission,
  recordAdminAudit,
} from "../adminContext";

// Admin › Shop (docs/admin/shop.md): the programme switches, the first
// check of a new seller's products (BT3), every shop (staff can pause one),
// and every order with its record — problems buyers reported, refunds the
// provider refused or never confirmed. Staff can cancel an order with a full
// refund, close a report, and — after checking the provider's dashboard —
// ask again for a refund or record one made by hand. Every action is
// audited; the money actions need a fresh sign-in (shop.manage, step-up).

type RequestMeta = Record<string, unknown> | undefined;

const denied = <T>(e: unknown): AdminEnvelope<T> =>
  adminError(e) as AdminEnvelope<T>;

function failed<T>(where: string, message: string): AdminEnvelope<T> {
  logger.error(`shopAdmin: ${where} (${message})`);
  return { status: 500, message: "Something went wrong. Try again." };
}

const SETTING_KEYS: (keyof Omit<ShopAdminSettings, "updated_at">)[] = [
  "enabled",
  "audience",
  "beta_user_ids",
  "selling_enabled",
  "delivery_enabled",
  "hold_minutes",
  "accept_within_hours",
  "uncollected_cancel_days",
  "settle_hours",
  "max_products_per_shop",
  "max_photos_per_product",
  "max_lines_per_order",
];

function settingsFrom(row: Record<string, unknown>): ShopAdminSettings {
  const out: Record<string, unknown> = { updated_at: row.updated_at };
  for (const key of SETTING_KEYS) out[key] = row[key];
  return out as ShopAdminSettings;
}

// ── Settings ────────────────────────────────────────────────────────

export async function getShopSettingsCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
): Promise<
  AdminEnvelope<{ settings: ShopAdminSettings; killSwitch: boolean }>
> {
  try {
    assertPermission(ctx, "shop.view");
  } catch (e) {
    return denied(e);
  }
  const row = await readShopSettings(svc, { fresh: true });
  if (!row) return { status: 500, message: "Couldn't load the settings." };
  return {
    status: 200,
    data: {
      settings: settingsFrom(row as unknown as Record<string, unknown>),
      killSwitch: isShopKillSwitchOn(),
    },
  };
}

export async function updateShopSettingsCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
  input: ShopSettingsSchemaInput,
  requestMeta?: RequestMeta,
): Promise<AdminEnvelope<ShopAdminSettings>> {
  try {
    assertPermission(ctx, "shop.manage");
  } catch (e) {
    return denied(e);
  }
  const beforeRow = await readShopSettings(svc, { fresh: true });
  if (!beforeRow)
    return { status: 500, message: "Couldn't load the settings." };
  const before = settingsFrom(beforeRow as unknown as Record<string, unknown>);

  const update: Record<string, unknown> = {};
  const changed: string[] = [];
  for (const [key, value] of Object.entries(input.patch)) {
    if (value === undefined || !(SETTING_KEYS as string[]).includes(key))
      continue;
    if (
      JSON.stringify(before[key as keyof ShopAdminSettings]) ===
      JSON.stringify(value)
    ) {
      continue;
    }
    update[key] = value;
    changed.push(key);
  }
  if (changed.length === 0) return { status: 400, message: "Nothing changed." };
  update.updated_at = new Date().toISOString();
  update.updated_by = ctx.userId;

  const { data, error } = await svc
    .from("shop_program_setting")
    .update(update as never)
    .eq("id", 1)
    .eq("updated_at", input.expectedUpdatedAt)
    .select("*")
    .maybeSingle();
  if (error) return failed("settings update failed", error.message);
  if (!data) {
    return {
      status: 409,
      message: "Someone else changed these settings. Reload and try again.",
    };
  }
  resetShopSettingsCache();
  const after = settingsFrom(data as unknown as Record<string, unknown>);
  await recordAdminAudit(svc, {
    actorId: ctx.userId,
    actorRoles: ctx.roles,
    action: "shop.settings.update",
    targetType: "shop_program_setting",
    targetId: "1",
    summary: `Shop settings changed: ${changed.join(", ")}`,
    reason: input.reason,
    before: Object.fromEntries(
      changed.map((k) => [k, before[k as keyof ShopAdminSettings]]),
    ),
    after: Object.fromEntries(
      changed.map((k) => [k, after[k as keyof ShopAdminSettings]]),
    ),
    requestMeta: { ...(requestMeta ?? {}), roles: ctx.roles },
  });
  return { status: 200, message: "Settings saved.", data: after };
}

// ── Overview ────────────────────────────────────────────────────────

export async function getShopOverviewCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
): Promise<AdminEnvelope<ShopAdminOverview>> {
  try {
    assertPermission(ctx, "shop.view");
  } catch (e) {
    return denied(e);
  }
  const head = { count: "exact" as const, head: true };
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [shops, openShops, waiting, openOrders, problems, refunds, recent] =
    await Promise.all([
      svc.from("shop").select("id", head).neq("status", "closed"),
      svc.from("shop").select("id", head).eq("status", "open"),
      svc
        .from("shop_product")
        .select("id", head)
        .eq("review_state", "waiting")
        .neq("status", "archived"),
      svc
        .from("shop_order")
        .select("id", head)
        .in("status", ["paid", "accepted", "ready", "out_for_delivery"]),
      svc
        .from("shop_order")
        .select("id", head)
        .not("problem_reported_at", "is", null)
        .is("problem_resolved_at", null),
      svc.from("shop_order").select("id", head).eq("refund_status", "failed"),
      svc
        .from("shop_order")
        .select("currency, subtotal, delivery_fee, service_fee, status")
        .not("transaction_id", "is", null)
        .gte("paid_at", since)
        .limit(20000),
    ]);
  const firstError = [
    shops,
    openShops,
    waiting,
    openOrders,
    problems,
    refunds,
    recent,
  ].find((r) => r.error);
  if (firstError?.error)
    return failed("overview read failed", firstError.error.message);
  const byCurrency = new Map<
    string,
    { orders: number; salesMinor: number; feesMinor: number }
  >();
  for (const r of recent.data ?? []) {
    if (r.status === "cancelled") continue;
    const c = String(r.currency).trim();
    const entry = byCurrency.get(c) ?? {
      orders: 0,
      salesMinor: 0,
      feesMinor: 0,
    };
    entry.orders += 1;
    entry.salesMinor += minor(r.subtotal, c) + minor(r.delivery_fee, c);
    entry.feesMinor += minor(r.service_fee, c);
    byCurrency.set(c, entry);
  }
  return {
    status: 200,
    data: {
      shops: shops.count ?? 0,
      openShops: openShops.count ?? 0,
      waitingProducts: waiting.count ?? 0,
      openOrders: openOrders.count ?? 0,
      openProblems: problems.count ?? 0,
      refundsNeedingStaff: refunds.count ?? 0,
      sales30d: [...byCurrency.entries()].map(([currency, v]) => ({
        currency,
        ...v,
      })),
    },
  };
}

// ── The first check of a new seller's products (BT3) ────────────────

type Profile = {
  name: string | null;
  username: string | null;
  isTeam: boolean;
};

async function profilesFor(
  svc: ServiceRoleClient,
  ids: string[],
): Promise<Map<string, Profile>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const { data, error } = await svc
    .from("user_info")
    .select("id, username, full_name, account_kind")
    .in("id", unique);
  if (error) throw new Error(error.message);
  return new Map(
    (data ?? []).map((u) => [
      u.id,
      {
        name: u.full_name?.trim() || u.username || null,
        username: u.username ?? null,
        isTeam: u.account_kind === "team",
      },
    ]),
  );
}

export async function listShopReviewQueueCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
): Promise<AdminEnvelope<ShopAdminReviewItem[]>> {
  try {
    assertPermission(ctx, "shop.view");
  } catch (e) {
    return denied(e);
  }
  const { data, error } = await svc
    .from("shop_product")
    .select(
      "id, name, description, category, price, currency, photos, sell_online, created_at, shop:shop_id(id, name, slug, account_id)",
    )
    .eq("review_state", "waiting")
    .neq("status", "archived")
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) return failed("review queue read failed", error.message);
  type Row = {
    id: string;
    name: string;
    description: string | null;
    category: string;
    price: number | string;
    currency: string;
    photos: unknown;
    sell_online: boolean;
    created_at: string;
    shop: { id: string; name: string; slug: string; account_id: string } | null;
  };
  const rows = (data ?? []) as unknown as Row[];
  let profiles: Map<string, Profile>;
  try {
    profiles = await profilesFor(
      svc,
      rows.map((r) => r.shop?.account_id ?? ""),
    );
  } catch (e) {
    return failed("profiles read failed", String(e));
  }
  return {
    status: 200,
    data: rows.map((r) => {
      const currency = r.currency.trim();
      return {
        productId: r.id,
        name: r.name,
        description: r.description,
        category: r.category as ShopCategory,
        priceMinor: minor(r.price, currency),
        currency,
        photos: photosFrom(r.photos),
        sellOnline: r.sell_online,
        shopId: r.shop?.id ?? "",
        shopName: r.shop?.name ?? "",
        shopSlug: r.shop?.slug ?? "",
        sellerName: profiles.get(r.shop?.account_id ?? "")?.name ?? null,
        createdAt: r.created_at,
      };
    }),
  };
}

export async function reviewShopProductCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
  input: {
    productId: string;
    decision: "approved" | "rejected";
    reason?: string | null;
  },
  requestMeta?: RequestMeta,
): Promise<AdminEnvelope<{ reviewState: string }>> {
  try {
    assertPermission(ctx, "shop.review");
  } catch (e) {
    return denied(e);
  }
  const reason = input.reason?.trim() || null;
  if (input.decision === "rejected" && (!reason || reason.length < 5)) {
    return {
      status: 400,
      message: "Say why it can't be listed: the seller reads it.",
    };
  }
  const { data, error } = await svc.rpc("shop_product_review", {
    p_product: input.productId,
    p_decision: input.decision,
    p_actor: ctx.userId,
    p_reason: reason,
  } as never);
  if (error) return failed("review failed", error.message);
  const result = (data ?? {}) as {
    error?: string;
    reviewState?: string;
    previous?: string;
    shopId?: string;
  };
  if (result.error === "not_found")
    return { status: 404, message: "That product is gone." };
  if (result.error)
    return { status: 400, message: "That decision isn't possible." };
  await recordAdminAudit(svc, {
    actorId: ctx.userId,
    actorRoles: ctx.roles,
    action: `shop.product.${input.decision === "approved" ? "approve" : "reject"}`,
    targetType: "shop_product",
    targetId: input.productId,
    summary: `Shop product ${input.decision}`,
    reason: reason ?? undefined,
    before: { reviewState: result.previous },
    after: { reviewState: input.decision },
    requestMeta: {
      ...(requestMeta ?? {}),
      roles: ctx.roles,
      shopId: result.shopId,
    },
  });
  if (result.previous !== input.decision) {
    await noticeShopProductReviewed(input.productId, input.decision, reason);
  }
  return {
    status: 200,
    message: input.decision === "approved" ? "Approved." : "Turned down.",
    data: { reviewState: input.decision },
  };
}

// ── Shops ───────────────────────────────────────────────────────────

export async function listAdminShopsCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
  input: { search?: string | null; status?: ShopStatus | null } = {},
): Promise<AdminEnvelope<ShopAdminShopRow[]>> {
  try {
    assertPermission(ctx, "shop.view");
  } catch (e) {
    return denied(e);
  }
  let query = svc
    .from("shop")
    .select(
      "id, name, slug, status, paused_reason, moderation_state, trusted_at, account_id, place_id, country_code, currency, created_at, place:place_id(name)",
    )
    .order("created_at", { ascending: false })
    .limit(200);
  if (input.status) query = query.eq("status", input.status);
  const search = input.search?.trim().replace(/[%,()]/g, "") ?? "";
  if (search) query = query.or(`name.ilike.%${search}%,slug.ilike.%${search}%`);
  const { data, error } = await query;
  if (error) return failed("shops read failed", error.message);
  type Row = {
    id: string;
    name: string;
    slug: string;
    status: string;
    paused_reason: string | null;
    moderation_state: string;
    trusted_at: string | null;
    account_id: string;
    place_id: string | null;
    country_code: string;
    currency: string;
    created_at: string;
    place: { name: string } | null;
  };
  const rows = (data ?? []) as unknown as Row[];
  let profiles: Map<string, Profile>;
  try {
    profiles = await profilesFor(
      svc,
      rows.map((r) => r.account_id),
    );
  } catch (e) {
    return failed("profiles read failed", String(e));
  }
  const counts = new Map<string, number>();
  if (rows.length > 0) {
    const { data: products } = await svc
      .from("shop_product")
      .select("shop_id")
      .in(
        "shop_id",
        rows.map((r) => r.id),
      )
      .neq("status", "archived")
      .limit(20000);
    for (const p of products ?? [])
      counts.set(p.shop_id, (counts.get(p.shop_id) ?? 0) + 1);
  }
  return {
    status: 200,
    data: rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      status: r.status as ShopStatus,
      pausedReason: r.paused_reason,
      moderationState: r.moderation_state,
      trusted: !!r.trusted_at,
      accountId: r.account_id,
      sellerName: profiles.get(r.account_id)?.name ?? null,
      sellerUsername: profiles.get(r.account_id)?.username ?? null,
      isTeam: profiles.get(r.account_id)?.isTeam ?? false,
      placeId: r.place_id,
      placeName: r.place?.name ?? null,
      countryCode: r.country_code.trim(),
      currency: r.currency.trim(),
      productCount: counts.get(r.id) ?? 0,
      createdAt: r.created_at,
    })),
  };
}

/** One shop with its settings and every product (archived last). */
export async function getAdminShopCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
  shopId: string,
): Promise<AdminEnvelope<ShopAdminShopDetail>> {
  try {
    assertPermission(ctx, "shop.view");
  } catch (e) {
    return denied(e);
  }
  const { data, error } = await svc
    .from("shop")
    .select(
      "id, name, slug, about, image_public_id, image_version, status, paused_reason, moderation_state, moderation_reason, trusted_at, account_id, place_id, country_code, currency, timezone, pickup_enabled, pickup_address, pickup_instructions, delivery_enabled, delivery_fee, delivery_areas, delivery_note, ready_minutes, auto_accept, contact_phone, created_at, closed_at, place:place_id(name)",
    )
    .eq("id", shopId)
    .maybeSingle();
  if (error) return failed("shop read failed", error.message);
  type Row = {
    id: string;
    name: string;
    slug: string;
    about: string | null;
    image_public_id: string | null;
    image_version: string | null;
    status: string;
    paused_reason: string | null;
    moderation_state: string;
    moderation_reason: string | null;
    trusted_at: string | null;
    account_id: string;
    place_id: string | null;
    country_code: string;
    currency: string;
    timezone: string;
    pickup_enabled: boolean;
    pickup_address: string | null;
    pickup_instructions: string | null;
    delivery_enabled: boolean;
    delivery_fee: number | string;
    delivery_areas: string | null;
    delivery_note: string | null;
    ready_minutes: number | null;
    auto_accept: boolean;
    contact_phone: string | null;
    created_at: string;
    closed_at: string | null;
    place: { name: string } | null;
  };
  const r = data as unknown as Row | null;
  if (!r) return { status: 404, message: "That shop is gone." };
  const currency = r.currency.trim();
  const [productsRes, profilesRes] = await Promise.all([
    svc
      .from("shop_product")
      .select(
        "id, name, description, category, price, currency, photos, sell_online, status, review_state, review_reason, moderation_state, stock, sold_count, event_id, position, created_at",
      )
      .eq("shop_id", r.id)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true })
      .limit(2000),
    profilesFor(svc, [r.account_id]).then(
      (m) => ({ profiles: m, error: null as string | null }),
      (e) => ({ profiles: new Map<string, Profile>(), error: String(e) }),
    ),
  ]);
  if (productsRes.error)
    return failed("products read failed", productsRes.error.message);
  if (profilesRes.error)
    return failed("profiles read failed", profilesRes.error);
  type ProductRow = {
    id: string;
    name: string;
    description: string | null;
    category: string;
    price: number | string;
    currency: string;
    photos: unknown;
    sell_online: boolean;
    status: string;
    review_state: string;
    review_reason: string | null;
    moderation_state: string;
    stock: number | null;
    sold_count: number;
    event_id: string | null;
    created_at: string;
  };
  const productRows = (productsRes.data ?? []) as unknown as ProductRow[];
  const products: ShopAdminProductRow[] = productRows
    .map((p) => {
      const c = p.currency.trim();
      return {
        id: p.id,
        name: p.name,
        description: p.description,
        category: p.category as ShopCategory,
        priceMinor: minor(p.price, c),
        currency: c,
        photos: photosFrom(p.photos),
        sellOnline: p.sell_online,
        status: p.status as ShopProductStatus,
        reviewState: p.review_state as ShopReviewState,
        reviewReason: p.review_reason,
        moderationState: p.moderation_state,
        stock: p.stock,
        soldCount: p.sold_count,
        eventId: p.event_id,
        createdAt: p.created_at,
      };
    })
    .sort(
      (a, b) =>
        Number(a.status === "archived") - Number(b.status === "archived"),
    );
  const profile = profilesRes.profiles.get(r.account_id);
  return {
    status: 200,
    data: {
      id: r.id,
      name: r.name,
      slug: r.slug,
      status: r.status as ShopStatus,
      pausedReason: r.paused_reason,
      moderationState: r.moderation_state,
      trusted: !!r.trusted_at,
      accountId: r.account_id,
      sellerName: profile?.name ?? null,
      sellerUsername: profile?.username ?? null,
      isTeam: profile?.isTeam ?? false,
      placeId: r.place_id,
      placeName: r.place?.name ?? null,
      countryCode: r.country_code.trim(),
      currency,
      productCount: products.filter((p) => p.status !== "archived").length,
      createdAt: r.created_at,
      about: r.about,
      image: r.image_public_id
        ? { publicId: r.image_public_id, version: r.image_version }
        : null,
      timezone: r.timezone,
      pickupEnabled: r.pickup_enabled,
      pickupAddress: r.pickup_address,
      pickupInstructions: r.pickup_instructions,
      deliveryEnabled: r.delivery_enabled,
      deliveryFeeMinor: minor(r.delivery_fee, currency),
      deliveryAreas: r.delivery_areas,
      deliveryNote: r.delivery_note,
      readyMinutes: r.ready_minutes,
      autoAccept: r.auto_accept,
      contactPhone: r.contact_phone,
      moderationReason: r.moderation_reason,
      closedAt: r.closed_at,
      products,
    },
  };
}

/** Staff pause a shop (the seller cannot reopen it) or lift their pause. */
export async function adminShopActionCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
  input: { shopId: string; action: "pause" | "resume"; reason: string },
  requestMeta?: RequestMeta,
): Promise<AdminEnvelope<{ status: ShopStatus }>> {
  try {
    assertPermission(ctx, "shop.manage");
  } catch (e) {
    return denied(e);
  }
  const { data: shop, error } = await svc
    .from("shop")
    .select("id, status, paused_reason")
    .eq("id", input.shopId)
    .maybeSingle();
  if (error) return failed("shop read failed", error.message);
  if (!shop) return { status: 404, message: "That shop is gone." };
  if (shop.status === "closed")
    return { status: 409, message: "That shop is closed." };
  if (input.action === "resume" && shop.paused_reason !== "staff") {
    return { status: 409, message: "Abonten didn't pause this shop." };
  }
  const next =
    input.action === "pause"
      ? { status: "paused", paused_reason: "staff" }
      : { status: "open", paused_reason: null };
  const { error: updateError } = await svc
    .from("shop")
    .update(next)
    .eq("id", shop.id);
  if (updateError) return failed("shop update failed", updateError.message);
  await recordAdminAudit(svc, {
    actorId: ctx.userId,
    actorRoles: ctx.roles,
    action: `shop.${input.action}`,
    targetType: "shop",
    targetId: shop.id,
    summary:
      input.action === "pause" ? "Shop paused by staff" : "Staff pause lifted",
    reason: input.reason,
    before: { status: shop.status, pausedReason: shop.paused_reason },
    after: next,
    requestMeta: { ...(requestMeta ?? {}), roles: ctx.roles },
  });
  return {
    status: 200,
    message: input.action === "pause" ? "Shop paused." : "Shop open again.",
    data: { status: next.status as ShopStatus },
  };
}

// ── Orders ──────────────────────────────────────────────────────────

const ADMIN_ORDER_COLUMNS = `${ORDER_COLUMNS}, problem_note, refund_failure, refund_attempts, transaction_id`;

type AdminOrderRow = OrderRow & {
  problem_note: string | null;
  refund_failure: string | null;
  refund_attempts: number;
  transaction_id: string | null;
};

function adminOrderFrom(
  row: AdminOrderRow,
  profiles: Map<string, Profile>,
): ShopAdminOrderRow {
  return {
    ...orderViewFrom(row),
    buyerId: row.buyer_id,
    buyerName: row.buyer_name ?? profiles.get(row.buyer_id)?.name ?? null,
    sellerAccountId: row.seller_account_id,
    sellerName: profiles.get(row.seller_account_id)?.name ?? null,
    problemNote: row.problem_note,
    refundFailure: row.refund_failure,
    refundAttempts: row.refund_attempts,
    transactionId: row.transaction_id,
  };
}

export type ShopAdminOrderView = "all" | "open" | "problems" | "refunds";

export async function listAdminShopOrdersCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
  input: {
    view?: ShopAdminOrderView;
    search?: string | null;
    shopId?: string | null;
    /** Older than this (the last row's createdAt): the next page. */
    before?: string | null;
    limit?: number;
  } = {},
): Promise<AdminEnvelope<ShopAdminOrderRow[]>> {
  try {
    assertPermission(ctx, "shop.view");
  } catch (e) {
    return denied(e);
  }
  const limit = Math.min(Math.max(Math.trunc(input.limit ?? 200), 1), 200);
  let query = svc
    .from("shop_order")
    .select(ADMIN_ORDER_COLUMNS)
    .not("transaction_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (input.before && !Number.isNaN(Date.parse(input.before))) {
    query = query.lt("created_at", input.before);
  }
  switch (input.view ?? "all") {
    case "open":
      query = query.in("status", [
        "paid",
        "accepted",
        "ready",
        "out_for_delivery",
      ]);
      break;
    case "problems":
      query = query
        .not("problem_reported_at", "is", null)
        .is("problem_resolved_at", null);
      break;
    case "refunds":
      query = query.in("refund_status", [
        "failed",
        "requesting",
        "requested",
        "planned",
      ]);
      break;
    default:
      break;
  }
  if (input.shopId) query = query.eq("shop_id", input.shopId);
  const search =
    input.search
      ?.trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, "") ?? "";
  if (search) query = query.ilike("code", `%${search}%`);
  const { data, error } = await query;
  if (error) return failed("orders read failed", error.message);
  const rows = (data ?? []) as unknown as AdminOrderRow[];
  let profiles: Map<string, Profile>;
  try {
    profiles = await profilesFor(
      svc,
      rows.flatMap((r) => [r.buyer_id, r.seller_account_id]),
    );
  } catch (e) {
    return failed("profiles read failed", String(e));
  }
  return { status: 200, data: rows.map((r) => adminOrderFrom(r, profiles)) };
}

export async function getAdminShopOrderCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
  orderId: string,
): Promise<AdminEnvelope<ShopAdminOrderDetail>> {
  try {
    assertPermission(ctx, "shop.view");
  } catch (e) {
    return denied(e);
  }
  const { data, error } = await svc
    .from("shop_order")
    .select(ADMIN_ORDER_COLUMNS)
    .eq("id", orderId)
    .maybeSingle();
  if (error) return failed("order read failed", error.message);
  const row = data as unknown as AdminOrderRow | null;
  if (!row) return { status: 404, message: "That order is gone." };
  const { data: events, error: eventsError } = await svc
    .from("shop_order_event")
    .select("kind, created_at, actor_id, actor_account_id, detail")
    .eq("order_id", row.id)
    .order("created_at", { ascending: true })
    .limit(200);
  if (eventsError)
    return failed("order record read failed", eventsError.message);
  let profiles: Map<string, Profile>;
  try {
    profiles = await profilesFor(svc, [row.buyer_id, row.seller_account_id]);
  } catch (e) {
    return failed("profiles read failed", String(e));
  }
  return {
    status: 200,
    data: {
      ...adminOrderFrom(row, profiles),
      history: (events ?? []).map((e) => {
        const detail = (e.detail ?? {}) as Record<string, unknown>;
        const by =
          detail.by === "staff"
            ? "staff"
            : e.actor_id && e.actor_id === row.buyer_id
              ? "buyer"
              : e.actor_account_id || e.actor_id
                ? "seller"
                : "system";
        return {
          kind: e.kind,
          at: e.created_at,
          by,
          detail,
        } as ShopAdminOrderDetail["history"][number];
      }),
    },
  };
}

/**
 * Staff on one order: cancel it with a full refund (also how a reported
 * problem is upheld), close a report with the sale standing, ask the
 * provider again for a refund, or record one made by hand.
 */
export async function adminShopOrderActionCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
  input: {
    orderId: string;
    action: "staff_cancel" | "resolve_problem" | "refund_retry" | "refund_done";
    reason: string;
  },
  requestMeta?: RequestMeta,
): Promise<AdminEnvelope<{ orderId: string }>> {
  try {
    assertPermission(
      ctx,
      input.action === "resolve_problem" ? "shop.review" : "shop.manage",
    );
  } catch (e) {
    return denied(e);
  }
  const { data: order, error } = await svc
    .from("shop_order")
    .select(
      "id, code, status, refund_status, problem_reported_at, problem_resolved_at",
    )
    .eq("id", input.orderId)
    .maybeSingle();
  if (error) return failed("order read failed", error.message);
  if (!order) return { status: 404, message: "That order is gone." };

  let message = "Done.";
  if (input.action === "staff_cancel" || input.action === "resolve_problem") {
    const upheld =
      input.action === "staff_cancel" &&
      order.problem_reported_at &&
      !order.problem_resolved_at;
    const { data, error: rpcError } = await svc.rpc("shop_order_transition", {
      p_order: order.id,
      p_action: input.action,
      p_actor: ctx.userId,
      p_actor_account: null,
      p_reason:
        input.action === "staff_cancel"
          ? upheld
            ? "problem_refund"
            : "staff"
          : null,
      p_note: input.reason,
      p_pickup_code: null,
    } as never);
    if (rpcError) return failed("transition failed", rpcError.message);
    const result = (data ?? {}) as { error?: string; refundPlanned?: boolean };
    if (result.error) {
      return { status: 409, message: "The order has moved on: reload it." };
    }
    if (input.action === "staff_cancel") {
      await noticeShopOrderCancelled(order.id);
      if (result.refundPlanned)
        await requestPlannedShopRefunds({ orderId: order.id });
      message = "Cancelled; the refund is on its way.";
    } else {
      await noticeShopProblemResolved(order.id);
      message = "Report closed; the sale stands.";
    }
  } else {
    const { data, error: rpcError } = await svc.rpc("shop_order_admin_refund", {
      p_order: order.id,
      p_action: input.action === "refund_retry" ? "retry" : "done",
      p_actor: ctx.userId,
      p_note: input.reason,
    } as never);
    if (rpcError) return failed("refund action failed", rpcError.message);
    const result = (data ?? {}) as { error?: string };
    if (result.error) {
      return {
        status: 409,
        message:
          "Only a refund that failed or never finished can be retried or marked done.",
      };
    }
    if (input.action === "refund_retry") {
      await requestPlannedShopRefunds({ orderId: order.id });
      message = "Asked the provider again.";
    } else {
      message = "Recorded as refunded.";
    }
  }

  await recordAdminAudit(svc, {
    actorId: ctx.userId,
    actorRoles: ctx.roles,
    action: `shop.order.${input.action}`,
    targetType: "shop_order",
    targetId: order.id,
    summary: `Shop order ${order.code}: ${input.action}`,
    reason: input.reason,
    before: {
      status: order.status,
      refundStatus: order.refund_status,
      problemOpen: !!order.problem_reported_at && !order.problem_resolved_at,
    },
    requestMeta: { ...(requestMeta ?? {}), roles: ctx.roles },
  });
  return { status: 200, message, data: { orderId: order.id } };
}
