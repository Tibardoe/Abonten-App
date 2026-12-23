import { TOOL_LIMITS, normalizePageLink } from "@abonten/core/tools/rules";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import type {
  PageExtras,
  PageExtrasManage,
  PageFaq,
  PageLink,
  PageOwnerKind,
} from "@abonten/types/toolsType";
import { tr } from "../i18n/requestLocale";
import { actorReachesEvent, actorReachesPlace } from "../teams/actingAccount";
import { resolveToolPrograms } from "./toolProgram";
import {
  type Envelope,
  type ToolActor,
  fail,
  notAvailable,
} from "./toolsShared";

// Page extras (spec §4.3): up to 6 labelled links on a profile or a place,
// up to 10 common questions on a profile, a place or an event. Read by
// anyone who can see the page; written only by who acts for it — the
// account itself (team.profile for a team), the place's owner
// (places.manage), the event's organizer (events.manage). The transports
// resolve that capability from the owner kind (pageExtrasCapability).

export const PAGE_EXTRAS_CAPABILITY = {
  account: "team.profile",
  place: "places.manage",
  event: "events.manage",
} as const satisfies Record<PageOwnerKind, string>;

type Owner = { ownerKind: PageOwnerKind; ownerId: string };

const EMPTY: PageExtras = { links: [], faqs: [] };

async function readExtras(
  svc: ServiceRoleClient,
  owner: Owner,
): Promise<PageExtras | "error"> {
  const [links, faqs] = await Promise.all([
    owner.ownerKind === "event"
      ? Promise.resolve({ data: [], error: null })
      : svc
          .from("page_link")
          .select("label, url")
          .eq("owner_kind", owner.ownerKind)
          .eq("owner_id", owner.ownerId)
          .order("position"),
    svc
      .from("page_faq")
      .select("question, answer")
      .eq("owner_kind", owner.ownerKind)
      .eq("owner_id", owner.ownerId)
      .order("position"),
  ]);
  if (links.error || faqs.error) return "error";
  return {
    links: (links.data ?? []).map((l) => ({ label: l.label, url: l.url })),
    faqs: (faqs.data ?? []).map((f) => ({
      question: f.question,
      answer: f.answer,
    })),
  };
}

/** Whether anyone may see this page now (a hidden page shows no extras). */
async function ownerVisible(
  svc: ServiceRoleClient,
  owner: Owner,
): Promise<boolean | "error"> {
  if (owner.ownerKind === "account") {
    const { data, error } = await svc
      .from("user_info")
      .select("status_id")
      .eq("id", owner.ownerId)
      .maybeSingle();
    if (error) return "error";
    return data?.status_id === 1;
  }
  if (owner.ownerKind === "place") {
    const { data, error } = await svc
      .from("place")
      .select("status, moderation_state")
      .eq("id", owner.ownerId)
      .maybeSingle();
    if (error) return "error";
    return (
      !!data &&
      data.status === "published" &&
      !["hidden", "removed"].includes(data.moderation_state ?? "visible")
    );
  }
  const { data, error } = await svc
    .from("event")
    .select("status, moderation_state")
    .eq("id", owner.ownerId)
    .maybeSingle();
  if (error) return "error";
  return (
    !!data &&
    ["published", "canceled"].includes(data.status) &&
    data.moderation_state !== "removed"
  );
}

/** The links and questions a page shows (empty while the tool is off). */
export async function getPageExtrasCore(
  svc: ServiceRoleClient,
  viewerId: string | null,
  owner: Owner,
): Promise<Envelope<PageExtras>> {
  const programs = await resolveToolPrograms(svc, viewerId);
  if (!programs.pageExtras.enabled) return { status: 200, data: EMPTY };
  const visible = await ownerVisible(svc, owner);
  if (visible === "error") return fail("page owner read", owner.ownerId);
  if (!visible) return { status: 200, data: EMPTY };
  const extras = await readExtras(svc, owner);
  if (extras === "error") return fail("page extras read", owner.ownerId);
  return { status: 200, data: extras };
}

/** Whether the actor acts for this page. */
async function actsFor(
  svc: ServiceRoleClient,
  actor: ToolActor,
  owner: Owner,
): Promise<boolean | "error"> {
  if (owner.ownerKind === "account") return owner.ownerId === actor.accountId;
  if (owner.ownerKind === "place") {
    const { data, error } = await svc
      .from("place")
      .select("owner_id")
      .eq("id", owner.ownerId)
      .maybeSingle();
    if (error) return "error";
    return (
      data?.owner_id === actor.accountId &&
      actorReachesPlace(actor, owner.ownerId)
    );
  }
  const { data, error } = await svc
    .from("event")
    .select("organizer_id")
    .eq("id", owner.ownerId)
    .maybeSingle();
  if (error) return "error";
  return (
    data?.organizer_id === actor.accountId &&
    (await actorReachesEvent(svc, actor, owner.ownerId))
  );
}

