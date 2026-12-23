import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { ProductEditor } from "@/features/shop/seller/ProductEditor";
import {
  useSellerHome,
  useSellerProducts,
  useSellerShopDetail,
} from "@/features/shop/seller/useSellerShop";
import { useQueryView } from "@/lib/useQueryView";
import { EmptyState } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";

// Adding (productId "new") or changing an item of a shop (?shop=<id>).
export default function ShopProductScreen() {
  const t = useTranslations("shopAppSeller");
  const { productId, shop: shopId } = useLocalSearchParams<{
    productId: string;
    shop?: string;
  }>();
  const isNew = productId === "new";
  const shopQ = useSellerShopDetail(shopId ?? "");
  const productsQ = useSellerProducts(isNew ? "" : (shopId ?? ""));
  const home = useSellerHome();
  const shopView = useQueryView(shopQ);
  const productsView = useQueryView(productsQ);
  const homeView = useQueryView(home);

  const shop = shopQ.data?.status === 200 ? shopQ.data.data : null;
  const program = home.data?.status === 200 ? home.data.data.program : null;
  const products = productsQ.data?.status === 200 ? productsQ.data.data : null;
  const product = isNew
    ? null
    : (products?.find((p) => p.id === productId) ?? null);
  const failure =
    (shopQ.data && shopQ.data.status !== 200 ? shopQ.data : null) ??
    (!isNew && productsQ.data && productsQ.data.status !== 200
      ? productsQ.data
      : null) ??
    (home.data && home.data.status !== 200 ? home.data : null);
  const loading = !shop || !program || (!isNew && !products);

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          title: isNew ? t("editor.newTitle") : t("editor.editTitle"),
        }}
      />
      {failure ? (
        <EmptyState
          icon="alert-circle-outline"
          title={t("editor.couldNotLoad")}
          description={failure.message}
          actionLabel={t("retry")}
          onAction={() => {
            void shopQ.refetch();
            void productsQ.refetch();
            void home.refetch();
          }}
        />
      ) : loading ? (
        <QueryUnavailable
          view={!shop ? shopView : !program ? homeView : productsView}
          subject={t("editor.subject")}
          onRetry={() => {
            void shopQ.refetch();
            void productsQ.refetch();
            void home.refetch();
          }}
        />
      ) : !isNew && !product ? (
        <EmptyState
          icon="pricetag-outline"
          title={t("editor.notFound")}
          actionLabel={t("editor.backToItems")}
          onAction={() => router.back()}
        />
      ) : shop && program ? (
        <ProductEditor
          shop={shop}
          program={program}
          product={product}
          onSaved={() => router.back()}
        />
      ) : null}
    </View>
  );
}
