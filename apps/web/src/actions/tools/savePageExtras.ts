"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireToolActor } from "@/utils/toolAction";
import {
  PAGE_EXTRAS_CAPABILITY,
  savePageExtrasCore,
} from "@abonten/services/tools/pageExtrasCore";
import { pageExtrasSaveSchema } from "@abonten/validation/toolsSchemas";

/** Saves a page's links and/or common questions. */
export const savePageExtras = withActionLocale(async function savePageExtras(
  raw: unknown,
) {
  const input = parseDiscoveryInput(pageExtrasSaveSchema, raw);
  if (input.error) return input.error;
  const caller = await requireToolActor(
    PAGE_EXTRAS_CAPABILITY[input.data.ownerKind],
  );
  if (caller.error) return caller.error;
  return savePageExtrasCore(caller.svc, caller.actor, input.data);
});
