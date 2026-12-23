import { logger } from "@abonten/core/logger";
import { DEFAULT_SHOP_PROGRAM } from "@abonten/core/shop/rules";
import type { Database } from "@abonten/types/database.types";
import type { ShopProgram } from "@abonten/types/shopType";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";

// Programme switches for the Shop (shop_program_setting, one row) plus a
// deploy-level kill switch that wins over it; the audience is resolved here
// against the user id the transport already proved. Same shape as Pay small
// small and Safety.
//
// What each switch stops:
//   * `enabled` off, or a person outside the audience: no new shop, no new
//     product, nothing listed, no new order. Orders already paid keep
//     working (the seller completes or cancels them, refunds go out) —
//     switching the programme off must never strand a buyer's money.
//   * `selling_enabled` off: shops show as menus; nobody can order.
//   * SHOP_KILL_SWITCH: no new order and no new payment for one; paid
//     orders, refunds and the job keep working.

export type ShopSettingRow =
  Database["public"]["Tables"]["shop_program_setting"]["Row"];

const SETTINGS_TTL_MS = 15_000;
let cached: { row: ShopSettingRow | null; at: number } | null = null;

export function isShopKillSwitchOn(): boolean {
  return process.env.SHOP_KILL_SWITCH === "true";
}

/** Test hook: forget the cached settings row. */
export function resetShopSettingsCache(): void {
  cached = null;
}

export async function readShopSettings(
  svc: ServiceRoleClient,
  options: { fresh?: boolean } = {},
): Promise<ShopSettingRow | null> {
  if (!options.fresh && cached && Date.now() - cached.at < SETTINGS_TTL_MS) {
    return cached.row;
  }
  const { data, error } = await svc
    .from("shop_program_setting")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  if (error) {
    logger.error(`readShopSettings failed: ${error.message}`);
    return null;
  }
  cached = { row: data ?? null, at: Date.now() };
  return data ?? null;
}

export function shopProgramFrom(
  row: ShopSettingRow | null,
  enabled: boolean,
): ShopProgram {
  if (!row) return { ...DEFAULT_SHOP_PROGRAM, enabled: false };
  return {
    enabled,
    sellingEnabled: row.selling_enabled && !isShopKillSwitchOn(),
    deliveryEnabled: row.delivery_enabled,
    holdMinutes: row.hold_minutes,
    acceptWithinHours: row.accept_within_hours,
    uncollectedCancelDays: row.uncollected_cancel_days,
    settleHours: row.settle_hours,
    maxProductsPerShop: row.max_products_per_shop,
    maxPhotosPerProduct: row.max_photos_per_product,
    maxLinesPerOrder: row.max_lines_per_order,
  };
}

async function isStaff(
  svc: ServiceRoleClient,
  userId: string,
): Promise<boolean> {
  const { data } = await svc
    .from("admin_user")
    .select("status")
    .eq("user_id", userId)
    .maybeSingle();
  return data?.status === "active";
}

/**
 * Pure audience rule, exported for tests. With audience "all" a signed-out
 * visitor sees shops too (ordering still needs an account).
 */
export async function shopAudienceIncludes(
  audience: string,
  betaUserIds: string[],
  userId: string | null,
  staffCheck: (userId: string) => Promise<boolean>,
): Promise<boolean> {
  if (audience === "all") return true;
  if (!userId) return false;
  if (audience === "beta" && betaUserIds.includes(userId)) return true;
  return staffCheck(userId);
}

export type ShopAccess = {
  program: ShopProgram;
  settings: ShopSettingRow | null;
};

export async function resolveShopAccess(
  svc: ServiceRoleClient,
  userId: string | null,
): Promise<ShopAccess> {
  const row = await readShopSettings(svc);
  if (!row || !row.enabled) {
    return { program: shopProgramFrom(row, false), settings: row };
  }
  const included = await shopAudienceIncludes(
    row.audience,
    row.beta_user_ids ?? [],
    userId,
    (id) => isStaff(svc, id),
  );
  return { program: shopProgramFrom(row, included), settings: row };
}

export async function getShopProgramCore(
  svc: ServiceRoleClient,
  userId: string | null,
): Promise<{ status: 200; data: ShopProgram }> {
  const { program } = await resolveShopAccess(svc, userId);
  return { status: 200, data: program };
}
