import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { useQueryView } from "@/lib/useQueryView";
import { formatCount } from "@abonten/core/i18n/format";
import { AppText, Card, Chip, EmptyState, Overline } from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { useState } from "react";
import { View } from "react-native";
import { shopMoney } from "./sellerMoney";
import { useShopInsights } from "./useSellerShop";

// The seller's figures over 7, 30 or 90 days: orders, how many were
// completed or cancelled, sales (price + delivery fee, the seller's money),
// pickup against delivery, and the best-selling items.

const PERIODS = [7, 30, 90] as const;

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <View className="w-[47%] gap-0.5">
      <AppText variant="caption">{label}</AppText>
      <AppText variant="sectionHeading">{value}</AppText>
    </View>
  );
}

export function ShopInsightsTab({ shopId }: { shopId: string }) {
  const t = useTranslations("shopAppSeller");
  const { locale } = useLocale();
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const q = useShopInsights(shopId, days);
  const qv = useQueryView(q);
  const data = q.data?.status === 200 ? q.data.data : null;

  return (
    <View className="gap-4">
      <View className="flex-row flex-wrap gap-2">
        {PERIODS.map((d) => (
          <Chip
            key={d}
            label={t("insights.days", { count: d })}
            selected={d === days}
            onPress={() => setDays(d)}
          />
        ))}
      </View>

      {q.data && q.data.status !== 200 ? (
        <EmptyState
          icon="alert-circle-outline"
          title={t("insights.couldNotLoad")}
          description={q.data.message}
          actionLabel={t("retry")}
          onAction={() => q.refetch()}
        />
      ) : !data ? (
        <QueryUnavailable
          view={qv}
          subject={t("insights.subject")}
          onRetry={() => q.refetch()}
        />
      ) : (
        <>
          <Card className="gap-1">
            <Overline>{t("insights.sales")}</Overline>
            <AppText variant="hero" numberOfLines={1} adjustsFontSizeToFit>
              {shopMoney(data.salesMinor, data.currency, locale)}
            </AppText>
            <AppText variant="caption">{t("insights.salesHint")}</AppText>
          </Card>
          <Card className="gap-3">
            <View className="flex-row flex-wrap gap-y-3">
              <Figure
                label={t("insights.orders")}
                value={formatCount(data.orders, locale)}
              />
              <Figure
                label={t("insights.completed")}
                value={formatCount(data.completedOrders, locale)}
              />
              <Figure
                label={t("insights.cancelled")}
                value={formatCount(data.cancelledOrders, locale)}
              />
              <Figure
                label={t("insights.pickup")}
                value={formatCount(data.pickupOrders, locale)}
              />
              <Figure
                label={t("insights.delivery")}
                value={formatCount(data.deliveryOrders, locale)}
              />
            </View>
          </Card>
          <Card className="gap-2">
            <Overline>{t("insights.topItems")}</Overline>
            {data.topProducts.length === 0 ? (
              <AppText variant="body" tone="muted">
                {t("insights.noSalesYet")}
              </AppText>
            ) : (
              data.topProducts.map((p, i) => (
                <View
                  key={p.productId ?? `${p.name}-${i}`}
                  className="flex-row items-center justify-between gap-3"
                >
                  <View className="flex-1">
                    <AppText variant="body" numberOfLines={1}>
                      {p.name}
                    </AppText>
                    <AppText variant="caption">
                      {t("insights.soldCount", { count: p.quantity })}
                    </AppText>
                  </View>
                  <AppText variant="metaStrong">
                    {shopMoney(p.salesMinor, data.currency, locale)}
                  </AppText>
                </View>
              ))
            )}
          </Card>
        </>
      )}
    </View>
  );
}
