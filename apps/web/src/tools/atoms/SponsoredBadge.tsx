import { useTranslations } from "next-intl";

/** The "Sponsored" label every boosted update carries (legal Q7). */
export default function SponsoredBadge() {
  const t = useTranslations("tools");
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
      {t("public.sponsored")}
    </span>
  );
}
