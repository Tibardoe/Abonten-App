"use client";

import { getSellerShopHome } from "@/actions/shop/getSellerShopHome";
import { getToolsOverview } from "@/actions/tools/getToolsOverview";
import { listToolPurchases } from "@/actions/tools/listToolPurchases";
import { payToolPurchase } from "@/actions/tools/payToolPurchase";
import verifyPaystackPayment from "@/actions/verifyPaystackPayment";
import PaymentMethodSelector, {
  type PayChoice,
} from "@/components/organisms/PaymentMethodSelector";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionTitle } from "@/components/ui/typography";
import { useToast } from "@/hooks/useToast";
import { actionUnreachable } from "@/utils/actionUnreachable";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { formatDateTime } from "@abonten/core/i18n/format";
import { toMajor } from "@abonten/core/money/money";
import type { ToolPurchaseView } from "@abonten/types/toolsType";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { IoStarOutline } from "react-icons/io5";
import ToolPurchaseRow from "../molecules/ToolPurchaseRow";
import { toolKeys } from "../toolKeys";
import { TOOLS_PURCHASES_PATH } from "../toolPaths";
import ToolPurchaseDialog from "./ToolPurchaseDialog";

/**
 * Tools › Boosts and featured shops (docs/architecture/business-tools.md):
 * every paid tool the account bought, featuring one of its shops,
 * and paying one still waiting. Back from a provider's hosted page
 * (?purchase=…&attempt=…) the payment is confirmed here, once.
 */
export default function ToolPurchasesView() {
  const t = useTranslations("tools");
  const locale = useLocale();
  const toast = useToast();
  const qc = useQueryClient();
  const params = useSearchParams();
  const returnedAttempt = params.get("attempt");
  const [featuring, setFeaturing] = useState<string | null>(null);
  const [paying, setPaying] = useState<ToolPurchaseView | null>(null);

  const purchases = useQuery({
    queryKey: toolKeys.purchases(),
    queryFn: async () => answerOrThrow(await listToolPurchases()),
  });
  const overview = useQuery({
    queryKey: toolKeys.overview(),
    queryFn: async () => answerOrThrow(await getToolsOverview()),
  });
  const tools = overview.data?.status === 200 ? overview.data.data.tools : [];
  const canFeature = tools.some(
    (card) => card.id === "shop_feature" && card.state !== "off",
  );
  const shops = useQuery({
    queryKey: toolKeys.ownShops(),
    enabled: canFeature,
    queryFn: async () => answerOrThrow(await getSellerShopHome()),
  });
  const ownShops =
    shops.data?.status === 200
      ? shops.data.data.shops.filter((shop) => shop.status !== "closed")
      : [];

  // Back from the provider's page: confirm that payment once.
  const verified = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per return from the provider.
  useEffect(() => {
    if (!returnedAttempt || verified.current) return;
    verified.current = true;
    void verifyPaystackPayment(returnedAttempt)
      .then((res) => {
        if (res.status === 200) toast.success(t("purchases.paymentReceived"));
        else if (res.status === 202)
          toast.info(t("purchases.paymentStillConfirming"));
        else if (res.message) toast.error(res.message);
      })
      .catch(actionUnreachable)
      .finally(() => {
        void qc.invalidateQueries({ queryKey: toolKeys.all });
      });
  }, [returnedAttempt]);

  const payAgain = async (choice: PayChoice) =>
    paying
      ? payToolPurchase({ purchaseId: paying.id, ...choice }).catch(
          actionUnreachable,
        )
      : { status: 400, message: t("purchases.couldNotPay") };

  const list = purchases.data;
  return (
    <div className="space-y-8">
      {canFeature ? (
        <section className="space-y-3 rounded-2xl border border-border bg-card p-4 text-card-foreground md:p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <IoStarOutline aria-hidden className="text-xl" />
            </span>
            <div className="space-y-1">
              <h2 className="font-semibold">{t("purchases.featureTitle")}</h2>
              <p className="text-sm text-muted-foreground">
                {t("purchases.featureBody")}
              </p>
            </div>
          </div>
          {shops.isPending ? (
            <Skeleton className="h-12 w-full rounded-xl" />
          ) : ownShops.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t.rich("purchases.noShopYet", {
                link: (chunks) => (
                  <Link
                    href="/manage/shop"
                    className="font-medium text-primary underline"
                  >
                    {chunks}
                  </Link>
                ),
              })}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {ownShops.map((shop) => (
                <li
                  key={shop.id}
                  className="flex items-center justify-between gap-3 py-2"
                >
                  <span className="min-w-0 truncate text-sm font-medium">
                    {shop.name}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setFeaturing(shop.id)}
                  >
                    {t("purchases.feature")}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <section className="space-y-3">
        <SectionTitle>{t("purchases.historyTitle")}</SectionTitle>
        {purchases.isPending ? (
          <div className="space-y-2">
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </div>
        ) : purchases.isError || !list || list.status !== 200 ? (
          <div className="space-y-3 py-6 text-center text-muted-foreground">
            <p>
              {(list && list.status !== 200 ? list.message : null) ||
                t("purchases.couldNotLoad")}
            </p>
            <button
              type="button"
              className="font-medium underline"
              onClick={() => void purchases.refetch()}
            >
              {t("tryAgain")}
            </button>
          </div>
        ) : list.data.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {t("purchases.none")}
          </p>
        ) : (
          <ul className="space-y-3">
            {list.data.map((purchase) => (
              <ToolPurchaseRow
                key={purchase.id}
                purchase={purchase}
                onPay={() => setPaying(purchase)}
              />
            ))}
          </ul>
        )}
      </section>

      {featuring ? (
        <ToolPurchaseDialog
          open
          onOpenChange={(open) => {
            if (!open) setFeaturing(null);
          }}
          kind="shop_feature"
          subjectId={featuring}
        />
      ) : null}

      {paying ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setPaying(null);
          }}
        >
          <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{t("purchases.payTitle")}</DialogTitle>
              <DialogDescription>
                {t("purchases.payBody", {
                  days: paying.days,
                  title: paying.subjectTitle,
                })}
              </DialogDescription>
            </DialogHeader>
            <p className="text-xs text-muted-foreground">
              {t("purchases.startedAt", {
                when: formatDateTime(paying.createdAt, locale),
              })}
            </p>
            <PaymentMethodSelector
              kind="tool"
              toolKind={paying.kind}
              subjectId={paying.subjectId}
              amount={toMajor({
                amountMinor: paying.amountMinor,
                currency: paying.currency,
              })}
              currency={paying.currency}
              start={payAgain}
              orderHref={TOOLS_PURCHASES_PATH}
              succeededMessage={
                paying.kind === "announcement_boost"
                  ? t("purchase.boostPaid")
                  : t("purchase.featurePaid")
              }
              onPurchaseSucceeded={() => {
                void qc.invalidateQueries({ queryKey: toolKeys.all });
              }}
            />
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
