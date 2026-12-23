"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopBuyer, shopOrderReturnUrl } from "@/utils/shopAction";
import { payShopOrderCore } from "@abonten/services/shop/shopBuyerCore";
import { shopPayOrderSchema } from "@abonten/validation/shopSchemas";

/** Pays an order still waiting for payment. */
export const payShopOrder = withActionLocale(async function payShopOrder(
  raw: unknown,
) {
  const buyer = await requireShopBuyer();
  if (buyer.error) return buyer.error;
  const input = parseDiscoveryInput(shopPayOrderSchema, raw);
  if (input.error) return input.error;
  return payShopOrderCore(
    buyer.supabase,
    buyer.userId,
    buyer.email,
    { ...input.data, platform: "web" },
    shopOrderReturnUrl,
  );
});
