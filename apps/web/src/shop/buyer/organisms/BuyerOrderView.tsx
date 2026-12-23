"use client";

import { cancelMyShopOrder } from "@/actions/shop/cancelMyShopOrder";
import { getMyShopOrder } from "@/actions/shop/getMyShopOrder";
import { payShopOrder } from "@/actions/shop/payShopOrder";
import { reportShopProblem } from "@/actions/shop/reportShopProblem";
import verifyPaystackPayment from "@/actions/verifyPaystackPayment";
import PaymentMethodSelector, {
  type PayChoice,
  type ShopPaymentStartResult,
} from "@/components/organisms/PaymentMethodSelector";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { SectionTitle } from "@/components/ui/typography";
import { useConfirm } from "@/hooks/useConfirm";
import { useToast } from "@/hooks/useToast";
import { actionUnreachable } from "@/utils/actionUnreachable";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { formatDateTimeIn } from "@abonten/core/i18n/format";
import { formatMoney } from "@abonten/core/money/formatMoney";
import { toMajor } from "@abonten/core/money/money";
import { SHOP_LIMITS, refundPhase } from "@abonten/core/shop/rules";
import type { ShopBuyerOrder } from "@abonten/types/shopType";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import OrderStatusBadge from "../atoms/OrderStatusBadge";
import OrderProgress from "../molecules/OrderProgress";
import OrderTotals from "../molecules/OrderTotals";
import PickupCodeCard from "../molecules/PickupCodeCard";
import { shopHref, shopPhotoSrc } from "../shopImages";

type Envelope = { status: number; message?: string; data?: ShopBuyerOrder };

