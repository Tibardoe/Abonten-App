import { cn } from "@/components/lib/utils";
import { Button } from "@/components/ui/button";
import { formatDateTimeIn } from "@abonten/core/i18n/format";
import { formatMoney } from "@abonten/core/money/formatMoney";
import type {
  ToolPurchaseStatus,
  ToolPurchaseView,
} from "@abonten/types/toolsType";
import { useLocale, useTranslations } from "next-intl";

const STATUS_TONE: Record<ToolPurchaseStatus, string> = {
  pending_payment: "bg-warning/15 text-warning",
  paid: "bg-success/15 text-success",
  expired: "bg-muted text-muted-foreground",
  cancelled: "bg-muted text-muted-foreground",
  refunded: "bg-muted text-muted-foreground",
};

/** One paid tool the account bought: what, for how long, what it cost. */
export default function ToolPurchaseRow({
  purchase,
  onPay,
}: {
  purchase: ToolPurchaseView;
  onPay: () => void;
}) {
  const t = useTranslations("tools");
  const locale = useLocale();
  const now = Date.now();
  const running =
    purchase.status === "paid" &&
    !!purchase.startsAt &&
    !!purchase.endsAt &&
    new Date(purchase.startsAt).getTime() <= now &&
    new Date(purchase.endsAt).getTime() > now;
  const queued =
    purchase.status === "paid" &&
    !!purchase.startsAt &&
    new Date(purchase.startsAt).getTime() > now;
  const ended =
    purchase.status === "paid" &&
    !!purchase.endsAt &&
    new Date(purchase.endsAt).getTime() <= now;
  // An unpaid purchase can be paid until it lapses; after that the sweep
  // marks it expired, and paying would only be refused.
  const payable =
    purchase.status === "pending_payment" &&
    new Date(purchase.expiresAt).getTime() > now;
  // Between the hold running out and the sweep (every 2 minutes) the row is
  // still pending: show it as it will be, not "Waiting for payment".
  const shownStatus: ToolPurchaseStatus =
    purchase.status === "pending_payment" && !payable
      ? "expired"
      : purchase.status;
  const refundUnderway = ["planned", "requesting", "requested"].includes(
    purchase.refundStatus,
  );

  return (
    <li className="space-y-2 rounded-xl border border-border bg-card p-4 text-card-foreground">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">
            {t(`purchases.kind.${purchase.kind}`)}
          </p>
          <p className="truncate font-medium">{purchase.subjectTitle}</p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium",
            ended ? STATUS_TONE.expired : STATUS_TONE[shownStatus],
          )}
        >
          {running
            ? t("purchases.status.running")
            : queued
              ? t("purchases.status.queued")
              : ended
                ? t("purchases.status.ended")
                : t(`purchases.status.${shownStatus}`)}
        </span>
      </div>
      <p className="text-sm">
        {t("purchases.summary", {
          days: purchase.days,
          price: formatMoney(
            { amountMinor: purchase.amountMinor, currency: purchase.currency },
            { locale },
          ),
        })}
      </p>
      {purchase.startsAt && purchase.endsAt ? (
        <p className="text-sm text-muted-foreground">
          {t("purchases.window", {
            from: formatDateTimeIn(
              purchase.startsAt,
              locale,
              purchase.timezone,
            ),
            to: formatDateTimeIn(purchase.endsAt, locale, purchase.timezone),
          })}
        </p>
      ) : null}
      {refundUnderway ? (
        <p className="text-sm text-muted-foreground">
          {t("purchases.refundUnderway")}
        </p>
      ) : purchase.refundStatus === "failed" ? (
        <p className="text-sm text-muted-foreground">
          {t("purchases.refundDelayed")}
        </p>
      ) : null}
      {payable ? (
        <>
          <p className="text-sm text-muted-foreground">
            {t("purchases.payBy", {
              when: formatDateTimeIn(
                purchase.expiresAt,
                locale,
                purchase.timezone,
              ),
            })}
          </p>
          <Button type="button" size="sm" onClick={onPay}>
            {t("purchases.pay")}
          </Button>
        </>
      ) : purchase.status === "pending_payment" ? (
        <p className="text-sm text-muted-foreground">{t("purchases.lapsed")}</p>
      ) : null}
    </li>
  );
}
