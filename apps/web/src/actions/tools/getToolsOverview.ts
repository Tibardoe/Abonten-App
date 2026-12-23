"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { requireToolActor } from "@/utils/toolAction";
import { TEAM_CAPABILITIES } from "@abonten/core/teams/roles";
import { toolsOverviewCore } from "@abonten/services/tools/toolsOverviewCore";

/** The Tools hub for the account acting: every tool its role can use. */
export const getToolsOverview = withActionLocale(
  async function getToolsOverview() {
    // Any role opens the hub; each card is then shown only to the roles
    // that can use it.
    const caller = await requireToolActor(TEAM_CAPABILITIES);
    if (caller.error) return caller.error;
    return toolsOverviewCore(caller.svc, {
      ...caller.actor,
      role: caller.role,
    });
  },
);
