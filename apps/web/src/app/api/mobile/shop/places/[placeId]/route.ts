import { shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { getPlaceShopCore } from "@abonten/services/shop/shopBuyerCore";
import { shopPlaceSchema } from "@abonten/validation/shopSchemas";

// GET /api/mobile/shop/places/:placeId
// The place's Shop tab (signed out allowed); data null when the place has
// no shop with items to show.
export const GET = shopRoute<{ placeId: string }>()(
  "GET shop.place",
  shopPlaceSchema,
  async ({ svc, userId, data }) => getPlaceShopCore(svc, userId, data.placeId),
  { allowAnonymous: true },
);
