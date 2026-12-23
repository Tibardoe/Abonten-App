"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { requireShopSeller } from "@/utils/shopAction";
import { getSellerHomeCore } from "@abonten/services/shop/shopSellerCore";

/** The seller's Shop home for the account acting. */
export const getSellerShopHome = withActionLocale(
  async function getSellerShopHome() {
    const seller = await requireShopSeller(["shop.manage", "orders.fulfil"]);
    if (seller.error) return seller.error;
    return getSellerHomeCore(seller.svc, seller.actor);
  },
);
