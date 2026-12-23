import { useSession } from "@/auth/SessionProvider";
import { ReportSheet } from "@/components/ReportSheet";
import { AppHeader, HeaderIconButton } from "@/components/app/AppHeader";
import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { CartBar } from "@/features/shop/buyer/CartBar";
import { ShopInfoCard } from "@/features/shop/buyer/ShopInfoCard";
import { type CartLine, useShopCart } from "@/features/shop/buyer/cart";
import {
  shopItemShareUrl,
  shopPhotoUrl,
  useSayMoney,
} from "@/features/shop/buyer/shopBits";
import { useShopProduct } from "@/features/shop/buyer/useShop";
import { useQueryView } from "@/lib/useQueryView";
import { useShareLink } from "@/lib/useShareLink";
import type { ShopCategory, ShopOptionView } from "@abonten/types/shopType";
import {
  AppText,
  Badge,
  BottomBar,
  Button,
  Chip,
  EmptyState,
  Icon,
  Refresher,
  Spinner,
  Stepper,
  useToast,
} from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";

// An item of a shop (docs/architecture/shop.md): its photos, price,
// options (each with its own price and stock), how to get it, and "Add to
// cart" — only when it is sold online and the shop takes orders now. A
// menu item shows its price and nothing to press.

const CATEGORY_KEY = {
  food: "category.food",
  drinks: "category.drinks",
  clothing: "category.clothing",
  accessories: "category.accessories",
  beauty: "category.beauty",
  home: "category.home",
  art: "category.art",
  books: "category.books",
  merch: "category.merch",
  electronics: "category.electronics",
  sports: "category.sports",
  kids: "category.kids",
  other: "category.other",
} as const satisfies Record<ShopCategory, string>;

/** Most of one item a single order may carry when nothing else limits it. */
const DEFAULT_MAX = 20;

