"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { resolveShopViewer } from "@/utils/shopAction";
import { getPlaceShopCore } from "@abonten/services/shop/shopBuyerCore";
import { shopPlaceSchema } from "@abonten/validation/shopSchemas";

/** A place's Shop tab (null when it has nothing to show). */
export const getPlaceShop = withActionLocale(async function getPlaceShop(
  raw: unknown,
) {
  const viewer = await resolveShopViewer();
  const input = parseDiscoveryInput(shopPlaceSchema, raw);
  if (input.error) return input.error;
  return getPlaceShopCore(viewer.svc, viewer.userId, input.data.placeId);
});
