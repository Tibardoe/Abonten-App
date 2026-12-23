import { logger } from "@abonten/core/logger";
import { fromMajor } from "@abonten/core/money/money";
import type { AdminContext } from "@abonten/types/adminTypes";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import type {
  ToolAdminAnnouncementRow,
  ToolAdminPurchaseRow,
  ToolAdminSetting,
  ToolAudience,
  ToolKey,
  ToolPriceTier,
  ToolPurchaseKind,
} from "@abonten/types/toolsType";
import {
  isToolKillSwitchOn,
  readToolSettings,
  resetToolSettingsCache,
} from "../../tools/toolProgram";
import {
  PURCHASE_VIEW_COLUMNS,
  purchaseViewFrom,
  purchaseZones,
} from "../../tools/toolPurchaseCore";
import { requestPlannedToolRefunds } from "../../tools/toolRefunds";
import {
  type AdminEnvelope,
  adminError,
  assertPermission,
  recordAdminAudit,
} from "../adminContext";

// Admin › Tools (docs/admin/tools.md): the four programme switches
// and their numbers, the prices of boosts and featured shops, every
// announcement (hidden or removed through Reports & Moderation, like any
// other content), and every purchase with its refund. Staff refund a boost
// or a featured shop in full (tools.manage + a fresh sign-in, audited): the
// window ends at once and the provider is asked once; a refund the provider
// refused or never confirmed is retried or recorded by hand after checking
// its dashboard.

type RequestMeta = Record<string, unknown> | undefined;

const denied = <T>(e: unknown): AdminEnvelope<T> =>
  adminError(e) as AdminEnvelope<T>;

function failed<T>(where: string, message: string): AdminEnvelope<T> {
  logger.error(`toolsAdmin: ${where} (${message})`);
  return { status: 500, message: "Something went wrong. Try again." };
}

const TOOL_KEYS: ToolKey[] = [
  "announcements",
  "waitlist",
  "page_extras",
  "paid_tools",
];

/** The numbers each tool's config may carry, and their bounds. */
export const TOOL_CONFIG_BOUNDS: Record<
  ToolKey,
  Record<string, { min: number; max: number }>
> = {
  announcements: {
    freePerWeek: { min: 0, max: 50 },
    updatesDays: { min: 1, max: 90 },
    pushesPerFollowerPerDay: { min: 0, max: 10 },
  },
  waitlist: {
    headStartMinutes: { min: 0, max: 240 },
    headStartPeople: { min: 1, max: 10000 },
  },
  page_extras: {
    maxLinks: { min: 0, max: 20 },
    maxFaqs: { min: 0, max: 30 },
  },
  paid_tools: {
    holdMinutes: { min: 10, max: 240 },
    boostRadiusKm: { min: 1, max: 2000 },
  },
};

function settingFrom(row: {
  tool: string;
  enabled: boolean;
  audience: string;
  beta_user_ids: string[] | null;
  config: unknown;
  updated_at: string;
}): ToolAdminSetting {
  const config: Record<string, number> = {};
  if (row.config && typeof row.config === "object") {
    for (const [k, v] of Object.entries(
      row.config as Record<string, unknown>,
    )) {
      const n = Number(v);
      if (Number.isFinite(n)) config[k] = n;
    }
  }
  return {
    tool: row.tool as ToolKey,
    enabled: row.enabled,
    audience: row.audience as ToolAudience,
    beta_user_ids: row.beta_user_ids ?? [],
    config,
    updated_at: row.updated_at,
  };
}

// ── Settings ────────────────────────────────────────────────────────

export async function getToolSettingsAdminCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
): Promise<
  AdminEnvelope<{
    settings: ToolAdminSetting[];
    killSwitches: Record<ToolKey, boolean>;
  }>
> {
  try {
    assertPermission(ctx, "tools.view");
  } catch (e) {
    return denied(e);
  }
  const rows = await readToolSettings(svc, { fresh: true });
  if (!rows) return { status: 500, message: "Couldn't load the settings." };
  const killSwitches = Object.fromEntries(
    TOOL_KEYS.map((k) => [k, isToolKillSwitchOn(k)]),
  ) as Record<ToolKey, boolean>;
  return {
    status: 200,
    data: {
      settings: TOOL_KEYS.map((k) => rows.find((r) => r.tool === k))
        .filter((r): r is NonNullable<typeof r> => !!r)
        .map(settingFrom),
      killSwitches,
    },
  };
}