// One of the buyer's orders (docs/architecture/shop.md): where it is,
// the pickup code while it can be used, what was bought and paid, paying
// an order still waiting, cancelling before the seller accepts, and
// reporting a problem. Back from a hosted payment page (?attempt=…) the
// payment is confirmed here, as on a plan's page.
export default function BuyerOrderView({ code }: { code: string }) {
  const t = useTranslations("shop");
  const locale = useLocale();
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const params = useSearchParams();
  const returnedAttempt = params.get("attempt");
  const key = ["shop", "order", code];

  const query = useQuery({
    queryKey: key,
    queryFn: async (): Promise<Envelope> =>
      answerOrThrow(await getMyShopOrder({ code })),
    // An order under way moves on as the seller acts: look again now and
    // then while the page is open.
    refetchInterval: (q) => {
      const status = q.state.data?.data?.status;
      return status === "paid" ||
        status === "accepted" ||
        status === "ready" ||
        status === "out_for_delivery"
        ? 30_000
        : false;
    },
  });
  const order = query.data?.data;

  // Back from the provider's page: confirm that payment once.
  const verified = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per return from the provider.
  useEffect(() => {
    if (!returnedAttempt || verified.current) return;
    verified.current = true;
    void verifyPaystackPayment(returnedAttempt)
      .then((res) => {
        if (res.status === 200) toast.success(t("paymentReceived"));
        else if (res.status === 202) toast.info(t("paymentStillConfirming"));
        else if (res.message) toast.error(res.message);
      })
      .catch(actionUnreachable)
      .finally(() => {
        void qc.invalidateQueries({ queryKey: key });
        void qc.invalidateQueries({ queryKey: ["shop", "orders"] });
      });
  }, [returnedAttempt]);

  const [problemOpen, setProblemOpen] = useState(false);

  const cancel = useMutation({
    mutationFn: async () =>
      cancelMyShopOrder({ code }).catch(actionUnreachable),
    onSuccess: (res) => {
      if (res.status === 200 && "data" in res && res.data) {
        qc.setQueryData(key, { status: 200, data: res.data });
        void qc.invalidateQueries({ queryKey: ["shop", "orders"] });
        toast.success(t("orderCancelled"));
      } else {
        toast.error(res.message ?? t("couldNotCancel"));
      }
    },
  });

  if (query.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-48 w-full rounded-2xl" />
      </div>
    );
  }
  if (query.isError || !order) {
    return (
      <div className="space-y-3 py-6 text-center text-muted-foreground">
        <p>
          {query.data?.message ||
            (query.isError ? query.error.message : "") ||
            t("couldNotLoad")}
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

  const say = (amountMinor: number) =>
    formatMoney({ amountMinor, currency: order.currency }, { locale });
  const when = (value: string | null) =>
    value ? formatDateTimeIn(value, locale, order.timezone) : "";
  const payable =
    order.status === "pending_payment" &&
    new Date(order.expiresAt).getTime() > Date.now();

  const askCancel = async () => {
    const ok = await confirm({
      title: t("cancelTitle"),
      message:
        order.status === "pending_payment"
          ? t("cancelBodyUnpaid")
          : t("cancelBodyPaid", { amount: say(order.totalMinor) }),
      confirmLabel: t("cancelOrder"),
      cancelLabel: t("keepOrder"),
    });
    if (ok) cancel.mutate();
  };

  const startPay = async (
    choice: PayChoice,
  ): Promise<ShopPaymentStartResult> => {
    const res = await payShopOrder({ code: order.code, ...choice }).catch(
      actionUnreachable,
    );
    if (res.status !== 200 || !("data" in res) || !res.data) {
      return { status: res.status, message: res.message };
    }
    return {
      status: 200,
      data: { attemptId: res.data.attemptId, payment: res.data.payment },
    };
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="space-y-4 rounded-2xl border border-border p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 className="text-lg font-semibold text-balance">
              <Link href={shopHref(order.shopSlug)} className="hover:underline">
                {order.shopName}
              </Link>
            </h2>
            <p className="text-sm text-muted-foreground">
              {t("placedOn", { date: when(order.createdAt) })}
            </p>
          </div>
          <OrderStatusBadge
            status={order.status}
            refundStatus={order.refundStatus}
          />
        </div>
        <OrderProgress status={order.status} fulfilment={order.fulfilment} />
        <StatusLine order={order} when={when} say={say} />
      </section>

      {payable ? (
        <section className="space-y-3 rounded-2xl border border-border p-5">
          <SectionTitle>{t("payNowTitle")}</SectionTitle>
          <p className="text-sm text-muted-foreground">
            {t("payBy", { time: when(order.expiresAt) })}
          </p>
          <PaymentMethodSelector
            kind="shop-order"
            shopId={order.shopId}
            amount={toMajor({
              amountMinor: order.totalMinor,
              currency: order.currency,
            })}
            currency={order.currency}
            start={startPay}
            succeededMessage={t("paymentReceivedForYourOrder")}
            onPurchaseSucceeded={() => {
              void qc.invalidateQueries({ queryKey: key });
            }}
          />
        </section>
      ) : null}

      {order.pickupCode ? <PickupCodeCard code={order.pickupCode} /> : null}

      {order.fulfilment === "pickup" ? (
        <section className="space-y-2 rounded-2xl border border-border p-5">
          <SectionTitle>{t("pickupWhere")}</SectionTitle>
          {order.eventTitle ? (
            <p className="text-sm">
              {t("pickupAtEvent", { event: order.eventTitle })}
            </p>
          ) : null}
          {order.pickupAddress ? (
            <p className="text-sm">{order.pickupAddress}</p>
          ) : null}
          {order.pickupInstructions ? (
            <p className="text-sm text-muted-foreground">
              {order.pickupInstructions}
            </p>
          ) : null}
          {!order.eventTitle &&
          !order.pickupAddress &&
          !order.pickupInstructions ? (
            <p className="text-sm text-muted-foreground">
              {t("pickupFromSeller")}
            </p>
          ) : null}
        </section>
      ) : (
        <section className="space-y-2 rounded-2xl border border-border p-5">
          <SectionTitle>{t("deliveryTo")}</SectionTitle>
          {order.deliveryAddress ? (
            <p className="whitespace-pre-line text-sm">
              {order.deliveryAddress}
            </p>
          ) : null}
          {order.deliveryPhone ? (
            <p className="text-sm text-muted-foreground">
              {t("deliveryPhoneShown", { phone: order.deliveryPhone })}
            </p>
          ) : null}
          {order.deliveryNote ? (
            <p className="text-sm text-muted-foreground">
              {order.deliveryNote}
            </p>
          ) : null}
        </section>
      )}

      <section className="space-y-3 rounded-2xl border border-border p-5">
        <SectionTitle>{t("itemsHeading")}</SectionTitle>
        <ul className="divide-y divide-border">
          {order.lines.map((line) => (
            <li key={line.id} className="flex gap-3 py-3">
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-muted">
                <Image
                  src={shopPhotoSrc(line.photo, 48, 48)}
                  alt=""
                  fill
                  sizes="48px"
                  className="object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{line.name}</p>
                {line.optionName ? (
                  <p className="truncate text-xs text-muted-foreground">
                    {line.optionName}
                  </p>
                ) : null}
                <p className="text-xs text-muted-foreground">
                  {t("lineQuantity", {
                    quantity: line.quantity,
                    price: say(line.unitPriceMinor),
                  })}
                </p>
              </div>
              <p className="shrink-0 text-sm font-medium tabular-nums">
                {say(line.lineTotalMinor)}
              </p>
            </li>
          ))}
        </ul>
        <OrderTotals
          currency={order.currency}
          subtotalMinor={order.subtotalMinor}
          deliveryFeeMinor={order.deliveryFeeMinor}
          serviceFeeMinor={order.serviceFeeMinor}
          totalMinor={order.totalMinor}
          delivery={order.fulfilment === "delivery"}
        />
        {order.buyerNote ? (
          <div className="border-t border-border pt-3 text-sm">
            <p className="font-medium">{t("yourNote")}</p>
            <p className="whitespace-pre-line text-muted-foreground">
              {order.buyerNote}
            </p>
          </div>
        ) : null}
        <p className="text-xs text-muted-foreground">
          {t("orderCodeLine", { code: order.code })}
        </p>
      </section>

      {order.problemReportedAt ? (
        <section className="space-y-1 rounded-2xl border border-border p-5 text-sm">
          <p>
            {t("problemReportedOn", { date: when(order.problemReportedAt) })}
          </p>
          {order.problemResolution === "refunded" ? (
            <p className="text-muted-foreground">
              {t("problemResolvedRefunded")}
            </p>
          ) : order.problemResolution === "dismissed" ? (
            <p className="text-muted-foreground">
              {t("problemResolvedDismissed")}
            </p>
          ) : (
            <p className="text-muted-foreground">{t("problemUnderReview")}</p>
          )}
        </section>
      ) : null}

      {order.canCancel || order.canReportProblem ? (
        <section className="flex flex-wrap gap-4 text-sm">
          {order.canCancel ? (
            <button
              type="button"
              disabled={cancel.isPending}
              onClick={() => void askCancel()}
              className="font-medium text-destructive underline disabled:opacity-50"
            >
              {t("cancelOrder")}
            </button>
          ) : null}
          {order.canReportProblem ? (
            <button
              type="button"
              onClick={() => setProblemOpen(true)}
              className="font-medium underline"
            >
              {t("reportProblem")}
            </button>
          ) : null}
        </section>
      ) : null}

      <ProblemDialog
        open={problemOpen}
        onOpenChange={setProblemOpen}
        code={order.code}
        onReported={(updated) => {
          qc.setQueryData(key, { status: 200, data: updated });
        }}
      />
    </div>
  );
}

function StatusLine({
  order,
  when,
  say,
}: {
  order: ShopBuyerOrder;
  when: (value: string | null) => string;
  say: (minor: number) => string;
}) {
  const t = useTranslations("shop");
  const refund = refundPhase(order.refundStatus);
  switch (order.status) {
    case "pending_payment":
      return null;
    case "paid":
      return (
        <p className="text-sm">
          {order.acceptBy
            ? t("waitingForShopUntil", { time: when(order.acceptBy) })
            : t("waitingForShop")}
        </p>
      );
    case "accepted":
      return (
        <p className="text-sm">
          {order.fulfilment === "pickup"
            ? t("acceptedPickup")
            : t("acceptedDelivery")}
        </p>
      );
    case "ready":
      return <p className="text-sm">{t("readyToCollect")}</p>;
    case "out_for_delivery":
      return <p className="text-sm">{t("onItsWay")}</p>;
    case "completed":
      return (
        <p className="text-sm">
          {t("completedOn", { date: when(order.completedAt) })}
        </p>
      );
    case "expired":
      return <p className="text-sm">{t("expiredBody")}</p>;
    default:
      return (
        <div className="space-y-1 text-sm">
          <p>{t("cancelledOn", { date: when(order.cancelledAt) })}</p>
          {order.cancelReason ? (
            <p className="text-muted-foreground">
              {t(`cancelReason.${order.cancelReason}`)}
            </p>
          ) : null}
          {order.cancelNote ? (
            <p className="text-muted-foreground">{order.cancelNote}</p>
          ) : null}
          {refund === "done" ? (
            <p className="text-muted-foreground">
              {t("refundDone", { amount: say(order.totalMinor) })}
            </p>
          ) : refund === "pending" ? (
            <p className="text-muted-foreground">
              {t("refundOnItsWay", { amount: say(order.totalMinor) })}
            </p>
          ) : refund === "problem" ? (
            <p className="text-muted-foreground">{t("refundProblem")}</p>
          ) : null}
        </div>
      );
  }
}

function ProblemDialog({
  open,
  onOpenChange,
  code,
  onReported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  code: string;
  onReported: (order: ShopBuyerOrder) => void;
}) {
  const t = useTranslations("shop");
  const toast = useToast();
  const noteId = useId();
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);

  const send = async () => {
    setSending(true);
    const res = await reportShopProblem({ code, note: note.trim() }).catch(
      actionUnreachable,
    );
    setSending(false);
    if (res.status === 200 && "data" in res && res.data) {
      onReported(res.data);
      toast.success(t("problemReported"));
      setNote("");
      onOpenChange(false);
      return;
    }
    toast.error(res.message ?? t("couldNotSend"));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("reportProblemTitle")}</DialogTitle>
          <DialogDescription>{t("reportProblemBody")}</DialogDescription>
        </DialogHeader>
        <label htmlFor={noteId} className="sr-only">
          {t("reportProblemLabel")}
        </label>
        <Textarea
          id={noteId}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={5}
          maxLength={SHOP_LIMITS.problemNoteMax}
          placeholder={t("reportProblemPlaceholder")}
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("close")}
          </Button>
          <Button
            disabled={sending || note.trim().length < 5}
            onClick={() => void send()}
          >
            {sending ? t("sending") : t("send")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
