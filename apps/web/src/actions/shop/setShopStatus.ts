"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopSeller } from "@/utils/shopAction";
import { setShopStatusCore } from "@abonten/services/shop/shopSellerCore";
import { shopStatusSchema } from "@abonten/validation/shopSchemas";

/** Open, pause or close a shop. */
export const setShopStatus = withActionLocale(async function setShopStatus(
  raw: unknown,
) {
  const seller = await requireShopSeller("shop.manage");
  if (seller.error) return seller.error;
  const input = parseDiscoveryInput(shopStatusSchema, raw);
  if (input.error) return input.error;
  return setShopStatusCore(seller.svc, seller.actor, input.data);
});