export async function updateToolSettingAdminCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
  input: {
    tool: ToolKey;
    /** The settings row's updated_at the change was made on. */
    expectedUpdatedAt: string;
    reason: string;
    patch: {
      enabled?: boolean;
      audience?: ToolAudience;
      beta_user_ids?: string[];
      config?: Record<string, number>;
    };
  },
  requestMeta?: RequestMeta,
): Promise<AdminEnvelope<ToolAdminSetting>> {
  try {
    assertPermission(ctx, "tools.manage");
  } catch (e) {
    return denied(e);
  }
  const { data: before, error } = await svc
    .from("tool_program_setting")
    .select("*")
    .eq("tool", input.tool)
    .maybeSingle();
  if (error) return failed("setting read", error.message);
  if (!before) return { status: 404, message: "That tool has no settings." };

  const update: Record<string, unknown> = {};
  if (input.patch.enabled !== undefined) update.enabled = input.patch.enabled;
  if (input.patch.audience !== undefined)
    update.audience = input.patch.audience;
  if (input.patch.beta_user_ids !== undefined) {
    update.beta_user_ids = [...new Set(input.patch.beta_user_ids)].slice(
      0,
      500,
    );
  }
  if (input.patch.config) {
    const bounds = TOOL_CONFIG_BOUNDS[input.tool];
    const merged: Record<string, unknown> = {
      ...((before.config as Record<string, unknown>) ?? {}),
    };
    for (const [key, value] of Object.entries(input.patch.config)) {
      const b = bounds[key];
      if (!b) return { status: 400, message: `Unknown setting: ${key}` };
      if (!Number.isInteger(value) || value < b.min || value > b.max) {
        return {
          status: 400,
          message: `${key} must be a whole number from ${b.min} to ${b.max}.`,
        };
      }
      merged[key] = value;
    }
    update.config = merged;
  }
  if (Object.keys(update).length === 0) {
    return { status: 400, message: "Nothing changed." };
  }
  update.updated_at = new Date().toISOString();
  update.updated_by = ctx.userId;
  const { data: after, error: updateError } = await svc
    .from("tool_program_setting")
    .update(update as never)
    .eq("tool", input.tool)
    .eq("updated_at", input.expectedUpdatedAt)
    .select("*")
    .maybeSingle();
  if (updateError) return failed("setting update", updateError.message);
  if (!after) {
    return {
      status: 409,
      message: "Someone else changed these settings. Reload and try again.",
    };
  }
  resetToolSettingsCache();
  await recordAdminAudit(svc, {
    actorId: ctx.userId,
    actorRoles: ctx.roles,
    action: "tools.settings.update",
    targetType: "tool_program_setting",
    targetId: input.tool,
    summary: `Changed the ${input.tool} settings`,
    reason: input.reason,
    before: settingFrom(before) as unknown as Record<string, unknown>,
    after: settingFrom(after) as unknown as Record<string, unknown>,
    requestMeta,
  });
  return { status: 200, data: settingFrom(after) };
}

// ── Prices ──────────────────────────────────────────────────────────

export type ToolAdminTier = ToolPriceTier & {
  countryCode: string;
  isActive: boolean;
  updatedAt: string;
};

export async function listToolTiersAdminCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
): Promise<AdminEnvelope<ToolAdminTier[]>> {
  try {
    assertPermission(ctx, "tools.view");
  } catch (e) {
    return denied(e);
  }
  const { data, error } = await svc
    .from("tool_price_tier")
    .select(
      "id, kind, country_code, currency, days, price_minor, is_active, updated_at",
    )
    .order("country_code")
    .order("kind")
    .order("days");
  if (error) return failed("tiers read", error.message);
  return {
    status: 200,
    data: (data ?? []).map((t) => ({
      id: t.id,
      kind: t.kind as ToolPurchaseKind,
      countryCode: String(t.country_code).trim(),
      currency: String(t.currency).trim(),
      days: t.days,
      priceMinor: Number(t.price_minor),
      isActive: t.is_active,
      updatedAt: t.updated_at,
    })),
  };
}

/**
 * Changes a tier's price or switches it off. A purchase already started
 * keeps the price it was created with (tool_purchase.amount).
 */
