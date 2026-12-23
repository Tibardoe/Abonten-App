import { logger } from "@abonten/core/logger";
import { fromMajor } from "@abonten/core/money/money";
import {
  decodeShopCursor,
  encodeShopCursor,
  priceShopOrder,
} from "@abonten/core/shop/rules";
import type { Database, Json } from "@abonten/types/database.types";
import type {
  ShopBrowseFilter,
  ShopBuyerOrder,
  ShopCheckoutInput,
  ShopOrderPage,
  ShopPage,
  ShopProductDetail,
  ShopProductPage,
  ShopProductView,
  ShopPublic,
  ShopQuote,
} from "@abonten/types/shopType";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import type { SupabaseClient } from "@supabase/supabase-js";
import { tr } from "../i18n/requestLocale";
import { initiateChargeForAttempt } from "../payments/chargeInit";
import { upsertPaymentAttemptForSession } from "../payments/paymentAttempt";
import {
  type PaymentChoiceInput,
  resolvePaymentChoice,
} from "../payments/paymentChoice";
import type { CheckoutInit } from "../payments/providers/types";
import { serviceFeeRateFor } from "../platform/platformFee";
import {
  isAccountRestricted,
  restrictedAccountMessage,
} from "../security/accountStatus";
import { checkRateLimit } from "../security/rateLimit";
import { getSupabaseServiceClient } from "../supabase/serviceClient";
import {
  noticeShopOrderCancelled,
  noticeShopProblemReported,
} from "./shopNotices";
import { isShopKillSwitchOn, resolveShopAccess } from "./shopProgram";
import { requestPlannedShopRefunds } from "./shopRefunds";
import {
  type Envelope,
  ORDER_COLUMNS,
  type OptionRow,
  type OrderRow,
  type ProductListRow,
  SHOP_COLUMNS,
  type ShopRow,
  buyerOrderFrom,
  minor,
  optionViewFrom,
  productViewFromList,
  shopErrorMessage,
  shopPublicFrom,
} from "./shopShared";

// The buyer's side of the Shop (docs/architecture/shop.md): browsing
// (Explore › Shop, a shop's page, a place's Shop tab, an event's Extras),
// the cart's quote, placing and paying an order, the buyer's Orders. Every
// list goes through shop_products_list, the one listing rule. Ordering
// needs an account; browsing works signed out when the programme's audience
// is everyone.

const PRODUCT_PAGE = 24;
const ORDER_PAGE = 30;

function fail(where: string, message: string): Envelope<never> {
  logger.error(`shopBuyer: ${where} (${message})`);
  return { status: 500, message: tr("somethingWentWrong") };
}

function notFound(): Envelope<never> {
  return { status: 404, message: tr("shopNotFound") };
}

// ── Reading ─────────────────────────────────────────────────────────

type ListArgs = {
  shopId?: string | null;
  eventId?: string | null;
  productId?: string | null;
  category?: string | null;
  query?: string | null;
  lat?: number | null;
  lng?: number | null;
  countryCode?: string | null;
  cursor?: string | null;
  limit?: number;
  includeMenu?: boolean;
};

async function listProducts(
  svc: ServiceRoleClient,
  args: ListArgs,
): Promise<ShopProductPage | "error"> {
  const limit = Math.min(Math.max(args.limit ?? PRODUCT_PAGE, 1), 100);
  const cursor = decodeShopCursor(args.cursor);
  const { data, error } = await svc.rpc("shop_products_list", {
    p_shop: args.shopId ?? null,
    p_event: args.eventId ?? null,
    p_product: args.productId ?? null,
    p_category: args.category ?? null,
    p_query: args.query?.trim() || null,
    p_lat: args.lat ?? null,
    p_lng: args.lng ?? null,
    p_country: args.countryCode ?? null,
    p_cursor_km: cursor?.km ?? null,
    p_cursor_at: cursor?.createdAt ?? null,
    p_cursor_id: cursor?.id ?? null,
    p_limit: limit + 1,
    p_include_menu: args.includeMenu ?? true,
    // PostgREST drops undefined keys; every optional argument goes as null.
  } as never);
  if (error) {
    logger.error(`shopBuyer: product list failed (${error.message})`);
    return "error";
  }
  const rows = (data ?? []) as unknown as ProductListRow[];
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    items: page.map(productViewFromList),
    nextCursor:
      rows.length > limit && last
        ? encodeShopCursor(last.distance_km, last.created_at, last.product_id)
        : null,
  };
}

