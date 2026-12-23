import { logger } from "@abonten/core/logger";
import type { ShopPhoto } from "@abonten/types/shopType";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import { tr } from "../i18n/requestLocale";
import { getDefaultMarket } from "../markets/marketConfig";

// Plumbing the business-tools services share: their envelope, the actor
// the transports resolve ("Managing as", re-checked every call), and the
// small failure helpers.

export type Envelope<T = undefined> =
  | { status: 200; data: T; message?: string }
  | { status: 400 | 401 | 403 | 404 | 409 | 429 | 500 | 503; message: string };

export type ToolActor = {
  /** The signed-in person. */
  personId: string;
  /** Who the request acts for: the person, or the team they chose. */
  accountId: string;
  /** A member limited to some of the team's places: those places. */
  placeIds: string[] | null;
};

export function fail(where: string, detail: string): Envelope<never> {
  logger.error(`tools: ${where} (${detail})`);
  return { status: 500, message: tr("somethingWentWrong") };
}

export function notAvailable(): Envelope<never> {
  return { status: 404, message: tr("toolNotAvailable") };
}

export function photoOf(
  publicId: string | null | undefined,
  version: string | null | undefined,
): ShopPhoto | null {
  return publicId ? { publicId, version: version ?? null } : null;
}

/** A person's or a team's public name. */
export function displayName(
  row: { full_name?: string | null; username?: string | null } | null,
): string {
  const name = row?.full_name?.trim();
  if (name) return name;
  return row?.username ?? "";
}

/**
 * The market a public list is read in: the one the client names, else the
 * signed-in reader's own country, else the default market.
 */
export async function readerCountry(
  svc: ServiceRoleClient,
  viewerId: string | null,
  given: string | null | undefined,
): Promise<string> {
  const named = given?.trim().toUpperCase();
  if (named) return named;
  if (viewerId) {
    const { data } = await svc
      .from("user_info")
      .select("country_code")
      .eq("id", viewerId)
      .maybeSingle();
    const own = data?.country_code?.trim().toUpperCase();
    if (own) return own;
  }
  return (await getDefaultMarket()).countryCode;
}
