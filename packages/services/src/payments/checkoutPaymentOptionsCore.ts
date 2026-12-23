// What a buyer can pay THIS order with — the web checkout's payment step and
// the mobile PaymentSection both read it, so neither client decides which
// methods a market has. The order (tickets, or a promotion / Spotlight
// checkout) is loaded server-side and its market and currency come from the
// listing; the answer lists:
//   * `methods`: the ways to pay on the provider's page, as the market
//     configures them (card, bank transfer, USSD, Apple Pay…);
//   * `saved`: each saved instrument in the buyer's wallet, whether it can
//     pay here, and whether it is charged directly or via the provider page.
// The attempt endpoints check the same rules again (paymentChoice.ts).

import { logger } from "@abonten/core/logger";
import type { ClientPlatform } from "@abonten/core/market/types";
import type { Database } from "@abonten/types/database.types";
import type {
  CheckoutPaymentOptions,
  SavedInstrumentOption,
} from "@abonten/types/paymentOptionsType";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  MixedMarketCheckoutError,
  prepareCheckoutPayment,
} from "../checkout/checkoutPaymentPreparation";
import { tr } from "../i18n/requestLocale";
import {
  type PromotionKind,
  loadPromotionOrder,
} from "../rewards/creditRedemptionCore";
import { getSupabaseServiceClient } from "../supabase/serviceClient";
import {
  type SavedRow,
  judgeSavedInstrument,
  paymentOffersFor,
} from "./paymentChoice";

export type CheckoutPaymentTarget =
  | { kind: "ticket"; checkoutSessionIds: string[] }
  | { kind: PromotionKind; checkoutId: string }
  /** A part of a Pay small small plan: the plan's event market decides. */
  | { kind: "plan"; planId: string }
  /** A shop order (placed or still to pay): the shop's market decides. */
  | { kind: "shop"; shopId: string }
  /**
   * A business tool (an announcement boost, a featured shop): the market of
   * what is boosted or featured decides.
   */
  | {
      kind: "tool";
      toolKind: "announcement_boost" | "shop_feature";
      subjectId: string;
    };

export type {
  CheckoutPaymentOptions,
  SavedInstrumentOption,
} from "@abonten/types/paymentOptionsType";

export type CheckoutPaymentOptionsResult =
  | { status: 400 | 404 | 409 | 500; message: string }
  | { status: 200; data: CheckoutPaymentOptions };

async function orderMarket(
  supabase: SupabaseClient<Database>,
  userId: string,
  target: CheckoutPaymentTarget,
): Promise<
  | { ok: true; countryCode: string | null; currency: string }
  | { ok: false; status: 400 | 404 | 409 | 500; message: string }