/** A shop a buyer may see: open or paused, visible, its seller active. */
async function loadVisibleShop(
  svc: ServiceRoleClient,
  by: { id?: string; slug?: string; placeId?: string },
): Promise<ShopRow | null | "error"> {
  let query = svc
    .from("shop")
    .select(SHOP_COLUMNS)
    .in("status", ["open", "paused"]);
  if (by.id) query = query.eq("id", by.id);
  if (by.slug) query = query.eq("slug", by.slug.trim().toLowerCase());
  if (by.placeId) query = query.eq("place_id", by.placeId);
  const { data, error } = await query.maybeSingle();
  if (error) {
    logger.error(`shopBuyer: shop read failed (${error.message})`);
    return "error";
  }
  const row = data as unknown as ShopRow | null;
  if (!row || row.moderation_state !== "visible") return null;
  const [{ data: seller }, { data: team }, { data: hiddenCountries }, place] =
    await Promise.all([
      svc
        .from("user_info")
        .select("status_id")
        .eq("id", row.account_id)
        .maybeSingle(),
      svc
        .from("team")
        .select("status")
        .eq("account_id", row.account_id)
        .maybeSingle(),
      svc.rpc("hidden_listing_countries"),
      row.place_id
        ? svc
            .from("place")
            .select("status, moderation_state, temporary_status")
            .eq("id", row.place_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
  if (seller?.status_id !== 1) return null;
  if (team && team.status !== "active") return null;
  // A place's shop shows only while the place itself is listed (the same
  // rule as shop_products_list).
  if (row.place_id) {
    const p = place.data as {
      status: string;
      moderation_state: string | null;
      temporary_status: string | null;
    } | null;
    if (
      !p ||
      p.status !== "published" ||
      p.moderation_state === "hidden" ||
      p.moderation_state === "removed" ||
      p.temporary_status === "permanently_closed"
    ) {
      return null;
    }
  }
  const hiddenList = (hiddenCountries ?? []) as unknown as string[];
  if (hiddenList.includes(row.country_code.trim())) return null;
  return row;
}

async function publicView(
  svc: ServiceRoleClient,
  row: ShopRow,
  sellingEnabled: boolean,
  deliveryEnabled: boolean,
): Promise<ShopPublic> {
  const [{ data: seller }, place, feeRate] = await Promise.all([
    svc
      .from("user_info")
      .select("full_name, username")
      .eq("id", row.account_id)
      .maybeSingle(),
    row.place_id
      ? svc
          .from("place")
          .select("name, slug")
          .eq("id", row.place_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    serviceFeeRateFor(
      svc,
      { currency: row.currency.trim(), countryCode: row.country_code.trim() },
      { cached: true },
    ),
  ]);
  const placeRow = (
    place as { data: { name: string; slug: string | null } | null }
  ).data;
  const view = shopPublicFrom(row, {
    sellerName: seller?.full_name?.trim() || seller?.username || null,
    sellerUsername: seller?.username ?? null,
    placeName: placeRow?.name ?? null,
    placeSlug: placeRow?.slug ?? null,
    takingOrders:
      sellingEnabled &&
      row.status === "open" &&
      (row.pickup_enabled || (row.delivery_enabled && deliveryEnabled)),
    serviceFeeRate: feeRate,
  });
  // Delivery is offered only while the programme allows it.
  return { ...view, deliveryEnabled: view.deliveryEnabled && deliveryEnabled };
}

/** Products across shops (Explore › Shop, search). */
export async function browseShopProductsCore(
  svc: ServiceRoleClient,
  viewerId: string | null,
  filter: ShopBrowseFilter,
): Promise<Envelope<ShopProductPage>> {
  const { program } = await resolveShopAccess(svc, viewerId);
  if (!program.enabled)
    return { status: 200, data: { items: [], nextCursor: null } };
  const page = await listProducts(svc, {
    shopId: filter.shopId ?? null,
    eventId: filter.eventId ?? null,
    category: filter.category ?? null,
    query: filter.query ?? null,
    lat: filter.lat ?? null,
    lng: filter.lng ?? null,
    countryCode: filter.countryCode ?? null,
    cursor: filter.cursor ?? null,
    limit: filter.limit,
  });
  if (page === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  return { status: 200, data: page };
}

/** A shop's page by its address (slug), with its first products. */
export async function getShopPageCore(
  svc: ServiceRoleClient,
  viewerId: string | null,
  input: { slug: string; cursor?: string | null },
): Promise<Envelope<ShopPage>> {
  const { program, settings } = await resolveShopAccess(svc, viewerId);
  if (!program.enabled) return notFound();
  const row = await loadVisibleShop(svc, { slug: input.slug });
  if (row === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (!row) return notFound();
  const [shop, products] = await Promise.all([
    publicView(svc, row, program.sellingEnabled, !!settings?.delivery_enabled),
    listProducts(svc, {
      shopId: row.id,
      cursor: input.cursor ?? null,
      limit: 48,
    }),
  ]);
  if (products === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  return { status: 200, data: { shop, products } };
}

/** A place's shop for its page's Shop tab (null: the place has none). */
export async function getPlaceShopCore(
  svc: ServiceRoleClient,
  viewerId: string | null,
  placeId: string,
): Promise<Envelope<ShopPage | null>> {
  const { program, settings } = await resolveShopAccess(svc, viewerId);
  if (!program.enabled) return { status: 200, data: null };
  const row = await loadVisibleShop(svc, { placeId });
  if (row === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (!row) return { status: 200, data: null };
  const [shop, products] = await Promise.all([
    publicView(svc, row, program.sellingEnabled, !!settings?.delivery_enabled),
    listProducts(svc, { shopId: row.id, limit: 48 }),
  ]);
  if (products === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (products.items.length === 0) return { status: 200, data: null };
  return { status: 200, data: { shop, products } };
}

/**
 * An account's own shop (not a place's), for its profile's Shop link. Null
 * when it has none, or none with an item to show.
 */
export async function getAccountShopCore(
  svc: ServiceRoleClient,
  viewerId: string | null,
  accountId: string,
): Promise<Envelope<ShopPublic | null>> {
  const { program, settings } = await resolveShopAccess(svc, viewerId);
  if (!program.enabled) return { status: 200, data: null };
  const { data: own, error } = await svc
    .from("shop")
    .select("id")
    .eq("account_id", accountId)
    .is("place_id", null)
    .in("status", ["open", "paused"])
    .maybeSingle();
  if (error) return fail("account shop read failed", error.message);
  if (!own) return { status: 200, data: null };
  const row = await loadVisibleShop(svc, { id: own.id });
  if (row === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (!row) return { status: 200, data: null };
  const products = await listProducts(svc, { shopId: row.id, limit: 1 });
  if (products === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (products.items.length === 0) return { status: 200, data: null };
  return {
    status: 200,
    data: await publicView(
      svc,
      row,
      program.sellingEnabled,
      !!settings?.delivery_enabled,
    ),
  };
}

/**
 * An event's Extras: its organizer's products linked to it (merch, food
 * picked up on the day), with the shop each belongs to.
 */
export async function getEventExtrasCore(
  svc: ServiceRoleClient,
  viewerId: string | null,
  eventId: string,
): Promise<Envelope<{ items: ShopProductView[]; shops: ShopPublic[] }>> {
  const { program, settings } = await resolveShopAccess(svc, viewerId);
  if (!program.enabled) return { status: 200, data: { items: [], shops: [] } };
  const page = await listProducts(svc, { eventId, limit: 48 });
  if (page === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  const shopIds = [...new Set(page.items.map((p) => p.shopId))];
  const shops: ShopPublic[] = [];
  for (const id of shopIds) {
    const row = await loadVisibleShop(svc, { id });
    if (row && row !== "error") {
      shops.push(
        await publicView(
          svc,
          row,
          program.sellingEnabled,
          !!settings?.delivery_enabled,
        ),
      );
    }
  }
  return { status: 200, data: { items: page.items, shops } };
}

/** One product with its options and shop. */
export async function getShopProductCore(
  svc: ServiceRoleClient,
  viewerId: string | null,
  productId: string,
): Promise<Envelope<ShopProductDetail>> {
  const { program, settings } = await resolveShopAccess(svc, viewerId);
  if (!program.enabled) return notFound();
  const page = await listProducts(svc, { productId, limit: 1 });
  if (page === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  const product = page.items[0];
  if (!product) return { status: 404, message: tr("shopProductNotFound") };
  const row = await loadVisibleShop(svc, { id: product.shopId });
  if (row === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (!row) return { status: 404, message: tr("shopProductNotFound") };
  const { data: opts, error } = await svc
    .from("shop_product_option")
    .select("id, product_id, name, price, stock, status, position")
    .eq("product_id", product.id)
    .eq("status", "active")
    .order("position", { ascending: true });
  if (error) return fail("options read failed", error.message);
  // An Extra picked up at an event names the event, while it is listed
  // (published, visible, not postponed) — never a hidden or removed one.
  let event: ShopProductDetail["event"] = null;
  if (product.eventId) {
    const { data: ev, error: eventError } = await svc
      .from("event")
      .select(
        "id, event_code, title, starts_at, timezone, status, moderation_state, postponed_at",
      )
      .eq("id", product.eventId)
      .maybeSingle();
    if (eventError)
      return fail("product event read failed", eventError.message);
    if (
      ev &&
      ev.status === "published" &&
      !ev.postponed_at &&
      !["hidden", "removed"].includes(ev.moderation_state ?? "visible")
    ) {
      event = {
        id: ev.id,
        code: ev.event_code,
        title: ev.title,
        startsAt: ev.starts_at,
        timezone: ev.timezone,
      };
    }
  }
  return {
    status: 200,
    data: {
      event,
      product: {
        ...product,
        options: ((opts ?? []) as unknown as OptionRow[]).map((o) =>
          optionViewFrom(o, product.currency),
        ),
      },
      shop: await publicView(
        svc,
        row,
        program.sellingEnabled,
        !!settings?.delivery_enabled,
      ),
    },
  };
}

// ── The cart ────────────────────────────────────────────────────────

type QuoteProblem = { status: 400 | 403 | 404 | 409 | 503; message: string };

async function priceCart(
  svc: ServiceRoleClient,
  input: Pick<ShopCheckoutInput, "shopId" | "lines" | "fulfilment">,
): Promise<
  | { ok: true; quote: ShopQuote; shop: ShopRow }
  | { ok: false; problem: QuoteProblem }
> {
  const row = await loadVisibleShop(svc, { id: input.shopId });
  if (row === "error") {
    return {
      ok: false,
      problem: { status: 503, message: tr("somethingWentWrong") },
    };
  }
  if (!row || row.status !== "open") {
    return { ok: false, problem: shopErrorMessage("shop_closed") };
  }
  const currency = row.currency.trim();
  if (input.lines.length === 0)
    return { ok: false, problem: shopErrorMessage("empty") };

  const ids = [...new Set(input.lines.map((l) => l.productId))];
  const { data: products, error } = await svc
    .from("shop_product")
    .select(
      "id, shop_id, price, stock, max_per_order, sell_online, status, review_state, moderation_state",
    )
    .in("id", ids);
  if (error) {
    logger.error(`shopBuyer: cart read failed (${error.message})`);
    return {
      ok: false,
      problem: { status: 503, message: tr("somethingWentWrong") },
    };
  }
  const { data: options } = await svc
    .from("shop_product_option")
    .select("id, product_id, name, price, stock, status, position")
    .in("product_id", ids)
    .eq("status", "active");
  const byId = new Map((products ?? []).map((p) => [p.id, p]));
  const optionsOf = new Map<string, OptionRow[]>();
  for (const o of (options ?? []) as unknown as OptionRow[]) {
    optionsOf.set(o.product_id, [...(optionsOf.get(o.product_id) ?? []), o]);
  }

  const priced: { unitMinor: number; quantity: number }[] = [];
  for (const line of input.lines) {
    const p = byId.get(line.productId);
    if (
      !p ||
      p.shop_id !== row.id ||
      p.status !== "active" ||
      p.review_state !== "approved" ||
      p.moderation_state !== "visible" ||
      !p.sell_online
    ) {
      return { ok: false, problem: shopErrorMessage("unavailable") };
    }
    if (p.max_per_order != null && line.quantity > p.max_per_order) {
      return {
        ok: false,
        problem: shopErrorMessage("max_per_order", { max: p.max_per_order }),
      };
    }
    const opts = optionsOf.get(p.id) ?? [];
    let unit = minor(p.price, currency);
    if (opts.length > 0) {
      const o = opts.find((x) => x.id === line.optionId);
      if (!line.optionId)
        return { ok: false, problem: shopErrorMessage("choose_option") };
      if (!o) return { ok: false, problem: shopErrorMessage("unavailable") };
      if (o.stock != null && o.stock < line.quantity) {
        return {
          ok: false,
          problem: shopErrorMessage("out_of_stock", { left: o.stock }),
        };
      }
      if (o.price != null) unit = minor(o.price, currency);
    } else {
      if (line.optionId)
        return { ok: false, problem: shopErrorMessage("unavailable") };
      if (p.stock != null && p.stock < line.quantity) {
        return {
          ok: false,
          problem: shopErrorMessage("out_of_stock", { left: p.stock }),
        };
      }
    }
    priced.push({ unitMinor: unit, quantity: line.quantity });
  }

  const feeRate = await serviceFeeRateFor(
    svc,
    { currency, countryCode: row.country_code.trim() },
    { cached: true },
  );
  const delivery =
    input.fulfilment === "delivery" ? minor(row.delivery_fee, currency) : 0;
  const pricing = priceShopOrder(priced, delivery, feeRate);
  return {
    ok: true,
    shop: row,
    quote: { currency, ...pricing, serviceFeeRate: feeRate },
  };
}

/** What the cart costs now (display only: the order is priced again). */
export async function quoteShopOrderCore(
  svc: ServiceRoleClient,
  viewerId: string | null,
  input: Pick<ShopCheckoutInput, "shopId" | "lines" | "fulfilment">,
): Promise<Envelope<ShopQuote>> {
  const { program } = await resolveShopAccess(svc, viewerId);
  if (!program.enabled) return notFound();
  const priced = await priceCart(svc, input);
  if (!priced.ok) return priced.problem;
  return { status: 200, data: priced.quote };
}

// ── Placing and paying ──────────────────────────────────────────────

export type ShopPaymentStart = {
  orderId: string;
  code: string;
  attemptId: string;
  currency: string;
  totalMinor: number;
  payment: CheckoutInit;
};

async function startCharge(
  supabase: SupabaseClient<Database>,
  userId: string,
  email: string,
  order: {
    id: string;
    code: string;
    currency: string;
    total: number | string;
    country_code: string;
    shopName: string;
  },
  choiceInput: PaymentChoiceInput,
  callbackUrlFor: (code: string, attemptId: string) => string,
): Promise<Envelope<ShopPaymentStart>> {
  const currency = order.currency.trim();
  const resolved = await resolvePaymentChoice(supabase, userId, choiceInput, {
    countryCode: order.country_code,
    currency,
  });
  if (!resolved.ok)
    return { status: resolved.status, message: resolved.message };
  const choice = resolved.choice;
  const amount = fromMajor(Number(order.total), currency);

  // Twice at most: an open attempt started for another method is retired
  // by chargeInit, and the second pass starts fresh.
  for (let pass = 0; pass < 2; pass++) {
    const attempt = await upsertPaymentAttemptForSession(
      userId,
      "shop_order_id",
      order.id,
      Number(order.total),
      currency,
      choice.paymentMethodId,
      undefined,
      { countryCode: order.country_code, provider: choice.providerCode },
      { method: choice.methodCode },
    );
    if (attempt.status !== 200) {
      return { status: attempt.status, message: attempt.message };
    }
    const charge = await initiateChargeForAttempt({
      attempt: attempt.data,
      amount,
      countryCode: order.country_code,
      email,
      paymentMethod: choice.saved,
      methodCode: choice.methodCode,
      providerCode: choice.providerCode,
      callbackUrl: callbackUrlFor(order.code, attempt.data.id),
      description: tr("shopOrderPaymentDescription", {
        code: order.code,
        shop: order.shopName,
      }),
    });
    if (charge.status === 200) {
      return {
        status: 200,
        data: {
          orderId: order.id,
          code: order.code,
          attemptId: attempt.data.id,
          currency,
          totalMinor: amount.amountMinor,
          payment: charge.data,
        },
      };
    }
    if (charge.status === 409 && "busy" in charge) {
      return { status: 409, message: charge.message };
    }
    if (charge.status === 409 && pass === 0) continue;
    return { status: charge.status, message: charge.message };
  }
  return { status: 409, message: tr("thisOrderChangedSinceItsPayment") };
}

async function buyerGate(
  svc: ServiceRoleClient,
  userId: string,
  email: string | undefined,
): Promise<Envelope<{ email: string }>> {
  if (isShopKillSwitchOn()) {
    return { status: 503, message: tr("shopOrdersPausedRightNow") };
  }
  const { program } = await resolveShopAccess(svc, userId);
  if (!program.enabled) return notFound();
  if (!program.sellingEnabled) {
    return { status: 503, message: tr("shopOrdersPausedRightNow") };
  }
  if (!email) {
    return { status: 400, message: tr("yourAccountNeedsAVerifiedEmail") };
  }
  if (await isAccountRestricted(userId)) {
    return { status: 403, message: restrictedAccountMessage() };
  }
  return { status: 200, data: { email } };
}

/**
 * Places an order (its stock held for the programme's hold time) and starts
 * its payment. Prices, the delivery fee and the service fee come from the
 * rows (shop_order_create), never from the caller.
 */
export async function placeShopOrderCore(
  supabase: SupabaseClient<Database>,
  userId: string,
  userEmail: string | undefined,
  input: ShopCheckoutInput & PaymentChoiceInput,
  callbackUrlFor: (code: string, attemptId: string) => string,
): Promise<Envelope<ShopPaymentStart>> {
  const svc = getSupabaseServiceClient();
  const gate = await buyerGate(svc, userId, userEmail);
  if (gate.status !== 200) return gate;
  if (!(await checkRateLimit(`shop-order:${userId}`, 10, 60))) {
    return { status: 429, message: tr("tooManyAttemptsTryAgainLater") };
  }

  const { data: shop, error: shopError } = await svc
    .from("shop")
    .select("id, name, currency, country_code")
    .eq("id", input.shopId)
    .maybeSingle();
  if (shopError) return fail("shop read failed", shopError.message);
  if (!shop) return notFound();
  const feeRate = await serviceFeeRateFor(svc, {
    currency: shop.currency.trim(),
    countryCode: shop.country_code.trim(),
  });

  const { data, error } = await svc.rpc("shop_order_create", {
    p_buyer: userId,
    p_shop: shop.id,
    p_items: input.lines.map((l) => ({
      productId: l.productId,
      optionId: l.optionId ?? null,
      quantity: l.quantity,
    })) as unknown as Json,
    p_fulfilment: input.fulfilment,
    p_event: null,
    p_delivery: (input.fulfilment === "delivery" && input.delivery
      ? {
          address: input.delivery.address,
          phone: input.delivery.phone,
          note: input.delivery.note ?? null,
        }
      : null) as unknown as Json,
    p_buyer_note: input.buyerNote ?? null,
    p_fee_rate: feeRate,
  } as never);
  if (error) return fail("order create failed", error.message);
  const created = (data ?? {}) as {
    error?: string;
    orderId?: string;
    code?: string;
    currency?: string;
    total?: number | string;
    countryCode?: string;
  };
  if (created.error || !created.orderId || !created.code) {
    return shopErrorMessage(created.error, created as Record<string, unknown>);
  }

  const started = await startCharge(
    supabase,
    userId,
    gate.data.email,
    {
      id: created.orderId,
      code: created.code,
      currency: String(created.currency ?? shop.currency),
      total: created.total ?? 0,
      country_code: String(created.countryCode ?? shop.country_code),
      shopName: shop.name,
    },
    input,
    callbackUrlFor,
  );
  if (started.status !== 200) {
    // The charge could not start: give the stock back now rather than in
    // half an hour.
    await svc.rpc("shop_order_transition", {
      p_order: created.orderId,
      p_action: "cancel_buyer",
      p_actor: userId,
      p_actor_account: userId,
      p_reason: null,
      p_note: null,
      p_pickup_code: null,
    } as never);
  }
  return started;
}

/** Pays an order already placed and still waiting (the page was closed). */
export async function payShopOrderCore(
  supabase: SupabaseClient<Database>,
  userId: string,
  userEmail: string | undefined,
  input: { code: string } & PaymentChoiceInput,
  callbackUrlFor: (code: string, attemptId: string) => string,
): Promise<Envelope<ShopPaymentStart>> {
  const svc = getSupabaseServiceClient();
  const gate = await buyerGate(svc, userId, userEmail);
  if (gate.status !== 200) return gate;
  const { data: order, error } = await svc
    .from("shop_order")
    .select(
      "id, code, status, currency, total, country_code, expires_at, shop:shop_id(name, status)",
    )
    .eq("code", input.code.trim().toUpperCase())
    .eq("buyer_id", userId)
    .maybeSingle();
  if (error) return fail("order read failed", error.message);
  if (!order) return { status: 404, message: tr("shopOrderNotFound") };
  const shop = order.shop as unknown as { name: string; status: string } | null;
  if (
    order.status !== "pending_payment" ||
    new Date(order.expires_at).getTime() <= Date.now() ||
    shop?.status !== "open"
  ) {
    return { status: 409, message: tr("shopOrderNoLongerPayable") };
  }
  return startCharge(
    supabase,
    userId,
    gate.data.email,
    {
      id: order.id,
      code: order.code,
      currency: order.currency,
      total: order.total,
      country_code: order.country_code,
      shopName: shop?.name ?? "",
    },
    input,
    callbackUrlFor,
  );
}

// ── The buyer's orders ──────────────────────────────────────────────

export async function listBuyerOrdersCore(
  svc: ServiceRoleClient,
  userId: string,
  input: { cursor?: string | null } = {},
): Promise<Envelope<ShopOrderPage<ShopBuyerOrder>>> {
  const now = new Date().toISOString();
  let query = svc
    .from("shop_order")
    .select(ORDER_COLUMNS)
    .eq("buyer_id", userId)
    // An order never paid is not kept in the list once it closed, and one
    // waiting for payment only until its time runs out. Filtered here, not
    // after the read, so the page and its cursor agree.
    .or(
      `and(transaction_id.not.is.null,status.neq.pending_payment),and(status.eq.pending_payment,expires_at.gt.${now})`,
    )
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(ORDER_PAGE + 1);
  if (input.cursor) {
    const [at, id] = input.cursor.split("|");
    if (
      at &&
      id &&
      /^[0-9a-f-]{36}$/i.test(id) &&
      !Number.isNaN(new Date(at).getTime())
    ) {
      query = query.or(
        `created_at.lt.${at},and(created_at.eq.${at},id.lt.${id})`,
      );
    }
  }
  const { data, error } = await query;
  if (error) return fail("orders read failed", error.message);
  const rows = (data ?? []) as unknown as OrderRow[];
  const page = rows.slice(0, ORDER_PAGE);
  const last = rows.length > ORDER_PAGE ? page[page.length - 1] : null;
  return {
    status: 200,
    data: {
      items: page.map(buyerOrderFrom),
      nextCursor: last ? `${last.created_at}|${last.id}` : null,
    },
  };
}

async function loadBuyerOrder(
  svc: ServiceRoleClient,
  userId: string,
  code: string,
): Promise<OrderRow | null | "error"> {
  const { data, error } = await svc
    .from("shop_order")
    .select(ORDER_COLUMNS)
    .eq("code", code.trim().toUpperCase())
    .eq("buyer_id", userId)
    .maybeSingle();
  if (error) {
    logger.error(`shopBuyer: order read failed (${error.message})`);
    return "error";
  }
  return data as unknown as OrderRow | null;
}

export async function getBuyerOrderCore(
  svc: ServiceRoleClient,
  userId: string,
  code: string,
): Promise<Envelope<ShopBuyerOrder>> {
  const row = await loadBuyerOrder(svc, userId, code);
  if (row === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (!row) return { status: 404, message: tr("shopOrderNotFound") };
  return { status: 200, data: buyerOrderFrom(row) };
}

/**
 * The buyer cancels: an unpaid order lets its stock go; a paid one the
 * seller has not accepted is cancelled and refunded in full.
 */
export async function cancelBuyerOrderCore(
  svc: ServiceRoleClient,
  userId: string,
  code: string,
): Promise<Envelope<ShopBuyerOrder>> {
  const row = await loadBuyerOrder(svc, userId, code);
  if (row === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (!row) return { status: 404, message: tr("shopOrderNotFound") };
  if (row.status === "pending_payment") {
    // A payment being confirmed right now: let it land, then the buyer can
    // cancel the paid order (refunded) instead of racing it.
    const { data: processing } = await svc
      .from("payment_attempt")
      .select("id")
      .eq("shop_order_id", row.id)
      .eq("status", "processing")
      .limit(1);
    if ((processing ?? []).length > 0) {
      return {
        status: 409,
        message: tr("paymentIsCurrentlyBeingProcessedFor"),
      };
    }
  }
  const { data, error } = await svc.rpc("shop_order_transition", {
    p_order: row.id,
    p_action: "cancel_buyer",
    p_actor: userId,
    p_actor_account: userId,
    p_reason: null,
    p_note: null,
    p_pickup_code: null,
  } as never);
  if (error) return fail("cancel failed", error.message);
  const result = (data ?? {}) as { error?: string; refundPlanned?: boolean };
  if (result.error) {
    return result.error === "state"
      ? { status: 409, message: tr("shopOrderCannotCancelNow") }
      : shopErrorMessage(result.error);
  }
  if (result.refundPlanned) {
    await noticeShopOrderCancelled(row.id);
    await requestPlannedShopRefunds({ orderId: row.id });
  }
  return getBuyerOrderCore(svc, userId, row.code);
}

/**
 * The buyer reports a problem (not received, not as described). The
 * order's money waits for the seller until staff look at it.
 */
export async function reportShopProblemCore(
  svc: ServiceRoleClient,
  userId: string,
  input: { code: string; note: string },
): Promise<Envelope<ShopBuyerOrder>> {
  const row = await loadBuyerOrder(svc, userId, input.code);
  if (row === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (!row) return { status: 404, message: tr("shopOrderNotFound") };
  if (!(await checkRateLimit(`shop-problem:${userId}`, 5, 3600))) {
    return { status: 429, message: tr("tooManyAttemptsTryAgainLater") };
  }
  const { data, error } = await svc.rpc("shop_order_transition", {
    p_order: row.id,
    p_action: "report_problem",
    p_actor: userId,
    p_actor_account: userId,
    p_reason: null,
    p_note: input.note,
    p_pickup_code: null,
  } as never);
  if (error) return fail("report failed", error.message);
  const result = (data ?? {}) as { error?: string };
  if (result.error) {
    return result.error === "state"
      ? { status: 409, message: tr("shopProblemCannotReportNow") }
      : shopErrorMessage(result.error);
  }
  await noticeShopProblemReported(row.id);
  return getBuyerOrderCore(svc, userId, row.code);
}
