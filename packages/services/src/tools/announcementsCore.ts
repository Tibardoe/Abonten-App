import { eventPath, placePath, profilePath } from "@abonten/core/seo/paths";
import {
  TOOL_LIMITS,
  announcementAllowance,
  isAnnouncementPhotoOf,
} from "@abonten/core/tools/rules";
import type { ShopPhoto } from "@abonten/types/shopType";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import type {
  AnnouncementInput,
  AnnouncementLinkKind,
  AnnouncementLinkView,
  AnnouncementManage,
  AnnouncementView,
  AnnouncementsManage,
  SponsoredAnnouncement,
} from "@abonten/types/toolsType";
import { tr } from "../i18n/requestLocale";
import {
  isAccountRestricted,
  restrictedAccountMessage,
} from "../security/accountStatus";
import { checkRateLimit } from "../security/rateLimit";
import { actorReachesPlace } from "../teams/actingAccount";
import { resolveToolPrograms } from "./toolProgram";
import {
  type Envelope,
  type ToolActor,
  displayName,
  fail,
  notAvailable,
  photoOf,
  readerCountry,
} from "./toolsShared";

// Announcements (spec §4.1): an organizer or a place tells its followers a
// short update. 2 free a week per account (BT10); followers get a notice,
// and a push at most once a day across every account they follow; the
// update shows on the page under Updates for 30 days. Who may post:
// announcements.post (the transport resolves "Managing as"). The fan-out is
// one database step (announcement_publish).

type AnnouncementRow = {
  id: string;
  account_id: string;
  place_id: string | null;
  body: string;
  photo_public_id: string | null;
  photo_version: string | null;
  link_kind: string | null;
  link_id: string | null;
  status: string;
  moderation_state: string;
  expires_at: string;
  recipients: number;
  pushed: number;
  created_at: string;
};

const ANNOUNCEMENT_COLUMNS =
  "id, account_id, place_id, body, photo_public_id, photo_version, link_kind, link_id, status, moderation_state, expires_at, recipients, pushed, created_at";

type Publisher = {
  name: string;
  username: string | null;
  placeSlug: string | null;
  image: ShopPhoto | null;
};

