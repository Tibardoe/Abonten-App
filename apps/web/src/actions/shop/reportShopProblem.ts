"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopBuyer } from "@/utils/shopAction";
import { reportShopProblemCore } from "@abonten/services/shop/shopBuyerCore";
import { shopProblemSchema } from "@abonten/validation/shopSchemas";

/** The buyer reports a problem; the money is held until staff decide. */
export const reportShopProblem = withActionLocale(
  async function reportShopProblem(raw: unknown) {
    const buyer = await requireShopBuyer();
    if (buyer.error) return buyer.error;
    const input = parseDiscoveryInput(shopProblemSchema, raw);
    if (input.error) return input.error;
    return reportShopProblemCore(buyer.svc, buyer.userId, input.data);
  },
);
