import { shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { getAccountShopCore } from "@abonten/services/shop/shopBuyerCore";
import { shopAccountSchema } from "@abonten/validation/shopSchemas";

// GET /api/mobile/shop/accounts/:accountId
// An account's own shop (not a place's), for its profile's Shop link
// (signed out allowed); data null when it has none to show.
export const GET = shopRoute<{ accountId: string }>()(
  "GET shop.account",
  shopAccountSchema,
  async ({ svc, userId, data }) =>
    getAccountShopCore(svc, userId, data.accountId),
  { allowAnonymous: true },
);