export async function updateToolTierAdminCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
  input: {
    id: number;
    /** The price row's updated_at the change was made on. */
    expectedUpdatedAt: string;
    reason: string;
    priceMinor?: number;
    isActive?: boolean;
  },
  requestMeta?: RequestMeta,
): Promise<AdminEnvelope<ToolAdminTier>> {
  try {
    assertPermission(ctx, "tools.manage");
  } catch (e) {
    return denied(e);
  }
  const { data: before, error } = await svc
    .from("tool_price_tier")
    .select(
      "id, kind, country_code, currency, days, price_minor, is_active, updated_at",
    )
    .eq("id", input.id)
    .maybeSingle();
  if (error) return failed("tier read", error.message);
  if (!before) return { status: 404, message: "That price is gone." };
  const update: Record<string, unknown> = {};
  if (input.priceMinor !== undefined) {
    if (!Number.isInteger(input.priceMinor) || input.priceMinor <= 0) {
      return { status: 400, message: "The price must be above zero." };
    }
    update.price_minor = input.priceMinor;
  }
  if (input.isActive !== undefined) update.is_active = input.isActive;
  if (Object.keys(update).length === 0) {
    return { status: 400, message: "Nothing to change." };
  }
  update.updated_at = new Date().toISOString();
  update.updated_by = ctx.userId;
  const { data: after, error: updateError } = await svc
    .from("tool_price_tier")
    .update(update as never)
    .eq("id", input.id)
    .eq("updated_at", input.expectedUpdatedAt)
    .select(
      "id, kind, country_code, currency, days, price_minor, is_active, updated_at",
    )
    .maybeSingle();
  if (updateError) return failed("tier update", updateError.message);
  if (!after) {
    return {
      status: 409,
      message: "Someone else changed this price. Reload and try again.",
    };
  }
  await recordAdminAudit(svc, {
    actorId: ctx.userId,
    actorRoles: ctx.roles,
    action: "tools.tier.update",
    targetType: "tool_price_tier",
    targetId: String(input.id),
    summary: `Changed the ${before.kind} ${before.days}-day price (${before.country_code})`,
    reason: input.reason,
    before: before as unknown as Record<string, unknown>,
    after: after as unknown as Record<string, unknown>,
    requestMeta,
  });
  return {
    status: 200,
    data: {
      id: after.id,
      kind: after.kind as ToolPurchaseKind,
      countryCode: String(after.country_code).trim(),
      currency: String(after.currency).trim(),
      days: after.days,
      priceMinor: Number(after.price_minor),
      isActive: after.is_active,
      updatedAt: after.updated_at,
    },
  };
}

// ── Overview ────────────────────────────────────────────────────────

export type ToolsAdminOverview = {
  announcementsThisWeek: number;
  announcementsHidden: number;
  activeBoosts: number;
  activeFeatures: number;
  peopleWaiting: number;
  refundsNeedingStaff: number;
  /** Paid in the last 30 days, per currency (never summed across). */
  revenue30d: { currency: string; amountMinor: number; purchases: number }[];
};

export async function getToolsAdminOverviewCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
): Promise<AdminEnvelope<ToolsAdminOverview>> {
  try {
    assertPermission(ctx, "tools.view");
  } catch (e) {
    return denied(e);
  }
  const now = new Date().toISOString();
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const monthAgo = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const head = { count: "exact" as const, head: true };
  const [anns, hidden, boosts, features, waiting, refunds, paid] =
    await Promise.all([
      svc.from("announcement").select("id", head).gt("created_at", weekAgo),
      svc
        .from("announcement")
        .select("id", head)
        .in("moderation_state", ["hidden", "removed"]),
      svc
        .from("announcement_boost")
        .select("id", head)
        .lte("starts_at", now)
        .gt("ends_at", now),
      svc
        .from("shop_feature")
        .select("id", head)
        .lte("starts_at", now)
        .gt("ends_at", now),
      svc.from("event_waitlist").select("user_id", head),
      svc
        .from("tool_purchase")
        .select("id", head)
        .eq("refund_status", "failed"),
      svc
        .from("tool_purchase")
        .select("amount, currency")
        .gt("paid_at", monthAgo)
        .in("status", ["paid", "expired"])
        .limit(5000),
    ]);
  for (const r of [anns, hidden, boosts, features, waiting, refunds, paid]) {
    if (r.error) return failed("overview", r.error.message);
  }
  const byCurrency = new Map<
    string,
    { amountMinor: number; purchases: number }
  >();
  for (const p of paid.data ?? []) {
    const currency = String(p.currency).trim();
    const prev = byCurrency.get(currency) ?? { amountMinor: 0, purchases: 0 };
    byCurrency.set(currency, {
      amountMinor:
        prev.amountMinor + fromMajor(Number(p.amount), currency).amountMinor,
      purchases: prev.purchases + 1,
    });
  }
  return {
    status: 200,
    data: {
      announcementsThisWeek: anns.count ?? 0,
      announcementsHidden: hidden.count ?? 0,
      activeBoosts: boosts.count ?? 0,
      activeFeatures: features.count ?? 0,
      peopleWaiting: waiting.count ?? 0,
      refundsNeedingStaff: refunds.count ?? 0,
      revenue30d: [...byCurrency.entries()].map(([currency, v]) => ({
        currency,
        ...v,
      })),
    },
  };
}

