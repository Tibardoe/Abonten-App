"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopSeller } from "@/utils/shopAction";
import { sellerOrderActionCore } from "@abonten/services/shop/shopSellerCore";
import { shopSellerActionSchema } from "@abonten/validation/shopSchemas";

/** Accept, ready, on the way, complete, decline or cancel an order. */
export const shopOrderSellerAction = withActionLocale(
  async function shopOrderSellerAction(raw: unknown) {
    const seller = await requireShopSeller("orders.fulfil");
    if (seller.error) return seller.error;
    const input = parseDiscoveryInput(shopSellerActionSchema, raw);
    if (input.error) return input.error;
    return sellerOrderActionCore(seller.svc, seller.actor, input.data);
  },
);
