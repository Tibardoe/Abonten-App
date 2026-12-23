import { logger } from "@abonten/core/logger";
import { money, toMajor } from "@abonten/core/money/money";
import {
  SHOP_DECLINE_REASONS,
  SHOP_LIMITS,
  SHOP_SELLER_CANCEL_REASONS,
  isShopCategory,
  isShopPhotoOf,
  shopSlugBase,
} from "@abonten/core/shop/rules";
import type {
  ShopCancelReason,
  ShopInsights,
  ShopManage,
  ShopOrderHistoryEntry,
  ShopOrderPage,
  ShopPhoto,
  ShopProductManage,
  ShopProductSaveInput,
  ShopSaveInput,
  ShopSellerAction,
  ShopSellerHome,
  ShopSellerOrder,
} from "@abonten/types/shopType";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import { tr } from "../i18n/requestLocale";
import { getMarketOrDefault } from "../markets/marketConfig";
import { serviceFeeRateFor } from "../platform/platformFee";
import {
  isAccountRestricted,
  restrictedAccountMessage,
} from "../security/accountStatus";
import { type ActingAccount, actorReachesPlace } from "../teams/actingAccount";
import { noticeShopOrderCancelled, noticeShopOrderStep } from "./shopNotices";
import { readShopSettings, resolveShopAccess } from "./shopProgram";
import { requestPlannedShopRefunds } from "./shopRefunds";
import {
  type Envelope,
  ORDER_COLUMNS,
  type OptionRow,
  type OrderRow,
  PRODUCT_COLUMNS,
  type ProductRow,
  SHOP_COLUMNS,
  type ShopRow,
  minor,
  photosFrom,
  pointFrom,
  pointText,
  productManageFrom,
  sellerOrderFrom,
  shopErrorMessage,
  shopPublicFrom,
} from "./shopShared";

// The seller's side of the Shop (docs/architecture/shop.md): a person
// or a team (members by role: shop.manage for the shop and its products,
// orders.fulfil for orders, checked by the transport's resolveActingAccount)
// runs one shop of their own and one per place they own. Every write goes
// through the service role after the account was resolved; orders move only
// through shop_order_transition.

type Actor = Pick<ActingAccount, "personId" | "accountId" | "placeIds">;

const OPEN_ORDER_STATUSES = ["paid", "accepted", "ready", "out_for_delivery"];
const DONE_ORDER_STATUSES = ["completed", "cancelled"];
const ORDER_PAGE = 30;

function fail(where: string, message: string): Envelope<never> {
  logger.error(`shopSeller: ${where} (${message})`);
  return { status: 500, message: tr("somethingWentWrong") };
}

function clean(value: string | null | undefined, max: number): string | null {
  const v = (value ?? "").trim();
  return v ? v.slice(0, max) : null;
}

/** The shop, if this account runs it and the actor reaches its place. */
async function loadOwnShop(
  svc: ServiceRoleClient,
  actor: Actor,
  shopId: string,
): Promise<ShopRow | null | "error"> {
  const { data, error } = await svc
    .from("shop")
    .select(SHOP_COLUMNS)
    .eq("id", shopId)
    .eq("account_id", actor.accountId)
    .maybeSingle();
  if (error) {
    logger.error(`shopSeller: shop read failed (${error.message})`);
    return "error";
  }
  const row = data as unknown as ShopRow | null;
  if (!row) return null;
  if (
    actor.placeIds &&
    !(row.place_id && actorReachesPlace(actor, row.place_id))
  ) {
    return null;
  }
  return row;
}

async function sellerIdentity(
  svc: ServiceRoleClient,
  accountId: string,
): Promise<{ name: string | null; username: string | null }> {
  const { data } = await svc
    .from("user_info")
    .select("full_name, username")
    .eq("id", accountId)
    .maybeSingle();
  return {
    name: data?.full_name?.trim() || data?.username || null,
    username: data?.username ?? null,
  };
}

