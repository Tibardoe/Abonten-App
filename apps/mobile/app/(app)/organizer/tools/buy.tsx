import {
  EmailRequiredCard,
  useNeedsEmailToPay,
} from "@/components/account/EmailRequiredCard";
import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import {
  PaymentChoiceList,
  usePaymentChoice,
} from "@/features/checkout/usePaymentChoice";
import { TeamRoleBlocked } from "@/features/teams/ManagingAs";
import { useActingTeams } from "@/features/teams/useTeams";
import { openToolPayment, toolMoney } from "@/features/tools/toolPayment";
import {
  useInvalidateTools,
  useToolPurchaseOptions,
  useToolPurchases,
} from "@/features/tools/useTools";
import { api } from "@/lib/api";
import { IN_APP_PROMOTION_PURCHASES } from "@/lib/storePolicy";
import { useQueryView } from "@/lib/useQueryView";
import { formatDateTime } from "@abonten/core/i18n/format";
import type { ToolPurchaseKind } from "@abonten/types/toolsType";
import {
  AppText,
  Button,
  Card,
  EmptyState,
  Icon,
  KeyboardAwareScrollView,
  Overline,
} from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";

// Buying a boost for an update or a featured place for a shop
// (docs/architecture/business-tools.md), pay per use (BT4):
// ?kind=announcement_boost|shop_feature&subject=<id>, or &purchase=<id> to
// pay one already started. The tiers, the price and whether it can be
// bought here come from the server; the payment goes through the ordinary
// payment screen.
//
// The iPhone app never sells it (App Review 3.1.1, decision D6): there the
// screen says only that, with no button and no link elsewhere, whichever
// screen or link led here.

function isKind(value: string | undefined): value is ToolPurchaseKind {
  return value === "announcement_boost" || value === "shop_feature";
}

function NotSoldHere() {
  const t = useTranslations("toolsApp");
  return (
    <View className="flex-1 bg-background p-4">
      <Card>
        <AppText variant="body" tone="muted">
          {t("buy.notInThisApp")}
        </AppText>
      </Card>
    </View>
  );
}

export default function ToolBuyScreen() {
  const t = useTranslations("toolsApp");
  const params = useLocalSearchParams<{
    kind?: string;
    subject?: string;
    purchase?: string;
  }>();
  const { current, can } = useActingTeams();
  const kind = isKind(params.kind) ? params.kind : null;
  const title =
    kind === "shop_feature" ? t("buy.titleFeature") : t("buy.titleBoost");

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title }} />
      {!IN_APP_PROMOTION_PURCHASES ? (
        <NotSoldHere />
      ) : current && !can("promotions.buy") ? (
        <TeamRoleBlocked />
      ) : !kind || !params.subject ? (
        <EmptyState
          icon="alert-circle-outline"
          title={t("buy.missingTitle")}
          description={t("buy.missingBody")}
        />
      ) : (
        <BuyBody
          kind={kind}
          subjectId={params.subject}
          purchaseId={params.purchase ?? null}
        />
      )}
    </View>
  );
}

