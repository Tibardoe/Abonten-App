"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { resolveShopViewer } from "@/utils/shopAction";
import { getShopPageCore } from "@abonten/services/shop/shopBuyerCore";
import { shopPageSchema } from "@abonten/validation/shopSchemas";

/** A shop's page: its details and a page of its items. */
export const getShopPage = withActionLocale(async function getShopPage(
  raw: unknown,
) {
  const viewer = await resolveShopViewer();
  const input = parseDiscoveryInput(shopPageSchema, raw);
  if (input.error) return input.error;
  return getShopPageCore(viewer.svc, viewer.userId, input.data);
});
