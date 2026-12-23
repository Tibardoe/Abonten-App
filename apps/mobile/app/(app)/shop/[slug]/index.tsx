import { useSession } from "@/auth/SessionProvider";
import { ReportSheet } from "@/components/ReportSheet";
import { AppHeader, HeaderIconButton } from "@/components/app/AppHeader";
import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { CartBar } from "@/features/shop/buyer/CartBar";
import { ProductCard } from "@/features/shop/buyer/ProductCard";
import { ShopInfoCard } from "@/features/shop/buyer/ShopInfoCard";
import { shopShareUrl } from "@/features/shop/buyer/shopBits";
import {
  useShopMoreProducts,
  useShopPage,
} from "@/features/shop/buyer/useShop";
import { useQueryView } from "@/lib/useQueryView";
import { useShareLink } from "@/lib/useShareLink";
import type { ShopProductView } from "@abonten/types/shopType";
import {
  AppText,
  EmptyState,
  ListFooter,
  Refresher,
  Spinner,
} from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, View } from "react-native";

// A shop's page (docs/architecture/shop.md): who runs it, how to get
// the goods, and its items — the ones sold online first, then the menu
// (shown with their prices, never ordered). "View cart" sits at the foot
// while the cart holds this shop's items.

type Row =
  | { kind: "heading"; key: string; title: string }
  | { kind: "pair"; key: string; items: ShopProductView[] };

function pairs(items: ShopProductView[], prefix: string): Row[] {
  const rows: Row[] = [];
  for (let i = 0; i < items.length; i += 2) {
    rows.push({
      kind: "pair",
      key: `${prefix}-${items[i]?.id ?? i}`,
      items: items.slice(i, i + 2),
    });
  }
  return rows;
}

export default function ShopPageScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const t = useTranslations("shopApp");
  const { session } = useSession();
  const share = useShareLink();
  const page = useShopPage(slug);
  const view = useQueryView(page);
  const data = page.data?.status === 200 ? page.data.data : null;
  const [wantMore, setWantMore] = useState(false);
  const more = useShopMoreProducts(
    slug,
    data?.products.nextCursor ?? null,
    wantMore,
  );
  const [reportOpen, setReportOpen] = useState(false);

  const items = useMemo(
    () => [
      ...(data?.products.items ?? []),
      ...(more.data?.pages.flatMap((p) => p.items) ?? []),
    ],
    [data, more.data],
  );
  const rows = useMemo(() => {
    const online = items.filter((p) => p.sellOnline);
    const menu = items.filter((p) => !p.sellOnline);
    const out: Row[] = [];
    if (online.length > 0) {
      if (menu.length > 0) {
        out.push({
          kind: "heading",
          key: "h-online",
          title: t("itemsToOrder"),
        });
      }
      out.push(...pairs(online, "o"));
    }
    if (menu.length > 0) {
      out.push({ kind: "heading", key: "h-menu", title: t("menu") });
      out.push(...pairs(menu, "m"));
    }
    return out;
  }, [items, t]);

  const hasMore = data?.products.nextCursor
    ? !wantMore || (more.hasNextPage ?? false)
    : false;

  const header = (
    <AppHeader
      variant="title"
      title={data?.shop.name ?? t("shop")}
      backFallback="/(app)/shop"
      rightAccessory={
        data ? (
          <HeaderIconButton
            name="share-outline"
            accessibilityLabel={t("shareShop")}
            onPress={() =>
              void share(data.shop.name, shopShareUrl(data.shop.slug))
            }
          />
        ) : undefined
      }
    />
  );

  if (!data) {
    const notFound = page.data?.status === 404;
    return (
      <View className="flex-1 bg-background">
        {header}
        {notFound ? (
          <EmptyState
            icon="storefront-outline"
            title={t("shopNotFound")}
            description={t("shopNotFoundBody")}
          />
        ) : (
          <QueryUnavailable
            view={view}
            subject={t("thisShop")}
            onRetry={() => void page.refetch()}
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

  const shop = data.shop;

  return (
    <View className="flex-1 bg-background">
      {header}
      <FlatList
        data={rows}
        keyExtractor={(r) => r.key}
        contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
        refreshControl={
          <Refresher
            onRefresh={async () => {
              setWantMore(false);
              await page.refetch();
            }}
          />
        }
        ListHeaderComponent={<ShopInfoCard shop={shop} />}
        renderItem={({ item }) =>
          item.kind === "heading" ? (
            <AppText
              variant="sectionHeading"
              className="pt-2"
              accessibilityRole="header"
            >
              {item.title}
            </AppText>
          ) : (
            <View className="flex-row gap-3">
              {item.items.map((p) => (
                <View key={p.id} className="flex-1">
                  <ProductCard product={p} />
                </View>
              ))}
              {item.items.length === 1 ? <View className="flex-1" /> : null}
            </View>
          )
        }
        ListEmptyComponent={
          <EmptyState
            icon="bag-handle-outline"
            title={t("noItemsYet")}
            description={t("noItemsYetBody")}
          />
        }
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (!hasMore) return;
          if (!wantMore) setWantMore(true);
          else if (more.hasNextPage && !more.isFetchingNextPage) {
            void more.fetchNextPage();
          }
        }}
        ListFooterComponent={
          <View className="gap-2">
            {wantMore || hasMore ? (
              <ListFooter
                count={items.length}
                isFetchingNextPage={more.isFetching || more.isFetchingNextPage}
                hasNextPage={hasMore}
                isError={more.isError}
                onRetry={() => void more.refetch()}
              />
            ) : null}
            {session ? (
              <Pressable
                accessibilityRole="button"
                className="items-center py-3 active:opacity-60"
                onPress={() => setReportOpen(true)}
              >
                <AppText variant="caption" tone="muted" className="font-medium">
                  {t("reportThisShop")}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        }
      />
      <CartBar shopId={shop.id} />
      <ReportSheet
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="shop"
        targetId={shop.id}
        label={shop.name}
      />
    </View>
  );
}
