import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { ManagingAsCard, TeamRoleBlocked } from "@/features/teams/ManagingAs";
import { useActingTeams } from "@/features/teams/useTeams";
import { useQueryView } from "@/lib/useQueryView";
import type { ShopManage, ShopSellerHome } from "@abonten/types/shopType";
import {
  AppText,
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  Icon,
  Overline,
  Refresher,
  SegmentedTabs,
} from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { ShopInsightsTab } from "./ShopInsightsTab";
import { ShopOrdersTab } from "./ShopOrdersTab";
import { ShopProductsTab } from "./ShopProductsTab";
import { ShopSettingsTab } from "./ShopSettingsTab";
import { ShopThumb } from "./ShopThumb";
import { SHOP_STATUS_TONE } from "./shopSellerLabels";
import { useSellerHome } from "./useSellerShop";

// The seller's Shop in the app (docs/architecture/shop.md, stage 4): the
// acting account's shops (one per place, one of its own), where it could
// open one, and the chosen shop's Orders / Items / Settings / Insights
// (`?shop=<id>&tab=…`, the links notices use). Orders need orders.fulfil
// (Owner, Manager, Front desk); items, settings and figures shop.manage.

const TABS = ["orders", "products", "settings", "insights"] as const;
type Tab = (typeof TABS)[number];

function OpenShopOptions({ home }: { home: ShopSellerHome }) {
  const t = useTranslations("shopAppSeller");
  if (!home.program.enabled) return null;
  if (!home.canOpenOwnShop && home.places.length === 0) return null;
  return (
    <View className="gap-2">
      <Overline>
        {home.shops.length === 0 ? t("home.openTitle") : t("home.openAnother")}
      </Overline>
      {home.canOpenOwnShop ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/(app)/organizer/shop/open")}
          className="flex-row items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 active:opacity-80"
        >
          <Icon name="bag-handle-outline" size={20} tone="primary" />
          <View className="flex-1">
            <AppText variant="bodyStrong">{t("home.ownShop")}</AppText>
            <AppText variant="meta">{t("home.ownShopHint")}</AppText>
          </View>
          <Icon name="chevron-forward" size={18} tone="muted" />
        </Pressable>
      ) : null}
      {home.places.map((p) => (
        <Pressable
          key={p.id}
          accessibilityRole="button"
          onPress={() =>
            router.push(`/(app)/organizer/shop/open?place=${p.id}`)
          }
          className="flex-row items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 active:opacity-80"
        >
          <Icon name="storefront-outline" size={20} tone="primary" />
          <View className="flex-1">
            <AppText variant="bodyStrong">
              {t("home.placeShop", { place: p.name })}
            </AppText>
            <AppText variant="meta">{t("home.placeShopHint")}</AppText>
          </View>
          <Icon name="chevron-forward" size={18} tone="muted" />
        </Pressable>
      ))}
    </View>
  );
}

function ShopHeader({ shop }: { shop: ShopManage }) {
  const t = useTranslations("shopAppSeller");
  return (
    <Card className="gap-3">
      <View className="flex-row items-center gap-3">
        <ShopThumb photo={shop.image} size={56} radius={14} />
        <View className="flex-1 gap-1">
          <AppText variant="cardTitle" numberOfLines={2}>
            {shop.name}
          </AppText>
          {shop.placeName ? (
            <AppText variant="meta" numberOfLines={1}>
              {shop.placeName}
            </AppText>
          ) : null}
        </View>
        <Badge
          label={t(`shopStatus.${shop.status}`)}
          tone={SHOP_STATUS_TONE[shop.status]}
        />
      </View>
      <View className="flex-row flex-wrap gap-x-4 gap-y-1">
        <AppText variant="meta">
          {t("home.openOrders", { count: shop.openOrderCount })}
        </AppText>
        <AppText variant="meta">
          {t("home.itemCount", { count: shop.productCount })}
        </AppText>
      </View>
      {shop.status === "open" && !shop.takingOrders ? (
        <AppText variant="small" tone="warning">
          {t("home.menuOnlyNow")}
        </AppText>
      ) : null}
      {shop.moderationState === "hidden" ||
      shop.moderationState === "removed" ? (
        <AppText variant="small" tone="error">
          {t("home.hiddenByAbonten")}
        </AppText>
      ) : null}
      {shop.waitingCount > 0 ? (
        <View className="flex-row items-center gap-2">
          <Icon name="hourglass-outline" size={16} tone="warning" />
          <AppText variant="small" className="flex-1">
            {t("home.waitingForCheck", { count: shop.waitingCount })}
          </AppText>
        </View>
      ) : null}
    </Card>
  );
}

