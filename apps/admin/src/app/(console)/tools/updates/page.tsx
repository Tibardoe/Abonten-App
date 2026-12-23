import {
  Badge,
  EmptyState,
  PageHeader,
  Table,
  Td,
  Th,
  timeAgo,
} from "@/components/ui";
import { requirePermissionPage } from "@/lib/adminGuard";
import { type ToolAnnouncementView, loadToolAnnouncements } from "@/lib/data";
import type { ModerationState } from "@abonten/types/adminTypes";
import Link from "next/link";
import { ContentActions } from "../../content/ContentActions";
import { ToolsTabs, moderationBadge } from "../toolsStatus";

// Admin › Tools › Updates: every announcement, newest first. Staff hide,
// restrict, remove or restore one with the ordinary moderation action
// (moderation.* permissions, audited, the same one the report workspace
// uses), and reports about updates are handled in Reports & Moderation.

const VIEWS: { value: ToolAnnouncementView; label: string }[] = [
  { value: "all", label: "All" },
  { value: "boosted", label: "Boosted" },
  { value: "moderated", label: "Hidden or removed by staff" },
];

function hrefWith(params: { view?: string; before?: string }): string {
  const next = new URLSearchParams();
  if (params.view && params.view !== "all") next.set("view", params.view);
  if (params.before) next.set("before", params.before);
  const qs = next.toString();
  return `/tools/updates${qs ? `?${qs}` : ""}`;
}

export default async function ToolUpdatesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermissionPage("tools.view");
  const params = await searchParams;
  const { ctx, list, view } = await loadToolAnnouncements(params);
  const rows = list.data?.items ?? [];
  const nextBefore = list.data?.nextBefore ?? null;
  const nowMs = Date.now();

  return (
    <div>
      <PageHeader
        title="Updates"
        description="Announcements organizers and places sent to their followers, newest first. Hide or remove one here or from a report about it; every action is audited."
      />
      <ToolsTabs active="/tools/updates" />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {VIEWS.map((v) => (
          <Link
            key={v.value}
            href={hrefWith({ view: v.value })}
            aria-current={view === v.value ? "page" : undefined}
            className={`rounded border px-2 py-1 text-xs ${view === v.value ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
          >
            {v.label}
          </Link>
        ))}
        <Link
          href="/reports?view=list&status=all&type=announcement"
          className="text-xs underline underline-offset-2"
        >
          Reports about updates
        </Link>
      </div>

      {list.status !== 200 || !list.data ? (
        <EmptyState>{list.message ?? "Couldn't load the updates."}</EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState>No updates match.</EmptyState>
      ) : (
        <>
          <Table>
            <thead>
              <tr>
                <Th>Update</Th>
                <Th>From</Th>
                <Th>Told</Th>
                <Th>Boost</Th>
                <Th>State</Th>
                <Th>Moderate</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => {
                const expired = Date.parse(a.expiresAt) <= nowMs;
                return (
                  <tr key={a.id}>
                    <Td className="max-w-md">
                      <p className="line-clamp-3 whitespace-pre-wrap">
                        {a.body}
                      </p>
                      <span className="block text-xs text-muted-foreground">
                        {timeAgo(a.createdAt)}
                        {a.photo ? " · with a photo" : ""}
                      </span>
                    </Td>
                    <Td>
                      <Link
                        href={
                          a.placeId
                            ? `/places/${a.placeId}`
                            : `/users/${a.accountId}`
                        }
                        className="underline underline-offset-2"
                      >
                        {a.publisherName || a.accountId.slice(0, 8)}
                      </Link>
                      {a.postedBy && a.postedBy !== a.accountId ? (
                        <span className="block text-xs text-muted-foreground">
                          Posted by{" "}
                          <Link
                            href={`/users/${a.postedBy}`}
                            className="underline underline-offset-2"
                          >
                            {a.postedByName ?? a.postedBy.slice(0, 8)}
                          </Link>
                        </span>
                      ) : null}
                    </Td>
                    <Td className="tabular-nums">
                      {a.recipients}
                      <span className="block text-xs text-muted-foreground">
                        {a.pushed} by push
                      </span>
                    </Td>
                    <Td>
                      {a.boost ? (
                        <>
                          {a.boost.active ? (
                            <Badge tone="success">Running</Badge>
                          ) : (
                            <Badge tone="neutral">Over</Badge>
                          )}
                          <span className="block text-xs tabular-nums text-muted-foreground">
                            {a.boost.impressions} seen · {a.boost.clicks} opened
                          </span>
                        </>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </Td>
                    <Td>
                      <span className="flex flex-wrap gap-1">
                        {a.status === "deleted" ? (
                          <Badge tone="neutral">Deleted by the poster</Badge>
                        ) : expired ? (
                          <Badge tone="neutral">Expired</Badge>
                        ) : a.moderationState === "visible" ? (
                          <Badge tone="info">Showing</Badge>
                        ) : null}
                        {moderationBadge(a.moderationState)}
                      </span>
                    </Td>
                    <Td>
                      <ContentActions
                        targetType="announcement"
                        targetId={a.id}
                        state={(a.moderationState as ModerationState) ?? null}
                        permissions={ctx.permissions}
                      />
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          {nextBefore ? (
            <div className="mt-3">
              <Link
                className="text-sm underline underline-offset-2"
                href={hrefWith({ view, before: nextBefore })}
              >
                Older updates
              </Link>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
