import { logger } from "@abonten/core/logger";
import { isReconcileTokenValid } from "@abonten/services/payments/reconcilePaymentAttemptsCore";
import { runShopMaintenanceCore } from "@abonten/services/shop/shopMaintenanceCore";
import { NextResponse } from "next/server";

export const maxDuration = 60;

// POST /api/maintenance/shop
//
// The Shop job (runShopMaintenanceCore): releases unpaid orders whose hold
// ran out, cancels and refunds paid orders the seller did not accept in
// time, asks the provider for planned refunds and hands refunds stuck
// mid-request to staff. Called every five minutes by the `shop-dispatch`
// pg_cron job, only while shop_work_due() finds something, with the
// payment-reconcile token (payment_reconcile_config) in the
// `x-reconcile-token` header. Every step locks what it touches, so an
// overlapping call is harmless.
export async function POST(req: Request) {
  if (!(await isReconcileTokenValid(req.headers.get("x-reconcile-token")))) {
    logger.warn("maintenance/shop: rejected -- missing or wrong token");
    return NextResponse.json({ status: 401 }, { status: 401 });
  }
  try {
    const summary = await runShopMaintenanceCore();
    return NextResponse.json({ status: 200, ...summary });
  } catch (e) {
    logger.error("maintenance/shop failed", e);
    return NextResponse.json({ status: 500 }, { status: 500 });
  }
}
