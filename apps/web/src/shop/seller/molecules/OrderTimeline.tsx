"use client";

import { formatDateTimeIn } from "@abonten/core/i18n/format";
import type { ShopOrderHistoryEntry } from "@abonten/types/shopType";
import { useLocale, useTranslations } from "next-intl";

const KNOWN = new Set([
  "created",
  "paid",
  "accepted",
  "ready",
  "out_for_delivery",
  "completed",
  "declined",
  "cancelled",
  "expired",
  "refund_planned",
  "refund_requested",
  "refunded",
  "refund_failed",
  "refund_retry",
  "refund_done_by_hand",
  "problem_reported",
  "problem_resolved",
]);

/** Every step of the order, with when it happened and who did it. */
export default function OrderTimeline({
  history,
  timeZone,
}: {
  history: ShopOrderHistoryEntry[];
  /** The shop's zone: the steps are read on its clock. */
  timeZone: string;
}) {
  const t = useTranslations("shopSeller");
  const locale = useLocale();
  if (history.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className="font-semibold">{t("order.history")}</h2>
      <ol className="space-y-2 border-l border-border pl-4">
        {history.map((entry, index) => (
          <li
            key={`${entry.kind}-${entry.at}-${index}`}
            className="relative text-sm"
          >
            <span
              aria-hidden
              className="absolute -left-[1.3rem] top-1.5 h-2 w-2 rounded-full bg-primary"
            />
            <p className="font-medium">
              {KNOWN.has(entry.kind)
                ? t(`history.${entry.kind}`)
                : t("history.other")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("history.when", {
                when: formatDateTimeIn(entry.at, locale, timeZone),
                by: t(`historyBy.${entry.by}`),
              })}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
