import "server-only";

import { createClient } from "@/config/supabase/server";
import { actingFor } from "@/utils/teamActor";
import type { TeamCapability } from "@abonten/core/teams/roles";
import { tr } from "@abonten/services/i18n/requestLocale";
import { getSupabaseServiceClient } from "@abonten/services/supabase/serviceClient";
import type { ToolActor } from "@abonten/services/tools/toolsShared";
import type { Database } from "@abonten/types/database.types";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import type { TeamRoleCode } from "@abonten/types/teamType";
import type { SupabaseClient } from "@supabase/supabase-js";

// Shared plumbing for the business-tools Server Actions (src/actions/tools/*,
// docs/architecture/business-tools.md): the account a request acts for
// ("Managing as", re-checked against the role every call) and where a web
// payment for a paid tool returns. The tool tables have no client grants,
// so the cores get the service-role client; paying also needs the
// person's own client (saved payment methods). The /api/mobile/tools/**
// routes call the same cores (shopRoute).

export type ToolCaller =
  | {
      supabase: SupabaseClient<Database>;
      svc: ServiceRoleClient;
      actor: ToolActor;
      role: TeamRoleCode | null;
      email: string | undefined;
      error: null;
    }
  | { error: { status: 401 | 403; message: string } };

export async function requireToolActor(
  capability: TeamCapability | readonly TeamCapability[],
): Promise<ToolCaller> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: { status: 401, message: tr("userNotAuthenticated") } };
  }
  const acting = await actingFor(user.id, capability);
  if (acting.error) return { error: acting.error };
  return {
    supabase,
    svc: getSupabaseServiceClient(),
    actor: {
      personId: user.id,
      accountId: acting.accountId,
      placeIds: acting.placeIds,
    },
    role: acting.role,
    email: user.email,
    error: null,
  };
}

/** Where a web payment for a boost or a featured shop returns. */
export function toolPurchaseReturnUrl(
  purchaseId: string,
  attemptId: string,
): string {
  return `${process.env.NEXT_PUBLIC_BASE_URL}/tools/purchases?purchase=${purchaseId}&attempt=${attemptId}`;
}
