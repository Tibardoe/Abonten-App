import { shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { getShopProductCore } from "@abonten/services/shop/shopBuyerCore";
import { shopProductIdSchema } from "@abonten/validation/shopSchemas";

// GET /api/mobile/shop/products/:productId
// One item with its options and its shop (signed out allowed).
export const GET = shopRoute<{ productId: string }>()(
  "GET shop.product",
  shopProductIdSchema,
  async ({ svc, userId, data }) =>
    getShopProductCore(svc, userId, data.productId),
  { allowAnonymous: true },
);
