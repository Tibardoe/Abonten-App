import { shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { getShopPageCore } from "@abonten/services/shop/shopBuyerCore";
import { shopPageSchema } from "@abonten/validation/shopSchemas";

// GET /api/mobile/shop/shops/:slug?cursor
// A shop's page: its details and a page of its items (signed out allowed).
export const GET = shopRoute<{ slug: string }>()(
  "GET shop.page",
  shopPageSchema,
  async ({ svc, userId, data }) => getShopPageCore(svc, userId, data),
  { allowAnonymous: true },
);
