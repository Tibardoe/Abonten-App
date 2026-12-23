import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { useQueryView } from "@/lib/useQueryView";
import type { ShopManage, ShopProductManage } from "@abonten/types/shopType";
import {
  AppText,
  Badge,
  Button,
  Card,
  EmptyState,
  Icon,
  useToast,
} from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { ShopThumb } from "./ShopThumb";
import { shopMoney } from "./sellerMoney";
import { VISIBILITY_TONE, productVisibility } from "./shopSellerLabels";
import {
  useReorderProducts,
  useSellerProducts,
  useSetProductStatus,
} from "./useSellerShop";

// The shop's items in the order buyers see them: move one up or down, open
// it to edit, hide or show it, or remove it (archived: past orders keep
// pointing at it). A new seller's first items wait for Abonten's check
// (BT3) and the row says so; a turned-down item shows why.

function ProductRow({
  product,
  first,
  last,
  busy,
  onMove,
  shopId,
}: {
  product: ShopProductManage;
  first: boolean;
  last: boolean;
  busy: boolean;
  onMove: (by: -1 | 1) => void;
  shopId: string;
}) {
  const t = useTranslations("shopAppSeller");
  const ts = useTranslations("shop");
  const { locale } = useLocale();
  const toast = useToast();
  const setStatus = useSetProductStatus();
  const visibility = productVisibility(product);
  const limitedOptions = product.options.filter((o) => o.stock != null);
  const stock = !product.inStock
    ? t("products.outOfStock")
    : product.hasOptions
      ? limitedOptions.length === 0
        ? t("products.unlimited")
        : t("products.leftAcrossOptions", {
            count: limitedOptions.reduce((n, o) => n + (o.stock ?? 0), 0),
          })
      : product.stock == null
        ? t("products.unlimited")
        : t("products.left", { count: product.stock });
  const price =
    product.hasOptions && product.minPriceMinor !== product.priceMinor
      ? t("products.fromPrice", {
          price: shopMoney(product.minPriceMinor, product.currency, locale),
        })
      : shopMoney(product.priceMinor, product.currency, locale);

  async function change(status: "active" | "hidden" | "archived") {
    try {
      const res = await setStatus.mutateAsync({
        productId: product.id,
        status,
      });
      if (res.status === 200) {
        toast.success(t(`products.statusDone.${status}`));
        return;
      }
      toast.error(t("products.couldNotChange"), { description: res.message });
    } catch {
      toast.error(t("products.couldNotChange"), {
        description: t("checkConnection"),
      });
    }
  }

  function confirmRemove() {
    Alert.alert(t("products.removeTitle"), t("products.removeBody"), [
      { text: t("notNow"), style: "cancel" },
      {
        text: t("products.remove"),
        style: "destructive",
        onPress: () => void change("archived"),
      },
    ]);
  }

  return (
    <Card className="gap-3">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("products.editItem", { name: product.name })}
        onPress={() =>
          router.push(
            `/(app)/organizer/shop/products/${product.id}?shop=${shopId}`,
          )
        }
        className="flex-row gap-3 active:opacity-80"
      >
        <ShopThumb photo={product.photos[0]} size={64} />
        <View className="flex-1 gap-0.5">
          <AppText variant="bodyStrong" numberOfLines={2}>
            {product.name}
          </AppText>
          <AppText variant="metaStrong">{price}</AppText>
          <AppText variant="meta">{ts(`category.${product.category}`)}</AppText>
          <AppText variant="caption">{stock}</AppText>
        </View>
        <Icon name="chevron-forward" size={18} tone="muted" />
      </Pressable>

      <View className="flex-row flex-wrap items-center gap-2">
        <Badge
          label={t(`products.visibility.${visibility}`)}
          tone={VISIBILITY_TONE[visibility]}
        />
        {product.soldCount > 0 ? (
          <AppText variant="caption">
            {t("products.sold", {
              count: product.soldCount,
            })}
          </AppText>
        ) : null}
      </View>
      {visibility === "rejected" && product.reviewReason ? (
        <AppText variant="small" tone="error">
          {t("products.rejectedBecause", { reason: product.reviewReason })}
        </AppText>
      ) : null}
      {visibility === "waiting" ? (
        <AppText variant="small" tone="muted">
          {t("products.waitingBody")}
        </AppText>
      ) : null}

      <View className="flex-row items-center justify-between">
        <View className="flex-row">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("products.moveUp")}
            accessibilityState={{ disabled: first || busy }}
            disabled={first || busy}
            onPress={() => onMove(-1)}
            className="p-2 active:opacity-60 disabled:opacity-30"
          >
            <Icon name="arrow-up" size={18} tone="muted" />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("products.moveDown")}
            accessibilityState={{ disabled: last || busy }}
            disabled={last || busy}
            onPress={() => onMove(1)}
            className="p-2 active:opacity-60 disabled:opacity-30"
          >
            <Icon name="arrow-down" size={18} tone="muted" />
          </Pressable>
        </View>
        <View className="flex-row gap-1">
          {product.status === "hidden" ? (
            <Button
              title={t("products.show")}
              size="sm"
              variant="ghost"
              disabled={setStatus.isPending}
              onPress={() => void change("active")}
            />
          ) : (
            <Button
              title={t("products.hide")}
              size="sm"
              variant="ghost"
              disabled={setStatus.isPending}
              onPress={() => void change("hidden")}
            />
          )}
          <Button
            title={t("products.remove")}
            size="sm"
            variant="ghost"
            disabled={setStatus.isPending}
            onPress={confirmRemove}
          />
        </View>
      </View>
    </Card>
  );
}

