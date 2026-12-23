"use client";

import { getWaitlistOrganizer } from "@/actions/tools/getWaitlistOrganizer";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionTitle } from "@/components/ui/typography";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { formatCount, formatDateTimeIn } from "@abonten/core/i18n/format";
import { eventPath } from "@abonten/core/seo/paths";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { toolKeys } from "../toolKeys";

/**
 * One event's waiting list, for its organizer: how many wait, whether it
 * is sold out, and each time tickets came back, how many were told first
 * and how many after the head start. Who is waiting is never shown.
 */
export default function WaitlistEventView({ eventId }: { eventId: string }) {
  const t = useTranslations("tools");
  const locale = useLocale();
  const detail = useQuery({
    queryKey: toolKeys.waitlist(eventId),
    queryFn: async () => answerOrThrow(await getWaitlistOrganizer({ eventId })),
  });

  if (detail.isPending) {
    return <Skeleton className="h-48 w-full rounded-2xl" />;
  }
  const res = detail.data;
  if (detail.isError || !res || res.status !== 200) {
    return (
      <div className="space-y-3 py-6 text-center text-muted-foreground">
        <p>
          {(res && res.status !== 200 ? res.message : null) ||
            t("waitlists.couldNotLoad")}
        </p>
        <button
          type="button"
          className="font-medium underline"
          onClick={() => void detail.refetch()}
        >
          {t("tryAgain")}
        </button>
      </div>
    );
  }
  const view = res.data;
  // Every time here is on the event's own clock.
  const zone = view.timezone;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <p className="text-lg font-semibold">{view.title}</p>
        {view.startsAt ? (
          <p className="text-sm text-muted-foreground">
            {formatDateTimeIn(view.startsAt, locale, zone)}
          </p>
        ) : null}
        <Link
          href={eventPath(view.eventCode)}
          className="text-sm font-medium text-primary hover:underline"
        >
          {t("waitlists.seeEvent")}
        </Link>
      </div>

      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-border bg-card p-4 text-card-foreground">
          <dt className="text-xs text-muted-foreground">
            {t("waitlists.waitingLabel")}
          </dt>
          <dd className="text-2xl font-semibold tabular-nums">
            {formatCount(view.waiting, locale)}
          </dd>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 text-card-foreground">
          <dt className="text-xs text-muted-foreground">
            {t("waitlists.ticketsLabel")}
          </dt>
          <dd className="text-lg font-semibold">
            {view.soldOut ? t("waitlists.soldOut") : t("waitlists.onSale")}
          </dd>
        </div>
      </dl>

      <section className="space-y-3">
        <SectionTitle>{t("waitlists.releasesTitle")}</SectionTitle>
        {view.releases.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("waitlists.noReleases")}
          </p>
        ) : (
          <ul className="space-y-2">
            {view.releases.map((release) => (
              <li
                key={release.releasedAt}
                className="rounded-xl border border-border p-3 text-sm"
              >
                <p className="font-medium">
                  {formatDateTimeIn(release.releasedAt, locale, zone)}
                </p>
                <p className="text-muted-foreground">
                  {release.toldRest == null
                    ? t("waitlists.releaseEarlyOnly", {
                        early: release.toldEarly,
                      })
                    : t("waitlists.release", {
                        early: release.toldEarly,
                        rest: release.toldRest,
                      })}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
