"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopSeller } from "@/utils/shopAction";
import { findPickupOrdersCore } from "@abonten/services/shop/shopSellerCore";
import { shopPickupLookupSchema } from "@abonten/validation/shopSchemas";

/** The orders a buyer's pickup code opens. */
export const findShopPickupOrders = withActionLocale(
  async function findShopPickupOrders(raw: unknown) {
    const seller = await requireShopSeller("orders.fulfil");
    if (seller.error) return seller.error;
    const input = parseDiscoveryInput(shopPickupLookupSchema, raw);
    if (input.error) return input.error;
    return findPickupOrdersCore(seller.svc, seller.actor, input.data);
  },
);
