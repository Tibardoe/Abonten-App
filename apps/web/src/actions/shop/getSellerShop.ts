"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopSeller } from "@/utils/shopAction";
import { getSellerShopCore } from "@abonten/services/shop/shopSellerCore";
import { shopIdSchema } from "@abonten/validation/shopSchemas";

/** One of the acting account's shops. */
export const getSellerShop = withActionLocale(async function getSellerShop(
  raw: unknown,
) {
  const seller = await requireShopSeller(["shop.manage", "orders.fulfil"]);
  if (seller.error) return seller.error;
  const input = parseDiscoveryInput(shopIdSchema, raw);
  if (input.error) return input.error;
  return getSellerShopCore(seller.svc, seller.actor, input.data.shopId);
});
