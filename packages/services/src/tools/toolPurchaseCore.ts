import { logger } from "@abonten/core/logger";
import type { ClientPlatform } from "@abonten/core/market/types";
import { fromMajor } from "@abonten/core/money/money";
import { paidToolsSoldOn } from "@abonten/core/tools/rules";
import type { Database } from "@abonten/types/database.types";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import type {
  FeaturedShop,
  ToolPriceTier,
  ToolPurchaseInput,
  ToolPurchaseKind,
  ToolPurchaseOptions,
  ToolPurchaseStatus,
  ToolPurchaseView,
} from "@abonten/types/toolsType";
import type { SupabaseClient } from "@supabase/supabase-js";
import { tr } from "../i18n/requestLocale";
import { initiateChargeForAttempt } from "../payments/chargeInit";
import { upsertPaymentAttemptForSession } from "../payments/paymentAttempt";
import {
  type PaymentChoiceInput,
  resolvePaymentChoice,
} from "../payments/paymentChoice";
import type { CheckoutInit } from "../payments/providers/types";
import {
  isAccountRestricted,
  restrictedAccountMessage,
} from "../security/accountStatus";
import { checkRateLimit } from "../security/rateLimit";
import { getSupabaseServiceClient } from "../supabase/serviceClient";
import { actorReachesPlace } from "../teams/actingAccount";
import { isToolKillSwitchOn, resolveToolPrograms } from "./toolProgram";
import {
  type Envelope,
  type ToolActor,
  fail,
  notAvailable,
  photoOf,
  readerCountry,
} from "./toolsShared";

// The paid business tools (docs/architecture/business-tools.md; BT4: pay
// per use, no plan): boosting an announcement (a Sponsored card in Explore
// and For you near the account's area) and featuring a shop (the top of
// Shop). Cash only in version 1; the price is a tier row, never the
// caller's number. Who may buy: the person, or a team's Owners and Finance
// (promotions.buy) — the transport resolves the actor. Not sold in the
// iPhone app (digital goods, App Review 3.1.1, D6).

export type ToolPaymentStart = {
  purchaseId: string;
  attemptId: string;
  currency: string;
  totalMinor: number;
  payment: CheckoutInit;
};

type Subject = {
  kind: ToolPurchaseKind;
  id: string;
  title: string;
  countryCode: string;
};

/** The thing boosted or featured, if the actor's account may buy for it. */
async function loadSubject(
  svc: ServiceRoleClient,
  actor: ToolActor,
  kind: ToolPurchaseKind,
  subjectId: string,
): Promise<Subject | "error" | null> {
  if (kind === "announcement_boost") {
    const { data, error } = await svc
      .from("announcement")
      .select("id, account_id, place_id, body, country_code, status")
      .eq("id", subjectId)
      .maybeSingle();
    if (error) return "error";
    if (
      !data ||
      data.account_id !== actor.accountId ||
      data.status !== "published" ||
      (data.place_id && !actorReachesPlace(actor, data.place_id))
    ) {
      return null;
    }
    return {
      kind,
      id: data.id,
      title: data.body.length > 80 ? `${data.body.slice(0, 79)}…` : data.body,
      countryCode: String(data.country_code).trim(),
    };
  }
  const { data, error } = await svc
    .from("shop")
    .select("id, account_id, place_id, name, country_code, status")
    .eq("id", subjectId)
    .maybeSingle();
  if (error) return "error";
  if (
    !data ||
    data.account_id !== actor.accountId ||
    data.status === "closed" ||
    (data.place_id && !actorReachesPlace(actor, data.place_id))
  ) {
    return null;
  }
  return {
    kind,
    id: data.id,
    title: data.name,
    countryCode: String(data.country_code).trim(),
  };
}

function tierFrom(row: {
  id: number;
  kind: string;
  days: number;
  price_minor: number;
  currency: string;
}): ToolPriceTier {
  return {
    id: row.id,
    kind: row.kind as ToolPurchaseKind,
    days: row.days,
    priceMinor: Number(row.price_minor),
    currency: row.currency.trim(),
  };
}