async function manageView(
  svc: ServiceRoleClient,
  row: ShopRow,
  sellingEnabled: boolean,
): Promise<ShopManage> {
  const [seller, place, products, waiting, open, feeRate] = await Promise.all([
    sellerIdentity(svc, row.account_id),
    row.place_id
      ? svc
          .from("place")
          .select("name, slug")
          .eq("id", row.place_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    svc
      .from("shop_product")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", row.id)
      .neq("status", "archived"),
    svc
      .from("shop_product")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", row.id)
      .neq("status", "archived")
      .eq("review_state", "waiting"),
    svc
      .from("shop_order")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", row.id)
      .in("status", OPEN_ORDER_STATUSES),
    serviceFeeRateFor(
      svc,
      { currency: row.currency.trim(), countryCode: row.country_code.trim() },
      { cached: true },
    ),
  ]);
  const placeRow = (
    place as { data: { name: string; slug: string | null } | null }
  ).data;
  return {
    ...shopPublicFrom(row, {
      sellerName: seller.name,
      sellerUsername: seller.username,
      placeName: placeRow?.name ?? null,
      placeSlug: placeRow?.slug ?? null,
      takingOrders:
        sellingEnabled &&
        row.status === "open" &&
        row.moderation_state === "visible",
      serviceFeeRate: feeRate,
    }),
    autoAccept: row.auto_accept,
    contactPhone: row.contact_phone,
    trusted: !!row.trusted_at,
    moderationState: row.moderation_state,
    pausedReason: row.paused_reason,
    location: pointFrom(row.location),
    productCount: products.count ?? 0,
    waitingCount: waiting.count ?? 0,
    openOrderCount: open.count ?? 0,
  };
}

// ── Shops ───────────────────────────────────────────────────────────

/** The seller's shops, and the places where they could open one. */
export async function getSellerHomeCore(
  svc: ServiceRoleClient,
  actor: Actor,
): Promise<Envelope<ShopSellerHome>> {
  const { program } = await resolveShopAccess(svc, actor.personId);
  const { data, error } = await svc
    .from("shop")
    .select(SHOP_COLUMNS)
    .eq("account_id", actor.accountId)
    .neq("status", "closed")
    .order("created_at", { ascending: true });
  if (error) return fail("home read failed", error.message);
  const rows = ((data ?? []) as unknown as ShopRow[]).filter(
    (r) =>
      !actor.placeIds || (r.place_id && actorReachesPlace(actor, r.place_id)),
  );
  const shops = await Promise.all(
    rows.map((r) => manageView(svc, r, program.sellingEnabled)),
  );

  const [{ data: places, error: placeError }, { data: account }] =
    await Promise.all([
      svc
        .from("place")
        .select("id, name, slug, country_code")
        .eq("owner_id", actor.accountId)
        .order("name", { ascending: true })
        .limit(200),
      svc
        .from("user_info")
        .select("country_code")
        .eq("id", actor.accountId)
        .maybeSingle(),
    ]);
  if (placeError) return fail("places read failed", placeError.message);
  const withShop = new Set(rows.map((r) => r.place_id).filter(Boolean));
  const open = (places ?? [])
    .filter((p) => !withShop.has(p.id))
    .filter((p) => !actor.placeIds || actorReachesPlace(actor, p.id));
  // The currency a new shop will sell in, so the form can take its
  // delivery fee in it before the shop exists (saveShopCore uses the same
  // market rule).
  const currencyOf = async (country: string | null | undefined) =>
    (await getMarketOrDefault(country ?? null)).defaultCurrency;
  return {
    status: 200,
    data: {
      program,
      shops,
      places: await Promise.all(
        open.map(async (p) => ({
          id: p.id,
          name: p.name,
          slug: p.slug ?? null,
          currency: await currencyOf(p.country_code),
        })),
      ),
      canOpenOwnShop: !actor.placeIds && !rows.some((r) => r.place_id === null),
      ownShopCurrency: await currencyOf(account?.country_code),
    },
  };
}

export async function getSellerShopCore(
  svc: ServiceRoleClient,
  actor: Actor,
  shopId: string,
): Promise<Envelope<ShopManage>> {
  const row = await loadOwnShop(svc, actor, shopId);
  if (row === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (!row) return { status: 404, message: tr("shopNotFound") };
  const settings = await readShopSettings(svc);
  return {
    status: 200,
    data: await manageView(svc, row, !!settings?.selling_enabled),
  };
}

async function uniqueSlug(
  svc: ServiceRoleClient,
  name: string,
): Promise<string> {
  const base = shopSlugBase(name);
  const { data } = await svc
    .from("shop")
    .select("slug")
    .like("slug", `${base}%`)
    .limit(500);
  const taken = new Set((data ?? []).map((r) => r.slug));
  if (!taken.has(base)) return base;
  for (let i = 2; i < 500; i++) {
    const candidate = `${base}-${i}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}-${Math.random().toString(36).slice(2, 8)}`;
}

type ShopFields = {
  name: string;
  about: string | null;
  image_public_id: string | null;
  image_version: string | null;
  pickup_enabled: boolean;
  pickup_address: string | null;
  pickup_instructions: string | null;
  location: string | null;
  delivery_enabled: boolean;
  delivery_fee: number;
  delivery_areas: string | null;
  delivery_note: string | null;
  ready_minutes: number | null;
  auto_accept: boolean;
  contact_phone: string | null;
};

function shopFields(
  input: ShopSaveInput,
  currency: string,
  accountId: string,
  current: ShopRow | null,
  fallbackLocation: { lat: number; lng: number } | null,
): { ok: true; fields: ShopFields } | { ok: false; message: string } {
  const name = (input.name ?? "").trim();
  if (
    name.length < SHOP_LIMITS.nameMin ||
    name.length > SHOP_LIMITS.shopNameMax
  ) {
    return { ok: false, message: tr("shopNameLength") };
  }
  if (!input.pickupEnabled && !input.deliveryEnabled) {
    return { ok: false, message: tr("shopChooseFulfilment") };
  }
  const feeMinor = input.deliveryEnabled ? (input.deliveryFeeMinor ?? 0) : 0;
  if (!Number.isInteger(feeMinor) || feeMinor < 0) {
    return { ok: false, message: tr("shopDeliveryFeeInvalid") };
  }
  let image: ShopPhoto | null = input.image ?? null;
  if (image) {
    const unchanged = current?.image_public_id === image.publicId;
    if (!unchanged && !isShopPhotoOf(image.publicId, accountId)) {
      return { ok: false, message: tr("shopPhotoNotYours") };
    }
  } else {
    image = null;
  }
  const point = input.location ?? fallbackLocation;
  return {
    ok: true,
    fields: {
      name,
      about: clean(input.about, SHOP_LIMITS.aboutMax),
      image_public_id: image?.publicId ?? null,
      image_version: image ? (image.version ?? null) : null,
      pickup_enabled: input.pickupEnabled,
      pickup_address: clean(input.pickupAddress, SHOP_LIMITS.addressMax),
      pickup_instructions: clean(input.pickupInstructions, SHOP_LIMITS.noteMax),
      location: point ? pointText(point) : null,
      delivery_enabled: input.deliveryEnabled,
      delivery_fee: toMajor(money(feeMinor, currency)),
      delivery_areas: clean(input.deliveryAreas, 500),
      delivery_note: clean(input.deliveryNote, SHOP_LIMITS.noteMax),
      ready_minutes: input.readyMinutes ?? null,
      auto_accept: !!input.autoAccept,
      contact_phone: clean(input.contactPhone, 40),
    },
  };
}

/**
 * Opens a shop (no shopId) or changes one. A place's shop takes the place's
 * country, zone and position; an account's own shop its market's.
 */
export async function saveShopCore(
  svc: ServiceRoleClient,
  actor: Actor,
  input: ShopSaveInput & { shopId?: string | null },
): Promise<Envelope<ShopManage>> {
  if (await isAccountRestricted(actor.personId)) {
    return { status: 403, message: restrictedAccountMessage() };
  }

  if (input.shopId) {
    const row = await loadOwnShop(svc, actor, input.shopId);
    if (row === "error")
      return { status: 500, message: tr("somethingWentWrong") };
    if (!row) return { status: 404, message: tr("shopNotFound") };
    if (row.status === "closed") {
      return { status: 409, message: tr("shopIsClosed") };
    }
    const built = shopFields(
      input,
      row.currency.trim(),
      row.account_id,
      row,
      pointFrom(row.location),
    );
    if (!built.ok) return { status: 400, message: built.message };
    const { error } = await svc
      .from("shop")
      .update(built.fields as never)
      .eq("id", row.id);
    if (error) return fail("shop update failed", error.message);
    return getSellerShopCore(svc, actor, row.id);
  }

  const { program } = await resolveShopAccess(svc, actor.personId);
  if (!program.enabled) {
    return { status: 403, message: tr("shopNotAvailable") };
  }

  let countryCode: string | null = null;
  let timezone: string | null = null;
  let placeLocation: { lat: number; lng: number } | null = null;
  let placeAddress: string | null = null;
  if (input.placeId) {
    if (actor.placeIds && !actorReachesPlace(actor, input.placeId)) {
      return { status: 404, message: tr("placeNotFound") };
    }
    const { data: place, error } = await svc
      .from("place")
      .select("id, owner_id, country_code, timezone, location, address")
      .eq("id", input.placeId)
      .maybeSingle();
    if (error) return fail("place read failed", error.message);
    if (!place || place.owner_id !== actor.accountId) {
      return { status: 404, message: tr("placeNotFound") };
    }
    countryCode = place.country_code ?? null;
    timezone = place.timezone ?? null;
    placeLocation = pointFrom(place.location);
    // place.address is the geocoder's object ({ full_address, city, … }).
    const address = place.address as { full_address?: unknown } | string | null;
    placeAddress =
      typeof address === "string"
        ? address
        : typeof address?.full_address === "string"
          ? address.full_address.slice(0, 300)
          : null;
  } else {
    if (actor.placeIds) return { status: 403, message: tr("teamRoleCannot") };
    const { data: account } = await svc
      .from("user_info")
      .select("country_code")
      .eq("id", actor.accountId)
      .maybeSingle();
    countryCode = account?.country_code ?? null;
  }
  const market = await getMarketOrDefault(countryCode);
  const currency = market.defaultCurrency;

  const built = shopFields(
    {
      ...input,
      pickupAddress: input.pickupAddress ?? placeAddress,
    },
    currency,
    actor.accountId,
    null,
    placeLocation,
  );
  if (!built.ok) return { status: 400, message: built.message };

  const slug = await uniqueSlug(svc, built.fields.name);
  const { data, error } = await svc
    .from("shop")
    .insert({
      ...built.fields,
      account_id: actor.accountId,
      place_id: input.placeId ?? null,
      slug,
      country_code: market.countryCode,
      currency,
      timezone: timezone ?? market.defaultTimeZone,
      created_by: actor.personId,
    } as never)
    .select("id")
    .single();
  if (error?.code === "23505") {
    return { status: 409, message: tr("shopAlreadyExists") };
  }
  if (error) return fail("shop insert failed", error.message);
  return getSellerShopCore(svc, actor, (data as { id: string }).id);
}

/** Opens, pauses or closes a shop (closing is for good). */
export async function setShopStatusCore(
  svc: ServiceRoleClient,
  actor: Actor,
  input: { shopId: string; status: "open" | "paused" | "closed" },
): Promise<Envelope<ShopManage>> {
  const row = await loadOwnShop(svc, actor, input.shopId);
  if (row === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (!row) return { status: 404, message: tr("shopNotFound") };
  if (row.status === "closed")
    return { status: 409, message: tr("shopIsClosed") };
  if (row.paused_reason === "staff" && input.status !== "closed") {
    return { status: 403, message: tr("shopPausedByAbonten") };
  }
  if (input.status === "closed") {
    const { count, error } = await svc
      .from("shop_order")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", row.id)
      .in("status", OPEN_ORDER_STATUSES);
    if (error) return fail("open orders read failed", error.message);
    if ((count ?? 0) > 0) {
      return { status: 409, message: tr("shopCloseWithOpenOrders") };
    }
  }
  const { error } = await svc
    .from("shop")
    .update({
      status: input.status,
      paused_reason:
        input.status === "paused"
          ? "seller"
          : input.status === "closed"
            ? row.paused_reason
            : null,
    })
    .eq("id", row.id);
  if (error) return fail("shop status failed", error.message);
  if (input.status === "closed") {
    return {
      status: 200,
      data: await manageView(svc, { ...row, status: "closed" }, false),
    };
  }
  return getSellerShopCore(svc, actor, row.id);
}

// ── Products ────────────────────────────────────────────────────────

async function loadProducts(
  svc: ServiceRoleClient,
  shop: ShopRow,
  filter: { productId?: string } = {},
): Promise<ShopProductManage[] | "error"> {
  let query = svc
    .from("shop_product")
    .select(PRODUCT_COLUMNS)
    .eq("shop_id", shop.id)
    .neq("status", "archived")
    .order("position", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(2000);
  if (filter.productId) query = query.eq("id", filter.productId);
  const { data, error } = await query;
  if (error) {
    logger.error(`shopSeller: products read failed (${error.message})`);
    return "error";
  }
  const rows = (data ?? []) as unknown as ProductRow[];
  if (rows.length === 0) return [];
  const { data: opts, error: optError } = await svc
    .from("shop_product_option")
    .select("id, product_id, name, price, stock, status, position")
    .in(
      "product_id",
      rows.map((r) => r.id),
    );
  if (optError) {
    logger.error(`shopSeller: options read failed (${optError.message})`);
    return "error";
  }
  const byProduct = new Map<string, OptionRow[]>();
  for (const o of (opts ?? []) as unknown as OptionRow[]) {
    const list = byProduct.get(o.product_id) ?? [];
    list.push(o);
    byProduct.set(o.product_id, list);
  }
  return rows.map((r) => productManageFrom(r, shop, byProduct.get(r.id) ?? []));
}

export async function listSellerProductsCore(
  svc: ServiceRoleClient,
  actor: Actor,
  shopId: string,
): Promise<Envelope<ShopProductManage[]>> {
  const shop = await loadOwnShop(svc, actor, shopId);
  if (shop === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (!shop) return { status: 404, message: tr("shopNotFound") };
  const products = await loadProducts(svc, shop);
  if (products === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  return { status: 200, data: products };
}

/** Adds a product (no productId) or changes one, with its options. */
export async function saveProductCore(
  svc: ServiceRoleClient,
  actor: Actor,
  input: ShopProductSaveInput & { shopId: string; productId?: string | null },
): Promise<Envelope<ShopProductManage>> {
  if (await isAccountRestricted(actor.personId)) {
    return { status: 403, message: restrictedAccountMessage() };
  }
  const shop = await loadOwnShop(svc, actor, input.shopId);
  if (shop === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (!shop) return { status: 404, message: tr("shopNotFound") };
  if (shop.status === "closed")
    return { status: 409, message: tr("shopIsClosed") };
  const currency = shop.currency.trim();
  const { program } = await resolveShopAccess(svc, actor.personId);

  let current: ProductRow | null = null;
  if (input.productId) {
    const { data, error } = await svc
      .from("shop_product")
      .select(PRODUCT_COLUMNS)
      .eq("id", input.productId)
      .eq("shop_id", shop.id)
      .neq("status", "archived")
      .maybeSingle();
    if (error) return fail("product read failed", error.message);
    current = data as unknown as ProductRow | null;
    if (!current) return { status: 404, message: tr("shopProductNotFound") };
  } else {
    if (!program.enabled)
      return { status: 403, message: tr("shopNotAvailable") };
    const { count, error } = await svc
      .from("shop_product")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", shop.id)
      .neq("status", "archived");
    if (error) return fail("product count failed", error.message);
    if ((count ?? 0) >= program.maxProductsPerShop) {
      return {
        status: 409,
        message: tr("shopTooManyProducts", { max: program.maxProductsPerShop }),
      };
    }
  }

  const name = (input.name ?? "").trim();
  if (
    name.length < SHOP_LIMITS.nameMin ||
    name.length > SHOP_LIMITS.productNameMax
  ) {
    return { status: 400, message: tr("shopProductNameLength") };
  }
  if (!isShopCategory(input.category)) {
    return { status: 400, message: tr("shopChooseCategory") };
  }
  if (!Number.isInteger(input.priceMinor) || input.priceMinor < 0) {
    return { status: 400, message: tr("shopPriceInvalid") };
  }
  if (input.sellOnline && input.priceMinor <= 0) {
    return { status: 400, message: tr("shopPriceNeededToSell") };
  }
  const photos = input.photos ?? [];
  if (photos.length > program.maxPhotosPerProduct) {
    return {
      status: 400,
      message: tr("shopTooManyPhotos", { max: program.maxPhotosPerProduct }),
    };
  }
  const kept = new Set(photosFrom(current?.photos).map((p) => p.publicId));
  for (const p of photos) {
    if (!kept.has(p.publicId) && !isShopPhotoOf(p.publicId, shop.account_id)) {
      return { status: 400, message: tr("shopPhotoNotYours") };
    }
  }
  const options = (input.options ?? []).map((o) => ({
    ...o,
    name: (o.name ?? "").trim(),
  }));
  if (options.length > SHOP_LIMITS.optionsMax) {
    return {
      status: 400,
      message: tr("shopTooManyOptions", { max: SHOP_LIMITS.optionsMax }),
    };
  }
  if (
    options.some(
      (o) => o.name.length < 1 || o.name.length > SHOP_LIMITS.optionNameMax,
    )
  ) {
    return { status: 400, message: tr("shopOptionNameLength") };
  }
  if (
    options.some(
      (o) =>
        (o.priceMinor != null &&
          (!Number.isInteger(o.priceMinor) || o.priceMinor <= 0)) ||
        (o.stock != null && (!Number.isInteger(o.stock) || o.stock < 0)),
    )
  ) {
    return { status: 400, message: tr("shopPriceInvalid") };
  }

  let eventId = input.eventId ?? null;
  if (eventId) {
    const { data: event } = await svc
      .from("event")
      .select("id, organizer_id, status")
      .eq("id", eventId)
      .maybeSingle();
    if (
      !event ||
      event.organizer_id !== shop.account_id ||
      event.status === "canceled"
    ) {
      return { status: 400, message: tr("shopEventNotYours") };
    }
  } else {
    eventId = null;
  }
  const pickupAtEvent = !!eventId && !!input.pickupAtEvent;

  const fields = {
    name,
    description: clean(input.description, SHOP_LIMITS.descriptionMax),
    category: input.category,
    price: toMajor(money(input.priceMinor, currency)),
    currency,
    photos: photos.map((p) => ({
      publicId: p.publicId,
      version: p.version ?? null,
    })),
    stock: options.length > 0 ? null : (input.stock ?? null),
    max_per_order: input.maxPerOrder ?? null,
    sell_online: input.sellOnline,
    status: input.status ?? current?.status ?? "active",
    event_id: eventId,
    pickup_at_event: pickupAtEvent,
  };

  let productId: string;
  if (current) {
    // A product staff turned down goes back to them when it changes.
    const again =
      current.review_state === "rejected"
        ? {
            review_state: "waiting",
            review_reason: null,
            reviewed_at: null,
            reviewed_by: null,
          }
        : {};
    const { error } = await svc
      .from("shop_product")
      .update({ ...fields, ...again } as never)
      .eq("id", current.id);
    if (error) return fail("product update failed", error.message);
    productId = current.id;
  } else {
    const { data: last } = await svc
      .from("shop_product")
      .select("position")
      .eq("shop_id", shop.id)
      .order("position", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { data, error } = await svc
      .from("shop_product")
      .insert({
        ...fields,
        shop_id: shop.id,
        position: (last?.position ?? -1) + 1,
        created_by: actor.personId,
      } as never)
      .select("id")
      .single();
    if (error) return fail("product insert failed", error.message);
    productId = (data as { id: string }).id;
  }

  // Options: kept ones change in place, dropped ones are archived (orders
  // keep pointing at them), new ones are added.
  const { data: existing, error: existingError } = await svc
    .from("shop_product_option")
    .select("id, status")
    .eq("product_id", productId);
  if (existingError) return fail("options read failed", existingError.message);
  const keptIds = new Set(options.map((o) => o.id).filter(Boolean) as string[]);
  const known = new Set((existing ?? []).map((o) => o.id));
  for (const o of existing ?? []) {
    if (o.status === "active" && !keptIds.has(o.id)) {
      const { error } = await svc
        .from("shop_product_option")
        .update({ status: "archived" })
        .eq("id", o.id);
      if (error) return fail("option archive failed", error.message);
    }
  }
  for (const [position, o] of options.entries()) {
    const row = {
      name: o.name,
      price:
        o.priceMinor == null ? null : toMajor(money(o.priceMinor, currency)),
      stock: o.stock ?? null,
      status: "active",
      position,
    };
    if (o.id && known.has(o.id)) {
      const { error } = await svc
        .from("shop_product_option")
        .update(row)
        .eq("id", o.id)
        .eq("product_id", productId);
      if (error) return fail("option update failed", error.message);
    } else {
      const { error } = await svc
        .from("shop_product_option")
        .insert({ ...row, product_id: productId });
      if (error) return fail("option insert failed", error.message);
    }
  }

  const products = await loadProducts(svc, shop, { productId });
  if (products === "error" || products.length === 0) {
    return { status: 500, message: tr("somethingWentWrong") };
  }
  return { status: 200, data: products[0] };
}

/** Shows, hides or removes (archives) a product. */
export async function setProductStatusCore(
  svc: ServiceRoleClient,
  actor: Actor,
  input: { productId: string; status: "active" | "hidden" | "archived" },
): Promise<Envelope<{ productId: string; status: string }>> {
  const { data, error } = await svc
    .from("shop_product")
    .select("id, shop_id, status")
    .eq("id", input.productId)
    .maybeSingle();
  if (error) return fail("product read failed", error.message);
  if (!data || data.status === "archived") {
    return { status: 404, message: tr("shopProductNotFound") };
  }
  const shop = await loadOwnShop(svc, actor, data.shop_id);
  if (shop === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (!shop) return { status: 404, message: tr("shopProductNotFound") };
  const { error: updateError } = await svc
    .from("shop_product")
    .update({ status: input.status })
    .eq("id", data.id);
  if (updateError) return fail("product status failed", updateError.message);
  return { status: 200, data: { productId: data.id, status: input.status } };
}

/** Puts the shop's products in the order given. */
export async function reorderProductsCore(
  svc: ServiceRoleClient,
  actor: Actor,
  input: { shopId: string; productIds: string[] },
): Promise<Envelope<{ count: number }>> {
  const shop = await loadOwnShop(svc, actor, input.shopId);
  if (shop === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (!shop) return { status: 404, message: tr("shopNotFound") };
  let count = 0;
  for (const [position, id] of input.productIds.entries()) {
    const { error } = await svc
      .from("shop_product")
      .update({ position })
      .eq("id", id)
      .eq("shop_id", shop.id);
    if (error) return fail("reorder failed", error.message);
    count += 1;
  }
  return { status: 200, data: { count } };
}

// ── Orders ──────────────────────────────────────────────────────────

/** The account's shops this actor may see the orders of. */
async function reachableShopIds(
  svc: ServiceRoleClient,
  actor: Actor,
  shopId: string | null | undefined,
): Promise<string[] | "error"> {
  if (shopId) {
    const row = await loadOwnShop(svc, actor, shopId);
    if (row === "error") return "error";
    return row ? [row.id] : [];
  }
  const { data, error } = await svc
    .from("shop")
    .select("id, place_id")
    .eq("account_id", actor.accountId);
  if (error) {
    logger.error(`shopSeller: shops read failed (${error.message})`);
    return "error";
  }
  return (data ?? [])
    .filter(
      (r) =>
        !actor.placeIds || (r.place_id && actorReachesPlace(actor, r.place_id)),
    )
    .map((r) => r.id);
}

function encodeOrderCursor(row: { created_at: string; id: string }): string {
  return `${row.created_at}|${row.id}`;
}

function decodeOrderCursor(
  cursor: string | null | undefined,
): { at: string; id: string } | null {
  if (!cursor) return null;
  const [at, id] = cursor.split("|");
  if (!at || !id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  if (Number.isNaN(new Date(at).getTime())) return null;
  return { at, id };
}

export async function listSellerOrdersCore(
  svc: ServiceRoleClient,
  actor: Actor,
  input: {
    shopId?: string | null;
    view?: "open" | "done" | "all";
    cursor?: string | null;
  },
): Promise<Envelope<ShopOrderPage<ShopSellerOrder>>> {
  const shopIds = await reachableShopIds(svc, actor, input.shopId);
  if (shopIds === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (shopIds.length === 0) {
    return input.shopId
      ? { status: 404, message: tr("shopNotFound") }
      : { status: 200, data: { items: [], nextCursor: null } };
  }
  const settings = await readShopSettings(svc);
  const view = input.view ?? "open";
  // Open orders oldest first (the next to act on); the rest newest first.
  const ascending = view === "open";
  const statuses =
    view === "open"
      ? OPEN_ORDER_STATUSES
      : view === "done"
        ? DONE_ORDER_STATUSES
        : [...OPEN_ORDER_STATUSES, ...DONE_ORDER_STATUSES];
  let query = svc
    .from("shop_order")
    .select(ORDER_COLUMNS)
    .in("shop_id", shopIds)
    .in("status", statuses)
    // A buyer's own cancellation before paying is not an order the seller had.
    .not("transaction_id", "is", null)
    .order("created_at", { ascending })
    .order("id", { ascending })
    .limit(ORDER_PAGE + 1);
  const cursor = decodeOrderCursor(input.cursor);
  if (cursor) {
    query = ascending
      ? query.or(
          `created_at.gt.${cursor.at},and(created_at.eq.${cursor.at},id.gt.${cursor.id})`,
        )
      : query.or(
          `created_at.lt.${cursor.at},and(created_at.eq.${cursor.at},id.lt.${cursor.id})`,
        );
  }
  const { data, error } = await query;
  if (error) return fail("orders read failed", error.message);
  const rows = (data ?? []) as unknown as OrderRow[];
  const page = rows.slice(0, ORDER_PAGE);
  return {
    status: 200,
    data: {
      items: page.map((r) =>
        sellerOrderFrom(r, settings?.uncollected_cancel_days ?? 7),
      ),
      nextCursor:
        rows.length > ORDER_PAGE
          ? encodeOrderCursor(page[page.length - 1])
          : null,
    },
  };
}

async function loadSellerOrder(
  svc: ServiceRoleClient,
  actor: Actor,
  code: string,
): Promise<OrderRow | null | "error"> {
  const { data, error } = await svc
    .from("shop_order")
    .select(ORDER_COLUMNS)
    .eq("code", code.trim().toUpperCase())
    .eq("seller_account_id", actor.accountId)
    .not("transaction_id", "is", null)
    .maybeSingle();
  if (error) {
    logger.error(`shopSeller: order read failed (${error.message})`);
    return "error";
  }
  const row = data as unknown as OrderRow | null;
  if (!row) return null;
  if (actor.placeIds) {
    const shopIds = await reachableShopIds(svc, actor, null);
    if (shopIds === "error") return "error";
    if (!shopIds.includes(row.shop_id)) return null;
  }
  return row;
}

async function orderHistory(
  svc: ServiceRoleClient,
  orderId: string,
  buyerId: string,
): Promise<ShopOrderHistoryEntry[]> {
  const { data } = await svc
    .from("shop_order_event")
    .select("kind, created_at, actor_id, actor_account_id, detail")
    .eq("order_id", orderId)
    .order("created_at", { ascending: true })
    .limit(100);
  return (data ?? []).map((e) => {
    const detail = (e.detail ?? {}) as { by?: string };
    const by: ShopOrderHistoryEntry["by"] =
      detail.by === "staff"
        ? "staff"
        : e.actor_id && e.actor_id === buyerId
          ? "buyer"
          : e.actor_account_id || e.actor_id
            ? "seller"
            : "system";
    return { kind: e.kind, at: e.created_at, by };
  });
}

export async function getSellerOrderCore(
  svc: ServiceRoleClient,
  actor: Actor,
  code: string,
): Promise<Envelope<ShopSellerOrder & { history: ShopOrderHistoryEntry[] }>> {
  const row = await loadSellerOrder(svc, actor, code);
  if (row === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (!row) return { status: 404, message: tr("shopOrderNotFound") };
  const settings = await readShopSettings(svc);
  return {
    status: 200,
    data: {
      ...sellerOrderFrom(row, settings?.uncollected_cancel_days ?? 7),
      history: await orderHistory(svc, row.id, row.buyer_id),
    },
  };
}

/** Open pickup orders of a shop that carry this pickup code. */
export async function findPickupOrdersCore(
  svc: ServiceRoleClient,
  actor: Actor,
  input: { shopId: string; pickupCode: string },
): Promise<Envelope<ShopSellerOrder[]>> {
  const shop = await loadOwnShop(svc, actor, input.shopId);
  if (shop === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (!shop) return { status: 404, message: tr("shopNotFound") };
  const { data, error } = await svc
    .from("shop_order")
    .select(ORDER_COLUMNS)
    .eq("shop_id", shop.id)
    .eq("fulfilment", "pickup")
    .eq("pickup_code", input.pickupCode.trim())
    .in("status", ["paid", "accepted", "ready"])
    .order("created_at", { ascending: true })
    .limit(10);
  if (error) return fail("pickup lookup failed", error.message);
  const settings = await readShopSettings(svc);
  return {
    status: 200,
    data: ((data ?? []) as unknown as OrderRow[]).map((r) =>
      sellerOrderFrom(r, settings?.uncollected_cancel_days ?? 7),
    ),
  };
}

/**
 * Moves an order on for its seller: accept, ready, on its way, handed over
 * (a pickup needs the buyer's code), decline or cancel (both refunded).
 */
export async function sellerOrderActionCore(
  svc: ServiceRoleClient,
  actor: Actor,
  input: {
    code: string;
    action: ShopSellerAction;
    reason?: ShopCancelReason | null;
    note?: string | null;
    pickupCode?: string | null;
  },
): Promise<Envelope<ShopSellerOrder>> {
  if (await isAccountRestricted(actor.personId)) {
    return { status: 403, message: restrictedAccountMessage() };
  }
  const row = await loadSellerOrder(svc, actor, input.code);
  if (row === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (!row) return { status: 404, message: tr("shopOrderNotFound") };

  if (
    input.action === "decline" &&
    input.reason &&
    !SHOP_DECLINE_REASONS.includes(input.reason)
  ) {
    return { status: 400, message: tr("shopReasonNeeded") };
  }
  if (input.action === "cancel_seller") {
    if (!input.reason || !SHOP_SELLER_CANCEL_REASONS.includes(input.reason)) {
      return { status: 400, message: tr("shopReasonNeeded") };
    }
  }

  const { data, error } = await svc.rpc("shop_order_transition", {
    p_order: row.id,
    p_action: input.action,
    p_actor: actor.personId,
    p_actor_account: actor.accountId,
    p_reason: input.reason ?? null,
    p_note: input.note ?? null,
    p_pickup_code: input.pickupCode ?? null,
  } as never);
  if (error) return fail("transition failed", error.message);
  const result = (data ?? {}) as {
    error?: string;
    status?: string;
    refundPlanned?: boolean;
    after?: string;
  };
  if (result.error) {
    return shopErrorMessage(result.error, result as Record<string, unknown>);
  }

  if (result.status === "cancelled") {
    await noticeShopOrderCancelled(row.id);
    if (result.refundPlanned) {
      await requestPlannedShopRefunds({ orderId: row.id });
    }
  } else if (result.status) {
    await noticeShopOrderStep(row.id, result.status);
  }

  const fresh = await loadSellerOrder(svc, actor, row.code);
  if (fresh === "error" || !fresh) {
    return { status: 500, message: tr("somethingWentWrong") };
  }
  const settings = await readShopSettings(svc);
  return {
    status: 200,
    data: sellerOrderFrom(fresh, settings?.uncollected_cancel_days ?? 7),
  };
}

// ── Insights ────────────────────────────────────────────────────────

export async function shopInsightsCore(
  svc: ServiceRoleClient,
  actor: Actor,
  input: { shopId: string; days?: number },
): Promise<Envelope<ShopInsights>> {
  const shop = await loadOwnShop(svc, actor, input.shopId);
  if (shop === "error")
    return { status: 500, message: tr("somethingWentWrong") };
  if (!shop) return { status: 404, message: tr("shopNotFound") };
  const days = Math.min(Math.max(input.days ?? 30, 1), 365);
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const currency = shop.currency.trim();
  const { data, error } = await svc
    .from("shop_order")
    .select(
      "id, status, fulfilment, subtotal, delivery_fee, items:shop_order_item(product_id, name, quantity, line_total)",
    )
    .eq("shop_id", shop.id)
    .not("transaction_id", "is", null)
    .gte("paid_at", since)
    .limit(5000);
  if (error) return fail("insights read failed", error.message);
  type Row = {
    status: string;
    fulfilment: string;
    subtotal: number | string;
    delivery_fee: number | string;
    items: {
      product_id: string | null;
      name: string;
      quantity: number;
      line_total: number | string;
    }[];
  };
  const rows = (data ?? []) as unknown as Row[];
  const toMinor = (v: number | string) => minor(v, currency);
  let salesMinor = 0;
  const top = new Map<
    string,
    {
      productId: string | null;
      name: string;
      quantity: number;
      salesMinor: number;
    }
  >();
  for (const r of rows) {
    if (r.status === "cancelled") continue;
    salesMinor += toMinor(r.subtotal) + toMinor(r.delivery_fee);
    for (const i of r.items ?? []) {
      const key = i.product_id ?? `name:${i.name}`;
      const entry = top.get(key) ?? {
        productId: i.product_id,
        name: i.name,
        quantity: 0,
        salesMinor: 0,
      };
      entry.quantity += i.quantity;
      entry.salesMinor += toMinor(i.line_total);
      top.set(key, entry);
    }
  }
  return {
    status: 200,
    data: {
      currency,
      days,
      orders: rows.length,
      completedOrders: rows.filter((r) => r.status === "completed").length,
      cancelledOrders: rows.filter((r) => r.status === "cancelled").length,
      salesMinor,
      pickupOrders: rows.filter((r) => r.fulfilment === "pickup").length,
      deliveryOrders: rows.filter((r) => r.fulfilment === "delivery").length,
      topProducts: [...top.values()]
        .sort((a, b) => b.quantity - a.quantity || b.salesMinor - a.salesMinor)
        .slice(0, 10),
    },
  };
}
