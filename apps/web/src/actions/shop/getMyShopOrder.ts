"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopBuyer } from "@/utils/shopAction";
import { getBuyerOrderCore } from "@abonten/services/shop/shopBuyerCore";
import { shopOrderCodeSchema } from "@abonten/validation/shopSchemas";

/** One of the buyer's orders. */
export const getMyShopOrder = withActionLocale(async function getMyShopOrder(
  raw: unknown,
) {
  const buyer = await requireShopBuyer();
  if (buyer.error) return buyer.error;
  const input = parseDiscoveryInput(shopOrderCodeSchema, raw);
  if (input.error) return input.error;
  return getBuyerOrderCore(buyer.svc, buyer.userId, input.data.code);
});
