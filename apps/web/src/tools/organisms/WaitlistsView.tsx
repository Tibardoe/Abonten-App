"use client";

import { getToolsOverview } from "@/actions/tools/getToolsOverview";
import { listWaitlistsOrganizer } from "@/actions/tools/listWaitlistsOrganizer";
import { Skeleton } from "@/components/ui/skeleton";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { formatCount, formatDateTimeIn } from "@abonten/core/i18n/format";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { IoChevronForward } from "react-icons/io5";
import { toolKeys } from "../toolKeys";
import { waitlistPath } from "../toolPaths";

/**
 * Tools › Waiting lists (docs/architecture/business-tools.md): the
 * account's upcoming events, how many people wait for each and whether it
 * is sold out now. When tickets come back, everyone waiting is told on
 * their own; nothing here needs pressing.
 */
export default function WaitlistsView() {
  const t = useTranslations("tools");
  const locale = useLocale();
  const list = useQuery({
    queryKey: toolKeys.waitlists(),
    queryFn: async () => answerOrThrow(await listWaitlistsOrganizer()),
  });
  const overview = useQuery({
    queryKey: toolKeys.overview(),
    queryFn: async () => answerOrThrow(await getToolsOverview()),
  });
  const program =
    overview.data?.status === 200 ? overview.data.data.programs.waitlist : null;

  const res = list.data;
  return (
    <div className="space-y-6">
      {program ? (
        <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
          {t("waitlists.howItWorks", {
            people: program.headStartPeople,
            minutes: program.headStartMinutes,
          })}
        </p>
      ) : null}

      {list.isPending ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      ) : list.isError || !res || res.status !== 200 ? (
        <div className="space-y-3 py-6 text-center text-muted-foreground">
          <p>
            {(res && res.status !== 200 ? res.message : null) ||
              t("waitlists.couldNotLoad")}
          </p>
          <button
            type="button"
            className="font-medium underline"
            onClick={() => void list.refetch()}
          >
            {t("tryAgain")}
          </button>
        </div>
      ) : res.data.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {t("waitlists.none")}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card text-card-foreground">
          {res.data.map((row) => (
            <li key={row.eventId}>
              <Link
                href={waitlistPath(row.eventId)}
                className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/50"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {row.title}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {row.startsAt
                      ? formatDateTimeIn(row.startsAt, locale, row.timezone)
                      : t("waitlists.noDate")}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-lg font-semibold tabular-nums">
                    {formatCount(row.waiting, locale)}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {row.soldOut
                      ? t("waitlists.soldOut")
                      : t("waitlists.onSale")}
                  </span>
                </span>
                <IoChevronForward
                  aria-hidden
                  className="shrink-0 text-muted-foreground"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