// ── Announcements ───────────────────────────────────────────────────

export async function listAnnouncementsAdminCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
  input: {
    before?: string | null;
    limit?: number;
    view?: "all" | "boosted" | "moderated";
  },
): Promise<
  AdminEnvelope<{
    items: ToolAdminAnnouncementRow[];
    nextBefore: string | null;
  }>
> {
  try {
    assertPermission(ctx, "tools.view");
  } catch (e) {
    return denied(e);
  }
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 100);
  let query = svc
    .from("announcement")
    .select(
      "id, account_id, place_id, posted_by, body, photo_public_id, photo_version, link_kind, link_id, status, moderation_state, expires_at, recipients, pushed, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(limit + 1);
  if (input.before) query = query.lt("created_at", input.before);
  if (input.view === "moderated") {
    query = query.in("moderation_state", ["hidden", "removed"]);
  }
  if (input.view === "boosted") {
    const { data: boosted, error } = await svc
      .from("announcement_boost")
      .select("announcement_id")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) return failed("boosted read", error.message);
    const ids = [...new Set((boosted ?? []).map((b) => b.announcement_id))];
    if (ids.length === 0)
      return { status: 200, data: { items: [], nextBefore: null } };
    query = query.in("id", ids);
  }
  const { data, error } = await query;
  if (error) return failed("announcements read", error.message);
  const rows = data ?? [];
  const page = rows.slice(0, limit);
  const peopleIds = [
    ...new Set(
      page
        .flatMap((r) => [r.account_id, r.posted_by])
        .filter((v): v is string => !!v),
    ),
  ];
  const placeIds = [
    ...new Set(page.map((r) => r.place_id).filter((v): v is string => !!v)),
  ];
  const ids = page.map((r) => r.id);
  const [people, places, boosts] = await Promise.all([
    peopleIds.length
      ? svc
          .from("user_info")
          .select("id, full_name, username")
          .in("id", peopleIds)
      : Promise.resolve({ data: [], error: null }),
    placeIds.length
      ? svc.from("place").select("id, name, slug").in("id", placeIds)
      : Promise.resolve({ data: [], error: null }),
    ids.length
      ? svc
          .from("announcement_boost")
          .select("announcement_id, starts_at, ends_at, impressions, clicks")
          .in("announcement_id", ids)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (people.error || places.error || boosts.error) {
    return failed(
      "announcement details",
      (people.error ?? places.error ?? boosts.error)?.message ?? "",
    );
  }
  const personById = new Map(
    (people.data ?? []).map((p) => [
      p.id,
      p.full_name?.trim() || p.username || null,
    ]),
  );
  const usernameById = new Map(
    (people.data ?? []).map((p) => [p.id, p.username ?? null]),
  );
  const placeById = new Map((places.data ?? []).map((p) => [p.id, p]));
  const nowMs = Date.now();
  const boostBy = new Map<string, ToolAdminAnnouncementRow["boost"]>();
  for (const b of boosts.data ?? []) {
    const prev = boostBy.get(b.announcement_id);
    const active =
      new Date(b.starts_at).getTime() <= nowMs &&
      new Date(b.ends_at).getTime() > nowMs;
    boostBy.set(b.announcement_id, {
      active: (prev?.active ?? false) || active,
      endsAt:
        !prev?.endsAt || b.ends_at > prev.endsAt ? b.ends_at : prev.endsAt,
      impressions: (prev?.impressions ?? 0) + b.impressions,
      clicks: (prev?.clicks ?? 0) + b.clicks,
    });
  }
  const items: ToolAdminAnnouncementRow[] = page.map((r) => {
    const place = r.place_id ? placeById.get(r.place_id) : undefined;
    return {
      id: r.id,
      accountId: r.account_id,
      placeId: r.place_id,
      publisherName: place?.name ?? personById.get(r.account_id) ?? "",
      publisherUsername: r.place_id
        ? null
        : (usernameById.get(r.account_id) ?? null),
      publisherPlaceSlug: place?.slug ?? null,
      publisherImage: null,
      body: r.body,
      photo: r.photo_public_id
        ? { publicId: r.photo_public_id, version: r.photo_version }
        : null,
      link: null,
      createdAt: r.created_at,
      status: r.status as "published" | "deleted",
      moderationState: r.moderation_state,
      expiresAt: r.expires_at,
      recipients: r.recipients,
      pushed: r.pushed,
      opened: 0,
      boost: boostBy.get(r.id) ?? null,
      postedBy: r.posted_by,
      postedByName: r.posted_by ? (personById.get(r.posted_by) ?? null) : null,
    };
  });
  return {
    status: 200,
    data: {
      items,
      nextBefore:
        rows.length > limit
          ? (page[page.length - 1]?.created_at ?? null)
          : null,
    },
  };
}

// ── Purchases and refunds ───────────────────────────────────────────

const PURCHASE_COLUMNS =
  `${PURCHASE_VIEW_COLUMNS}, refund_failure, refund_reason, transaction_id, platform, buyer_id, account_id` as const;

export async function listToolPurchasesAdminCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
  input: {
    id?: string | null;
    view?: "all" | "paid" | "running" | "refunds";
    kind?: ToolPurchaseKind | null;
    before?: string | null;
    limit?: number;
  },
): Promise<
  AdminEnvelope<{ items: ToolAdminPurchaseRow[]; nextBefore: string | null }>