> {
  if (target.kind === "ticket") {
    if (target.checkoutSessionIds.length === 0) {
      return {
        ok: false,
        status: 400,
        message: tr("noCheckoutsSelected"),
      };
    }
    try {
      const prepared = await prepareCheckoutPayment(
        userId,
        target.checkoutSessionIds,
        supabase,
      );
      if (prepared.validSessions.length === 0) {
        return {
          ok: false,
          status: 409,
          message: tr("theseCheckoutsHaveExpiredPleaseReview"),
        };
      }
      return {
        ok: true,
        countryCode: prepared.countryCode,
        currency: prepared.currency,
      };
    } catch (error) {
      if (error instanceof MixedMarketCheckoutError) {
        return {
          ok: false,
          status: 409,
          message: tr("ticketsForEventsInDifferentCountries"),
        };
      }
      logger.error(`checkoutPaymentOptions: ${String(error)}`);
      return {
        ok: false,
        status: 500,
        message: tr("somethingWentWrong"),
      };
    }
  }
  if (target.kind === "plan") {
    // Plans have no client access: read with the service role, scoped to
    // the caller.
    const { data: plan, error } = await getSupabaseServiceClient()
      .from("ticket_plan")
      .select("country_code, currency")
      .eq("id", target.planId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) {
      logger.error(`checkoutPaymentOptions: plan (${error.message})`);
      return { ok: false, status: 500, message: tr("somethingWentWrong") };
    }
    if (!plan) {
      return { ok: false, status: 404, message: tr("thisPlanWasNotFound") };
    }
    return {
      ok: true,
      countryCode: plan.country_code,
      currency: plan.currency,
    };
  }
  if (target.kind === "shop") {
    // Shops have no client access: read with the service role. Any buyer
    // may ask (a shop is public); only its market and currency are read.
    const { data: shop, error } = await getSupabaseServiceClient()
      .from("shop")
      .select("country_code, currency")
      .eq("id", target.shopId)
      .maybeSingle();
    if (error) {
      logger.error(`checkoutPaymentOptions: shop (${error.message})`);
      return { ok: false, status: 500, message: tr("somethingWentWrong") };
    }
    if (!shop) {
      return { ok: false, status: 404, message: tr("shopNotFound") };
    }
    return {
      ok: true,
      countryCode: shop.country_code.trim(),
      currency: shop.currency.trim(),
    };
  }
  if (target.kind === "tool") {
    // Business-tool tables have no client access: read with the service
    // role. Only the subject's market is read; the purchase checks the
    // caller's right to it.
    const svc = getSupabaseServiceClient();
    const { data: subject, error } =
      target.toolKind === "announcement_boost"
        ? await svc
            .from("announcement")
            .select("country_code")
            .eq("id", target.subjectId)
            .maybeSingle()
        : await svc
            .from("shop")
            .select("country_code")
            .eq("id", target.subjectId)
            .maybeSingle();
    if (error) {
      logger.error(`checkoutPaymentOptions: tool (${error.message})`);
      return { ok: false, status: 500, message: tr("somethingWentWrong") };
    }
    if (!subject) {
      return { ok: false, status: 404, message: tr("checkoutNotFound") };
    }
    const countryCode = String(subject.country_code).trim();
    const { data: market, error: marketError } = await svc
      .from("market")
      .select("default_currency")
      .eq("country_code", countryCode)
      .maybeSingle();
    if (marketError || !market) {
      if (marketError) {
        logger.error(`checkoutPaymentOptions: market (${marketError.message})`);
      }
      return { ok: false, status: 500, message: tr("somethingWentWrong") };
    }
    return { ok: true, countryCode, currency: market.default_currency.trim() };
  }
  try {
    const order = await loadPromotionOrder(
      supabase,
      userId,
      target.kind,
      target.checkoutId,
    );
    if (!order)
      return {
        ok: false,
        status: 404,
        message: tr("checkoutNotFound"),
      };
    return {
      ok: true,
      countryCode: order.countryCode,
      currency: order.currency,
    };
  } catch (error) {
    logger.error(`checkoutPaymentOptions: ${String(error)}`);
    return {
      ok: false,
      status: 500,
      message: tr("somethingWentWrong"),
    };
  }
}

export async function getCheckoutPaymentOptionsCore(
  supabase: SupabaseClient<Database>,
  userId: string,
  target: CheckoutPaymentTarget,
  platform: ClientPlatform,
): Promise<CheckoutPaymentOptionsResult> {
  const where = await orderMarket(supabase, userId, target);
  if (!where.ok) return { status: where.status, message: where.message };

  let offers: Awaited<ReturnType<typeof paymentOffersFor>>;
  try {
    offers = await paymentOffersFor({
      countryCode: where.countryCode,
      currency: where.currency,
      platform,
      userId,
    });
  } catch (error) {
    logger.error(`checkoutPaymentOptions: ${String(error)}`);
    return { status: 500, message: tr("somethingWentWrong") };
  }

  const { data: rows, error } = await supabase
    .from("payment_method")
    .select("id, method_type, details")
    .eq("user_id", userId)
    .eq("status", "active");
  if (error) {
    logger.error(`checkoutPaymentOptions: wallet (${error.message})`);
    return { status: 500, message: tr("somethingWentWrong") };
  }

  const saved: SavedInstrumentOption[] = [];
  for (const row of (rows ?? []) as SavedRow[]) {
    const judged = await judgeSavedInstrument(row, offers);
    saved.push(
      judged.ok
        ? {
            id: row.id,
            usable: true,
            direct: judged.choice.saved !== null,
            method: judged.choice.methodCode,
            reason: null,
          }
        : {
            id: row.id,
            usable: false,
            direct: false,
            method: row.method_type === "momo" ? "mobile_money" : "card",
            reason: judged.message,
          },
    );
  }

  return {
    status: 200,
    data: {
      countryCode: offers.countryCode,
      marketName: offers.marketName,
      currency: offers.currency,
      // No way to pay for this person (the market's methods are off, or a
      // `checkout.<provider>` flag holds them back, as before live keys)
      // reads as paused too, so both apps say "Sales are paused" instead
      // of showing an empty list.
      transacting: offers.transacting && offers.methods.length > 0,
      methods: offers.methods,
      saved,
    },
  };
}
