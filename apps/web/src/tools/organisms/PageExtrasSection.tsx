"use client";

import { getPageExtras } from "@/actions/tools/getPageExtras";
import { cn } from "@/components/lib/utils";
import { SectionTitle } from "@/components/ui/typography";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import type { PageOwnerKind } from "@abonten/types/toolsType";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useToolPrograms } from "../hooks/useToolPrograms";
import PageFaqList from "../molecules/PageFaqList";
import PageLinksList from "../molecules/PageLinksList";
import { toolKeys } from "../toolKeys";

/**
 * A page's links and common questions (docs/architecture/business-tools.md),
 * set in Tools › Links and questions. Hidden while the tool is off
 * for the visitor, while it loads, when the page has neither and when the
 * read failed.
 *
 * "section" renders them as page cards (place and event pages, the event
 * page's two-column grid passes `className`); "profile" fits them under a
 * profile's header.
 */
export default function PageExtrasSection({
  ownerKind,
  ownerId,
  variant = "section",
  className,
}: {
  ownerKind: PageOwnerKind;
  ownerId: string;
  variant?: "section" | "profile";
  className?: string;
}) {
  const t = useTranslations("tools");
  const { programs, ready } = useToolPrograms();
  const on = ready && programs.pageExtras.enabled;
  const query = useQuery({
    queryKey: toolKeys.pageExtras(ownerKind, ownerId),
    enabled: on,
    queryFn: async () => {
      const res = answerOrThrow(await getPageExtras({ ownerKind, ownerId }));
      if (res.status !== 200) throw new Error(res.message);
      return res.data;
    },
  });
  const extras = query.data;
  if (!on || !extras) return null;
  const { links, faqs } = extras;
  if (links.length === 0 && faqs.length === 0) return null;

  if (variant === "profile") {
    return (
      <div className={cn("space-y-3", className)}>
        {links.length > 0 ? <PageLinksList links={links} /> : null}
        {faqs.length > 0 ? (
          <details className="group rounded-xl border border-border px-4 py-3">
            <summary className="cursor-pointer list-none text-sm font-semibold [&::-webkit-details-marker]:hidden">
              {t("public.questionsCount", { count: faqs.length })}
            </summary>
            <PageFaqList faqs={faqs} className="mt-3" />
          </details>
        ) : null}
      </div>
    );
  }

  const card =
    "space-y-4 rounded-xl bg-card p-4 text-card-foreground shadow-sm md:p-6";
  return (
    <>
      {links.length > 0 ? (
        <section className={cn(card, className)}>
          <SectionTitle className="text-card-foreground">
            {t("public.linksTitle")}
          </SectionTitle>
          <PageLinksList links={links} />
        </section>
      ) : null}
      {faqs.length > 0 ? (
        <section className={cn(card, className)}>
          <SectionTitle className="text-card-foreground">
            {t("public.questionsTitle")}
          </SectionTitle>
          <PageFaqList faqs={faqs} />
        </section>
      ) : null}
    </>
  );
}
