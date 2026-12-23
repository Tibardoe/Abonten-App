"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireToolActor } from "@/utils/toolAction";
import {
  PAGE_EXTRAS_CAPABILITY,
  getPageExtrasManageCore,
} from "@abonten/services/tools/pageExtrasCore";
import { pageOwnerSchema } from "@abonten/validation/toolsSchemas";

/** A page's links and questions, for the person editing them. */
export const getPageExtrasManage = withActionLocale(
  async function getPageExtrasManage(raw: unknown) {
    const input = parseDiscoveryInput(pageOwnerSchema, raw);
    if (input.error) return input.error;
    const caller = await requireToolActor(
      PAGE_EXTRAS_CAPABILITY[input.data.ownerKind],
    );
    if (caller.error) return caller.error;
    return getPageExtrasManageCore(caller.svc, caller.actor, input.data);
  },
);
