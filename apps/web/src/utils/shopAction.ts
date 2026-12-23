import "server-only";

import { createClient } from "@/config/supabase/server";
import { actingFor } from "@/utils/teamActor";
import type { TeamCapability } from "@abonten/core/teams/roles";
import { tr } from "@abonten/services/i18n/requestLocale";
import { getSupabaseServiceClient } from "@abonten/services/supabase/serviceClient";
import type { Database } from "@abonten/types/database.types";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import type { SupabaseClient } from "@supabase/supabase-js";

// Shared plumbing for the Shop Server Actions (src/actions/shop/*): who is
// asking (browsing works signed out; ordering and selling need a session),
// and for a seller the account the request acts for ("Managing as",
// re-checked against the role every call). The shop tables have no client
// grants, so the cores get the service-role client. The
// /api/mobile/shop/** routes call the same cores (shopRoute).

export async function resolveShopViewer(): Promise<{
  userId: string | null;
  svc: ServiceRoleClient;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { userId: user?.id ?? null, svc: getSupabaseServiceClient() };
}

export type ShopBuyer =
  | {
      supabase: SupabaseClient<Database>;
      svc: ServiceRoleClient;
      userId: string;
      email: string | undefined;
      error: null;
    }
  | { error: { status: 401; message: string } };

export async function requireShopBuyer(): Promise<ShopBuyer> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: { status: 401, message: tr("pleaseSignInFirst") } };
  }
  return {
    supabase,
    svc: getSupabaseServiceClient(),
    userId: user.id,
    email: user.email,
    error: null,
  };
}

export type ShopSeller =
  | {
      svc: ServiceRoleClient;
      actor: { personId: string; accountId: string; placeIds: string[] | null };
      error: null;
    }
  | { error: { status: 401 | 403 | 404 | 409; message: string } };

export async function requireShopSeller(
  capability: TeamCapability | readonly TeamCapability[],
): Promise<ShopSeller> {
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
    svc: getSupabaseServiceClient(),
    actor: {
      personId: user.id,
      accountId: acting.accountId,
      placeIds: acting.placeIds,
    },
    error: null,
  };
}

/** Where a web payment returns: the order page, which verifies it. */
export function shopOrderReturnUrl(code: string, attemptId: string): string {
  return `${process.env.NEXT_PUBLIC_BASE_URL}/orders/${code}?attempt=${attemptId}`;
}
