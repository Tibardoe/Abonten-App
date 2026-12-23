"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopSeller } from "@/utils/shopAction";
import { getSellerOrderCore } from "@abonten/services/shop/shopSellerCore";
import { shopOrderCodeSchema } from "@abonten/validation/shopSchemas";

/** One order as the seller sees it, with its history. */
export const getSellerShopOrder = withActionLocale(
  async function getSellerShopOrder(raw: unknown) {
    const seller = await requireShopSeller("orders.fulfil");
    if (seller.error) return seller.error;
    const input = parseDiscoveryInput(shopOrderCodeSchema, raw);
    if (input.error) return input.error;
    return getSellerOrderCore(seller.svc, seller.actor, input.data.code);
  },
);
