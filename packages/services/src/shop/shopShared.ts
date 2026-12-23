import { logger } from "@abonten/core/logger";
import { fromMajor } from "@abonten/core/money/money";
import { parseWKBHex } from "@abonten/core/parseWKBHex";
import {
  buyerMayCancel,
  buyerMayReportProblem,
  pickupCodeVisible,
  sellerActions,
} from "@abonten/core/shop/rules";
import type {
  ShopBuyerOrder,
  ShopCancelReason,
  ShopCategory,
  ShopFulfilment,
  ShopOptionView,
  ShopOrderLine,
  ShopOrderStatus,
  ShopOrderView,
  ShopPhoto,
  ShopProductManage,
  ShopProductStatus,
  ShopProductView,
  ShopPublic,
  ShopRefundStatus,
  ShopReviewState,
  ShopSellerOrder,
  ShopStatus,
} from "@abonten/types/shopType";
import { tr } from "../i18n/requestLocale";

export type Envelope<T = undefined> =
  | { status: 200; data: T; message?: string }
  | { status: 400 | 401 | 403 | 404 | 409 | 429 | 500 | 503; message: string };

/** Major units from a numeric column → integer minor units. */
export function minor(
  value: number | string | null | undefined,
  currency: string,
): number {
  if (value === null || value === undefined) return 0;
  return fromMajor(typeof value === "string" ? value : Number(value), currency)
    .amountMinor;
}

export function photosFrom(value: unknown): ShopPhoto[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (p): p is { publicId: string; version?: string | null } =>
        !!p &&
        typeof p === "object" &&
        typeof (p as ShopPhoto).publicId === "string",
    )
    .map((p) => ({ publicId: p.publicId, version: p.version ?? null }));
}

export function photoFrom(value: unknown): ShopPhoto | null {
  if (!value || typeof value !== "object") return null;
  const p = value as ShopPhoto;
  return typeof p.publicId === "string"
    ? { publicId: p.publicId, version: p.version ?? null }
    : null;
}

export function pointFrom(value: unknown): { lat: number; lng: number } | null {
  if (typeof value !== "string" || value.length < 42) return null;
  try {
    const { eventLat, eventLng } = parseWKBHex(value);
    return Number.isFinite(eventLat) && Number.isFinite(eventLng)
      ? { lat: eventLat, lng: eventLng }
      : null;
  } catch {
    return null;
  }
}

/** EWKT for a geography column. */
export function pointText(p: { lat: number; lng: number }): string {
  return `SRID=4326;POINT(${p.lng} ${p.lat})`;
}

export type ShopRow = {
  id: string;
  account_id: string;
  place_id: string | null;
  name: string;
  slug: string;
  about: string | null;
  image_public_id: string | null;
  image_version: string | null;
  country_code: string;
  currency: string;
  timezone: string;
  status: string;
  pickup_enabled: boolean;
  pickup_address: string | null;
  pickup_instructions: string | null;
  location: unknown;
  delivery_enabled: boolean;
  delivery_fee: number | string;
  delivery_areas: string | null;
  delivery_note: string | null;
  ready_minutes: number | null;
  auto_accept: boolean;
  contact_phone: string | null;
  trusted_at: string | null;
  moderation_state: string;
  paused_reason: string | null;
  created_at: string;
};

export const SHOP_COLUMNS =
  "id, account_id, place_id, name, slug, about, image_public_id, image_version, country_code, currency, timezone, status, pickup_enabled, pickup_address, pickup_instructions, location, delivery_enabled, delivery_fee, delivery_areas, delivery_note, ready_minutes, auto_accept, contact_phone, trusted_at, moderation_state, paused_reason, created_at";

export function shopPublicFrom(
  row: ShopRow,
  extra: {
    sellerName: string | null;
    sellerUsername: string | null;
    placeName: string | null;
    placeSlug: string | null;
    takingOrders: boolean;
    serviceFeeRate: number;
  },
): ShopPublic {
  const currency = row.currency.trim();
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    about: row.about,
    image: row.image_public_id
      ? { publicId: row.image_public_id, version: row.image_version }
      : null,
    accountId: row.account_id,
    sellerName: extra.sellerName,
    sellerUsername: extra.sellerUsername,
    placeId: row.place_id,
    placeName: extra.placeName,
    placeSlug: extra.placeSlug,
    countryCode: row.country_code.trim(),
    currency,
    timezone: row.timezone,
    status: row.status as ShopStatus,
    pickupEnabled: row.pickup_enabled,
    pickupAddress: row.pickup_address,
    pickupInstructions: row.pickup_instructions,
    deliveryEnabled: row.delivery_enabled,
    deliveryFeeMinor: minor(row.delivery_fee, currency),
    deliveryAreas: row.delivery_areas,
    deliveryNote: row.delivery_note,
    readyMinutes: row.ready_minutes,
    takingOrders: extra.takingOrders,
    serviceFeeRate: extra.serviceFeeRate,
  };
}

