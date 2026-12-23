"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopBuyer } from "@/utils/shopAction";
import { cancelBuyerOrderCore } from "@abonten/services/shop/shopBuyerCore";
import { shopOrderCodeSchema } from "@abonten/validation/shopSchemas";

/** The buyer cancels: unpaid at once, paid only before the seller accepts. */
export const cancelMyShopOrder = withActionLocale(
  async function cancelMyShopOrder(raw: unknown) {
    const buyer = await requireShopBuyer();
    if (buyer.error) return buyer.error;
    const input = parseDiscoveryInput(shopOrderCodeSchema, raw);
    if (input.error) return input.error;
    return cancelBuyerOrderCore(buyer.svc, buyer.userId, input.data.code);
  },
);
