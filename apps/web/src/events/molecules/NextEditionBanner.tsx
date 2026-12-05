import { getFormattedEventDate } from "@abonten/core/dateFormatter";
import type { EditionSummary } from "@abonten/core/eventEditions";
import { eventPath } from "@abonten/core/seo/paths";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";

// On a past event's page: the organizer has listed it again
// (docs/architecture/event-videos-and-last-time.md), so people who land on
// the old page find the new one.
export default async function NextEditionBanner({
  next,
}: {
  next: EditionSummary;
}) {
  const t = await getTranslations("events");
  const locale = await getLocale();
  const date = next.firstStart
    ? getFormattedEventDate(
        next.firstStart,
        next.firstStart,
        null,
        next.timezone,
        locale,
      ).date
    : null;
  return (
    <div className="max-w-7xl mx-auto px-2 lg:px-8 pt-4">
      <Link
        href={eventPath(next.eventCode)}
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-sm hover:bg-primary/15"
      >
        <span>
          <span className="font-semibold">{t("nextEdition.title")}</span>{" "}
          {date
            ? t("nextEdition.withDate", { title: next.title, date })
            : next.title}
        </span>
        <span className="font-medium text-primary">{t("nextEdition.see")}</span>
      </Link>
    </div>
  );
}
