import { logger } from "@abonten/core/logger";
import { getSupabaseServiceClient } from "../supabase/serviceClient";
import {
  handOverStuckToolRefunds,
  requestPlannedToolRefunds,
} from "../tools/toolRefunds";
import { noticeShopOrderCancelled } from "./shopNotices";
import {
  handOverStuckShopRefunds,
  requestPlannedShopRefunds,
} from "./shopRefunds";

// The shop job (pg_cron `shop-dispatch` every 5 minutes → POST
// /api/maintenance/shop while shop_work_due() says there is work):
//   1. unpaid orders past their hold give their stock back (BT5);
//   2. paid orders the seller did not accept in time are cancelled and
//      refunded in full (BT9);
//   3. planned refunds are asked of the provider, once each;
//   4. refunds claimed but never confirmed go to staff;
//   5. the same two steps for refunds of boosts and featured shops
//      (docs/architecture/business-tools.md), which share this job.
// Each step is safe to repeat: the database decides what is due.

const AUTO_CANCEL_BATCH = 100;

export type ShopMaintenanceResult = {
  expired: number;
  autoCancelled: number;
  refundsRequested: number;
  refundsHandedToStaff: number;
  refundsRetryLater: number;
  stuckHandedOver: number;
};

export async function runShopMaintenanceCore(): Promise<ShopMaintenanceResult> {
  const svc = getSupabaseServiceClient();
  const result: ShopMaintenanceResult = {
    expired: 0,
    autoCancelled: 0,
    refundsRequested: 0,
    refundsHandedToStaff: 0,
    refundsRetryLater: 0,
    stuckHandedOver: 0,
  };

  const { data: expired, error: expireError } = await svc.rpc(
    "shop_order_expire_due",
  );
  if (expireError) {
    logger.error(`shopMaintenance: expiry failed (${expireError.message})`);
  } else {
    result.expired = Number(expired ?? 0);
  }

  const { data: late, error: lateError } = await svc
    .from("shop_order")
    .select("id")
    .eq("status", "paid")
    .lt("accept_by", new Date().toISOString())
    .order("accept_by", { ascending: true })
    .limit(AUTO_CANCEL_BATCH);
  if (lateError) {
    logger.error(
      `shopMaintenance: late orders read failed (${lateError.message})`,
    );
  }
  for (const order of late ?? []) {
    const { data, error } = await svc.rpc("shop_order_transition", {
      p_order: order.id,
      p_action: "auto_cancel",
      p_actor: null,
      p_actor_account: null,
      p_reason: null,
      p_note: null,
      p_pickup_code: null,
    } as never);
    if (error) {
      logger.error(
        `shopMaintenance: auto-cancel ${order.id} failed (${error.message})`,
      );
      continue;
    }
    const outcome = (data ?? {}) as { error?: string; status?: string };
    if (outcome.status === "cancelled") {
      result.autoCancelled += 1;
      await noticeShopOrderCancelled(order.id);
    }
  }

  const refunds = await requestPlannedShopRefunds();
  result.refundsRequested = refunds.requested;
  result.refundsHandedToStaff = refunds.handedToStaff;
  result.refundsRetryLater = refunds.retryLater;
  result.stuckHandedOver = await handOverStuckShopRefunds();

  const toolRefunds = await requestPlannedToolRefunds();
  result.refundsRequested += toolRefunds.requested;
  result.refundsHandedToStaff += toolRefunds.handedToStaff;
  result.refundsRetryLater += toolRefunds.retryLater;
  result.stuckHandedOver += await handOverStuckToolRefunds();

  return result;
}
