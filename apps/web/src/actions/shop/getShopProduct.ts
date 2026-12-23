"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { resolveShopViewer } from "@/utils/shopAction";
import { getShopProductCore } from "@abonten/services/shop/shopBuyerCore";
import { shopProductIdSchema } from "@abonten/validation/shopSchemas";

/** One item with its options and its shop. */
export const getShopProduct = withActionLocale(async function getShopProduct(
  raw: unknown,
) {
  const viewer = await resolveShopViewer();
  const input = parseDiscoveryInput(shopProductIdSchema, raw);
  if (input.error) return input.error;
  return getShopProductCore(viewer.svc, viewer.userId, input.data.productId);
});
