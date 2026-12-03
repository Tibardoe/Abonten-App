"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import PostInput from "../atoms/PostInput";

// Book directly with the organizer (docs/architecture/book-directly.md): the
// link people book on and the lowest price, shown on Abonten. Used by the
// create form and the ticket editor of an existing event.
export default function BookDirectlyFields({
  url,
  priceFrom,
  onUrlChange,
  onPriceFromChange,
  currency,
  problem,
}: {
  url: string;
  priceFrom: string;
  onUrlChange: (value: string) => void;
  onPriceFromChange: (value: string) => void;
  /** The event's currency code, shown beside the price. */
  currency?: string | null;
  /** A message to show under the fields, already in the reader's language. */
  problem?: string | null;
}) {
  const t = useTranslations("common");
  const urlId = useId();
  const priceId = useId();

  return (
    <div className="space-y-4 rounded-lg border border-border p-3">
      <p className="text-xs text-muted-foreground">{t("bookDirectlyHint")}</p>

      <div className="space-y-1.5">
        <label htmlFor={urlId} className="block text-sm font-medium">
          {t("bookingLink")}
        </label>
        <PostInput
          id={urlId}
          type="url"
          inputMode="url"
          autoComplete="url"
          inputPlaceholder={t("bookingLinkPlaceholder")}
          value={url}
          onChange={(e) => onUrlChange(e.target.value)}
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor={priceId} className="block text-sm font-medium">
          {currency
            ? t("bookingPriceFromIn", { currency })
            : t("bookingPriceFrom")}
        </label>
        <PostInput
          id={priceId}
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          inputPlaceholder="0"
          value={priceFrom}
          onChange={(e) => onPriceFromChange(e.target.value)}
        />
        <span className="block text-xs text-muted-foreground">
          {t("bookingPriceFromHint")}
        </span>
      </div>

      {problem ? (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
