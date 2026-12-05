"use client";

import { useContentProgram } from "@/spotlight/hooks/useContentProgram";
import { useTranslations } from "next-intl";
import Link from "next/link";

// Manage › Promotion: a Spotlight linked to the event shows on its page
// (docs/architecture/event-videos-and-last-time.md). Opens the composer
// with this event already linked. Hidden while posting isn't open to the
// organizer.
export default function ManageEventVideosCard({
  eventId,
}: {
  eventId: string;
}) {
  const t = useTranslations("events");
  const { program, ready } = useContentProgram();
  if (!ready || !program.spotlightPosting) return null;
  return (
    <div className="space-y-2 rounded-xl border p-4">
      <h2 className="font-semibold text-lg">{t("eventVideos.manageTitle")}</h2>
      <p className="text-sm text-muted-foreground">
        {t("eventVideos.manageIntro")}
      </p>
      <Link
        href={`/manage/spotlight?new=spotlight&event=${encodeURIComponent(eventId)}`}
        className="inline-block rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90"
      >
        {t("eventVideos.post")}
      </Link>
    </div>
  );
}
