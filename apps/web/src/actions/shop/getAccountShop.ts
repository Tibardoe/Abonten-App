"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { resolveShopViewer } from "@/utils/shopAction";
import { getAccountShopCore } from "@abonten/services/shop/shopBuyerCore";
import { shopAccountSchema } from "@abonten/validation/shopSchemas";

/** An account's own shop, for its profile (data null: none to show). */
export const getAccountShop = withActionLocale(async function getAccountShop(
  raw: unknown,
) {
  const viewer = await resolveShopViewer();
  const input = parseDiscoveryInput(shopAccountSchema, raw);
  if (input.error) return input.error;
  return getAccountShopCore(viewer.svc, viewer.userId, input.data.accountId);
});
