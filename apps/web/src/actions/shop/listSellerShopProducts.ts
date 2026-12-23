"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopSeller } from "@/utils/shopAction";
import { listSellerProductsCore } from "@abonten/services/shop/shopSellerCore";
import { shopIdSchema } from "@abonten/validation/shopSchemas";

/** Every item of one of the acting account's shops. */
export const listSellerShopProducts = withActionLocale(
  async function listSellerShopProducts(raw: unknown) {
    const seller = await requireShopSeller("shop.manage");
    if (seller.error) return seller.error;
    const input = parseDiscoveryInput(shopIdSchema, raw);
    if (input.error) return input.error;
    return listSellerProductsCore(seller.svc, seller.actor, input.data.shopId);
  },
);
