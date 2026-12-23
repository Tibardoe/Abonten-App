import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { ShopThumb } from "@/features/shop/seller/ShopThumb";
import { useSellerHome } from "@/features/shop/seller/useSellerShop";
import { ManagingAsCard, TeamRoleBlocked } from "@/features/teams/ManagingAs";
import { useActingTeams } from "@/features/teams/useTeams";
import { toolMoney } from "@/features/tools/toolPayment";
import { useToolPrograms, useToolPurchases } from "@/features/tools/useTools";
import { IN_APP_PROMOTION_PURCHASES } from "@/lib/storePolicy";
import { useQueryView } from "@/lib/useQueryView";
import { formatDateTimeIn } from "@abonten/core/i18n/format";
import type {
  ToolPurchaseStatus,
  ToolPurchaseView,
} from "@abonten/types/toolsType";
import {
  AppText,
  Badge,
  type BadgeTone,
  Button,
  EmptyState,
  Icon,
  Overline,
  Refresher,
} from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";

// Boosts and featured shops the account paid for (docs/architecture/
// business-tools.md): what each one is, its state, when it runs
// and, when staff refunded it, where the refund is. A purchase left
// waiting for payment can be paid here, and a shop can be featured — on
// Android only: the iPhone app sells neither (App Review 3.1.1). The
// payment's return link opens this screen with ?purchase=<id>, which is
// marked.

const STATUS_TONE: Record<ToolPurchaseStatus, BadgeTone> = {
  pending_payment: "warning",
  paid: "success",
  expired: "muted",
  cancelled: "muted",
  refunded: "muted",
};

const REFUND_KEY: Record<string, string> = {
  planned: "purchases.refundOnItsWay",
  requesting: "purchases.refundOnItsWay",
  requested: "purchases.refundOnItsWay",
  refunded: "purchases.refundDone",
  failed: "purchases.refundDelayed",
};

function PurchaseRow({
  purchase,
  highlighted,
  canPay,
}: {
  purchase: ToolPurchaseView;
  highlighted: boolean;
  canPay: boolean;
}) {
  const t = useTranslations("toolsApp");
  const { locale } = useLocale();
  const router = useRouter();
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
  const refundKey = REFUND_KEY[purchase.refundStatus] ?? null;
  // An unpaid purchase can be paid until it lapses (then it is marked
  // expired); every time is on the purchase's own clock.
  const zone = purchase.timezone;
  const unpaid = purchase.status === "pending_payment";
  const payable = unpaid && new Date(purchase.expiresAt).getTime() > now;
  // Between the hold running out and the sweep (every 2 minutes) the row
  // is still pending: show it as it will be.
  const shownStatus: ToolPurchaseStatus =
    unpaid && !payable ? "expired" : purchase.status;

  return (
    <View
      className={`gap-2 rounded-2xl border bg-card p-4 ${
        highlighted ? "border-primary" : "border-border"
      }`}
    >
      <View className="flex-row items-start gap-3">
        <Icon
          name={
            purchase.kind === "shop_feature"
              ? "sparkles-outline"
              : "rocket-outline"
          }
          size={20}
          tone="primary"
        />
        <View className="flex-1 gap-0.5">
          <AppText variant="caption">
            {t(`purchases.kind.${purchase.kind}`)}
          </AppText>
          <AppText variant="bodyStrong" numberOfLines={2}>
            {purchase.subjectTitle}
          </AppText>
        </View>
        <Badge
          label={
            running
              ? t("purchases.running")
              : queued
                ? t("purchases.queued")
                : ended
                  ? t("purchases.ended")
                  : t(`purchases.status.${shownStatus}`)
          }
          tone={
            running
              ? "primary"
              : ended
                ? STATUS_TONE.expired
                : STATUS_TONE[shownStatus]
          }
        />
      </View>
      <AppText variant="small">
        {t("purchases.daysFor", {
          days: purchase.days,
          price: toolMoney(purchase.amountMinor, purchase.currency, locale),
        })}
      </AppText>
      {purchase.startsAt && purchase.endsAt ? (
        <AppText variant="meta">
          {t("purchases.window", {
            start: formatDateTimeIn(purchase.startsAt, locale, zone),
            end: formatDateTimeIn(purchase.endsAt, locale, zone),
          })}
        </AppText>
      ) : (
        <AppText variant="meta">
          {t("purchases.bought", {
            date: formatDateTimeIn(purchase.createdAt, locale, zone),
          })}
        </AppText>
      )}
      {refundKey ? (
        <AppText
          variant="small"
          tone={purchase.refundStatus === "failed" ? "warning" : "muted"}
        >
          {t(refundKey)}
        </AppText>
      ) : null}
      {payable ? (
        <AppText variant="meta">
          {t("purchases.payBy", {
            when: formatDateTimeIn(purchase.expiresAt, locale, zone),
          })}
        </AppText>
      ) : unpaid ? (
        <AppText variant="small" tone="muted">
          {t("purchases.lapsed")}
        </AppText>
      ) : null}
      {payable && canPay ? (
        <Button
          title={t("purchases.payNow")}
          size="sm"
          onPress={() =>
            router.push({
              pathname: "/(app)/organizer/tools/buy",
              params: {
                kind: purchase.kind,
                subject: purchase.subjectId,
                purchase: purchase.id,
              },
            })
          }
        />
      ) : null}
    </View>
  );
}

