import { useSession } from "@/auth/SessionProvider";
import { QrCode } from "@/components/QrCode";
import {
  EmailRequiredCard,
  useNeedsEmailToPay,
} from "@/components/account/EmailRequiredCard";
import { AppHeader } from "@/components/app/AppHeader";
import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import {
  PaymentChoiceList,
  usePaymentChoice,
} from "@/features/checkout/usePaymentChoice";
import {
  OrderProgress,
  OrderStatusBadge,
} from "@/features/shop/buyer/OrderBits";
import { useSayMoney } from "@/features/shop/buyer/shopBits";
import {
  forgetPaymentAttempt,
  lastPaymentAttempt,
  openShopPayment,
  takeHandedPayment,
} from "@/features/shop/buyer/shopPayment";
import {
  useCancelShopOrder,
  useMyShopOrder,
  usePayShopOrder,
  useReportShopProblem,
} from "@/features/shop/buyer/useShop";
import { api } from "@/lib/api";
import { useQueryView } from "@/lib/useQueryView";
import type { ShopPaymentStart } from "@abonten/api-client";
import { formatDateTimeIn } from "@abonten/core/i18n/format";
import { formatMoney } from "@abonten/core/money/formatMoney";
import { refundPhase } from "@abonten/core/shop/rules";
import type {
  ShopBuyerOrder,
  ShopCancelReason,
  ShopRefundStatus,
} from "@abonten/types/shopType";
import {
  AppText,
  Button,
  EmptyState,
  Field,
  Icon,
  Input,
  type IoniconName,
  KeyboardAwareScrollView,
  Refresher,
  Sheet,
  Spinner,
  useToast,
} from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Alert, Pressable, View } from "react-native";

// One shop order for its buyer (docs/architecture/shop.md): where it
// is, what is in it and what it cost, the pickup code once the order is
// paid, and what the buyer may do now (pay, cancel, report a problem). A
// payment the cart just started is handed over here and opened on top, so
// coming back from it lands on this order, which then reads itself again.

const CANCEL_KEY = {
  buyer_changed_mind: "cancelReason.buyer_changed_mind",
  out_of_stock: "cancelReason.out_of_stock",
  cannot_fulfil: "cancelReason.cannot_fulfil",
  not_collected: "cancelReason.not_collected",
  not_accepted: "cancelReason.not_accepted",
  shop_closed: "cancelReason.shop_closed",
  problem_refund: "cancelReason.problem_refund",
  staff: "cancelReason.staff",
  unpaid: "cancelReason.unpaid",
  other: "cancelReason.other",
} as const satisfies Record<ShopCancelReason, string>;

const REFUND_KEY = {
  none: "refundStatus.none",
  planned: "refundStatus.planned",
  requesting: "refundStatus.requesting",
  requested: "refundStatus.requested",
  refunded: "refundStatus.refunded",
  failed: "refundStatus.failed",
} as const satisfies Record<ShopRefundStatus, string>;

const CODE_RE = /^SHP-[23456789A-HJ-NP-Z]{8}$/;

function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <View className="gap-2 rounded-2xl border border-border bg-card p-4">
      <AppText variant="bodyStrong" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  );
}

function Detail({ icon, text }: { icon: IoniconName; text: string }) {
  return (
    <View className="flex-row items-start gap-2">
      <Icon name={icon} size={16} tone="muted" style={{ marginTop: 2 }} />
      <AppText variant="small" className="flex-1">
        {text}
      </AppText>
    </View>
  );
}

function Row({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <View className="flex-row items-start justify-between gap-3">
      <AppText variant={strong ? "bodyStrong" : "small"} className="flex-1">
        {label}
      </AppText>
      <AppText variant={strong ? "bodyStrong" : "small"}>{value}</AppText>
    </View>
  );
}

/** What is happening with the order now, in one sentence. */
function useStatusLine(order: ShopBuyerOrder): string {
  const t = useTranslations("shopApp");
  const { locale } = useLocale();
  const at = (v: string | null) => formatDateTimeIn(v, locale, order.timezone);
  switch (order.status) {
    case "pending_payment":
      return t("statusPendingPayment", { time: at(order.expiresAt) });
    case "paid":
      return order.acceptBy
        ? t("statusPaidAcceptBy", { time: at(order.acceptBy) })
        : t("statusPaid");
    case "accepted":
      return order.fulfilment === "pickup"
        ? t("statusAcceptedPickup")
        : t("statusAcceptedDelivery");
    case "ready":
      return t("statusReady");
    case "out_for_delivery":
      return t("statusOutForDelivery");
    case "completed":
      return t("statusCompleted", { time: at(order.completedAt) });
    case "cancelled":
      return t("statusCancelled", { time: at(order.cancelledAt) });
    case "expired":
      return t("statusExpired");
  }
}