export type ProductListRow = {
  product_id: string;
  shop_id: string;
  shop_name: string;
  shop_slug: string;
  place_id: string | null;
  account_id: string;
  name: string;
  description: string | null;
  category: string;
  price: number | string;
  currency: string;
  photos: unknown;
  sell_online: boolean;
  in_stock: boolean;
  has_options: boolean;
  min_price: number | string;
  max_per_order: number | null;
  event_id: string | null;
  pickup_at_event: boolean;
  sold_count: number;
  distance_km: number | null;
  created_at: string;
};

export function productViewFromList(row: ProductListRow): ShopProductView {
  const currency = row.currency.trim();
  return {
    id: row.product_id,
    shopId: row.shop_id,
    shopName: row.shop_name,
    shopSlug: row.shop_slug,
    placeId: row.place_id,
    name: row.name,
    description: row.description,
    category: row.category as ShopCategory,
    priceMinor: minor(row.price, currency),
    minPriceMinor: minor(row.min_price, currency),
    currency,
    photos: photosFrom(row.photos),
    sellOnline: row.sell_online,
    inStock: row.in_stock,
    hasOptions: row.has_options,
    maxPerOrder: row.max_per_order,
    eventId: row.event_id,
    pickupAtEvent: row.pickup_at_event,
    soldCount: row.sold_count,
    distanceKm: row.distance_km,
    createdAt: row.created_at,
  };
}

export type OptionRow = {
  id: string;
  product_id: string;
  name: string;
  price: number | string | null;
  stock: number | null;
  status: string;
  position: number;
};

export function optionViewFrom(
  row: OptionRow,
  currency: string,
): ShopOptionView {
  return {
    id: row.id,
    name: row.name,
    priceMinor: row.price == null ? null : minor(row.price, currency),
    stock: row.stock,
    inStock: row.stock == null || row.stock > 0,
  };
}

export type ProductRow = {
  id: string;
  shop_id: string;
  name: string;
  description: string | null;
  category: string;
  price: number | string;
  currency: string;
  photos: unknown;
  stock: number | null;
  max_per_order: number | null;
  sell_online: boolean;
  status: string;
  event_id: string | null;
  pickup_at_event: boolean;
  review_state: string;
  review_reason: string | null;
  moderation_state: string;
  position: number;
  sold_count: number;
  created_at: string;
};

export const PRODUCT_COLUMNS =
  "id, shop_id, name, description, category, price, currency, photos, stock, max_per_order, sell_online, status, event_id, pickup_at_event, review_state, review_reason, moderation_state, position, sold_count, created_at";

export function productManageFrom(
  row: ProductRow,
  shop: Pick<ShopRow, "name" | "slug" | "place_id">,
  options: OptionRow[],
): ShopProductManage {
  const currency = row.currency.trim();
  const active = options.filter((o) => o.status === "active");
  const views = active
    .sort((a, b) => a.position - b.position)
    .map((o) => optionViewFrom(o, currency));
  const priceMinor = minor(row.price, currency);
  return {
    id: row.id,
    shopId: row.shop_id,
    shopName: shop.name,
    shopSlug: shop.slug,
    placeId: shop.place_id,
    name: row.name,
    description: row.description,
    category: row.category as ShopCategory,
    priceMinor,
    minPriceMinor: views.length
      ? Math.min(...views.map((v) => v.priceMinor ?? priceMinor))
      : priceMinor,
    currency,
    photos: photosFrom(row.photos),
    sellOnline: row.sell_online,
    inStock: views.length
      ? views.some((v) => v.inStock)
      : row.stock == null || row.stock > 0,
    hasOptions: views.length > 0,
    maxPerOrder: row.max_per_order,
    eventId: row.event_id,
    pickupAtEvent: row.pickup_at_event,
    soldCount: row.sold_count,
    distanceKm: null,
    createdAt: row.created_at,
    status: row.status as ShopProductStatus,
    reviewState: row.review_state as ShopReviewState,
    reviewReason: row.review_reason,
    moderationState: row.moderation_state,
    stock: row.stock,
    position: row.position,
    options: views,
  };
}