/** The tiers for one subject, and whether a window already runs for it. */
export async function getToolPurchaseOptionsCore(
  svc: ServiceRoleClient,
  actor: ToolActor,
  input: {
    kind: ToolPurchaseKind;
    subjectId: string;
    platform: ClientPlatform;
  },
): Promise<Envelope<ToolPurchaseOptions>> {
  const programs = await resolveToolPrograms(svc, actor.personId);
  if (!programs.paidTools.enabled) return notAvailable();
  const subject = await loadSubject(svc, actor, input.kind, input.subjectId);
  if (subject === "error") return fail("tool subject", input.subjectId);
  if (!subject) return { status: 404, message: tr("toolSubjectNotFound") };

  const [tiers, windows] = await Promise.all([
    svc
      .from("tool_price_tier")
      .select("id, kind, days, price_minor, currency")
      .eq("kind", input.kind)
      .eq("country_code", subject.countryCode)
      .eq("is_active", true)
      .order("days"),
    input.kind === "announcement_boost"
      ? svc
          .from("announcement_boost")
          .select("ends_at")
          .eq("announcement_id", subject.id)
          .gt("ends_at", new Date().toISOString())
          .order("ends_at", { ascending: false })
          .limit(1)
      : svc
          .from("shop_feature")
          .select("ends_at")
          .eq("shop_id", subject.id)
          .gt("ends_at", new Date().toISOString())
          .order("ends_at", { ascending: false })
          .limit(1),
  ]);
  if (tiers.error) return fail("tool tiers", tiers.error.message);
  if (windows.error) return fail("tool windows", windows.error.message);

  return {
    status: 200,
    data: {
      kind: input.kind,
      subjectId: subject.id,
      subjectTitle: subject.title,
      tiers: (tiers.data ?? []).map(tierFrom),
      activeUntil: windows.data?.[0]?.ends_at ?? null,
      purchasable:
        paidToolsSoldOn(input.platform) && !isToolKillSwitchOn("paid_tools"),
    },
  };
}

async function startCharge(
  supabase: SupabaseClient<Database>,
  userId: string,
  email: string,
  purchase: {
    id: string;
    kind: ToolPurchaseKind;
    currency: string;
    amount: number;
    countryCode: string;
    days: number;
    title: string;
  },
  choiceInput: PaymentChoiceInput,
  callbackUrlFor: (purchaseId: string, attemptId: string) => string,
): Promise<Envelope<ToolPaymentStart>> {
  const resolved = await resolvePaymentChoice(supabase, userId, choiceInput, {
    countryCode: purchase.countryCode,
    currency: purchase.currency,
  });
  if (!resolved.ok) {
    return {
      status: resolved.status as 400 | 404 | 409 | 500,
      message: resolved.message,
    };
  }
  const choice = resolved.choice;
  const amount = fromMajor(purchase.amount, purchase.currency);

  // Twice at most: an open attempt started for another method is retired
  // by chargeInit, and the second pass starts fresh.
  for (let pass = 0; pass < 2; pass++) {
    const attempt = await upsertPaymentAttemptForSession(
      userId,
      "tool_purchase_id",
      purchase.id,
      purchase.amount,
      purchase.currency,
      choice.paymentMethodId,
      undefined,
      { countryCode: purchase.countryCode, provider: choice.providerCode },
      { method: choice.methodCode },
    );
    if (attempt.status !== 200) {
      return { status: attempt.status, message: attempt.message };
    }
    const charge = await initiateChargeForAttempt({
      attempt: attempt.data,
      amount,
      countryCode: purchase.countryCode,
      email,
      paymentMethod: choice.saved,
      methodCode: choice.methodCode,
      providerCode: choice.providerCode,
      callbackUrl: callbackUrlFor(purchase.id, attempt.data.id),
      description:
        purchase.kind === "announcement_boost"
          ? tr("toolBoostPaymentDescription", { days: purchase.days })
          : tr("toolFeaturePaymentDescription", {
              days: purchase.days,
              shop: purchase.title,
            }),
    });
    if (charge.status === 200) {
      return {
        status: 200,
        data: {
          purchaseId: purchase.id,
          attemptId: attempt.data.id,
          currency: purchase.currency,
          totalMinor: amount.amountMinor,
          payment: charge.data,
        },
      };
    }
    if (charge.status === 409 && "busy" in charge) {
      return { status: 409, message: charge.message };
    }
    if (charge.status === 409 && pass === 0) continue;
    return {
      status: charge.status as 400 | 404 | 409 | 500,
      message: charge.message,
    };
  }
  return { status: 409, message: tr("toolPurchaseChangedTryAgain") };
}

