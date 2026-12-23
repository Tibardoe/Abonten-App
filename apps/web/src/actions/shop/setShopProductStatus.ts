"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopSeller } from "@/utils/shopAction";
import { setProductStatusCore } from "@abonten/services/shop/shopSellerCore";
import { shopProductStatusSchema } from "@abonten/validation/shopSchemas";

/** Show, hide or archive an item. */
export const setShopProductStatus = withActionLocale(
  async function setShopProductStatus(raw: unknown) {
    const seller = await requireShopSeller("shop.manage");
    if (seller.error) return seller.error;
    const input = parseDiscoveryInput(shopProductStatusSchema, raw);
    if (input.error) return input.error;
    return setProductStatusCore(seller.svc, seller.actor, input.data);
  },
);
