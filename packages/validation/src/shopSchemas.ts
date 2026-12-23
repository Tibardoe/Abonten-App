import { z } from "zod";

// The Shop's inputs (docs/architecture/shop.md): the seller's and buyer's
// screens (web Server Actions and /api/mobile/shop/**) and the admin
// console. Shapes only: the services check every rule again and word every
// refusal in the reader's language. Who is asking is never in a payload;
// the transport proves it. Codes mirror the CHECK constraints of
// supabase/migrations/20261222100000_shop_foundation.sql.

const uuid = z.string().uuid();
const text = (max: number) => z.string().max(max);
const optionalText = (max: number) => text(max).nullable().optional();

export const SHOP_CATEGORY_CODES = [
  "food",
  "drinks",
  "clothing",
  "accessories",
  "beauty",
  "home",
  "art",
  "books",
  "merch",
  "electronics",
  "sports",
  "kids",
  "other",
] as const;

const photo = z.object({
  publicId: z.string().min(1).max(300),
  version: z.string().max(40).nullable().optional(),
});

const point = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const shopSaveSchema = z.object({
  shopId: uuid.nullable().optional(),
  placeId: uuid.nullable().optional(),
  name: text(80),
  about: optionalText(1000),
  image: photo.nullable().optional(),
  pickupEnabled: z.boolean(),
  pickupAddress: optionalText(300),
  pickupInstructions: optionalText(500),
  location: point.nullable().optional(),
  deliveryEnabled: z.boolean(),
  deliveryFeeMinor: z.number().int().min(0).max(100_000_000).optional(),
  deliveryAreas: optionalText(500),
  deliveryNote: optionalText(500),
  readyMinutes: z.number().int().min(5).max(10080).nullable().optional(),
  autoAccept: z.boolean().optional(),
  contactPhone: optionalText(40),
});
export type ShopSaveSchemaInput = z.infer<typeof shopSaveSchema>;

export const shopStatusSchema = z.object({
  shopId: uuid,
  status: z.enum(["open", "paused", "closed"]),
});

const option = z.object({
  id: uuid.nullable().optional(),
  name: text(60),
  priceMinor: z
    .number()
    .int()
    .positive()
    .max(100_000_000)
    .nullable()
    .optional(),
  stock: z.number().int().min(0).max(1_000_000).nullable().optional(),
});

export const shopProductSaveSchema = z.object({
  shopId: uuid,
  productId: uuid.nullable().optional(),
  name: text(120),
  description: optionalText(2000),
  category: z.enum(SHOP_CATEGORY_CODES),
  priceMinor: z.number().int().min(0).max(100_000_000),
  photos: z.array(photo).max(12),
  stock: z.number().int().min(0).max(1_000_000).nullable().optional(),
  maxPerOrder: z.number().int().min(1).max(100).nullable().optional(),
  sellOnline: z.boolean(),
  status: z.enum(["active", "hidden"]).optional(),
  eventId: uuid.nullable().optional(),
  pickupAtEvent: z.boolean().optional(),
  options: z.array(option).max(20).optional(),
});
export type ShopProductSaveSchemaInput = z.infer<typeof shopProductSaveSchema>;

export const shopProductStatusSchema = z.object({
  productId: uuid,
  status: z.enum(["active", "hidden", "archived"]),
});

export const shopProductOrderSchema = z.object({
  shopId: uuid,
  productIds: z.array(uuid).max(2000),
});

const orderCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^SHP-[23456789A-HJ-NP-Z]{8}$/);

export const shopOrderCodeSchema = z.object({ code: orderCode });

export const shopSellerActionSchema = z.object({
  code: orderCode,
  action: z.enum([
    "accept",
    "ready",
    "out_for_delivery",
    "complete",
    "decline",
    "cancel_seller",
  ]),
  reason: z
    .enum([
      "out_of_stock",
      "cannot_fulfil",
      "not_collected",
      "shop_closed",
      "other",
    ])
    .nullable()
    .optional(),
  note: optionalText(500),
  pickupCode: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/)
    .nullable()
    .optional(),
});
export type ShopSellerActionSchemaInput = z.infer<
  typeof shopSellerActionSchema
>;

export const shopPickupLookupSchema = z.object({
  shopId: uuid,
  pickupCode: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/),
});

