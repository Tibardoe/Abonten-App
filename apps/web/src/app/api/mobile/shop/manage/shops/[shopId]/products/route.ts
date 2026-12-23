import { actorOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import {
  listSellerProductsCore,
  saveProductCore,
} from "@abonten/services/shop/shopSellerCore";
import {
  shopIdSchema,
  shopProductSaveSchema,
} from "@abonten/validation/shopSchemas";

// GET  /api/mobile/shop/manage/shops/:shopId/products   every item.
// POST /api/mobile/shop/manage/shops/:shopId/products   adds an item (no
//   productId) or saves one; a new seller's first items wait for a check.
export const GET = shopRoute<{ shopId: string }>()(
  "GET shop.manage.products",
  shopIdSchema,
  async (ctx) => listSellerProductsCore(ctx.svc, actorOf(ctx), ctx.data.shopId),
  { capability: "shop.manage" },
);
export const POST = shopRoute<{ shopId: string }>()(
  "POST shop.manage.product.save",
  shopProductSaveSchema,
  async (ctx) => saveProductCore(ctx.svc, actorOf(ctx), ctx.data),
  { capability: "shop.manage" },
);