export function SellerShopHome() {
  const t = useTranslations("shopAppSeller");
  const params = useLocalSearchParams<{ shop?: string; tab?: string }>();
  const { current, can } = useActingTeams();
  const q = useSellerHome();
  const view = useQueryView(q);

  if (current && !can("shop.manage", "orders.fulfil")) {
    return <TeamRoleBlocked />;
  }

  const home = q.data?.status === 200 ? q.data.data : null;
  const canManage = can("shop.manage");
  const canFulfil = can("orders.fulfil");

  if (q.data && q.data.status !== 200) {
    return (
      <View className="flex-1 bg-background p-4">
        <EmptyState
          icon="alert-circle-outline"
          title={t("home.couldNotLoad")}
          description={q.data.message}
          actionLabel={t("retry")}
          onAction={() => q.refetch()}
        />
      </View>
    );
  }
  if (!home) {
    return (
      <View className="flex-1 bg-background">
        <QueryUnavailable
          view={view}
          subject={t("home.subject")}
          onRetry={() => q.refetch()}
        />
      </View>
    );
  }

  const shops = home.shops;
  const selected = shops.find((s) => s.id === params.shop) ?? shops[0] ?? null;
  const allowed: Tab[] = TABS.filter((tab) =>
    tab === "orders" ? canFulfil : canManage,
  );
  const tab: Tab =
    allowed.find((x) => x === params.tab) ?? allowed[0] ?? "orders";

  const tabLabel: Record<Tab, string> = {
    orders: t("tabs.orders"),
    products: t("tabs.products"),
    settings: t("tabs.settings"),
    insights: t("tabs.insights"),
  };

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 p-4 pb-16"
      keyboardShouldPersistTaps="handled"
      refreshControl={<Refresher onRefresh={() => q.refetch()} />}
    >
      <ManagingAsCard />

      {!home.program.enabled ? (
        <EmptyState
          icon="storefront-outline"
          title={t("home.offTitle")}
          description={
            shops.length > 0 ? t("home.offWithShopBody") : t("home.offBody")
          }
        />
      ) : shops.length === 0 ? (
        <View className="gap-1">
          <AppText variant="sectionTitle">{t("home.introTitle")}</AppText>
          <AppText variant="body" tone="muted">
            {t("home.introBody")}
          </AppText>
        </View>
      ) : null}

      {home.program.enabled &&
      !home.program.sellingEnabled &&
      shops.length > 0 ? (
        <AppText variant="small" tone="warning">
          {t("home.sellingPaused")}
        </AppText>
      ) : null}

      {shops.length > 1 ? (
        <View className="flex-row flex-wrap gap-2">
          {shops.map((s) => (
            <Chip
              key={s.id}
              label={s.name}
              selected={s.id === selected?.id}
              onPress={() => router.setParams({ shop: s.id })}
            />
          ))}
        </View>
      ) : null}

      {selected ? (
        <>
          <ShopHeader shop={selected} />
          {allowed.length > 1 ? (
            <SegmentedTabs
              options={allowed.map((key) => ({ key, label: tabLabel[key] }))}
              value={tab}
              onChange={(next) => router.setParams({ tab: next })}
            />
          ) : null}
          {tab === "orders" ? (
            <ShopOrdersTab shopId={selected.id} canFulfil={canFulfil} />
          ) : tab === "products" ? (
            <ShopProductsTab
              shop={selected}
              maxProducts={home.program.maxProductsPerShop}
            />
          ) : tab === "settings" ? (
            <ShopSettingsTab shop={selected} program={home.program} />
          ) : (
            <ShopInsightsTab shopId={selected.id} />
          )}
        </>
      ) : null}

      {canManage ? <OpenShopOptions home={home} /> : null}

      {!selected && !canManage ? (
        <AppText variant="body" tone="muted">
          {t("home.noShopForRole")}
        </AppText>
      ) : null}
      {home.program.enabled &&
      shops.length === 0 &&
      canManage &&
      !home.canOpenOwnShop &&
      home.places.length === 0 ? (
        <Button
          title={t("home.addPlaceFirst")}
          variant="outline"
          onPress={() => router.push("/(app)/organizer/places")}
        />
      ) : null}
    </ScrollView>
  );
}