async function buyerGate(
  svc: ServiceRoleClient,
  actor: ToolActor,
  email: string | undefined,
  platform: ClientPlatform,
): Promise<Envelope<{ email: string }>> {
  const programs = await resolveToolPrograms(svc, actor.personId);
  if (!programs.paidTools.enabled) return notAvailable();
  if (isToolKillSwitchOn("paid_tools")) {
    return { status: 503, message: tr("toolPurchasesPausedRightNow") };
  }
  if (!paidToolsSoldOn(platform)) {
    return { status: 403, message: tr("toolNotSoldInThisApp") };
  }
  if (!email) {
    return { status: 400, message: tr("yourAccountNeedsAVerifiedEmail") };
  }
  if (await isAccountRestricted(actor.personId)) {
    return { status: 403, message: restrictedAccountMessage() };
  }
  if (
    actor.accountId !== actor.personId &&
    (await isAccountRestricted(actor.accountId))
  ) {
    return { status: 403, message: restrictedAccountMessage() };
  }
  return { status: 200, data: { email } };
}

/**
 * Starts a purchase (its price from the tier row) and its payment. The
 * window opens when the payment is recorded (finalizePayment), after any
 * window already bought for the same subject.
 */
export async function startToolPurchaseCore(
  supabase: SupabaseClient<Database>,
  actor: ToolActor,
  userEmail: string | undefined,
  input: ToolPurchaseInput & PaymentChoiceInput & { platform: ClientPlatform },
  callbackUrlFor: (purchaseId: string, attemptId: string) => string,
): Promise<Envelope<ToolPaymentStart>> {
  const svc = getSupabaseServiceClient();
  const gate = await buyerGate(svc, actor, userEmail, input.platform);
  if (gate.status !== 200) return gate;
  if (!(await checkRateLimit(`tool-purchase:${actor.personId}`, 10, 60))) {
    return { status: 429, message: tr("tooManyAttemptsTryAgainLater") };
  }
  const subject = await loadSubject(svc, actor, input.kind, input.subjectId);
  if (subject === "error") return fail("tool subject", input.subjectId);
  if (!subject) return { status: 404, message: tr("toolSubjectNotFound") };

  const { data, error } = await svc.rpc("tool_purchase_create", {
    p_kind: input.kind,
    p_buyer: actor.personId,
    p_account: actor.accountId,
    p_subject: subject.id,
    p_tier: input.tierId,
    p_platform: input.platform,
  } as never);
  if (error) return fail("tool_purchase_create", error.message);
  const created = (data ?? {}) as {
    error?: string;
    purchaseId?: string;
    amount?: number | string;
    currency?: string;
    countryCode?: string;
    days?: number;
  };
  if (created.error === "tier") {
    return { status: 409, message: tr("toolTierNotAvailable") };
  }
  if (created.error === "not_boostable") {
    return { status: 409, message: tr("announcementNotBoostable") };
  }
  if (created.error === "not_featurable") {
    return { status: 409, message: tr("shopNotFeaturable") };
  }
  if (created.error || !created.purchaseId) {
    if (created.error === "not_found") {
      return { status: 404, message: tr("toolSubjectNotFound") };
    }
    return fail("tool_purchase_create", created.error ?? "no id");
  }

  const started = await startCharge(
    supabase,
    actor.personId,
    gate.data.email,
    {
      id: created.purchaseId,
      kind: input.kind,
      currency: String(created.currency ?? "").trim(),
      amount: Number(created.amount ?? 0),
      countryCode: String(created.countryCode ?? subject.countryCode).trim(),
      days: Number(created.days ?? 0),
      title: subject.title,
    },
    input,
    callbackUrlFor,
  );
  if (started.status !== 200) {
    // Nothing was charged: the purchase gives way at once.
    await svc
      .from("tool_purchase")
      .update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("id", created.purchaseId)
      .eq("status", "pending_payment");
  }
  return started;
}