export default function ShopItemScreen() {
  const { slug, productId } = useLocalSearchParams<{
    slug: string;
    productId: string;
  }>();
  const t = useTranslations("shopApp");
  const tShop = useTranslations("shop");
  const router = useRouter();
  const toast = useToast();
  const { session } = useSession();
  const share = useShareLink();
  const { width } = useWindowDimensions();
  const cart = useShopCart();
  const query = useShopProduct(productId);
  const view = useQueryView(query);
  const detail = query.data?.status === 200 ? query.data.data : null;
  const product = detail?.product ?? null;
  const shop = detail?.shop ?? null;
  const say = useSayMoney(product?.currency);

  const options = product?.options ?? [];
  const [optionId, setOptionId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);

  // Choose the first option still in stock once the item is known.
  useEffect(() => {
    if (!product?.hasOptions || optionId) return;
    const first = options.find((o) => o.inStock) ?? options[0];
    if (first) setOptionId(first.id);
  }, [product?.hasOptions, options, optionId]);

  const option: ShopOptionView | null =
    options.find((o) => o.id === optionId) ?? null;
  const unitMinor = option?.priceMinor ?? product?.priceMinor ?? 0;
  const inStock = product?.hasOptions
    ? (option?.inStock ?? false)
    : (product?.inStock ?? false);
  const maxQuantity = useMemo(() => {
    const limits = [product?.maxPerOrder, option?.stock].filter(
      (n): n is number => typeof n === "number" && n > 0,
    );
    return limits.length > 0 ? Math.min(...limits) : null;
  }, [product?.maxPerOrder, option?.stock]);
  const stepperMax = maxQuantity ?? DEFAULT_MAX;

  useEffect(() => {
    setQuantity((q) => Math.max(1, Math.min(q, stepperMax)));
  }, [stepperMax]);

  const header = (
    <AppHeader
      variant="title"
      title={product?.name ?? t("item")}
      backFallback={
        slug ? `/(app)/shop/${encodeURIComponent(slug)}` : "/(app)/shop"
      }
      rightAccessory={
        product && shop ? (
          <HeaderIconButton
            name="share-outline"
            accessibilityLabel={t("shareItem")}
            onPress={() =>
              void share(product.name, shopItemShareUrl(shop.slug, product.id))
            }
          />
        ) : undefined
      }
    />
  );

  if (!product || !shop) {
    const notFound = query.data?.status === 404;
    return (
      <View className="flex-1 bg-background">
        {header}
        {notFound ? (
          <EmptyState
            icon="bag-handle-outline"
            title={t("itemNotFound")}
            description={t("itemNotFoundBody")}
          />
        ) : (
          <QueryUnavailable
            view={view}
            subject={t("thisItem")}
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

  const canOrder = product.sellOnline && shop.takingOrders && inStock;
  const photos = product.photos;
  const photoWidth = width;
  const photoHeight = Math.round(width * 0.8);

  const line: CartLine = {
    productId: product.id,
    optionId: option?.id ?? null,
    quantity,
    name: product.name,
    optionName: option?.name ?? null,
    unitMinor,
    photo: photos[0] ?? null,
    maxQuantity,
  };
  const cartShop = {
    shopId: shop.id,
    shopSlug: shop.slug,
    shopName: shop.name,
    currency: shop.currency,
  };

  const added = () =>
    toast.success(t("addedToCart"), {
      description: t("addedToCartBody", {
        count: quantity,
        name: product.name,
      }),
    });

  const addToCart = () => {
    const result = cart.add(cartShop, line);
    if (result === "added") {
      added();
      return;
    }
    Alert.alert(
      t("startANewCart"),
      t("startANewCartBody", {
        current: cart.cart?.shopName ?? "",
        shop: shop.name,
      }),
      [
        { text: t("keepMyCart"), style: "cancel" },
        {
          text: t("startNewCart"),
          style: "destructive",
          onPress: () => {
            cart.replaceWith(cartShop, line);
            added();
          },
        },
      ],
    );
  };

  return (
    <View className="flex-1 bg-background">
      {header}
      <ScrollView
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={<Refresher onRefresh={() => query.refetch()} />}
      >
        {photos.length > 0 ? (
          <View>
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) =>
                setPhotoIndex(
                  Math.round(e.nativeEvent.contentOffset.x / photoWidth),
                )
              }
            >
              {photos.map((p, i) => (
                <Image
                  key={`${p.publicId}-${i}`}
                  source={shopPhotoUrl(p, 900, 720)}
                  style={{ width: photoWidth, height: photoHeight }}
                  contentFit="cover"
                  accessibilityLabel={t("photoOf", {
                    name: product.name,
                    index: i + 1,
                    total: photos.length,
                  })}
                />
              ))}
            </ScrollView>
            {photos.length > 1 ? (
              <View className="absolute bottom-3 right-3 rounded-full bg-black/60 px-2.5 py-1">
                <AppText variant="caption" className="text-white">
                  {t("photoCount", {
                    index: photoIndex + 1,
                    total: photos.length,
                  })}
                </AppText>
              </View>
            ) : null}
          </View>
        ) : (
          <View
            className="items-center justify-center bg-muted"
            style={{ width: photoWidth, height: Math.round(width * 0.5) }}
          >
            <Icon name="bag-handle-outline" size={40} tone="muted" />
          </View>
        )}

        <View className="gap-4 p-4">
          <View className="gap-1.5">
            <View className="flex-row flex-wrap items-center gap-2">
              <Badge
                tone="muted"
                label={tShop(CATEGORY_KEY[product.category])}
                uppercase={false}
              />
              {!product.sellOnline ? (
                <Badge tone="muted" label={t("menuOnly")} uppercase={false} />
              ) : !inStock ? (
                <Badge tone="warning" label={t("soldOut")} uppercase={false} />
              ) : null}
            </View>
            <AppText variant="pageTitle">{product.name}</AppText>
            <AppText variant="metaStrong">
              {product.hasOptions && !option
                ? t("fromPrice", { price: say(product.minPriceMinor) })
                : say(unitMinor)}
            </AppText>
          </View>

          {product.description ? (
            <AppText variant="body">{product.description}</AppText>
          ) : null}

          {product.hasOptions && options.length > 0 ? (
            <View className="gap-2">
              <AppText variant="bodyStrong" accessibilityRole="header">
                {t("chooseOne")}
              </AppText>
              <View className="flex-row flex-wrap gap-2">
                {options.map((o) => (
                  <Chip
                    key={o.id}
                    selected={o.id === optionId}
                    onPress={() => setOptionId(o.id)}
                    label={
                      o.inStock
                        ? t("optionWithPrice", {
                            name: o.name,
                            price: say(o.priceMinor ?? product.priceMinor),
                          })
                        : t("optionSoldOut", { name: o.name })
                    }
                  />
                ))}
              </View>
            </View>
          ) : null}

          {product.pickupAtEvent ? (
            <View className="flex-row items-start gap-2 rounded-xl bg-muted p-3">
              <Icon name="ticket-outline" size={16} tone="muted" />
              <View className="flex-1 gap-1">
                <AppText variant="small">
                  {detail?.event
                    ? t("pickUpAtNamedEvent", { title: detail.event.title })
                    : t("pickUpAtTheEvent")}
                </AppText>
                {detail?.event ? (
                  <Pressable
                    accessibilityRole="link"
                    onPress={() =>
                      router.push(`/(app)/event/${detail.event?.id}`)
                    }
                    hitSlop={8}
                  >
                    <AppText
                      variant="small"
                      className="font-semibold text-primary"
                    >
                      {t("seeTheEvent")}
                    </AppText>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          {!product.sellOnline ? (
            <AppText variant="small" tone="muted">
              {t("menuOnlyNote")}
            </AppText>
          ) : !inStock ? (
            <AppText variant="small" tone="muted">
              {t("soldOutNote")}
            </AppText>
          ) : canOrder ? (
            <View className="flex-row items-center justify-between">
              <View className="gap-0.5">
                <AppText variant="bodyStrong">{t("quantity")}</AppText>
                {maxQuantity ? (
                  <AppText variant="caption" tone="muted">
                    {t("upToPerOrder", { count: maxQuantity })}
                  </AppText>
                ) : null}
              </View>
              <Stepper
                value={quantity}
                onChange={setQuantity}
                min={1}
                max={stepperMax}
              />
            </View>
          ) : null}

          <ShopInfoCard shop={shop} compact />

          {session ? (
            <Pressable
              accessibilityRole="button"
              className="items-center py-2 active:opacity-60"
              onPress={() => setReportOpen(true)}
            >
              <AppText variant="caption" tone="muted" className="font-medium">
                {t("reportThisItem")}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>

      {canOrder ? (
        <BottomBar>
          <View className="gap-2">
            <Button
              title={t("addToCartFor", { price: say(unitMinor * quantity) })}
              leftIcon="add"
              fullWidth
              onPress={addToCart}
            />
            {cart.cart?.shopId === shop.id && cart.count > 0 ? (
              <Button
                title={t("viewCartShort", { count: cart.count })}
                variant="outline"
                fullWidth
                onPress={() =>
                  router.push({
                    pathname: "/(app)/shop/[slug]/cart",
                    params: { slug: shop.slug },
                  })
                }
              />
            ) : null}
          </View>
        </BottomBar>
      ) : (
        <CartBar shopId={shop.id} />
      )}

      <ReportSheet
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="shop_product"
        targetId={product.id}
        label={product.name}
      />
    </View>
  );
}
