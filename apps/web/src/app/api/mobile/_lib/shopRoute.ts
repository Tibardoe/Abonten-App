import { mobileActingFor } from "@/app/api/mobile/_lib/actor";
import { getMobileAuth } from "@/app/api/mobile/_lib/authedClient";
import { apiJson } from "@/app/api/mobile/_lib/response";
import { logger } from "@abonten/core/logger";
import type { ClientPlatform } from "@abonten/core/market/types";
import type { TeamCapability } from "@abonten/core/teams/roles";
import {
  bindLocaleFromRequest,
  tr,
} from "@abonten/services/i18n/requestLocale";
import { getSupabaseServiceClient } from "@abonten/services/supabase/serviceClient";
import type { Database } from "@abonten/types/database.types";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import type { TeamRoleCode } from "@abonten/types/teamType";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextResponse } from "next/server";
import type { ZodType, ZodTypeDef } from "zod";

// The plumbing every /api/mobile/shop/** handler shares (docs/architecture/
// shop.md): the locale, the caller (Bearer token; optional where signed-out
// browsing is allowed), the input (query string for GET, JSON body
// otherwise, plus the path parameters) checked against the same schema the
// website's Server Action uses, the account a seller request acts for
// ("Managing as", header x-abonten-team, re-checked against the role), and
// one place that turns an unexpected failure into a 500. The shop tables
// have no client grants, so the cores get the service-role client.

export type ShopRouteContext<T> = {
  svc: ServiceRoleClient;
  /** The person's own client (Bearer): payment methods, checkout. */
  supabase: SupabaseClient<Database> | null;
  userId: string | null;
  email: string | undefined;
  data: T;
  platform: ClientPlatform;
  /** Seller routes: the account the request acts for. */
  actor: {
    personId: string;
    accountId: string;
    placeIds: string[] | null;
    /** The member's role in the team acting; null for the person. */
    role: TeamRoleCode | null;
  } | null;
};

type Capability = TeamCapability | readonly TeamCapability[];

type Envelope = { status: number; message?: string; data?: unknown };

/** Query-string values the schemas expect as numbers. */
const NUMERIC_QUERY_KEYS = new Set(["lat", "lng", "limit", "days"]);

function queryInput(req: Request): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of new URL(req.url).searchParams.entries()) {
    if (NUMERIC_QUERY_KEYS.has(key)) {
      const n = Number(value);
      out[key] = value.trim() === "" || !Number.isFinite(n) ? undefined : n;
    } else {
      out[key] = value;
    }
  }
  return out;
}

/**
 * Usage: `shopRoute<{ code: string }>()(label, schema, run, options)`. The
 * first call names the path parameters so Next sees the exact context type.
 */
export function shopRoute<P extends Record<string, string>>() {
  return <T>(
    label: string,
    schema: ZodType<T, ZodTypeDef, unknown>,
    run: (ctx: ShopRouteContext<T>) => Promise<Envelope>,
    options: {
      /** Signed-out callers allowed (browsing). Default false. */
      allowAnonymous?: boolean;
      /**
       * Seller routes: the capability the acting account needs (or, when it
       * depends on the input, a function of the checked input).
       */
      capability?: Capability | ((data: T) => Capability);
    } = {},
  ) =>
    async (
      req: Request,
      ctx: { params: Promise<P> },
    ): Promise<NextResponse> => {
      bindLocaleFromRequest(req);
      const hasBearer = /^Bearer\s+\S+/i.test(
        req.headers.get("authorization") ?? "",
      );
      let supabase: SupabaseClient<Database> | null = null;
      let userId: string | null = null;
      let email: string | undefined;
      if (hasBearer || !options.allowAnonymous) {
        const auth = await getMobileAuth(req);
        if (auth.response) return auth.response;
        supabase = auth.supabase;
        userId = auth.user.id;
        email = auth.user.email;
      }
      try {
        const params = (await ctx.params) ?? {};
        const raw =
          req.method === "GET" || req.method === "DELETE"
            ? queryInput(req)
            : (((await req.json().catch(() => null)) as Record<
                string,
                unknown
              > | null) ?? {});
        const parsed = schema.safeParse({ ...raw, ...params });
        if (!parsed.success) {
          return apiJson({
            status: 400,
            message: parsed.error.issues[0]?.message ?? tr("invalidInput"),
          });
        }
        let actor: ShopRouteContext<T>["actor"] = null;
        if (options.capability && userId) {
          const capability =
            typeof options.capability === "function"
              ? options.capability(parsed.data)
              : options.capability;
          const acting = await mobileActingFor(req, userId, capability);
          if (acting.error) return apiJson(acting.error);
          actor = {
            personId: userId,
            accountId: acting.accountId,
            placeIds: acting.placeIds,
            role: acting.role,
          };
        }
        const platform: ClientPlatform =
          req.headers.get("x-abonten-platform") === "ios" ? "ios" : "android";
        const res = apiJson(
          await run({
            svc: getSupabaseServiceClient(),
            supabase,
            userId,
            email,
            data: parsed.data,
            platform,
            actor,
          }),
        );
        res.headers.set("Cache-Control", "private, no-store");
        return res;
      } catch (error) {
        logger.error(`mobile ${label} failed`, error);
        return apiJson({ status: 500, message: tr("somethingWentWrong") });
      }
    };
}

/** For routes that require a session. */
export function sessionOf<T>(ctx: ShopRouteContext<T>): {
  supabase: SupabaseClient<Database>;
  userId: string;
} {
  if (!ctx.supabase || !ctx.userId)
    throw new Error("shopRoute: session required");
  return { supabase: ctx.supabase, userId: ctx.userId };
}

/** For seller routes (a capability was given). */
export function actorOf<T>(ctx: ShopRouteContext<T>) {
  if (!ctx.actor)
    throw new Error("shopRoute: seller route without a capability");
  return ctx.actor;
}