export async function getPageExtrasManageCore(
  svc: ServiceRoleClient,
  actor: ToolActor,
  owner: Owner,
): Promise<Envelope<PageExtrasManage>> {
  const programs = await resolveToolPrograms(svc, actor.personId);
  if (!programs.pageExtras.enabled) return notAvailable();
  const mine = await actsFor(svc, actor, owner);
  if (mine === "error") return fail("page owner check", owner.ownerId);
  if (!mine) return { status: 403, message: tr("pageNotYours") };
  const extras = await readExtras(svc, owner);
  if (extras === "error") return fail("page extras read", owner.ownerId);
  return {
    status: 200,
    data: {
      ...extras,
      ownerKind: owner.ownerKind,
      ownerId: owner.ownerId,
      maxLinks: owner.ownerKind === "event" ? 0 : programs.pageExtras.maxLinks,
      maxFaqs: programs.pageExtras.maxFaqs,
    },
  };
}

/**
 * Replaces a page's links and/or questions (an absent list is kept). Links
 * are normalised (https only; a WhatsApp number becomes its wa.me address).
 */
export async function savePageExtrasCore(
  svc: ServiceRoleClient,
  actor: ToolActor,
  input: Owner & { links?: PageLink[] | null; faqs?: PageFaq[] | null },
): Promise<Envelope<PageExtrasManage>> {
  const programs = await resolveToolPrograms(svc, actor.personId);
  if (!programs.pageExtras.enabled) return notAvailable();
  const mine = await actsFor(svc, actor, input);
  if (mine === "error") return fail("page owner check", input.ownerId);
  if (!mine) return { status: 403, message: tr("pageNotYours") };

  let links: PageLink[] | null = null;
  if (input.links) {
    if (input.ownerKind === "event") {
      return { status: 400, message: tr("pageLinksNotOnEvents") };
    }
    if (input.links.length > programs.pageExtras.maxLinks) {
      return {
        status: 400,
        message: tr("pageTooManyLinks", { max: programs.pageExtras.maxLinks }),
      };
    }
    links = [];
    for (const link of input.links) {
      const label = link.label.trim();
      const url = normalizePageLink(link.url);
      if (!label || label.length > TOOL_LIMITS.linkLabelMax) {
        return {
          status: 400,
          message: tr("pageLinkLabelInvalid", {
            max: TOOL_LIMITS.linkLabelMax,
          }),
        };
      }
      if (!url) {
        return { status: 400, message: tr("pageLinkInvalid", { label }) };
      }
      links.push({ label, url });
    }
  }

  let faqs: PageFaq[] | null = null;
  if (input.faqs) {
    if (input.faqs.length > programs.pageExtras.maxFaqs) {
      return {
        status: 400,
        message: tr("pageTooManyFaqs", { max: programs.pageExtras.maxFaqs }),
      };
    }
    faqs = [];
    for (const faq of input.faqs) {
      const question = faq.question.trim();
      const answer = faq.answer.trim();
      if (
        question.length < TOOL_LIMITS.faqQuestionMin ||
        question.length > TOOL_LIMITS.faqQuestionMax ||
        !answer ||
        answer.length > TOOL_LIMITS.faqAnswerMax
      ) {
        return { status: 400, message: tr("pageFaqInvalid") };
      }
      faqs.push({ question, answer });
    }
  }

  const { data, error } = await svc.rpc("page_extras_set", {
    p_owner_kind: input.ownerKind,
    p_owner_id: input.ownerId,
    p_links: links,
    p_faqs: faqs,
    p_max_links: programs.pageExtras.maxLinks,
    p_max_faqs: programs.pageExtras.maxFaqs,
    // The SQL takes null for a list left as it is.
  } as never);
  if (error) return fail("page_extras_set", error.message);
  const result = (data ?? {}) as { error?: string; max?: number };
  if (result.error === "too_many_links") {
    return {
      status: 400,
      message: tr("pageTooManyLinks", { max: result.max ?? 0 }),
    };
  }
  if (result.error === "too_many_faqs") {
    return {
      status: 400,
      message: tr("pageTooManyFaqs", { max: result.max ?? 0 }),
    };
  }
  if (result.error) return fail("page_extras_set", result.error);
  return getPageExtrasManageCore(svc, actor, input);
}
