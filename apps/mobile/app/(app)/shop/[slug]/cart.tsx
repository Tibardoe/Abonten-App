import { useSession } from "@/auth/SessionProvider";
import {
  EmailRequiredCard,
  useNeedsEmailToPay,
} from "@/components/account/EmailRequiredCard";
import { AppHeader } from "@/components/app/AppHeader";
import {
  PaymentChoiceList,
  usePaymentChoice,
} from "@/features/checkout/usePaymentChoice";
import { type CartLine, useShopCart } from "@/features/shop/buyer/cart";
import { shopPhotoUrl, useSayMoney } from "@/features/shop/buyer/shopBits";
import { handOverPayment } from "@/features/shop/buyer/shopPayment";
import {
  usePlaceShopOrder,
  useShopPage,
  useShopProgram,
  useShopQuote,
} from "@/features/shop/buyer/useShop";
import { setPendingRedirect } from "@/lib/authRedirect";
import type { ShopFulfilment, ShopPublic } from "@abonten/types/shopType";
import {
  AppText,
  BottomBar,
  Button,
  EmptyState,
  Field,
  Icon,
  Input,
  KeyboardAwareScrollView,
  Spinner,
  Stepper,
  useToast,
} from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { Image } from "expo-image";
import { useLocalSearchParams, usePathname, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";

// The cart and its checkout (docs/architecture/shop.md). One shop per
// cart. The server prices everything (the quote, then the order itself):
// the subtotal, the shop's own delivery fee and Abonten's service fee on
// top (BT1). Placing the order starts its payment; this screen then hands
// the payment to the order's screen and REPLACES itself with it, so Back
// never returns to a cart that has become an order.

function LineRow({
  line,
  currency,
  onQuantity,
  onRemove,
}: {
  line: CartLine;
  currency: string;
  onQuantity: (q: number) => void;
  onRemove: () => void;
}) {
  const t = useTranslations("shopApp");
  const say = useSayMoney(currency);
  const image = shopPhotoUrl(line.photo, 120, 120);
  return (
    <View className="flex-row gap-3 rounded-xl border border-border bg-card p-3">
      {image ? (
        <Image
          source={image}
          style={{ width: 56, height: 56, borderRadius: 10 }}
          contentFit="cover"
          accessible={false}
        />
      ) : (
        <View className="h-14 w-14 items-center justify-center rounded-[10px] bg-muted">
          <Icon name="bag-handle-outline" size={20} tone="muted" />
        </View>
      )}
      <View className="flex-1 gap-1">
        <AppText variant="bodyStrong" numberOfLines={2}>
          {line.name}
        </AppText>
        {line.optionName ? (
          <AppText variant="meta">{line.optionName}</AppText>
        ) : null}
        <AppText variant="metaStrong">
          {say(line.unitMinor * line.quantity)}
        </AppText>
        <View className="mt-1 flex-row items-center justify-between">
          <Stepper
            value={line.quantity}
            onChange={onQuantity}
            min={1}
            max={line.maxQuantity ?? 20}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("removeItem", { name: line.name })}
            hitSlop={8}
            onPress={onRemove}
            className="p-1 active:opacity-60"
          >
            <Icon name="trash-outline" size={18} tone="muted" />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function FulfilmentChoice({
  shop,
  deliveryOn,
  value,
  onChange,
}: {
  shop: ShopPublic;
  deliveryOn: boolean;
  value: ShopFulfilment;
  onChange: (v: ShopFulfilment) => void;
}) {
  const t = useTranslations("shopApp");
  const say = useSayMoney(shop.currency);
  const choices: { key: ShopFulfilment; title: string; detail: string }[] = [];
  if (shop.pickupEnabled) {
    choices.push({
      key: "pickup",
      title: t("pickUp"),
      detail: shop.pickupAddress
        ? t("pickupAt", { address: shop.pickupAddress })
        : t("pickupFromTheShop"),
    });
  }
  if (deliveryOn) {
    choices.push({
      key: "delivery",
      title: t("delivery"),
      detail:
        shop.deliveryFeeMinor > 0
          ? t("deliveryByTheShopFee", { fee: say(shop.deliveryFeeMinor) })
          : t("deliveryByTheShopFree"),
    });
  }
  return (
    <View className="gap-2" accessibilityRole="radiogroup">
      {choices.map((c) => {
        const selected = c.key === value;
        return (
          <Pressable
            key={c.key}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(c.key)}
            className={`flex-row items-center gap-3 rounded-xl border p-3 ${
              selected ? "border-primary bg-accent" : "border-border bg-card"
            }`}
          >
            <Icon
              name={
                c.key === "pickup" ? "storefront-outline" : "bicycle-outline"
              }
              size={20}
              tone={selected ? "primary" : "muted"}
            />
            <View className="flex-1 gap-0.5">
              <AppText variant="bodyStrong">{c.title}</AppText>
              <AppText variant="meta">{c.detail}</AppText>
            </View>
            {selected ? (
              <Icon name="checkmark-circle" size={20} tone="primary" />
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function TotalRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <View className="flex-row items-center justify-between">
      <AppText variant={strong ? "bodyStrong" : "body"}>{label}</AppText>
      <AppText variant={strong ? "bodyStrong" : "body"}>{value}</AppText>
    </View>
  );
}

export default function ShopCartScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const t = useTranslations("shopApp");
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const { session } = useSession();
  const needsEmail = useNeedsEmailToPay();
  const cartState = useShopCart();
  const cart =
    cartState.cart && cartState.cart.shopSlug === slug ? cartState.cart : null;
  const page = useShopPage(slug);
  const shop = page.data?.status === 200 ? page.data.data.shop : null;
  const program = useShopProgram();
  const programDelivery =
    program.data?.status === 200 ? program.data.data.deliveryEnabled : false;
  const deliveryOn = !!shop?.deliveryEnabled && programDelivery;
  const say = useSayMoney(cart?.currency ?? shop?.currency);

  const [fulfilment, setFulfilment] = useState<ShopFulfilment>("pickup");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [deliveryNote, setDeliveryNote] = useState("");
  const [buyerNote, setBuyerNote] = useState("");
  const [triedToPay, setTriedToPay] = useState(false);

  // Only what the shop offers can be chosen.
  useEffect(() => {
    if (!shop) return;
    if (fulfilment === "pickup" && !shop.pickupEnabled && deliveryOn) {
      setFulfilment("delivery");
    } else if (fulfilment === "delivery" && !deliveryOn) {
      setFulfilment("pickup");
    }
  }, [shop, deliveryOn, fulfilment]);

  const lines = useMemo(
    () =>
      (cart?.lines ?? []).map((l) => ({
        productId: l.productId,
        optionId: l.optionId,
        quantity: l.quantity,
      })),
    [cart?.lines],
  );
  const quote = useShopQuote(
    session && cart && lines.length > 0
      ? { shopId: cart.shopId, lines, fulfilment }
      : null,
  );
  const priced = quote.data?.status === 200 ? quote.data.data : null;
  const quoteProblem =
    quote.data && quote.data.status !== 200 ? quote.data.message : null;

  const payment = usePaymentChoice(
    session && cart ? { kind: "shop", shopId: cart.shopId } : null,
  );
  const place = usePlaceShopOrder();

  const addressError =
    fulfilment === "delivery" && triedToPay && address.trim().length < 5
      ? t("enterTheDeliveryAddress")
      : undefined;
  const phoneError =
    fulfilment === "delivery" &&
    triedToPay &&
    phone.replace(/\D/g, "").length < 7
      ? t("enterAPhoneNumber")
      : undefined;

  const header = (
    <AppHeader
      variant="title"
      title={t("yourCart")}
      backFallback={
        slug ? `/(app)/shop/${encodeURIComponent(slug)}` : "/(app)/shop"
      }
    />
  );

  if (!cart || cart.lines.length === 0) {
    return (
      <View className="flex-1 bg-background">
        {header}
        <EmptyState
          icon="bag-handle-outline"
          title={t("yourCartIsEmpty")}
          description={t("yourCartIsEmptyBody")}
          actionLabel={slug ? t("backToTheShop") : undefined}
          onAction={
            slug
              ? () =>
                  router.replace({
                    pathname: "/(app)/shop/[slug]",
                    params: { slug },
                  })
              : undefined
          }
        />
      </View>
    );
  }

  const takingOrders = shop?.takingOrders ?? true;
  const ready =
    !!session &&
    !!shop &&
    takingOrders &&
    !!priced &&
    !needsEmail &&
    !!payment.choice &&
    payment.transacting &&
    !place.isPending;

  async function pay() {
    if (!cart || !payment.choice) return;
    setTriedToPay(true);
    if (fulfilment === "delivery") {
      if (address.trim().length < 5 || phone.replace(/\D/g, "").length < 7) {
        return;
      }
    }
    try {
      const res = await place.mutateAsync({
        shopId: cart.shopId,
        lines,
        fulfilment,
        delivery:
          fulfilment === "delivery"
            ? {
                address: address.trim(),
                phone: phone.trim(),
                note: deliveryNote.trim() || null,
              }
            : null,
        buyerNote: buyerNote.trim() || null,
        paymentMethodId: payment.choice.paymentMethodId,
        method: payment.choice.method,
      });
      if (res.status === 200) {
        handOverPayment(res.data);
        cartState.clear();
        router.replace({
          pathname: "/(app)/orders/[code]",
          params: { code: res.data.code },
        });
        return;
      }
      toast.error(t("couldNotPlaceYourOrder"), { description: res.message });
      if (res.status === 409) void quote.refetch();
    } catch {
      toast.error(t("couldNotPlaceYourOrder"), {
        description: t("checkYourConnectionAndTryAgain"),
      });
    }
  }

  const totalLabel = priced
    ? say(priced.totalMinor)
    : say(cartState.subtotalMinor);

  return (
    <View className="flex-1 bg-background">
      {header}
      <KeyboardAwareScrollView
        className="flex-1"
        contentContainerClassName="gap-6 p-4 pb-8"
        keyboardShouldPersistTaps="handled"
      >
        <View className="gap-1">
          <AppText variant="sectionHeading" accessibilityRole="header">
            {cart.shopName}
          </AppText>
          {shop && !takingOrders ? (
            <AppText variant="small" tone="warning">
              {t("shopNotTakingOrdersNow")}
            </AppText>
          ) : null}
        </View>

        <View className="gap-2">
          {cart.lines.map((l) => (
            <LineRow
              key={`${l.productId}:${l.optionId ?? ""}`}
              line={l}
              currency={cart.currency}
              onQuantity={(q) =>
                cartState.setQuantity(l.productId, l.optionId, q)
              }
              onRemove={() => cartState.remove(l.productId, l.optionId)}
            />
          ))}
        </View>

        {shop ? (
          <View className="gap-2">
            <AppText variant="bodyStrong" accessibilityRole="header">
              {t("howDoYouWantIt")}
            </AppText>
            <FulfilmentChoice
              shop={shop}
              deliveryOn={deliveryOn}
              value={fulfilment}
              onChange={setFulfilment}
            />
            {fulfilment === "pickup" && shop.pickupInstructions ? (
              <AppText variant="meta">{shop.pickupInstructions}</AppText>
            ) : null}
            {fulfilment === "delivery" ? (
              <View className="gap-3 pt-1">
                {shop.deliveryAreas ? (
                  <AppText variant="meta">
                    {t("deliversTo", { areas: shop.deliveryAreas })}
                  </AppText>
                ) : null}
                <Field label={t("deliveryAddress")} error={addressError}>
                  <Input
                    value={address}
                    onChangeText={setAddress}
                    placeholder={t("deliveryAddressPlaceholder")}
                    accessibilityLabel={t("deliveryAddress")}
                    maxLength={300}
                    multiline
                    invalid={!!addressError}
                  />
                </Field>
                <Field
                  label={t("phoneForTheDelivery")}
                  hint={t("phoneForTheDeliveryHint")}
                  error={phoneError}
                >
                  <Input
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                    autoComplete="tel"
                    textContentType="telephoneNumber"
                    accessibilityLabel={t("phoneForTheDelivery")}
                    maxLength={40}
                    invalid={!!phoneError}
                  />
                </Field>
                <Field label={t("noteForTheDelivery")}>
                  <Input
                    value={deliveryNote}
                    onChangeText={setDeliveryNote}
                    placeholder={t("noteForTheDeliveryPlaceholder")}
                    accessibilityLabel={t("noteForTheDelivery")}
                    maxLength={500}
                    multiline
                  />
                </Field>
              </View>
            ) : null}
          </View>
        ) : page.isPending ? (
          <Spinner />
        ) : null}

        <Field label={t("noteForTheShop")} hint={t("noteForTheShopHint")}>
          <Input
            value={buyerNote}
            onChangeText={setBuyerNote}
            accessibilityLabel={t("noteForTheShop")}
            maxLength={500}
            multiline
          />
        </Field>

        <View className="gap-2 rounded-xl border border-border bg-card p-4">
          {session ? (
            priced ? (
              <>
                <TotalRow
                  label={t("subtotal")}
                  value={say(priced.subtotalMinor)}
                />
                {fulfilment === "delivery" ? (
                  <TotalRow
                    label={t("deliveryFee")}
                    value={
                      priced.deliveryFeeMinor > 0
                        ? say(priced.deliveryFeeMinor)
                        : t("free")
                    }
                  />
                ) : null}
                <TotalRow
                  label={t("serviceFee")}
                  value={say(priced.serviceFeeMinor)}
                />
                <View className="my-1 h-px bg-border" />
                <TotalRow
                  label={t("total")}
                  value={say(priced.totalMinor)}
                  strong
                />
              </>
            ) : quoteProblem ? (
              <AppText variant="small" tone="warning">
                {quoteProblem}
              </AppText>
            ) : quote.isError ? (
              <View className="gap-2">
                <AppText variant="small" tone="muted">
                  {t("couldNotWorkOutTheTotal")}
                </AppText>
                <Button
                  title={t("tryAgain")}
                  size="sm"
                  variant="outline"
                  onPress={() => void quote.refetch()}
                />
              </View>
            ) : (
              <Spinner />
            )
          ) : (
            <>
              <TotalRow
                label={t("subtotal")}
                value={say(cartState.subtotalMinor)}
              />
              <AppText variant="small" tone="muted">
                {t("signInToSeeTheTotal")}
              </AppText>
            </>
          )}
        </View>

        {session ? (
          <View className="gap-3">
            <EmailRequiredCard purpose="promotion" />
            <AppText variant="bodyStrong" accessibilityRole="header">
              {t("howYouPay")}
            </AppText>
            <PaymentChoiceList state={payment} />
            <AppText variant="caption" tone="muted">
              {t("paymentHoldNote")}
            </AppText>
          </View>
        ) : null}
      </KeyboardAwareScrollView>

      <BottomBar>
        {session ? (
          <Button
            title={t("payTotal", { total: totalLabel })}
            fullWidth
            loading={place.isPending}
            disabled={!ready}
            onPress={() => void pay()}
          />
        ) : (
          <Button
            title={t("signInToOrder")}
            fullWidth
            onPress={() => {
              if (pathname) setPendingRedirect(pathname);
              router.push("/(auth)/sign-in");
            }}
          />
        )}
      </BottomBar>
    </View>
  );
}