async function publishersFor(
  svc: ServiceRoleClient,
  rows: AnnouncementRow[],
): Promise<Map<string, Publisher> | "error"> {
  const accountIds = [...new Set(rows.map((r) => r.account_id))];
  const placeIds = [
    ...new Set(rows.map((r) => r.place_id).filter((v): v is string => !!v)),
  ];
  const [accounts, places] = await Promise.all([
    accountIds.length
      ? svc
          .from("user_info")
          .select("id, full_name, username, avatar_public_id, avatar_version")
          .in("id", accountIds)
      : Promise.resolve({ data: [], error: null }),
    placeIds.length
      ? svc
          .from("place")
          .select("id, name, slug, cover_public_id, cover_version")
          .in("id", placeIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (accounts.error || places.error) return "error";
  const out = new Map<string, Publisher>();
  for (const a of accounts.data ?? []) {
    out.set(`account:${a.id}`, {
      name: displayName(a),
      username: a.username ?? null,
      placeSlug: null,
      image: photoOf(a.avatar_public_id, a.avatar_version),
    });
  }
  for (const p of (places.data ?? []) as {
    id: string;
    name: string;
    slug: string | null;
    cover_public_id?: string | null;
    cover_version?: string | null;
  }[]) {
    out.set(`place:${p.id}`, {
      name: p.name,
      username: null,
      placeSlug: p.slug,
      image: photoOf(p.cover_public_id, p.cover_version),
    });
  }
  return out;
}

/** The links still worth showing (a hidden or removed target drops out). */
async function linksFor(
  svc: ServiceRoleClient,
  rows: AnnouncementRow[],
): Promise<Map<string, AnnouncementLinkView> | "error"> {
  const ids = (kind: AnnouncementLinkKind) => [
    ...new Set(
      rows
        .filter((r) => r.link_kind === kind && r.link_id)
        .map((r) => r.link_id as string),
    ),
  ];
  const eventIds = ids("event");
  const placeIds = ids("place");
  const productIds = ids("product");
  const [events, places, products] = await Promise.all([
    eventIds.length
      ? svc
          .from("event")
          .select("id, title, event_code, status, moderation_state")
          .in("id", eventIds)
      : Promise.resolve({ data: [], error: null }),
    placeIds.length
      ? svc
          .from("place")
          .select("id, name, slug, status, moderation_state")
          .in("id", placeIds)
      : Promise.resolve({ data: [], error: null }),
    productIds.length
      ? svc
          .from("shop_product")
          .select(
            "id, name, status, review_state, moderation_state, shop:shop_id(slug, status, moderation_state)",
          )
          .in("id", productIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (events.error || places.error || products.error) return "error";
  const out = new Map<string, AnnouncementLinkView>();
  for (const e of events.data ?? []) {
    if (e.status !== "published" || e.moderation_state === "removed") continue;
    if (e.moderation_state === "hidden") continue;
    out.set(`event:${e.id}`, {
      kind: "event",
      id: e.id,
      title: e.title,
      path: eventPath(e.event_code),
    });
  }
  for (const p of places.data ?? []) {
    if (p.status !== "published" || !p.slug) continue;
    if (["hidden", "removed"].includes(p.moderation_state ?? "visible"))
      continue;
    out.set(`place:${p.id}`, {
      kind: "place",
      id: p.id,
      title: p.name,
      path: placePath(p.slug),
    });
  }
  for (const pr of (products.data ?? []) as unknown as {
    id: string;
    name: string;
    status: string;
    review_state: string;
    moderation_state: string;
    shop: { slug: string; status: string; moderation_state: string } | null;
  }[]) {
    if (
      pr.status !== "active" ||
      pr.review_state !== "approved" ||
      pr.moderation_state !== "visible" ||
      !pr.shop ||
      pr.shop.status === "closed" ||
      pr.shop.moderation_state !== "visible"
    )
      continue;
    out.set(`product:${pr.id}`, {
      kind: "product",
      id: pr.id,
      title: pr.name,
      path: `/shop/${pr.shop.slug}/item/${pr.id}`,
    });
  }
  return out;
}

async function viewsFrom(
  svc: ServiceRoleClient,
  rows: AnnouncementRow[],
): Promise<AnnouncementView[] | "error"> {
  if (rows.length === 0) return [];
  const [publishers, links] = await Promise.all([
    publishersFor(svc, rows),
    linksFor(svc, rows),
  ]);
  if (publishers === "error" || links === "error") return "error";
  return rows.map((r) => {
    const publisher =
      (r.place_id ? publishers.get(`place:${r.place_id}`) : undefined) ??
      publishers.get(`account:${r.account_id}`);
    return {
      id: r.id,
      accountId: r.account_id,
      placeId: r.place_id,
      publisherName: publisher?.name ?? "",
      publisherUsername: r.place_id ? null : (publisher?.username ?? null),
      publisherPlaceSlug: publisher?.placeSlug ?? null,
      publisherImage: publisher?.image ?? null,
      body: r.body,
      photo: photoOf(r.photo_public_id, r.photo_version),
      link:
        r.link_kind && r.link_id
          ? (links.get(`${r.link_kind}:${r.link_id}`) ?? null)
          : null,
      createdAt: r.created_at,
    };
  });
}

// ── The author's side ───────────────────────────────────────────────

async function actorPlaces(
  svc: ServiceRoleClient,
  actor: ToolActor,
): Promise<{ id: string; name: string; slug: string | null }[] | "error"> {
  const { data, error } = await svc
    .from("place")
    .select("id, name, slug")
    .eq("owner_id", actor.accountId)
    .eq("status", "published")
    .order("name");
  if (error) return "error";
  return (data ?? []).filter((p) => actorReachesPlace(actor, p.id));
}

export async function getAnnouncementsManageCore(
  svc: ServiceRoleClient,
  actor: ToolActor,
): Promise<Envelope<AnnouncementsManage>> {
  const programs = await resolveToolPrograms(svc, actor.personId);
  if (!programs.announcements.enabled) return notAvailable();

  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [rows, recent, follows, places] = await Promise.all([
    svc
      .from("announcement")
      .select(ANNOUNCEMENT_COLUMNS)
      .eq("account_id", actor.accountId)
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .limit(50),
    svc
      .from("announcement")
      .select("created_at")
      .eq("account_id", actor.accountId)
      .gt("created_at", weekAgo),
    svc
      .from("follow_count")
      .select("follower_count")
      .eq("target_kind", "organizer")
      .eq("target_id", actor.accountId)
      .maybeSingle(),
    actorPlaces(svc, actor),
  ]);
  if (rows.error) return fail("announcements read", rows.error.message);
  if (recent.error) return fail("announcements week", recent.error.message);
  if (follows.error) return fail("followers read", follows.error.message);
  if (places === "error") return fail("places read", actor.accountId);

  const list = (rows.data ?? []) as AnnouncementRow[];
  const views = await viewsFrom(svc, list);
  if (views === "error") return fail("announcement views", actor.accountId);

  const ids = list.map((r) => r.id);
  const [opened, boosts] = await Promise.all([
    ids.length
      ? svc
          .from("announcement_delivery")
          .select("announcement_id, notification:notification_id(read_at)")
          .in("announcement_id", ids)
      : Promise.resolve({ data: [], error: null }),
    ids.length
      ? svc
          .from("announcement_boost")
          .select("announcement_id, starts_at, ends_at, impressions, clicks")
          .in("announcement_id", ids)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (opened.error) return fail("announcement opens", opened.error.message);
  if (boosts.error) return fail("announcement boosts", boosts.error.message);

  const openedBy = new Map<string, number>();
  for (const d of (opened.data ?? []) as unknown as {
    announcement_id: string;
    notification: { read_at: string | null } | null;
  }[]) {
    if (d.notification?.read_at) {
      openedBy.set(
        d.announcement_id,
        (openedBy.get(d.announcement_id) ?? 0) + 1,
      );
    }
  }
  const now = Date.now();
  const boostBy = new Map<
    string,
    {
      active: boolean;
      endsAt: string | null;
      impressions: number;
      clicks: number;
    }
  >();
  for (const b of boosts.data ?? []) {
    const prev = boostBy.get(b.announcement_id);
    const active =
      new Date(b.starts_at).getTime() <= now &&
      new Date(b.ends_at).getTime() > now;
    boostBy.set(b.announcement_id, {
      active: (prev?.active ?? false) || active,
      endsAt:
        !prev?.endsAt || new Date(b.ends_at) > new Date(prev.endsAt)
          ? b.ends_at
          : prev.endsAt,
      impressions: (prev?.impressions ?? 0) + b.impressions,
      clicks: (prev?.clicks ?? 0) + b.clicks,
    });
  }

  const items: AnnouncementManage[] = views.map((v, i) => {
    const row = list[i];
    return {
      ...v,
      status: row.status as "published" | "deleted",
      moderationState: row.moderation_state,
      expiresAt: row.expires_at,
      recipients: row.recipients,
      pushed: row.pushed,
      opened: openedBy.get(row.id) ?? 0,
      boost: boostBy.get(row.id) ?? null,
    };
  });

  const allowance = announcementAllowance({
    freePerWeek: programs.announcements.freePerWeek,
    recent: (recent.data ?? []).map((r) => r.created_at),
  });

  return {
    status: 200,
    data: {
      program: programs.announcements,
      followers: follows.data?.follower_count ?? 0,
      usedThisWeek: (recent.data ?? []).length,
      nextFreeAt: allowance.nextFreeAt,
      places,
      items,
    },
  };
}

/** Whether the link names one of the account's own events, places, products. */
async function linkIsOwn(
  svc: ServiceRoleClient,
  accountId: string,
  link: { kind: AnnouncementLinkKind; id: string },
): Promise<boolean | "error"> {
  if (link.kind === "event") {
    const { data, error } = await svc
      .from("event")
      .select("organizer_id, status")
      .eq("id", link.id)
      .maybeSingle();
    if (error) return "error";
    return data?.organizer_id === accountId && data.status === "published";
  }
  if (link.kind === "place") {
    const { data, error } = await svc
      .from("place")
      .select("owner_id, status")
      .eq("id", link.id)
      .maybeSingle();
    if (error) return "error";
    return data?.owner_id === accountId && data.status === "published";
  }
  const { data, error } = await svc
    .from("shop_product")
    .select("status, shop:shop_id(account_id)")
    .eq("id", link.id)
    .maybeSingle();
  if (error) return "error";
  const shop = data?.shop as unknown as { account_id: string } | null;
  return shop?.account_id === accountId && data?.status === "active";
}

export async function postAnnouncementCore(
  svc: ServiceRoleClient,
  actor: ToolActor,
  input: AnnouncementInput,
): Promise<Envelope<AnnouncementsManage>> {
  const programs = await resolveToolPrograms(svc, actor.personId);
  if (!programs.announcements.enabled) return notAvailable();
  if (await isAccountRestricted(actor.personId)) {
    return { status: 403, message: restrictedAccountMessage() };
  }
  if (!(await checkRateLimit(`announcement:${actor.accountId}`, 5, 60))) {
    return { status: 429, message: tr("tooManyAttemptsTryAgainLater") };
  }

  const body = input.body.trim();
  if (!body) return { status: 400, message: tr("announcementEmpty") };
  if (body.length > TOOL_LIMITS.announcementMax) {
    return {
      status: 400,
      message: tr("announcementTooLong", { max: TOOL_LIMITS.announcementMax }),
    };
  }
  if (
    input.photo &&
    !isAnnouncementPhotoOf(input.photo.publicId, actor.accountId)
  ) {
    return { status: 400, message: tr("announcementPhotoNotYours") };
  }

  let publisherName: string;
  let pageLink: string | null;
  if (input.placeId) {
    const { data: place, error } = await svc
      .from("place")
      .select("id, name, slug, owner_id, status")
      .eq("id", input.placeId)
      .maybeSingle();
    if (error) return fail("place read", error.message);
    if (
      !place ||
      place.owner_id !== actor.accountId ||
      place.status !== "published" ||
      !actorReachesPlace(actor, place.id)
    ) {
      return { status: 403, message: tr("pageNotYours") };
    }
    publisherName = place.name;
    pageLink = place.slug ? placePath(place.slug) : null;
  } else {
    const { data: account, error } = await svc
      .from("user_info")
      .select("full_name, username")
      .eq("id", actor.accountId)
      .maybeSingle();
    if (error) return fail("account read", error.message);
    publisherName = displayName(account);
    pageLink = account?.username ? profilePath(account.username) : null;
  }

  if (input.link) {
    const own = await linkIsOwn(svc, actor.accountId, input.link);
    if (own === "error") return fail("link check", input.link.id);
    if (!own) return { status: 400, message: tr("announcementLinkNotYours") };
  }

  const { data, error } = await svc.rpc("announcement_publish", {
    p_account: actor.accountId,
    p_place: input.placeId ?? null,
    p_actor: actor.personId,
    p_body: body,
    p_photo_public_id: input.photo?.publicId ?? null,
    p_photo_version: input.photo?.version ?? null,
    p_link_kind: input.link?.kind ?? null,
    p_link_id: input.link?.id ?? null,
    p_publisher_name: publisherName,
    p_page_link: pageLink,
    // The SQL takes null for each optional value.
  } as never);
  if (error) return fail("announcement_publish", error.message);
  const result = (data ?? {}) as { error?: string; id?: string };
  if (result.error === "weekly_limit") {
    return { status: 409, message: tr("announcementWeeklyLimit") };
  }
  if (result.error || !result.id) {
    return fail("announcement_publish", result.error ?? "no id");
  }
  return getAnnouncementsManageCore(svc, actor);
}

export async function deleteAnnouncementCore(
  svc: ServiceRoleClient,
  actor: ToolActor,
  input: { id: string },
): Promise<Envelope<AnnouncementsManage>> {
  const programs = await resolveToolPrograms(svc, actor.personId);
  if (!programs.announcements.enabled) return notAvailable();
  const { data: row, error } = await svc
    .from("announcement")
    .select("id, account_id, place_id, status")
    .eq("id", input.id)
    .maybeSingle();
  if (error) return fail("announcement read", error.message);
  if (
    !row ||
    row.account_id !== actor.accountId ||
    (row.place_id && !actorReachesPlace(actor, row.place_id))
  ) {
    return { status: 404, message: tr("announcementNotFound") };
  }
  if (row.status !== "deleted") {
    const { error: updateError } = await svc
      .from("announcement")
      .update({ status: "deleted", deleted_at: new Date().toISOString() })
      .eq("id", row.id);
    if (updateError) return fail("announcement delete", updateError.message);
  }
  return getAnnouncementsManageCore(svc, actor);
}

// ── What people see ─────────────────────────────────────────────────

/** A page's Updates: an account's own (not its places'), or a place's. */
export async function listUpdatesCore(
  svc: ServiceRoleClient,
  viewerId: string | null,
  input: { accountId?: string | null; placeId?: string | null },
): Promise<Envelope<AnnouncementView[]>> {
  const programs = await resolveToolPrograms(svc, viewerId);
  if (!programs.announcements.enabled) return { status: 200, data: [] };
  if (!input.accountId && !input.placeId) return { status: 200, data: [] };
  let query = svc
    .from("announcement")
    .select(ANNOUNCEMENT_COLUMNS)
    .eq("status", "published")
    .eq("moderation_state", "visible")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(20);
  query = input.placeId
    ? query.eq("place_id", input.placeId)
    : query.eq("account_id", input.accountId as string).is("place_id", null);
  const { data, error } = await query;
  if (error) return fail("updates read", error.message);
  const views = await viewsFrom(svc, (data ?? []) as AnnouncementRow[]);
  if (views === "error") return fail("update views", "updates");
  return { status: 200, data: views };
}

/**
 * Sponsored cards for Explore and For you: boosted announcements running
 * now near the reader (in their market when no position is known). Each
 * card shown counts one impression.
 */
export async function sponsoredAnnouncementsCore(
  svc: ServiceRoleClient,
  viewerId: string | null,
  input: {
    countryCode?: string | null;
    lat?: number | null;
    lng?: number | null;
    limit?: number;
  },
): Promise<Envelope<SponsoredAnnouncement[]>> {
  const programs = await resolveToolPrograms(svc, viewerId);
  if (!programs.announcements.enabled) return { status: 200, data: [] };
  const country = await readerCountry(svc, viewerId, input.countryCode);
  const { data, error } = await svc.rpc("announcement_boosts_near", {
    p_country: country,
    p_lat: input.lat ?? null,
    p_lng: input.lng ?? null,
    p_limit: input.limit ?? 3,
  } as never);
  if (error) return fail("announcement_boosts_near", error.message);
  const rows = (data ?? []) as {
    boost_id: string;
    announcement_id: string;
    account_id: string;
    place_id: string | null;
    body: string;
    photo_public_id: string | null;
    photo_version: string | null;
    link_kind: string | null;
    link_id: string | null;
    created_at: string;
    ends_at: string;
  }[];
  // Someone never sees their own (or a blocked account's) as an ad.
  let visible = rows.filter((r) => r.account_id !== viewerId);
  if (viewerId && visible.length) {
    const { data: blocks } = await svc
      .from("conversation_block")
      .select("blocker_id, blocked_id")
      .is("conversation_id", null)
      .or(`blocker_id.eq.${viewerId},blocked_id.eq.${viewerId}`);
    const blocked = new Set(
      (blocks ?? []).map((b) =>
        b.blocker_id === viewerId ? b.blocked_id : b.blocker_id,
      ),
    );
    visible = visible.filter((r) => !blocked.has(r.account_id));
  }
  const views = await viewsFrom(
    svc,
    visible.map((r) => ({
      id: r.announcement_id,
      account_id: r.account_id,
      place_id: r.place_id,
      body: r.body,
      photo_public_id: r.photo_public_id,
      photo_version: r.photo_version,
      link_kind: r.link_kind,
      link_id: r.link_id,
      status: "published",
      moderation_state: "visible",
      expires_at: r.ends_at,
      recipients: 0,
      pushed: 0,
      created_at: r.created_at,
    })),
  );
  if (views === "error") return fail("sponsored views", "boosts");
  const withBoost = views.map((v, i) => ({
    ...v,
    boostId: visible[i].boost_id,
  }));
  if (withBoost.length) {
    await svc.rpc("business_tools_count", {
      p_kind: "boost_impression",
      p_ids: withBoost.map((v) => v.boostId),
    });
  }
  return { status: 200, data: withBoost };
}

/** A Sponsored card was opened. */
export async function sponsoredClickCore(
  svc: ServiceRoleClient,
  input: { boostId: string },
): Promise<Envelope<{ ok: true }>> {
  const { error } = await svc.rpc("business_tools_count", {
    p_kind: "boost_click",
    p_ids: [input.boostId],
  });
  if (error) return fail("boost click", error.message);
  return { status: 200, data: { ok: true } };
}
