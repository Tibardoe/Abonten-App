"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { requireToolActor } from "@/utils/toolAction";
import { listToolPurchasesCore } from "@abonten/services/tools/toolPurchaseCore";

/** The account's boosts and featured shops, newest first. */
export const listToolPurchases = withActionLocale(
  async function listToolPurchases() {
    const caller = await requireToolActor("promotions.buy");
    if (caller.error) return caller.error;
    return listToolPurchasesCore(caller.svc, caller.actor);
  },
);
