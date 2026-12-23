import { getMobileAuth } from "@/app/api/mobile/_lib/authedClient";
import { apiJson, fromActionResult } from "@/app/api/mobile/_lib/response";
import { logger } from "@abonten/core/logger";
import {
  bindLocaleFromRequest,
  tr,
} from "@abonten/services/i18n/requestLocale";
import {
  type CheckoutPaymentTarget,
  getCheckoutPaymentOptionsCore,
} from "@abonten/services/payments/checkoutPaymentOptionsCore";

const PROMOTION_KINDS = new Set(["event", "place", "spotlight"]);

// GET /api/mobile/payments/options?kind=ticket&ids=<session>,<session>
// GET /api/mobile/payments/options?kind=event|place|spotlight&id=<checkoutId>
// GET /api/mobile/payments/options?kind=plan&id=<planId>   (Pay small small)
// GET /api/mobile/payments/options?kind=shop&id=<shopId>    (a shop order)
// GET /api/mobile/payments/options?kind=announcement_boost|shop_feature&id=<subjectId>
//     (a business tool: the boosted announcement or the featured shop)
//
// The ways this buyer can pay for one order: the order's market decides the
// methods (card, bank transfer, USSD, Apple Pay…), and each saved wallet
// entry says whether it works there. Same service as the web
// getCheckoutPaymentOptions action.
export async function GET(req: Request) {
  bindLocaleFromRequest(req);
  const auth = await getMobileAuth(req);
  if (auth.response) return auth.response;

  try {
    const url = new URL(req.url);
    const kind = url.searchParams.get("kind") ?? "";
    let target: CheckoutPaymentTarget;
    if (kind === "ticket") {
      const ids = (url.searchParams.get("ids") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 20);
      if (ids.length === 0) {
        return apiJson({ status: 400, message: tr("idsIsRequired") });
      }
      target = { kind: "ticket", checkoutSessionIds: ids };
    } else if (kind === "plan") {
      const id = url.searchParams.get("id");
      if (!id) return apiJson({ status: 400, message: tr("idIsRequired") });
      target = { kind: "plan", planId: id };
    } else if (kind === "shop") {
      const id = url.searchParams.get("id");
      if (!id) return apiJson({ status: 400, message: tr("idIsRequired") });
      target = { kind: "shop", shopId: id };
    } else if (kind === "announcement_boost" || kind === "shop_feature") {
      const id = url.searchParams.get("id");
      if (!id) return apiJson({ status: 400, message: tr("idIsRequired") });
      target = { kind: "tool", toolKind: kind, subjectId: id };
    } else if (PROMOTION_KINDS.has(kind)) {
      const id = url.searchParams.get("id");
      if (!id) return apiJson({ status: 400, message: tr("idIsRequired") });
      target = {
        kind: kind as "event" | "place" | "spotlight",
        checkoutId: id,
      };
    } else {
      return apiJson({ status: 400, message: tr("unknownKind") });
    }

    const platform =
      req.headers.get("x-abonten-platform") === "ios" ? "ios" : "android";
    const result = await getCheckoutPaymentOptionsCore(
      auth.supabase,
      auth.user.id,
      target,
      platform,
    );
    return fromActionResult(result);
  } catch (error) {
    logger.error("mobile GET /payments/options failed", error);
    return apiJson({
      status: 500,
      message: tr("somethingWentWrong"),
    });
  }
}
