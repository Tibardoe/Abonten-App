"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopBuyer } from "@/utils/shopAction";
import { listBuyerOrdersCore } from "@abonten/services/shop/shopBuyerCore";
import { shopBuyerOrderListSchema } from "@abonten/validation/shopSchemas";

/** The buyer's orders, newest first. */
export const listMyShopOrders = withActionLocale(
  async function listMyShopOrders(raw: unknown) {
    const buyer = await requireShopBuyer();
    if (buyer.error) return buyer.error;
    const input = parseDiscoveryInput(shopBuyerOrderListSchema, raw);
    if (input.error) return input.error;
    return listBuyerOrdersCore(buyer.svc, buyer.userId, input.data);
  },
);