export type OrderRow = {
  id: string;
  code: string;
  shop_id: string;
  seller_account_id: string;
  buyer_id: string;
  status: string;
  fulfilment: string;
  event_id: string | null;
  delivery_address: string | null;
  delivery_phone: string | null;
  delivery_note: string | null;
  buyer_note: string | null;
  buyer_name: string | null;
  currency: string;
  subtotal: number | string;
  delivery_fee: number | string;
  service_fee: number | string;
  total: number | string;
  pickup_code: string;
  expires_at: string;
  paid_at: string | null;
  accept_by: string | null;
  accepted_at: string | null;
  ready_at: string | null;
  out_for_delivery_at: string | null;
  completed_at: string | null;
  settles_at: string | null;
  cancelled_at: string | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
  cancel_note: string | null;
  refund_status: string;
  problem_reported_at: string | null;
  problem_resolved_at: string | null;
  problem_resolution: string | null;
  created_at: string;
  shop: {
    name: string;
    slug: string;
    place_id: string | null;
    image_public_id: string | null;
    image_version: string | null;
    pickup_address: string | null;
    pickup_instructions: string | null;
    timezone: string | null;
  } | null;
  event: { title: string | null } | null;
  items: {
    id: string;
    product_id: string | null;
    option_id: string | null;
    name: string;
    option_name: string | null;
    photo: unknown;
    unit_price: number | string;
    quantity: number;
    line_total: number | string;
  }[];
};

export const ORDER_COLUMNS =
  "id, code, shop_id, seller_account_id, buyer_id, status, fulfilment, event_id, delivery_address, delivery_phone, delivery_note, buyer_note, buyer_name, currency, subtotal, delivery_fee, service_fee, total, pickup_code, expires_at, paid_at, accept_by, accepted_at, ready_at, out_for_delivery_at, completed_at, settles_at, cancelled_at, cancelled_by, cancel_reason, cancel_note, refund_status, problem_reported_at, problem_resolved_at, problem_resolution, created_at, shop:shop_id(name, slug, place_id, image_public_id, image_version, pickup_address, pickup_instructions, timezone), event:event_id(title), items:shop_order_item(id, product_id, option_id, name, option_name, photo, unit_price, quantity, line_total)";

export function orderViewFrom(row: OrderRow): ShopOrderView {
  const currency = row.currency.trim();
  const lines: ShopOrderLine[] = (row.items ?? []).map((i) => ({
    id: i.id,
    productId: i.product_id,
    optionId: i.option_id,
    name: i.name,
    optionName: i.option_name,
    photo: photoFrom(i.photo),
    unitPriceMinor: minor(i.unit_price, currency),
    quantity: i.quantity,
    lineTotalMinor: minor(i.line_total, currency),
  }));
  return {
    id: row.id,
    code: row.code,
    shopId: row.shop_id,
    shopName: row.shop?.name ?? "",
    shopSlug: row.shop?.slug ?? "",
    shopImage: row.shop?.image_public_id
      ? { publicId: row.shop.image_public_id, version: row.shop.image_version }
      : null,
    placeId: row.shop?.place_id ?? null,
    status: row.status as ShopOrderStatus,
    fulfilment: row.fulfilment as ShopFulfilment,
    eventId: row.event_id,
    eventTitle: row.event?.title ?? null,
    // The shop's zone: times on the order are read there.
    timezone: row.shop?.timezone ?? "UTC",
    currency,
    subtotalMinor: minor(row.subtotal, currency),
    deliveryFeeMinor: minor(row.delivery_fee, currency),
    serviceFeeMinor: minor(row.service_fee, currency),
    totalMinor: minor(row.total, currency),
    lines,
    pickupAddress:
      row.fulfilment === "pickup" ? (row.shop?.pickup_address ?? null) : null,
    pickupInstructions:
      row.fulfilment === "pickup"
        ? (row.shop?.pickup_instructions ?? null)
        : null,
    deliveryAddress: row.delivery_address,
    deliveryPhone: row.delivery_phone,
    deliveryNote: row.delivery_note,
    buyerNote: row.buyer_note,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    paidAt: row.paid_at,
    acceptBy: row.accept_by,
    acceptedAt: row.accepted_at,
    readyAt: row.ready_at,
    outForDeliveryAt: row.out_for_delivery_at,
    completedAt: row.completed_at,
    settlesAt: row.settles_at,
    cancelledAt: row.cancelled_at,
    cancelledBy: row.cancelled_by as ShopOrderView["cancelledBy"],
    cancelReason: row.cancel_reason as ShopCancelReason | null,
    cancelNote: row.cancel_note,
    refundStatus: row.refund_status as ShopRefundStatus,
    problemReportedAt: row.problem_reported_at,
    problemResolvedAt: row.problem_resolved_at,
    problemResolution:
      row.problem_resolution as ShopOrderView["problemResolution"],
  };
}

