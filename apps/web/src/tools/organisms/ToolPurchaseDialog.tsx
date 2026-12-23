"use client";

import { getToolPurchaseOptions } from "@/actions/tools/getToolPurchaseOptions";
import { payToolPurchase } from "@/actions/tools/payToolPurchase";
import { startToolPurchase } from "@/actions/tools/startToolPurchase";
import PaymentMethodSelector, {
  type PayChoice,
  type ShopPaymentStartResult,
} from "@/components/organisms/PaymentMethodSelector";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { actionUnreachable } from "@/utils/actionUnreachable";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { formatDateTime } from "@abonten/core/i18n/format";
import { formatMoney } from "@abonten/core/money/formatMoney";
import { toMajor } from "@abonten/core/money/money";
import type { ToolPurchaseKind } from "@abonten/types/toolsType";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { toolKeys } from "../toolKeys";
import { TOOLS_PURCHASES_PATH } from "../toolPaths";

/**
 * Buying a paid tool (BT4, pay per use): an update's boost or featuring a
 * shop. Picks a length from the market's tiers (priced by the server, never
 * here), then pays through the ordinary payment step. The first press of
 * Pay starts the purchase; a later press pays the same one, so a second
 * press never buys twice. Nothing renews.
 */
export default function ToolPurchaseDialog({
  open,
  onOpenChange,
  kind,
  subjectId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: ToolPurchaseKind;
  subjectId: string;
}) {
  const t = useTranslations("tools");
  const locale = useLocale();
  const qc = useQueryClient();
  const [tierId, setTierId] = useState<number | null>(null);
  const [purchaseId, setPurchaseId] = useState<string | null>(null);

  // A new opening is a new purchase (one left unpaid lapses on its own).
  useEffect(() => {
    if (!open) {
      setTierId(null);
      setPurchaseId(null);
    }
  }, [open]);

  const options = useQuery({
    queryKey: toolKeys.purchaseOptions(kind, subjectId),
    enabled: open,
    queryFn: async () =>
      answerOrThrow(await getToolPurchaseOptions({ kind, subjectId })),
  });
  const res = options.data;
  const data = res?.status === 200 ? res.data : null;
  const tier =
    data?.tiers.find((x) => x.id === tierId) ?? data?.tiers[0] ?? null;

  const start = async (choice: PayChoice): Promise<ShopPaymentStartResult> => {
    if (purchaseId) {
      return payToolPurchase({ purchaseId, ...choice }).catch(
        actionUnreachable,
      );
    }
    if (!tier) return { status: 400, message: t("purchase.noTiers") };
    const started = await startToolPurchase({
      kind,
      subjectId,
      tierId: tier.id,
      ...choice,
    }).catch(actionUnreachable);
    if (started.status === 200) setPurchaseId(started.data.purchaseId);
    return started;
  };

  const title =
    kind === "announcement_boost"
      ? t("purchase.boostTitle")
      : t("purchase.featureTitle");
  const intro =
    kind === "announcement_boost"
      ? t("purchase.boostBody")
      : t("purchase.featureBody");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{intro}</DialogDescription>
        </DialogHeader>

        {options.isPending ? (
          <div className="space-y-3">
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-14 w-full rounded-xl" />
          </div>
        ) : !data ? (
          <div className="space-y-3 py-4 text-center text-sm text-muted-foreground">
            <p>
              {(res && res.status !== 200 ? res.message : null) ||
                t("purchase.couldNotLoad")}
            </p>
            <button
              type="button"
              className="font-medium underline"
              onClick={() => void options.refetch()}
            >
              {t("tryAgain")}
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            <p className="truncate text-sm font-medium">{data.subjectTitle}</p>
            {data.activeUntil ? (
              <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
                {t("purchase.activeUntil", {
                  when: formatDateTime(data.activeUntil, locale),
                })}
              </p>
            ) : null}

            {!data.purchasable ? (
              <p className="text-sm text-muted-foreground">
                {t("purchase.notPurchasable")}
              </p>
            ) : data.tiers.length === 0 || !tier ? (
              <p className="text-sm text-muted-foreground">
                {t("purchase.noTiers")}
              </p>
            ) : (
              <>
                <fieldset className="space-y-2" disabled={!!purchaseId}>
                  <legend className="mb-1 text-sm font-semibold">
                    {t("purchase.chooseLength")}
                  </legend>
                  {data.tiers.map((option) => (
                    <label
                      key={option.id}
                      className={`flex cursor-pointer items-center justify-between rounded-xl border px-4 py-3 text-sm ${
                        option.id === tier.id
                          ? "border-primary bg-primary/5"
                          : "border-border"
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <input
                          type="radio"
                          name={`tool-tier-${kind}`}
                          checked={option.id === tier.id}
                          onChange={() => setTierId(option.id)}
                        />
                        {t("purchase.tierDays", { days: option.days })}
                      </span>
                      <span className="font-semibold tabular-nums">
                        {formatMoney(
                          {
                            amountMinor: option.priceMinor,
                            currency: option.currency,
                          },
                          { locale },
                        )}
                      </span>
                    </label>
                  ))}
                </fieldset>
                <p className="text-xs text-muted-foreground">
                  {t("purchase.paysOnce")}
                </p>
                <PaymentMethodSelector
                  key={tier.id}
                  kind="tool"
                  toolKind={kind}
                  subjectId={subjectId}
                  amount={toMajor({
                    amountMinor: tier.priceMinor,
                    currency: tier.currency,
                  })}
                  currency={tier.currency}
                  start={start}
                  orderHref={TOOLS_PURCHASES_PATH}
                  succeededMessage={
                    kind === "announcement_boost"
                      ? t("purchase.boostPaid")
                      : t("purchase.featurePaid")
                  }
                  onPurchaseSucceeded={() => {
                    void qc.invalidateQueries({ queryKey: toolKeys.all });
                  }}
                />
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
