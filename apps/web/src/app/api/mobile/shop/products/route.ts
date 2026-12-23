import { shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { browseShopProductsCore } from "@abonten/services/shop/shopBuyerCore";
import { shopBrowseSchema } from "@abonten/validation/shopSchemas";

// GET /api/mobile/shop/products?category&query&lat&lng&countryCode&shopId&eventId&cursor&limit
// Items buyers can order (signed out allowed): Explore's Shop, one shop's
// items, an event's Extras. One SQL rule decides what is listed
// (shop_products_list).
export const GET = shopRoute<Record<string, never>>()(
  "GET shop.products",
  shopBrowseSchema,
  async ({ svc, userId, data }) => browseShopProductsCore(svc, userId, data),
  { allowAnonymous: true },
);