export function buyerOrderFrom(row: OrderRow): ShopBuyerOrder {
  const view = orderViewFrom(row);
  return {
    ...view,
    pickupCode: pickupCodeVisible(view) ? row.pickup_code : null,
    canCancel: buyerMayCancel(view.status),
    canReportProblem: buyerMayReportProblem(view),
  };
}

export function sellerOrderFrom(
  row: OrderRow,
  uncollectedCancelDays: number,
): ShopSellerOrder {
  const view = orderViewFrom(row);
  return {
    ...view,
    // The seller sees who to give it to; delivery details only once paid.
    buyerName: row.buyer_name,
    deliveryAddress:
      view.status === "pending_payment" ? null : view.deliveryAddress,
    deliveryPhone:
      view.status === "pending_payment" ? null : view.deliveryPhone,
    actions: sellerActions(view),
    notCollectedFrom:
      view.status === "ready" && view.readyAt
        ? new Date(
            new Date(view.readyAt).getTime() +
              uncollectedCancelDays * 86_400_000,
          ).toISOString()
        : null,
  };
}

/** What a shop_order_create / shop_order_transition refusal says. */
export function shopErrorMessage(
  code: string | undefined,
  detail: Record<string, unknown> = {},
): { status: 400 | 403 | 404 | 409 | 503; message: string } {
  switch (code) {
    case "selling_off":
      return { status: 503, message: tr("shopOrdersPausedRightNow") };
    case "shop_closed":
      return { status: 409, message: tr("shopNotTakingOrders") };
    case "own_shop":
      return { status: 403, message: tr("shopCannotBuyFromOwnShop") };
    case "market_closed":
      return { status: 409, message: tr("shopMarketNotOpen") };
    case "fulfilment":
      return { status: 400, message: tr("shopFulfilmentNotOffered") };
    case "delivery_details":
      return { status: 400, message: tr("shopDeliveryDetailsNeeded") };
    case "empty":
      return { status: 400, message: tr("shopCartEmpty") };
    case "too_many_lines":
      return { status: 400, message: tr("shopTooManyItems") };
    case "too_many_pending":
      return { status: 409, message: tr("shopTooManyUnpaidOrders") };
    case "quantity":
      return { status: 400, message: tr("shopQuantityInvalid") };
    case "duplicate_line":
      return { status: 400, message: tr("shopCartDuplicateLine") };
    case "unavailable":
      return { status: 409, message: tr("shopProductUnavailable") };
    case "max_per_order":
      return {
        status: 400,
        message: tr("shopMaxPerOrder", { max: Number(detail.max ?? 1) }),
      };
    case "choose_option":
      return { status: 400, message: tr("shopChooseOption") };
    case "out_of_stock":
      return {
        status: 409,
        message: tr("shopOutOfStock", { left: Number(detail.left ?? 0) }),
      };
    case "event_pickup_only":
    case "mixed_pickup":
      return { status: 400, message: tr("shopEventPickupOnly") };
    case "event_over":
      return { status: 409, message: tr("shopEventPickupOver") };
    case "not_found":
      return { status: 404, message: tr("shopOrderNotFound") };
    case "state":
      return { status: 409, message: tr("shopOrderChanged") };
    case "pickup_code":
      return { status: 400, message: tr("shopPickupCodeWrong") };
    case "reason":
      return { status: 400, message: tr("shopReasonNeeded") };
    case "too_soon":
      return { status: 409, message: tr("shopNotCollectedTooSoon") };
    case "already_reported":
      return { status: 409, message: tr("shopProblemAlreadyReported") };
    default:
      logger.error(`shop: unexpected refusal ${code ?? "(none)"}`);
      return { status: 409, message: tr("shopOrderChanged") };
  }
}
