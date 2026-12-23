"use client";

import { listUpdates } from "@/actions/tools/listUpdates";
import { cn } from "@/components/lib/utils";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useToolPrograms } from "../hooks/useToolPrograms";
import AnnouncementCard from "../molecules/AnnouncementCard";
import { toolKeys } from "../toolKeys";

/**
 * A page's Updates (docs/architecture/business-tools.md): what the
 * account (or the place) told its followers in the last 30 days. Hidden
 * while announcements are off for the visitor, while it loads, when there
 * are none and when the read failed: a page section says nothing rather
 * than "no updates".
 */
export default function UpdatesSection({
  accountId = null,
  placeId = null,
  variant = "section",
  className,
}: {
  accountId?: string | null;
  placeId?: string | null;
  /** "section": a page card (place page); "profile": the latest one. */
  variant?: "section" | "profile";
  className?: string;
}) {
  const t = useTranslations("tools");
  const { programs, ready } = useToolPrograms();
  const on = ready && programs.announcements.enabled;
  const query = useQuery({
    queryKey: toolKeys.updates(accountId, placeId),
    enabled: on && (!!accountId || !!placeId),
    queryFn: async () => {
      const res = answerOrThrow(await listUpdates({ accountId, placeId }));
      if (res.status !== 200) throw new Error(res.message);
      return res.data;
    },
  });
  const [all, setAll] = useState(false);
  const items = query.data ?? [];
  if (!on || items.length === 0) return null;

  const first = variant === "profile" ? 1 : 3;
  const shown = all ? items : items.slice(0, first);
  const more = items.length - shown.length;

  return (
    <section
      aria-label={t("public.updatesTitle")}
      className={cn(
        variant === "section"
          ? "space-y-4 rounded-xl bg-card p-4 text-card-foreground shadow-sm md:p-6"
          : "space-y-3",
        className,
      )}
    >
      <h2
        className={
          variant === "section"
            ? "text-lg font-semibold md:text-xl"
            : "text-sm font-semibold text-muted-foreground"
        }
      >
        {t("public.updatesTitle")}
      </h2>
      <div className="space-y-3">
        {shown.map((update) => (
          <AnnouncementCard key={update.id} update={update} />
        ))}
      </div>
      {more > 0 ? (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="text-sm font-medium text-primary hover:underline"
        >
          {t("public.showMoreUpdates", { count: more })}
        </button>
      ) : all && items.length > first ? (
        <button
          type="button"
          onClick={() => setAll(false)}
          className="text-sm font-medium text-primary hover:underline"
        >
          {t("public.showFewerUpdates")}
        </button>
      ) : null}
    </section>
  );
}
