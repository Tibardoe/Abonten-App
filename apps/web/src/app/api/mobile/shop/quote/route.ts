import { shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { quoteShopOrderCore } from "@abonten/services/shop/shopBuyerCore";
import { shopQuoteSchema } from "@abonten/validation/shopSchemas";

// POST /api/mobile/shop/quote { shopId, lines, fulfilment }
// What an order would cost, priced by the server exactly as checkout will
// price it (signed out allowed: the basket shows a total before sign-in).
export const POST = shopRoute<Record<string, never>>()(
  "POST shop.quote",
  shopQuoteSchema,
  async ({ svc, userId, data }) => quoteShopOrderCore(svc, userId, data),
  { allowAnonymous: true },
);