/** Pays a purchase already started and still waiting (the page was closed). */
export async function payToolPurchaseCore(
  supabase: SupabaseClient<Database>,
  actor: ToolActor,
  userEmail: string | undefined,
  input: { purchaseId: string; platform: ClientPlatform } & PaymentChoiceInput,
  callbackUrlFor: (purchaseId: string, attemptId: string) => string,
): Promise<Envelope<ToolPaymentStart>> {
  const svc = getSupabaseServiceClient();
  const gate = await buyerGate(svc, actor, userEmail, input.platform);
  if (gate.status !== 200) return gate;
  const { data: p, error } = await svc
    .from("tool_purchase")
    .select(
      "id, kind, status, amount, currency, country_code, days, expires_at, buyer_id, account_id, announcement_id, shop_id",
    )
    .eq("id", input.purchaseId)
    .eq("buyer_id", actor.personId)
    .eq("account_id", actor.accountId)
    .maybeSingle();
  if (error) return fail("tool purchase read", error.message);
  if (!p) return { status: 404, message: tr("toolPurchaseNotFound") };
  if (
    p.status !== "pending_payment" ||
    new Date(p.expires_at).getTime() <= Date.now()
  ) {
    return { status: 409, message: tr("toolPurchaseNoLongerPayable") };
  }
  const subject = await loadSubject(
    svc,
    actor,
    p.kind as ToolPurchaseKind,
    (p.announcement_id ?? p.shop_id) as string,
  );
  if (subject === "error") return fail("tool subject", p.id);
  if (!subject)
    return { status: 409, message: tr("toolPurchaseNoLongerPayable") };
  return startCharge(
    supabase,
    actor.personId,
    gate.data.email,
    {
      id: p.id,
      kind: p.kind as ToolPurchaseKind,
      currency: p.currency.trim(),
      amount: Number(p.amount),
      countryCode: p.country_code.trim(),
      days: p.days,
      title: subject.title,
    },
    input,
    callbackUrlFor,
  );
}

/** The account's purchases (newest first), paid or not. */
export async function listToolPurchasesCore(
  svc: ServiceRoleClient,
  actor: ToolActor,
): Promise<Envelope<ToolPurchaseView[]>> {
  const programs = await resolveToolPrograms(svc, actor.personId);
  if (!programs.paidTools.enabled) return notAvailable();
  const { data, error } = await svc
    .from("tool_purchase")
    .select(PURCHASE_VIEW_COLUMNS)
    .eq("account_id", actor.accountId)
    .neq("status", "cancelled")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) return fail("tool purchases", error.message);
  const rows = data ?? [];
  const zones = await purchaseZones(svc, rows);
  return {
    status: 200,
    data: rows.map((row) => purchaseViewFrom(row, zones)),
  };
}

/** What purchaseViewFrom reads from a tool_purchase row. */
export const PURCHASE_VIEW_COLUMNS =
  "id, kind, status, announcement_id, shop_id, days, amount, currency, country_code, created_at, paid_at, starts_at, ends_at, expires_at, refund_status, announcement:announcement_id(body), shop:shop_id(name, timezone)";

/**
 * Each purchase country's zone, for purchases whose shop names none (a
 * boost's window is shown on its market's clock, like its notices).
 */
