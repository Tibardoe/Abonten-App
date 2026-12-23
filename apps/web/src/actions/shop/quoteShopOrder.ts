"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { resolveShopViewer } from "@/utils/shopAction";
import { quoteShopOrderCore } from "@abonten/services/shop/shopBuyerCore";
import { shopQuoteSchema } from "@abonten/validation/shopSchemas";

/** What an order would cost, priced exactly as checkout will price it. */
export const quoteShopOrder = withActionLocale(async function quoteShopOrder(
  raw: unknown,
) {
  const viewer = await resolveShopViewer();
  const input = parseDiscoveryInput(shopQuoteSchema, raw);
  if (input.error) return input.error;
  return quoteShopOrderCore(viewer.svc, viewer.userId, input.data);
});