function BuyBody({
  kind,
  subjectId,
  purchaseId,
}: {
  kind: ToolPurchaseKind;
  subjectId: string;
  purchaseId: string | null;
}) {
  const t = useTranslations("toolsApp");
  const { locale } = useLocale();
  const router = useRouter();
  const invalidate = useInvalidateTools();
  const needsEmail = useNeedsEmailToPay();

  const options = useToolPurchaseOptions(kind, subjectId, !purchaseId);
  const purchases = useToolPurchases();
  const optionsView = useQueryView(options);
  const purchasesView = useQueryView(purchases);

  // Paying one already started: its tier and price are fixed.
  const existing =
    purchaseId && purchases.data?.status === 200
      ? (purchases.data.data.find((p) => p.id === purchaseId) ?? null)
      : null;
  const opts = options.data?.status === 200 ? options.data.data : null;

  const [tierId, setTierId] = useState<number | null>(null);
  useEffect(() => {
    if (tierId == null && opts?.tiers[0]) setTierId(opts.tiers[0].id);
  }, [opts, tierId]);
  const tier = opts?.tiers.find((x) => x.id === tierId) ?? null;

  const payment = usePaymentChoice({ kind: "tool", toolKind: kind, subjectId });
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const subjectTitle = existing?.subjectTitle ?? opts?.subjectTitle ?? "";
  const amountMinor = existing?.amountMinor ?? tier?.priceMinor ?? null;
  const currency = existing?.currency ?? tier?.currency ?? null;
  const days = existing?.days ?? tier?.days ?? null;
  const amountText =
    amountMinor != null && currency
      ? toolMoney(amountMinor, currency, locale)
      : "";

  async function onPay() {
    if (starting || !payment.choice) return;
    setError(null);
    setStarting(true);
    try {
      const choice = {
        paymentMethodId: payment.choice.paymentMethodId,
        method: payment.choice.method,
      };
      const res = existing
        ? await api.tools.payPurchase(existing.id, choice)
        : tier
          ? await api.tools.startPurchase({
              kind,
              subjectId,
              tierId: tier.id,
              ...choice,
            })
          : null;
      if (!res) return;
      if (res.status !== 200) {
        setError(res.message ?? t("buy.couldNotStart"));
        // The purchase or the tiers may have moved meanwhile.
        invalidate();
        return;
      }
      invalidate();
      const start = res.data;
      openToolPayment(router, start, {
        contextTitle: subjectTitle,
        amountLabel: toolMoney(start.totalMinor, start.currency, locale),
        successNote:
          kind === "shop_feature"
            ? t("buy.successFeature", { days: days ?? 0 })
            : t("buy.successBoost", { days: days ?? 0 }),
        successCtaLabel: t("buy.successDone"),
      });
    } catch {
      setError(t("checkConnection"));
    } finally {
      setStarting(false);
    }
  }

  // A definite refusal (not this account's, not for sale, programme off).
  const refusal =
    !purchaseId && options.data && options.data.status !== 200
      ? options.data.message
      : null;
  if (refusal !== null) {
    return (
      <EmptyState
        icon="alert-circle-outline"
        title={t("buy.couldNotLoad")}
        description={refusal}
        actionLabel={t("retry")}
        onAction={() => options.refetch()}
      />
    );
  }
  if (purchaseId ? !purchases.data : !opts) {
    return (
      <QueryUnavailable
        view={purchaseId ? purchasesView : optionsView}
        subject={t("buy.subject")}
        onRetry={() => (purchaseId ? purchases.refetch() : options.refetch())}
      />
    );
  }
  if (purchaseId && (!existing || existing.status !== "pending_payment")) {
    return (
      <EmptyState
        icon="checkmark-circle-outline"
        title={t("buy.noLongerPayableTitle")}
        description={t("buy.noLongerPayableBody")}
        actionLabel={t("buy.seePurchases")}
        onAction={() => router.replace("/(app)/organizer/tools/purchases")}
      />
    );
  }
  if (opts && !opts.purchasable) {
    return <NotSoldHere />;
  }

  return (
    <KeyboardAwareScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 p-4 pb-16"
    >
      <View className="gap-1">
        <Overline>
          {kind === "shop_feature" ? t("buy.featureFor") : t("buy.boostFor")}
        </Overline>
        <AppText variant="cardTitle" numberOfLines={3}>
          {subjectTitle}
        </AppText>
        <AppText variant="meta">
          {kind === "shop_feature" ? t("buy.featureBody") : t("buy.boostBody")}
        </AppText>
      </View>

      {opts?.activeUntil ? (
        <View className="flex-row items-start gap-2 rounded-xl border border-border bg-card p-3">
          <Icon name="time-outline" size={18} tone="muted" />
          <AppText variant="small" className="flex-1">
            {t("buy.activeUntil", {
              date: formatDateTime(opts.activeUntil, locale),
            })}
          </AppText>
        </View>
      ) : null}

      {existing ? (
        <Card className="gap-1">
          <AppText variant="bodyStrong">
            {t("buy.daysFor", { days: existing.days, price: amountText })}
          </AppText>
          <AppText variant="meta">{t("buy.waitingForPayment")}</AppText>
        </Card>
      ) : (
        <View className="gap-2">
          <AppText variant="bodyStrong">{t("buy.howLong")}</AppText>
          {opts?.tiers.length === 0 ? (
            <AppText variant="muted">{t("buy.noTiers")}</AppText>
          ) : null}
          {opts?.tiers.map((x) => {
            const selected = x.id === tierId;
            return (
              <Pressable
                key={x.id}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => setTierId(x.id)}
                className={`flex-row items-center gap-3 rounded-xl border p-3 ${
                  selected
                    ? "border-primary bg-accent"
                    : "border-border bg-card"
                }`}
              >
                <Icon
                  name={selected ? "radio-button-on" : "radio-button-off"}
                  size={20}
                  tone={selected ? "primary" : "muted"}
                />
                <AppText variant="body" className="flex-1">
                  {t("buy.days", { days: x.days })}
                </AppText>
                <AppText variant="bodyStrong">
                  {toolMoney(x.priceMinor, x.currency, locale)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      )}

      {needsEmail ? (
        <EmailRequiredCard purpose="promotion" />
      ) : (
        <View className="gap-3">
          <AppText variant="bodyStrong">{t("buy.payWith")}</AppText>
          <PaymentChoiceList state={payment} />
          {error ? (
            <View className="rounded-lg border border-destructive/40 bg-destructive/10 p-3">
              <AppText className="text-sm text-destructive">{error}</AppText>
            </View>
          ) : null}
          <Button
            title={
              amountText
                ? t("buy.pay", { amount: amountText })
                : t("buy.payNow")
            }
            loading={starting}
            loadingTitle={t("buy.starting")}
            disabled={
              starting ||
              !payment.choice ||
              (!existing && !tier) ||
              !payment.transacting
            }
            fullWidth
            onPress={() => void onPay()}
          />
        </View>
      )}
    </KeyboardAwareScrollView>
  );
}
