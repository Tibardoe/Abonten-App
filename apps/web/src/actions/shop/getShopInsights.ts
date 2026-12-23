"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopSeller } from "@/utils/shopAction";
import { shopInsightsCore } from "@abonten/services/shop/shopSellerCore";
import { shopInsightsSchema } from "@abonten/validation/shopSchemas";

/** Sales, orders and best sellers over the last days. */
export const getShopInsights = withActionLocale(async function getShopInsights(
  raw: unknown,
) {
  const seller = await requireShopSeller("shop.manage");
  if (seller.error) return seller.error;
  const input = parseDiscoveryInput(shopInsightsSchema, raw);
  if (input.error) return input.error;
  return shopInsightsCore(seller.svc, seller.actor, input.data);
});
