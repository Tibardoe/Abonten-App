import { useSession } from "@/auth/SessionProvider";
import { useActingTeams } from "@/features/teams/useTeams";
import { api } from "@/lib/api";
import { settleEnvelope } from "@/lib/envelope";
import { DEFAULT_TOOL_PROGRAMS } from "@abonten/core/tools/rules";
import type {
  AnnouncementInput,
  AnnouncementsManage,
  PageFaq,
  PageLink,
  PageOwnerKind,
  ToolPrograms,
  ToolPurchaseKind,
} from "@abonten/types/toolsType";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

// The business tools in the app (docs/architecture/business-tools.md): the
// Tools hub, updates to followers and their boost, waiting lists, page
// links and questions, featured shops. Every call goes through
// /api/mobile/tools/** (the tool tables are service-role only); the server
// re-checks the programme, the account acting ("Managing as") and the role
// each time.
//
// Every key starts with TOOLS_KEY: a paid boost or featured shop
// invalidates the whole prefix when its payment succeeds
// (usePaymentVerification). The organizer's keys carry the account acting,
// so switching "Managing as" reads the other account's tools, and the
// public ones carry the signed-in person, because each tool's programme
// (staff, beta, everyone) depends on who asks. None of them is in the
// persisted-query allowlist: purchases are money, and the rest is cheap to
// read again.

export const TOOLS_KEY = ["mobile", "tools"] as const;

function useViewerId(): string | null {
  const { session } = useSession();
  return session?.user.id ?? null;
}

/** The account the organizer screens act for: a team id, or "self". */
function useActingKey(): string {
  const { current } = useActingTeams();
  return current?.teamId ?? "self";
}

function rounded(value: number | null | undefined): number | null {
  // Coordinates only choose an area; rounding keeps GPS jitter from making
  // a new cache entry.
  return value == null ? null : Math.round(value * 100) / 100;
}

// ── Programmes ────────────────────────────────────────────────────────

/** The tools' programmes for the person (all off until the server says). */
export function useToolPrograms(): ToolPrograms {
  const viewer = useViewerId();
  const q = useQuery({
    queryKey: [...TOOLS_KEY, "programs", viewer],
    queryFn: async () => settleEnvelope(await api.tools.programs()),
    staleTime: 5 * 60_000,
  });
  return q.data?.status === 200 ? q.data.data : DEFAULT_TOOL_PROGRAMS;
}

// ── Tools hub ─────────────────────────────────────────────────────────

export function useToolsOverview() {
  const acting = useActingKey();
  return useQuery({
    queryKey: [...TOOLS_KEY, "manage", acting, "overview"],
    queryFn: async () => settleEnvelope(await api.tools.overview()),
    staleTime: 30_000,
  });
}

// ── Announcements ─────────────────────────────────────────────────────

function useAnnouncementsKey() {
  const acting = useActingKey();
  return [...TOOLS_KEY, "manage", acting, "announcements"] as const;
}

export function useAnnouncementsManage() {
  const key = useAnnouncementsKey();
  return useQuery({
    queryKey: key,
    queryFn: async () => settleEnvelope(await api.tools.announcements()),
    staleTime: 15_000,
  });
}

/** Writes the fresh author view into the cache and refreshes the rest. */
function useStoreAnnouncements() {
  const qc = useQueryClient();
  const key = useAnnouncementsKey();
  return (res: { status: number; data?: AnnouncementsManage }) => {
    if (res.status === 200 && res.data) {
      qc.setQueryData(key, { status: 200, data: res.data });
    }
    // The hub's count and the public Updates change with it.
    void qc.invalidateQueries({
      queryKey: [...TOOLS_KEY, "manage"],
      predicate: (q) => q.queryKey[q.queryKey.length - 1] === "overview",
    });
    void qc.invalidateQueries({ queryKey: [...TOOLS_KEY, "updates"] });
  };
}

export function usePostAnnouncement() {
  const store = useStoreAnnouncements();
  return useMutation({
    mutationFn: (body: AnnouncementInput) => api.tools.postAnnouncement(body),
    onSuccess: store,
  });
}

export function useDeleteAnnouncement() {
  const store = useStoreAnnouncements();
  return useMutation({
    mutationFn: (id: string) => api.tools.deleteAnnouncement(id),
    onSuccess: store,
  });
}

/** The Updates on a profile or a place (empty while the tool is off). */
export function useUpdates(
  owner: { accountId: string } | { placeId: string } | null,
  enabled = true,
) {
  const viewer = useViewerId();
  const id = owner
    ? "placeId" in owner
      ? `place:${owner.placeId}`
      : `account:${owner.accountId}`
    : null;
  return useQuery({
    queryKey: [...TOOLS_KEY, "updates", viewer, id],
    enabled: enabled && !!owner,
    queryFn: async () =>
      owner ? settleEnvelope(await api.tools.updates(owner)) : null,
    staleTime: 60_000,
  });
}

/** Boosted updates near the area being explored. */
export function useSponsored(
  near: { lat: number; lng: number } | null,
  countryCode: string | null,
  enabled = true,
) {
  const viewer = useViewerId();
  const lat = rounded(near?.lat);
  const lng = rounded(near?.lng);
  return useQuery({
    queryKey: [...TOOLS_KEY, "sponsored", viewer, countryCode, lat, lng],
    enabled,
    queryFn: async () =>
      settleEnvelope(
        await api.tools.sponsored({ countryCode, lat, lng, limit: 6 }),
      ),
    staleTime: 5 * 60_000,
  });
}

