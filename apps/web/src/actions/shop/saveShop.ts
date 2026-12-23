"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopSeller } from "@/utils/shopAction";
import { saveShopCore } from "@abonten/services/shop/shopSellerCore";
import { shopSaveSchema } from "@abonten/validation/shopSchemas";

/** Opens a shop (no shopId) or saves its details. */
export const saveShop = withActionLocale(async function saveShop(raw: unknown) {
  const seller = await requireShopSeller("shop.manage");
  if (seller.error) return seller.error;
  const input = parseDiscoveryInput(shopSaveSchema, raw);
  if (input.error) return input.error;
  return saveShopCore(seller.svc, seller.actor, input.data);
});
