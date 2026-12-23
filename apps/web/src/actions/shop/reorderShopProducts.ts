"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopSeller } from "@/utils/shopAction";
import { reorderProductsCore } from "@abonten/services/shop/shopSellerCore";
import { shopProductOrderSchema } from "@abonten/validation/shopSchemas";

/** The order a shop's items are shown in. */
export const reorderShopProducts = withActionLocale(
  async function reorderShopProducts(raw: unknown) {
    const seller = await requireShopSeller("shop.manage");
    if (seller.error) return seller.error;
    const input = parseDiscoveryInput(shopProductOrderSchema, raw);
    if (input.error) return input.error;
    return reorderProductsCore(seller.svc, seller.actor, input.data);
  },
);