function OrderBody({
  order,
  onRefresh,
}: {
  order: ShopBuyerOrder;
  onRefresh: () => Promise<unknown>;
}) {
  const t = useTranslations("shopApp");
  const tShop = useTranslations("shop");
  const { locale } = useLocale();
  const router = useRouter();
  const toast = useToast();
  const say = useSayMoney(order.currency);
  const needsEmail = useNeedsEmailToPay();
  const statusLine = useStatusLine(order);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (order.status !== "pending_payment") return;
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, [order.status]);
  const payable =
    order.status === "pending_payment" &&
    new Date(order.expiresAt).getTime() > now;

  const payment = usePaymentChoice(
    payable ? { kind: "shop", shopId: order.shopId } : null,
  );
  const pay = usePayShopOrder(order.code);
  const cancel = useCancelShopOrder(order.code);
  const report = useReportShopProblem(order.code);
  const [checking, setChecking] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [problemNote, setProblemNote] = useState("");
  const attemptId = lastPaymentAttempt(order.code);

  const count = order.lines.reduce((n, l) => n + l.quantity, 0);

  function open(start: ShopPaymentStart) {
    openShopPayment(router, start, {
      contextTitle: t("orderFromShop", { shop: order.shopName }),
      amountLabel: formatMoney(
        { amountMinor: start.totalMinor, currency: start.currency },
        { locale },
      ),
      successNote: t("paymentSuccessShopNote"),
      successCtaLabel: t("seeYourOrder"),
    });
  }

  async function payNow() {
    if (!payment.choice) return;
    try {
      const res = await pay.mutateAsync(payment.choice);
      if (res.status === 200) {
        open(res.data);
        return;
      }
      toast.error(t("couldNotStartThePayment"), { description: res.message });
      void onRefresh();
    } catch {
      toast.error(t("couldNotStartThePayment"), {
        description: t("checkYourConnectionAndTryAgain"),
      });
    }
  }

  async function checkPayment() {
    if (!attemptId) return;
    setChecking(true);
    try {
      const res = await api.payments.verify(attemptId);
      if (res.status === 200) {
        toast.success(t("paymentReceived"));
      } else if (res.status === 202) {
        toast.info(t("paymentStillBeingConfirmed"));
      } else {
        forgetPaymentAttempt(order.code);
        toast.info(t("paymentNotReceived"), {
          description: "message" in res ? res.message : undefined,
        });
      }
    } catch {
      toast.error(t("couldNotCheckThePayment"), {
        description: t("checkYourConnectionAndTryAgain"),
      });
    } finally {
      setChecking(false);
      void onRefresh();
    }
  }

  function confirmCancel() {
    Alert.alert(
      t("cancelThisOrder"),
      order.status === "paid"
        ? t("cancelThisOrderPaidBody")
        : t("cancelThisOrderUnpaidBody"),
      [
        { text: t("keepOrder"), style: "cancel" },
        {
          text: t("cancelOrder"),
          style: "destructive",
          onPress: async () => {
            try {
              const res = await cancel.mutateAsync();
              if (res.status === 200) {
                toast.success(t("orderCancelled"));
              } else {
                toast.error(t("couldNotCancelTheOrder"), {
                  description: res.message,
                });
                void onRefresh();
              }
            } catch {
              toast.error(t("couldNotCancelTheOrder"), {
                description: t("checkYourConnectionAndTryAgain"),
              });
            }
          },
        },
      ],
    );
  }

  async function sendProblem() {
    const note = problemNote.trim();
    if (note.length < 5) return;
    try {
      const res = await report.mutateAsync(note);
      if (res.status === 200) {
        setReportOpen(false);
        setProblemNote("");
        toast.success(t("problemReported"), {
          description: t("problemReportedBody"),
        });
      } else {
        toast.error(t("couldNotReportTheProblem"), {
          description: res.message,
        });
      }
    } catch {
      toast.error(t("couldNotReportTheProblem"), {
        description: t("checkYourConnectionAndTryAgain"),
      });
    }
  }

  const phase = refundPhase(order.refundStatus);

  return (
    <>
      <KeyboardAwareScrollView
        className="flex-1"
        contentContainerClassName="gap-4 p-4 pb-10"
        keyboardShouldPersistTaps="handled"
        refreshControl={<Refresher onRefresh={onRefresh} />}
      >
        <View className="gap-2">
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={t("openShop", { shop: order.shopName })}
            onPress={() =>
              router.push({
                pathname: "/(app)/shop/[slug]",
                params: { slug: order.shopSlug },
              })
            }
            className="flex-row items-center gap-1 self-start active:opacity-60"
          >
            <AppText variant="sectionHeading">{order.shopName}</AppText>
            <Icon name="chevron-forward" size={16} tone="muted" />
          </Pressable>
          <View className="flex-row flex-wrap items-center gap-2">
            <OrderStatusBadge status={order.status} />
            <AppText variant="meta">
              {t("placedOn", {
                date: formatDateTimeIn(order.createdAt, locale, order.timezone),
              })}
            </AppText>
          </View>
          <AppText variant="body">{statusLine}</AppText>
        </View>

        <OrderProgress status={order.status} fulfilment={order.fulfilment} />

        {order.pickupCode ? (
          <View className="items-center gap-3 rounded-2xl border border-border bg-card p-5">
            <AppText variant="overline" tone="muted">
              {t("pickupCode")}
            </AppText>
            <AppText
              variant="hero"
              className="tracking-[6px]"
              accessibilityLabel={t("pickupCodeSpoken", {
                code: order.pickupCode.split("").join(" "),
              })}
            >
              {order.pickupCode}
            </AppText>
            <View className="rounded-xl bg-white p-3">
              <QrCode
                value={order.pickupCode}
                size={168}
                accessibilityLabel={t("pickupCodeQr")}
              />
            </View>
            <AppText variant="small" tone="muted" className="text-center">
              {t("pickupCodeHint")}
            </AppText>
          </View>
        ) : null}

        {order.status === "cancelled" && order.cancelReason ? (
          <Section title={t("whyItWasCancelled")}>
            <AppText variant="small">
              {tShop(CANCEL_KEY[order.cancelReason])}
            </AppText>
            {order.cancelNote ? (
              <AppText variant="small" tone="muted">
                {order.cancelNote}
              </AppText>
            ) : null}
          </Section>
        ) : null}

        {phase !== "none" ? (
          <Section title={tShop(REFUND_KEY[order.refundStatus])}>
            <AppText variant="small">
              {phase === "done"
                ? t("refundDone")
                : phase === "problem"
                  ? t("refundDelayed")
                  : t("refundOnItsWay")}
            </AppText>
          </Section>
        ) : null}

        {order.problemReportedAt ? (
          <Section title={t("problemYouReported")}>
            <AppText variant="small">
              {order.problemResolution === "refunded"
                ? t("problemRefunded")
                : order.problemResolution === "dismissed"
                  ? t("problemClosed")
                  : t("problemBeingLookedAt", {
                      date: formatDateTimeIn(
                        order.problemReportedAt,
                        locale,
                        order.timezone,
                      ),
                    })}
            </AppText>
          </Section>
        ) : null}

        {order.fulfilment === "pickup" ? (
          <Section title={t("pickUp")}>
            {order.eventTitle ? (
              <Detail
                icon="ticket-outline"
                text={t("pickUpAtEvent", { event: order.eventTitle })}
              />
            ) : null}
            <Detail
              icon="location-outline"
              text={
                order.pickupAddress
                  ? t("pickupAt", { address: order.pickupAddress })
                  : t("pickupFromTheShop")
              }
            />
            {order.pickupInstructions ? (
              <Detail
                icon="information-circle-outline"
                text={order.pickupInstructions}
              />
            ) : null}
          </Section>
        ) : (
          <Section title={t("delivery")}>
            {order.deliveryAddress ? (
              <Detail icon="location-outline" text={order.deliveryAddress} />
            ) : null}
            {order.deliveryPhone ? (
              <Detail icon="call-outline" text={order.deliveryPhone} />
            ) : null}
            {order.deliveryNote ? (
              <Detail
                icon="information-circle-outline"
                text={order.deliveryNote}
              />
            ) : null}
            <AppText variant="caption" tone="muted">
              {t("deliveryIsTheShops")}
            </AppText>
          </Section>
        )}

        <Section title={t("itemsInOrder", { count })}>
          {order.lines.map((l) => (
            <Row
              key={l.id}
              label={
                l.optionName
                  ? t("lineWithOption", {
                      quantity: l.quantity,
                      name: l.name,
                      option: l.optionName,
                    })
                  : t("lineQuantity", { quantity: l.quantity, name: l.name })
              }
              value={say(l.lineTotalMinor)}
            />
          ))}
          <View className="my-1 h-px bg-border" />
          <Row label={t("subtotal")} value={say(order.subtotalMinor)} />
          {order.fulfilment === "delivery" ? (
            <Row
              label={t("deliveryFee")}
              value={
                order.deliveryFeeMinor > 0
                  ? say(order.deliveryFeeMinor)
                  : t("free")
              }
            />
          ) : null}
          <Row label={t("serviceFee")} value={say(order.serviceFeeMinor)} />
          <Row label={t("total")} value={say(order.totalMinor)} strong />
          {order.buyerNote ? (
            <AppText variant="small" tone="muted" className="pt-1">
              {t("yourNote", { note: order.buyerNote })}
            </AppText>
          ) : null}
        </Section>

        {payable ? (
          <View className="gap-3">
            {attemptId ? (
              <Button
                title={t("checkPayment")}
                variant="outline"
                leftIcon="refresh"
                loading={checking}
                onPress={() => void checkPayment()}
              />
            ) : null}
            <EmailRequiredCard purpose="promotion" />
            <AppText variant="bodyStrong" accessibilityRole="header">
              {t("howYouPay")}
            </AppText>
            <PaymentChoiceList state={payment} />
            <Button
              title={t("payTotal", { total: say(order.totalMinor) })}
              fullWidth
              loading={pay.isPending}
              disabled={!payment.choice || !payment.transacting || needsEmail}
              onPress={() => void payNow()}
            />
          </View>
        ) : null}

        {order.canReportProblem || order.canCancel ? (
          <View className="gap-2">
            {order.canReportProblem ? (
              <Button
                title={t("reportAProblem")}
                variant="outline"
                leftIcon="alert-circle-outline"
                onPress={() => setReportOpen(true)}
              />
            ) : null}
            {order.canCancel ? (
              <Button
                title={t("cancelOrder")}
                variant="ghost"
                loading={cancel.isPending}
                onPress={confirmCancel}
              />
            ) : null}
          </View>
        ) : null}

        <AppText variant="caption" tone="muted" className="text-center">
          {t("orderTitle", { code: order.code })}
        </AppText>
      </KeyboardAwareScrollView>

      <Sheet
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title={t("reportAProblem")}
        footer={
          <Button
            title={t("sendToAbonten")}
            fullWidth
            loading={report.isPending}
            disabled={problemNote.trim().length < 5}
            onPress={() => void sendProblem()}
          />
        }
      >
        <View className="gap-3">
          <AppText variant="small" tone="muted">
            {t("reportAProblemBody")}
          </AppText>
          <Field label={t("whatWentWrong")}>
            <Input
              value={problemNote}
              onChangeText={setProblemNote}
              multiline
              maxLength={1000}
              accessibilityLabel={t("whatWentWrong")}
              placeholder={t("whatWentWrongPlaceholder")}
            />
          </Field>
        </View>
      </Sheet>
    </>
  );
}