function FeatureShopSection() {
  const t = useTranslations("toolsApp");
  const router = useRouter();
  const home = useSellerHome();
  const shops =
    home.data?.status === 200 && home.data.data.program.enabled
      ? home.data.data.shops.filter((s) => s.status === "open")
      : [];
  if (shops.length === 0) return null;
  return (
    <View className="gap-2">
      <Overline>{t("purchases.featureTitle")}</Overline>
      <AppText variant="meta">{t("purchases.featureBody")}</AppText>
      {shops.map((shop) => (
        <Pressable
          key={shop.id}
          accessibilityRole="button"
          accessibilityLabel={t("purchases.featureShop", { shop: shop.name })}
          onPress={() =>
            router.push({
              pathname: "/(app)/organizer/tools/buy",
              params: { kind: "shop_feature", subject: shop.id },
            })
          }
          className="flex-row items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 active:opacity-80"
        >
          <ShopThumb photo={shop.image} size={40} radius={10} />
          <View className="flex-1">
            <AppText variant="bodyStrong" numberOfLines={1}>
              {shop.name}
            </AppText>
            <AppText variant="caption">{t("purchases.featureCta")}</AppText>
          </View>
          <Icon name="chevron-forward" size={18} tone="muted" />
        </Pressable>
      ))}
    </View>
  );
}

export default function ToolPurchasesScreen() {
  const t = useTranslations("toolsApp");
  const params = useLocalSearchParams<{ purchase?: string }>();
  const { current, can } = useActingTeams();
  const programs = useToolPrograms();
  const q = useToolPurchases();
  const list = q.data?.status === 200 ? q.data.data : null;
  const view = useQueryView(q, () => (list?.length ?? 0) === 0);
  const canBuy = IN_APP_PROMOTION_PURCHASES && programs.paidTools.enabled;

  if (current && !can("promotions.buy")) {
    return (
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ title: t("purchases.title") }} />
        <TeamRoleBlocked />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: t("purchases.title") }} />
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-5 p-4 pb-16"
        refreshControl={<Refresher onRefresh={() => q.refetch()} />}
      >
        <ManagingAsCard />

        {!IN_APP_PROMOTION_PURCHASES ? (
          <AppText variant="meta">{t("purchases.notInThisApp")}</AppText>
        ) : canBuy ? (
          <FeatureShopSection />
        ) : null}

        <View className="gap-3">
          <Overline>{t("purchases.listTitle")}</Overline>
          {q.data && q.data.status !== 200 ? (
            <EmptyState
              icon="alert-circle-outline"
              title={t("purchases.couldNotLoad")}
              description={q.data.message}
              actionLabel={t("retry")}
              onAction={() => q.refetch()}
            />
          ) : view.kind === "empty" ? (
            <EmptyState
              icon="rocket-outline"
              title={t("purchases.noneTitle")}
              description={t("purchases.noneBody")}
            />
          ) : !list ? (
            <QueryUnavailable
              view={view}
              subject={t("purchases.subject")}
              onRetry={() => q.refetch()}
            />
          ) : (
            list.map((p) => (
              <PurchaseRow
                key={p.id}
                purchase={p}
                highlighted={p.id === params.purchase}
                canPay={canBuy}
              />
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}