> {
  try {
    assertPermission(ctx, "tools.view");
  } catch (e) {
    return denied(e);
  }
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 100);
  let query = svc
    .from("tool_purchase")
    .select(PURCHASE_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(limit + 1);
  if (input.id) query = query.eq("id", input.id);
  if (input.before) query = query.lt("created_at", input.before);
  if (input.view === "paid") query = query.not("paid_at", "is", null);
  if (input.view === "running") {
    const now = new Date().toISOString();
    query = query.eq("status", "paid").lte("starts_at", now).gt("ends_at", now);
  }
  if (input.kind) query = query.eq("kind", input.kind);
  if (input.view === "refunds") {
    query = query.in("refund_status", [
      "planned",
      "requesting",
      "requested",
      "failed",
    ]);
  }
  const { data, error } = await query;
  if (error) return failed("purchases read", error.message);
  const rows = data ?? [];
  const page = rows.slice(0, limit);
  const peopleIds = [
    ...new Set(
      page
        .flatMap((r) => [r.buyer_id, r.account_id])
        .filter((v): v is string => !!v),
    ),
  ];
  const { data: people, error: peopleError } = peopleIds.length
    ? await svc
        .from("user_info")
        .select("id, full_name, username")
        .in("id", peopleIds)
    : { data: [], error: null };
  if (peopleError) return failed("purchase people", peopleError.message);
  const zones = await purchaseZones(svc, page);
  const nameById = new Map(
    (people ?? []).map((p) => [
      p.id,
      p.full_name?.trim() || p.username || null,
    ]),
  );
  return {
    status: 200,
    data: {
      items: page.map((r) => ({
        ...purchaseViewFrom(r, zones),
        buyerId: r.buyer_id,
        buyerName: nameById.get(r.buyer_id) ?? null,
        accountId: r.account_id,
        accountName: nameById.get(r.account_id) ?? null,
        transactionId: r.transaction_id,
        refundFailure: r.refund_failure,
        refundReason: r.refund_reason,
        platform: r.platform,
      })),
      nextBefore:
        rows.length > limit
          ? (page[page.length - 1]?.created_at ?? null)
          : null,
    },
  };
}

/**
 * Refunds a paid boost or featured shop in full. The window ends now; the
 * provider is asked once (toolRefunds.ts).
 */
export async function refundToolPurchaseAdminCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
  input: { purchaseId: string; reason: string },
  requestMeta?: RequestMeta,
): Promise<AdminEnvelope<{ refundStatus: string }>> {
  try {
    assertPermission(ctx, "tools.manage");
  } catch (e) {
    return denied(e);
  }
  const reason = input.reason.trim();
  if (reason.length < 5) {
    return {
      status: 400,
      message: "Say why it is refunded (5 characters or more).",
    };
  }
  const { data, error } = await svc.rpc("tool_purchase_refund_plan", {
    p_purchase: input.purchaseId,
    p_actor: ctx.userId,
    p_reason: reason,
  });
  if (error) return failed("refund plan", error.message);
  const result = (data ?? {}) as {
    error?: string;
    refundStatus?: string;
    amountMinor?: number;
  };
  if (result.error === "not_found")
    return { status: 404, message: "That purchase is gone." };
  if (result.error === "state") {
    return {
      status: 409,
      message: "Only a paid purchase with no refund started can be refunded.",
    };
  }
  if (result.error) return failed("refund plan", result.error);
  await recordAdminAudit(svc, {
    actorId: ctx.userId,
    actorRoles: ctx.roles,
    action: "tools.purchase.refund",
    targetType: "tool_purchase",
    targetId: input.purchaseId,
    summary: "Refunded a business-tool purchase in full",
    reason,
    after: {
      refund_status: "planned",
      amount_minor: result.amountMinor ?? null,
    },
    requestMeta,
  });
  await requestPlannedToolRefunds({ purchaseId: input.purchaseId });
  const { data: after } = await svc
    .from("tool_purchase")
    .select("refund_status")
    .eq("id", input.purchaseId)
    .maybeSingle();
  return {
    status: 200,
    data: { refundStatus: after?.refund_status ?? "planned" },
  };
}

/**
 * A refund the provider refused or never confirmed: ask again (after
 * checking the provider's dashboard), or record that it was refunded by
 * hand.
 */
export async function resolveToolRefundAdminCore(
  svc: ServiceRoleClient,
  ctx: AdminContext,
  input: {
    purchaseId: string;
    action: "retry" | "mark_refunded";
    note: string;
  },
  requestMeta?: RequestMeta,
): Promise<AdminEnvelope<{ refundStatus: string }>> {
  try {
    assertPermission(ctx, "tools.manage");
  } catch (e) {
    return denied(e);
  }
  const note = input.note.trim();
  if (note.length < 5) {
    return { status: 400, message: "Add a note (5 characters or more)." };
  }
  const { data: p, error } = await svc
    .from("tool_purchase")
    .select("id, refund_status, transaction_id")
    .eq("id", input.purchaseId)
    .maybeSingle();
  if (error) return failed("purchase read", error.message);
  if (!p) return { status: 404, message: "That purchase is gone." };
  if (input.action === "retry") {
    if (p.refund_status !== "failed") {
      return {
        status: 409,
        message: "Only a refund that failed can be asked again.",
      };
    }
    const { error: updateError } = await svc
      .from("tool_purchase")
      .update({ refund_status: "planned", refund_claimed_at: null })
      .eq("id", p.id)
      .eq("refund_status", "failed");
    if (updateError) return failed("refund retry", updateError.message);
    await requestPlannedToolRefunds({ purchaseId: p.id });
  } else {
    if (
      !["failed", "requested", "requesting"].includes(p.refund_status) ||
      !p.transaction_id
    ) {
      return { status: 409, message: "This purchase has no refund waiting." };
    }
    const { error: rpcError } = await svc.rpc("tool_purchase_refund_outcome", {
      p_transaction_id: p.transaction_id,
      p_outcome: "processed",
      p_detail: note,
    });
    if (rpcError) return failed("refund record", rpcError.message);
  }
  await recordAdminAudit(svc, {
    actorId: ctx.userId,
    actorRoles: ctx.roles,
    action:
      input.action === "retry"
        ? "tools.refund.retry"
        : "tools.refund.mark_refunded",
    targetType: "tool_purchase",
    targetId: p.id,
    summary:
      input.action === "retry"
        ? "Asked the provider again for a tool refund"
        : "Recorded a tool refund made by hand",
    reason: note,
    before: { refund_status: p.refund_status },
    requestMeta,
  });
  const { data: after } = await svc
    .from("tool_purchase")
    .select("refund_status")
    .eq("id", p.id)
    .maybeSingle();
  return {
    status: 200,
    data: { refundStatus: after?.refund_status ?? p.refund_status },
  };
}
