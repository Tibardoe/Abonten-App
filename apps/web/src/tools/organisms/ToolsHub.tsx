"use client";

import { getToolsOverview } from "@/actions/tools/getToolsOverview";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionTitle } from "@/components/ui/typography";
import { useActingContext } from "@/teams/useActingContext";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { formatCount } from "@abonten/core/i18n/format";
import type { ToolGroup } from "@abonten/types/toolsType";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import ToolCardTile from "../molecules/ToolCardTile";
import { toolKeys } from "../toolKeys";

const GROUP_ORDER: readonly ToolGroup[] = [
  "reach",
  "sell",
  "shop",
  "page",
  "insights",
  "money",
  "team",
];

/**
 * The Tools hub (docs/architecture/business-tools.md): every tool the
 * account being managed may use, grouped by what it is for, each with its
 * state and, for a paid one, "Paid". One read builds it (getToolsOverview);
 * a switch of "Managing as" resets it with every other query.
 */
export default function ToolsHub() {
  const t = useTranslations("tools");
  const locale = useLocale();
  const acting = useActingContext();
  const query = useQuery({
    queryKey: toolKeys.overview(),
    queryFn: async () => answerOrThrow(await getToolsOverview()),
  });

  if (query.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-full rounded-xl" />
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-36 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }
  const res = query.data;
  if (query.isError || !res || res.status !== 200) {
    return (
      <div className="space-y-3 py-6 text-center text-muted-foreground">
        <p>
          {(res && res.status !== 200 ? res.message : null) ||
            t("hub.couldNotLoad")}
        </p>
        <button
          type="button"
          className="font-medium underline"
          onClick={() => void query.refetch()}
        >
          {t("tryAgain")}
        </button>
      </div>
    );
  }
  const overview = res.data;
  const team = acting.current;
  const stats = [
    { label: t("hub.stat.followers"), value: overview.counts.followers },
    {
      label: t("hub.stat.upcomingEvents"),
      value: overview.counts.upcomingEvents,
    },
    { label: t("hub.stat.places"), value: overview.counts.places },
    { label: t("hub.stat.shops"), value: overview.counts.shops },
  ];

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          {overview.accountKind === "team"
            ? t("hub.managingAs", {
                name:
                  overview.accountName ??
                  overview.accountUsername ??
                  team?.name ??
                  "",
              })
            : t("hub.intro")}
        </p>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-border bg-card p-3 text-card-foreground"
            >
              <dt className="text-xs text-muted-foreground">{stat.label}</dt>
              <dd className="text-xl font-semibold tabular-nums">
                {formatCount(stat.value, locale)}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {overview.tools.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {t("hub.empty")}
        </p>
      ) : (
        GROUP_ORDER.map((group) => {
          const cards = overview.tools.filter((card) => card.group === group);
          if (cards.length === 0) return null;
          return (
            <section key={group} className="space-y-3">
              <SectionTitle>{t(`hub.group.${group}`)}</SectionTitle>
              <ul className="grid gap-3 sm:grid-cols-2">
                {cards.map((card) => (
                  <li key={card.id}>
                    <ToolCardTile card={card} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}
