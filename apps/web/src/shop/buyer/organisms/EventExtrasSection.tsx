"use client";

import { getEventExtras } from "@/actions/shop/getEventExtras";
import { SectionTitle } from "@/components/ui/typography";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import ShopProductGrid from "../molecules/ShopProductGrid";
import { useShopProgram } from "../useShopProgram";

// An event's Extras (docs/architecture/shop.md): the organizer's
// products linked to it (merch, food collected on the day). Hidden while
// the Shop is off for the visitor, while it loads, when there are none and
// when the read failed.
export default function EventExtrasSection({
  eventId,
  className,
}: {
  eventId: string;
  className?: string;
}) {
  const t = useTranslations("shop");
  const { program, ready } = useShopProgram();
  const query = useQuery({
    queryKey: ["shop", "event", eventId],
    enabled: ready && program.enabled,
    queryFn: async () => {
      const res = answerOrThrow(await getEventExtras({ eventId }));
      if (res.status !== 200) throw new Error(res.message);
      return res.data;
    },
  });
  const items = query.data?.items ?? [];
  if (!ready || !program.enabled || items.length === 0) return null;

  return (
    <section className={className}>
      <SectionTitle className="mb-1 text-card-foreground">
        {t("extrasTitle")}
      </SectionTitle>
      <p className="mb-3 text-sm text-muted-foreground md:mb-4">
        {t("extrasBody")}
      </p>
      <ShopProductGrid products={items} />
    </section>
  );
}
