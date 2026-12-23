"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopSeller } from "@/utils/shopAction";
import { listSellerOrdersCore } from "@abonten/services/shop/shopSellerCore";
import { shopOrderListSchema } from "@abonten/validation/shopSchemas";

/** The acting account's paid orders. */
export const listSellerShopOrders = withActionLocale(
  async function listSellerShopOrders(raw: unknown) {
    const seller = await requireShopSeller("orders.fulfil");
    if (seller.error) return seller.error;
    const input = parseDiscoveryInput(shopOrderListSchema, raw);
    if (input.error) return input.error;
    return listSellerOrdersCore(seller.svc, seller.actor, input.data);
  },
);