export async function purchaseZones(
  svc: ServiceRoleClient,
  rows: readonly { country_code: string; shop?: unknown }[],
): Promise<Map<string, string>> {
  const codes = [
    ...new Set(
      rows
        .filter((r) => !(r.shop as { timezone?: string } | null)?.timezone)
        .map((r) => r.country_code.trim()),
    ),
  ];
  if (!codes.length) return new Map();
  const { data, error } = await svc
    .from("market")
    .select("country_code, default_timezone")
    .in("country_code", codes);
  if (error) logger.error(`toolPurchases: market zones (${error.message})`);
  return new Map(
    (data ?? []).map((m) => [m.country_code.trim(), m.default_timezone]),
  );
}

export function purchaseViewFrom(
  row: {
    id: string;
    kind: string;
    status: string;
    announcement_id: string | null;
    shop_id: string | null;
    days: number;
    amount: number | string;
    currency: string;
    created_at: string;
    paid_at: string | null;
    starts_at: string | null;
    ends_at: string | null;
    expires_at: string;
    country_code: string;
    refund_status: string;
    announcement?: unknown;
    shop?: unknown;
  },
  zones: ReadonlyMap<string, string>,
): ToolPurchaseView {
  const currency = row.currency.trim();
  const body = (row.announcement as { body?: string } | null)?.body ?? "";
  const shop = row.shop as { name?: string; timezone?: string } | null;
  const shopName = shop?.name ?? "";
  return {
    id: row.id,
    kind: row.kind as ToolPurchaseKind,
    status: row.status as ToolPurchaseStatus,
    subjectId: (row.announcement_id ?? row.shop_id) as string,
    subjectTitle:
      row.kind === "announcement_boost"
        ? body.length > 80
          ? `${body.slice(0, 79)}…`
          : body
        : shopName,
    days: row.days,
    amountMinor: fromMajor(Number(row.amount), currency).amountMinor,
    currency,
    createdAt: row.created_at,
    paidAt: row.paid_at,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    expiresAt: row.expires_at,
    timezone: shop?.timezone || zones.get(row.country_code.trim()) || "UTC",
    refundStatus: row.refund_status,
  };
}

/**
 * Featured shops near the reader, for the top of Shop (Explore › Shop and
 * the app's Shop tab). Each one shown counts an impression.
 */
export async function featuredShopsCore(
  svc: ServiceRoleClient,
  viewerId: string | null,
  input: {
    countryCode?: string | null;
    lat?: number | null;
    lng?: number | null;
    limit?: number;
  },
): Promise<Envelope<FeaturedShop[]>> {
  const programs = await resolveToolPrograms(svc, viewerId);
  if (!programs.paidTools.enabled) return { status: 200, data: [] };
  const country = await readerCountry(svc, viewerId, input.countryCode);
  const { data, error } = await svc.rpc("shop_featured_list", {
    p_country: country,
    p_lat: input.lat ?? null,
    p_lng: input.lng ?? null,
    p_limit: input.limit ?? 6,
  } as never);
  if (error) return fail("shop_featured_list", error.message);
  const rows = (data ?? []) as {
    shop_id: string;
    slug: string;
    name: string;
    image_public_id: string | null;
    image_version: string | null;
    place_id: string | null;
    place_name: string | null;
    distance_km: number | null;
    product_photos: unknown;
  }[];
  if (rows.length) {
    const { error: countError } = await svc.rpc("business_tools_count", {
      p_kind: "feature_impression",
      p_ids: rows.map((r) => r.shop_id),
    });
    if (countError) {
      logger.warn(
        `tools: feature impressions not counted (${countError.message})`,
      );
    }
  }
  return {
    status: 200,
    data: rows.map((r) => ({
      shopId: r.shop_id,
      slug: r.slug,
      name: r.name,
      image: photoOf(r.image_public_id, r.image_version),
      placeId: r.place_id,
      placeName: r.place_name,
      distanceKm: r.distance_km == null ? null : Number(r.distance_km),
      productPhotos: Array.isArray(r.product_photos)
        ? (r.product_photos as { publicId?: string; version?: string | null }[])
            .filter((p) => typeof p?.publicId === "string")
            .map((p) => ({
              publicId: p.publicId as string,
              version: p.version ?? null,
            }))
        : [],
    })),
  };
}