export function ShopProductsTab({
  shop,
  maxProducts,
}: {
  shop: ShopManage;
  maxProducts: number;
}) {
  const t = useTranslations("shopAppSeller");
  const toast = useToast();
  const q = useSellerProducts(shop.id);
  const reorder = useReorderProducts(shop.id);
  const loaded = q.data?.status === 200 ? q.data.data : null;
  const [order, setOrder] = useState<ShopProductManage[]>(loaded ?? []);
  useEffect(() => {
    if (loaded) setOrder(loaded);
  }, [loaded]);
  const qv = useQueryView(q, (d) => d.status === 200 && d.data.length === 0);
  const full = order.length >= maxProducts;
  const closed = shop.status === "closed";

  async function move(index: number, by: -1 | 1) {
    const target = index + by;
    if (target < 0 || target >= order.length) return;
    const before = order;
    const next = [...order];
    [next[index], next[target]] = [next[target], next[index]];
    setOrder(next);
    try {
      const res = await reorder.mutateAsync(next.map((p) => p.id));
      if (res.status !== 200) {
        setOrder(before);
        toast.error(t("products.couldNotMove"), { description: res.message });
      }
    } catch {
      setOrder(before);
      toast.error(t("products.couldNotMove"), {
        description: t("checkConnection"),
      });
    }
  }

  const addButton = closed ? null : (
    <Button
      title={t("products.add")}
      leftIcon="add"
      disabled={full}
      onPress={() =>
        router.push(`/(app)/organizer/shop/products/new?shop=${shop.id}`)
      }
    />
  );

  if (q.data && q.data.status !== 200) {
    return (
      <EmptyState
        icon="alert-circle-outline"
        title={t("products.couldNotLoad")}
        description={q.data.message}
        actionLabel={t("retry")}
        onAction={() => q.refetch()}
      />
    );
  }
  if (qv.kind !== "content" && qv.kind !== "empty") {
    return (
      <QueryUnavailable
        view={qv}
        subject={t("products.subject")}
        onRetry={() => q.refetch()}
      />
    );
  }

  return (
    <View className="gap-3">
      {addButton}
      <AppText variant="caption">
        {t("products.count", {
          count: order.length,
          max: maxProducts,
        })}
      </AppText>
      {order.length === 0 ? (
        <EmptyState
          icon="pricetags-outline"
          title={t("products.none")}
          description={t("products.noneBody")}
        />
      ) : (
        order.map((p, i) => (
          <ProductRow
            key={p.id}
            product={p}
            first={i === 0}
            last={i === order.length - 1}
            busy={reorder.isPending}
            onMove={(by) => void move(i, by)}
            shopId={shop.id}
          />
        ))
      )}
    </View>
  );
}
