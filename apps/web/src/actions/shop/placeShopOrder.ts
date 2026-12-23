"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopBuyer, shopOrderReturnUrl } from "@/utils/shopAction";
import { placeShopOrderCore } from "@abonten/services/shop/shopBuyerCore";
import { shopCheckoutSchema } from "@abonten/validation/shopSchemas";

/** Places an order and starts its payment. The provider returns to the
 * order page, which verifies the payment (verifyPaystackPayment). */
export const placeShopOrder = withActionLocale(async function placeShopOrder(
  raw: unknown,
) {
  const buyer = await requireShopBuyer();
  if (buyer.error) return buyer.error;
  const input = parseDiscoveryInput(shopCheckoutSchema, raw);
  if (input.error) return input.error;
  return placeShopOrderCore(
    buyer.supabase,
    buyer.userId,
    buyer.email,
    { ...input.data, platform: "web" },
    shopOrderReturnUrl,
  );
});
