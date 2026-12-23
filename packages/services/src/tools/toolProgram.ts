import { logger } from "@abonten/core/logger";
import { DEFAULT_TOOL_PROGRAMS } from "@abonten/core/tools/rules";
import type { Database } from "@abonten/types/database.types";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import type { ToolKey, ToolPrograms } from "@abonten/types/toolsType";
import { shopAudienceIncludes } from "../shop/shopProgram";

// Programme switches of the business tools (tool_program_setting, one row
// per tool) plus a deploy-level kill switch per tool that wins over it. The
// audience is resolved against the user id the transport proved, the same
// rule as the Shop (staff, the beta list, or everyone).
//
// What switching a tool off stops (and what it never strands):
//   * announcements: no new announcement and no new boost; Updates already
//     posted keep showing until they expire.
//   * waitlist: nobody new joins; people already waiting are still told
//     when tickets come back (the job does not read the switch).
//   * page_extras: links and questions are not edited or shown.
//   * paid_tools: no new boost or featured shop is sold; windows already
//     paid for run to their end.

export type ToolSettingRow =
  Database["public"]["Tables"]["tool_program_setting"]["Row"];

const SETTINGS_TTL_MS = 15_000;
let cached: { rows: ToolSettingRow[] | null; at: number } | null = null;

const KILL_SWITCH: Record<ToolKey, string> = {
  announcements: "ANNOUNCEMENTS_KILL_SWITCH",
  waitlist: "WAITLIST_KILL_SWITCH",
  page_extras: "PAGE_EXTRAS_KILL_SWITCH",
  paid_tools: "PAID_TOOLS_KILL_SWITCH",
};

export function isToolKillSwitchOn(tool: ToolKey): boolean {
  return process.env[KILL_SWITCH[tool]] === "true";
}

/** Test hook: forget the cached settings rows. */
export function resetToolSettingsCache(): void {
  cached = null;
}

export async function readToolSettings(
  svc: ServiceRoleClient,
  options: { fresh?: boolean } = {},
): Promise<ToolSettingRow[] | null> {
  if (!options.fresh && cached && Date.now() - cached.at < SETTINGS_TTL_MS) {
    return cached.rows;
  }
  const { data, error } = await svc.from("tool_program_setting").select("*");
  if (error) {
    logger.error(`readToolSettings failed: ${error.message}`);
    return null;
  }
  cached = { rows: data ?? [], at: Date.now() };
  return data ?? [];
}

function num(
  config: unknown,
  key: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const value =
    config && typeof config === "object"
      ? (config as Record<string, unknown>)[key]
      : undefined;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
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

/** Every tool as this person sees it (null = signed out). */
export async function resolveToolPrograms(
  svc: ServiceRoleClient,
  userId: string | null,
): Promise<ToolPrograms> {
  const rows = await readToolSettings(svc);
  const byTool = new Map((rows ?? []).map((r) => [r.tool, r]));
  let staff: boolean | null = null;
  const staffCheck = async (id: string) => {
    if (staff === null) staff = await isStaff(svc, id);
    return staff;
  };
  const on = async (tool: ToolKey): Promise<boolean> => {
    const row = byTool.get(tool);
    if (!row || !row.enabled || isToolKillSwitchOn(tool)) return false;
    return shopAudienceIncludes(
      row.audience,
      row.beta_user_ids ?? [],
      userId,
      staffCheck,
    );
  };
  const d = DEFAULT_TOOL_PROGRAMS;
  const cfg = (tool: ToolKey) => byTool.get(tool)?.config;
  const [announcements, waitlist, pageExtras, paidTools] = await Promise.all([
    on("announcements"),
    on("waitlist"),
    on("page_extras"),
    on("paid_tools"),
  ]);
  return {
    announcements: {
      enabled: announcements,
      freePerWeek: num(
        cfg("announcements"),
        "freePerWeek",
        d.announcements.freePerWeek,
        0,
        50,
      ),
      updatesDays: num(
        cfg("announcements"),
        "updatesDays",
        d.announcements.updatesDays,
        1,
        365,
      ),
      pushesPerFollowerPerDay: num(
        cfg("announcements"),
        "pushesPerFollowerPerDay",
        d.announcements.pushesPerFollowerPerDay,
        0,
        10,
      ),
    },
    waitlist: {
      enabled: waitlist,
      headStartMinutes: num(
        cfg("waitlist"),
        "headStartMinutes",
        d.waitlist.headStartMinutes,
        0,
        240,
      ),
      headStartPeople: num(
        cfg("waitlist"),
        "headStartPeople",
        d.waitlist.headStartPeople,
        1,
        10_000,
      ),
    },
    pageExtras: {
      enabled: pageExtras,
      maxLinks: num(
        cfg("page_extras"),
        "maxLinks",
        d.pageExtras.maxLinks,
        0,
        20,
      ),
      maxFaqs: num(cfg("page_extras"), "maxFaqs", d.pageExtras.maxFaqs, 0, 30),
    },
    paidTools: {
      enabled: paidTools,
      holdMinutes: num(
        cfg("paid_tools"),
        "holdMinutes",
        d.paidTools.holdMinutes,
        10,
        240,
      ),
      boostRadiusKm: num(
        cfg("paid_tools"),
        "boostRadiusKm",
        d.paidTools.boostRadiusKm,
        1,
        2000,
      ),
    },
  };
}

export async function getToolProgramsCore(
  svc: ServiceRoleClient,
  userId: string | null,
): Promise<{ status: 200; data: ToolPrograms }> {
  return { status: 200, data: await resolveToolPrograms(svc, userId) };
}