export default function ShopOrderScreen() {
  const params = useLocalSearchParams<{ code: string }>();
  const code = (params.code ?? "").toUpperCase();
  const valid = CODE_RE.test(code);
  const t = useTranslations("shopApp");
  const { locale } = useLocale();
  const router = useRouter();
  const { session } = useSession();
  const query = useMyShopOrder(valid ? code : undefined);
  const view = useQueryView(query);
  const order = query.data?.status === 200 ? query.data.data : null;

  // A payment the cart just started: open it once, on top of this screen.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !valid) return;
    opened.current = true;
    const start = takeHandedPayment(code);
    if (!start) return;
    openShopPayment(router, start, {
      contextTitle: t("orderTitle", { code }),
      amountLabel: formatMoney(
        { amountMinor: start.totalMinor, currency: start.currency },
        { locale },
      ),
      successNote: t("paymentSuccessShopNote"),
      successCtaLabel: t("seeYourOrder"),
    });
  }, [code, valid, router, t, locale]);

  useFocusEffect(
    useCallback(() => {
      if (valid && session) void query.refetch();
    }, [valid, session, query.refetch]),
  );

  const header = (
    <AppHeader
      variant="title"
      title={valid ? t("orderTitle", { code }) : t("order")}
      backFallback="/(app)/orders"
    />
  );

  if (!session) {
    return (
      <View className="flex-1 bg-background">
        {header}
        <View className="flex-1 items-center justify-center">
          <Spinner />
        </View>
      </View>
    );
  }

  if (!order) {
    const notFound = !valid || query.data?.status === 404;
    return (
      <View className="flex-1 bg-background">
        {header}
        {notFound ? (
          <EmptyState
            icon="receipt-outline"
            title={t("orderNotFound")}
            description={t("orderNotFoundBody")}
            actionLabel={t("yourOrders")}
            onAction={() => router.replace("/(app)/orders")}
          />
        ) : (
          <QueryUnavailable
            view={view}
            subject={t("thisOrder")}
            onRetry={() => void query.refetch()}
            loading={
              <View className="flex-1 items-center justify-center">
                <Spinner />
              </View>
            }
          />
        )}
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      {header}
      <OrderBody order={order} onRefresh={() => query.refetch()} />
    </View>
  );
}
