"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { resolveShopViewer } from "@/utils/shopAction";
import { browseShopProductsCore } from "@abonten/services/shop/shopBuyerCore";
import { shopBrowseSchema } from "@abonten/validation/shopSchemas";

/** Items buyers can order: Explore's Shop, a shop's items, an event's Extras. */
export const browseShopProducts = withActionLocale(
  async function browseShopProducts(raw: unknown) {
    const viewer = await resolveShopViewer();
    const input = parseDiscoveryInput(shopBrowseSchema, raw);
    if (input.error) return input.error;
    return browseShopProductsCore(viewer.svc, viewer.userId, input.data);
  },
);
