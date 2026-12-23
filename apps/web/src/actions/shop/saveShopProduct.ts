"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopSeller } from "@/utils/shopAction";
import { saveProductCore } from "@abonten/services/shop/shopSellerCore";
import { shopProductSaveSchema } from "@abonten/validation/shopSchemas";

/** Adds an item (no productId) or saves one. */
export const saveShopProduct = withActionLocale(async function saveShopProduct(
  raw: unknown,
) {
  const seller = await requireShopSeller("shop.manage");
  if (seller.error) return seller.error;
  const input = parseDiscoveryInput(shopProductSaveSchema, raw);
  if (input.error) return input.error;
  return saveProductCore(seller.svc, seller.actor, input.data);
});