export const shopOrderListSchema = z.object({
  shopId: uuid.nullable().optional(),
  view: z.enum(["open", "done", "all"]).optional(),
  cursor: z.string().max(200).nullable().optional(),
});

const cartLine = z.object({
  productId: uuid,
  optionId: uuid.nullable().optional(),
  quantity: z.number().int().min(1).max(100),
});

const delivery = z.object({
  address: text(300),
  phone: text(40),
  note: optionalText(500),
});

export const shopQuoteSchema = z.object({
  shopId: uuid,
  lines: z.array(cartLine).min(1).max(100),
  fulfilment: z.enum(["pickup", "delivery"]),
});

export const shopCheckoutSchema = shopQuoteSchema.extend({
  delivery: delivery.nullable().optional(),
  buyerNote: optionalText(500),
  paymentMethodId: uuid.nullable().optional(),
  method: z.string().max(40).nullable().optional(),
  platform: z.enum(["web", "ios", "android"]).nullable().optional(),
});
export type ShopCheckoutSchemaInput = z.infer<typeof shopCheckoutSchema>;

export const shopPayOrderSchema = z.object({
  code: orderCode,
  paymentMethodId: uuid.nullable().optional(),
  method: z.string().max(40).nullable().optional(),
  platform: z.enum(["web", "ios", "android"]).nullable().optional(),
});

export const shopProblemSchema = z.object({
  code: orderCode,
  note: z.string().trim().min(5).max(1000),
});

export const shopBrowseSchema = z.object({
  shopId: uuid.nullable().optional(),
  eventId: uuid.nullable().optional(),
  category: z.enum(SHOP_CATEGORY_CODES).nullable().optional(),
  query: z.string().max(120).nullable().optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  countryCode: z
    .string()
    .regex(/^[A-Za-z]{2}$/)
    .nullable()
    .optional(),
  cursor: z.string().max(200).nullable().optional(),
  limit: z.number().int().min(1).max(100).optional(),
});

export const shopEmptySchema = z.object({});

export const shopIdSchema = z.object({ shopId: uuid });

export const shopInsightsSchema = z.object({
  shopId: uuid,
  days: z.number().int().min(1).max(365).optional(),
});

export const shopPageSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .max(90),
  cursor: z.string().max(200).nullable().optional(),
});

export const shopPlaceSchema = z.object({ placeId: uuid });

export const shopEventSchema = z.object({ eventId: uuid });

export const shopAccountSchema = z.object({ accountId: uuid });

export const shopProductIdSchema = z.object({ productId: uuid });

export const shopBuyerOrderListSchema = z.object({
  cursor: z.string().max(200).nullable().optional(),
});

// ── Admin ───────────────────────────────────────────────────────────

const reason = z.string().trim().min(5).max(500);

export const shopSettingsSchema = z.object({
  expectedUpdatedAt: z.string().min(1),
  reason,
  patch: z
    .object({
      enabled: z.boolean(),
      audience: z.enum(["staff", "beta", "all"]),
      beta_user_ids: z.array(uuid).max(500),
      selling_enabled: z.boolean(),
      delivery_enabled: z.boolean(),
      hold_minutes: z.number().int().min(10).max(240),
      accept_within_hours: z.number().int().min(1).max(168),
      uncollected_cancel_days: z.number().int().min(1).max(60),
      settle_hours: z.number().int().min(1).max(720),
      max_products_per_shop: z.number().int().min(1).max(2000),
      max_photos_per_product: z.number().int().min(1).max(12),
      max_lines_per_order: z.number().int().min(1).max(100),
    })
    .partial(),
});
export type ShopSettingsSchemaInput = z.infer<typeof shopSettingsSchema>;

export const shopProductReviewSchema = z.object({
  productId: uuid,
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().trim().max(500).nullable().optional(),
});

export const shopAdminOrderActionSchema = z.object({
  orderId: uuid,
  action: z.enum([
    "staff_cancel",
    "resolve_problem",
    "refund_retry",
    "refund_done",
  ]),
  reason: reason,
});

export const shopAdminShopActionSchema = z.object({
  shopId: uuid,
  action: z.enum(["pause", "resume"]),
  reason: reason,
});