// ── Waiting lists ─────────────────────────────────────────────────────

function waitlistKey(viewer: string | null, eventId: string) {
  return [...TOOLS_KEY, "waitlist", viewer, eventId] as const;
}

export function useWaitlistStatus(eventId: string, enabled = true) {
  const viewer = useViewerId();
  return useQuery({
    queryKey: waitlistKey(viewer, eventId),
    enabled: enabled && !!eventId,
    queryFn: async () => settleEnvelope(await api.tools.waitlist(eventId)),
    staleTime: 30_000,
  });
}

export function useWaitlistAction(eventId: string) {
  const viewer = useViewerId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (action: "join" | "leave") =>
      action === "join"
        ? api.tools.joinWaitlist(eventId)
        : api.tools.leaveWaitlist(eventId),
    onSuccess: (res) => {
      if (res.status === 200) {
        qc.setQueryData(waitlistKey(viewer, eventId), res);
      } else {
        void qc.invalidateQueries({ queryKey: waitlistKey(viewer, eventId) });
      }
    },
  });
}

export function useOrganizerWaitlists() {
  const acting = useActingKey();
  return useQuery({
    queryKey: [...TOOLS_KEY, "manage", acting, "waitlists"],
    queryFn: async () => settleEnvelope(await api.tools.waitlists()),
    staleTime: 30_000,
  });
}

export function useWaitlistEvent(eventId: string) {
  const acting = useActingKey();
  return useQuery({
    queryKey: [...TOOLS_KEY, "manage", acting, "waitlist", eventId],
    enabled: !!eventId,
    queryFn: async () => settleEnvelope(await api.tools.waitlistEvent(eventId)),
    staleTime: 30_000,
  });
}

// ── Page extras ───────────────────────────────────────────────────────

/** A page's links and questions (empty while the tool is off). */
export function usePageExtras(
  ownerKind: PageOwnerKind,
  ownerId: string | null | undefined,
  enabled = true,
) {
  const viewer = useViewerId();
  return useQuery({
    queryKey: [...TOOLS_KEY, "page", viewer, ownerKind, ownerId ?? null],
    enabled: enabled && !!ownerId,
    queryFn: async () =>
      settleEnvelope(await api.tools.pageExtras(ownerKind, ownerId ?? "")),
    staleTime: 5 * 60_000,
  });
}

function pageManageKey(acting: string, kind: PageOwnerKind, id: string) {
  return [...TOOLS_KEY, "manage", acting, "page", kind, id] as const;
}

export function usePageExtrasManage(
  ownerKind: PageOwnerKind,
  ownerId: string | null,
) {
  const acting = useActingKey();
  return useQuery({
    queryKey: pageManageKey(acting, ownerKind, ownerId ?? ""),
    enabled: !!ownerId,
    queryFn: async () =>
      settleEnvelope(
        await api.tools.pageExtrasManage(ownerKind, ownerId ?? ""),
      ),
    staleTime: 15_000,
  });
}

export function useSavePageExtras() {
  const acting = useActingKey();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      ownerKind: PageOwnerKind;
      ownerId: string;
      links?: PageLink[];
      faqs?: PageFaq[];
    }) => api.tools.savePageExtras(body),
    onSuccess: (res, body) => {
      if (res.status !== 200) return;
      qc.setQueryData(pageManageKey(acting, body.ownerKind, body.ownerId), res);
      void qc.invalidateQueries({ queryKey: [...TOOLS_KEY, "page"] });
    },
  });
}

// ── Paid tools ────────────────────────────────────────────────────────

export function useToolPurchases() {
  const acting = useActingKey();
  return useQuery({
    queryKey: [...TOOLS_KEY, "manage", acting, "purchases"],
    queryFn: async () => settleEnvelope(await api.tools.purchases()),
    staleTime: 10_000,
  });
}

export function useToolPurchaseOptions(
  kind: ToolPurchaseKind,
  subjectId: string | null,
  enabled = true,
) {
  const acting = useActingKey();
  return useQuery({
    queryKey: [...TOOLS_KEY, "manage", acting, "options", kind, subjectId],
    enabled: enabled && !!subjectId,
    queryFn: async () =>
      settleEnvelope(await api.tools.purchaseOptions(kind, subjectId ?? "")),
    staleTime: 15_000,
  });
}

/** Shops featured near the area being explored (Shop's Featured row). */
export function useFeaturedShops(
  near: { lat: number; lng: number } | null,
  countryCode: string | null,
  enabled = true,
) {
  const viewer = useViewerId();
  const lat = rounded(near?.lat);
  const lng = rounded(near?.lng);
  return useQuery({
    queryKey: [...TOOLS_KEY, "featured-shops", viewer, countryCode, lat, lng],
    enabled,
    queryFn: async () =>
      settleEnvelope(
        await api.tools.featuredShops({ countryCode, lat, lng, limit: 12 }),
      ),
    staleTime: 5 * 60_000,
  });
}

/** Refreshes every tools read (after a purchase started or changed). */
export function useInvalidateTools() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: TOOLS_KEY });
}
