"use client";

import { payShopOrder } from "@/actions/shop/payShopOrder";
import { placeShopOrder } from "@/actions/shop/placeShopOrder";
import { quoteShopOrder } from "@/actions/shop/quoteShopOrder";
import PaymentMethodSelector, {
  type PayChoice,
  type ShopPaymentStartResult,
} from "@/components/organisms/PaymentMethodSelector";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { SectionTitle, SupportingText } from "@/components/ui/typography";
import { actionUnreachable } from "@/utils/actionUnreachable";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { formatMoney } from "@abonten/core/money/formatMoney";
import { toMajor } from "@abonten/core/money/money";
import { SHOP_LIMITS } from "@abonten/core/shop/rules";
import type {
  ShopFulfilment,
  ShopPublic,
  ShopQuote,
} from "@abonten/types/shopType";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { IoAdd, IoRemove, IoTrashOutline } from "react-icons/io5";
import { type CartLine, useShopCart } from "../cartStore";
import OrderTotals from "../molecules/OrderTotals";
import { checkoutHref, orderHref, shopHref, shopPhotoSrc } from "../shopImages";
import { useShopProgram } from "../useShopProgram";

// The cart and its payment (docs/architecture/shop.md): the
// lines, pickup or the seller's delivery, the server's price (items,
// delivery fee, Abonten's service fee on top), then the ordinary payment
// step. Pressing Pay places the order (its stock held while it is paid);
// pressing it again pays that same order, never a second one.
export default function ShopCheckoutView({ shop }: { shop: ShopPublic }) {
  const t = useTranslations("shop");
  const locale = useLocale();
  const router = useRouter();
  const { cart, setQuantity, remove, clear, ready } = useShopCart();
  const { program } = useShopProgram();
  const addressId = useId();
  const phoneId = useId();
  const deliveryNoteId = useId();
  const buyerNoteId = useId();

  const offered: ShopFulfilment[] = [
    ...(shop.pickupEnabled ? (["pickup"] as const) : []),
    ...(shop.deliveryEnabled ? (["delivery"] as const) : []),
  ];
  const [fulfilment, setFulfilment] = useState<ShopFulfilment>(
    offered[0] ?? "pickup",
  );
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [deliveryNote, setDeliveryNote] = useState("");
  const [buyerNote, setBuyerNote] = useState("");
  const [paying, setPaying] = useState(false);
  // The order this checkout placed, once it has (so Pay again pays it).
  const placed = useRef<string | null>(null);
  const [placedCode, setPlacedCode] = useState<string | null>(null);
  // The totals as they stood when the order was placed: the cart is empty
  // from then on, so the live quote has nothing left to price.
  const [placedQuote, setPlacedQuote] = useState<ShopQuote | null>(null);
  const [placedTotal, setPlacedTotal] = useState<number | null>(null);

  const lines = cart?.shopId === shop.id ? cart.lines : [];
  const quoteLines = lines.map((l) => ({
    productId: l.productId,
    optionId: l.optionId,
    quantity: l.quantity,
  }));

  const quote = useQuery({
    queryKey: ["shop", "quote", shop.id, fulfilment, quoteLines],
    enabled: lines.length > 0 && !placedCode,
    queryFn: async () =>
      answerOrThrow(
        await quoteShopOrder({
          shopId: shop.id,
          lines: quoteLines,
          fulfilment,
        }),
      ),
  });
  const livePriced: ShopQuote | null =
    quote.data?.status === 200 && "data" in quote.data
      ? (quote.data.data ?? null)
      : null;
  const priced = placedQuote ?? livePriced;
  const quoteProblem =
    quote.data && quote.data.status !== 200 ? quote.data.message : null;

  const deliveryMissing =
    fulfilment === "delivery" &&
    (address.trim().length < 3 || phone.trim().length < 6);

  if (!ready) {
    return <Skeleton className="h-64 w-full rounded-2xl" />;
  }

  if (placedCode === null && cart && cart.shopId !== shop.id) {
    return (
      <div className="space-y-3 rounded-2xl border border-border p-6 text-center">
        <p>{t("otherShopCart", { shop: cart.shopName })}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild>
            <Link href={checkoutHref(cart.shopSlug)}>
              {t("goToThatCheckout")}
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={shopHref(shop.slug)}>{t("backToShop")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (placedCode === null && lines.length === 0) {
    return (
      <div className="space-y-3 rounded-2xl border border-dashed border-border p-8 text-center">
        <p className="font-semibold">{t("cartEmpty")}</p>
        <Button asChild variant="outline">
          <Link href={shopHref(shop.slug)}>{t("backToShop")}</Link>
        </Button>
      </div>
    );
  }

  const start = async (choice: PayChoice): Promise<ShopPaymentStartResult> => {
    const existing = placed.current;
    const res = existing
      ? await payShopOrder({ code: existing, ...choice }).catch(
          actionUnreachable,
        )
      : await placeShopOrder({
          shopId: shop.id,
          lines: quoteLines,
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
          ...choice,
        }).catch(actionUnreachable);
    if (res.status !== 200 || !("data" in res) || !res.data) {
      return { status: res.status, message: res.message };
    }
    if (!existing) {
      // The order holds the stock now: the cart's work is done.
      placed.current = res.data.code;
      setPlacedCode(res.data.code);
      setPlacedQuote(livePriced);
      setPlacedTotal(res.data.totalMinor);
      clear();
    }
    return {
      status: 200,
      data: { attemptId: res.data.attemptId, payment: res.data.payment },
    };
  };

  const totalMinor = placedTotal ?? priced?.totalMinor ?? 0;
  const editable = !paying && !placedCode;

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_minmax(280px,360px)]">
      <div className="space-y-6">
        <section className="space-y-3 rounded-2xl border border-border p-4 md:p-5">
          <SectionTitle>{t("itemsHeading")}</SectionTitle>
          {placedCode ? (
            <p className="text-sm text-muted-foreground">
              {t("orderPlacedPayBelow", { code: placedCode })}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {lines.map((line) => (
                <CartLineRow
                  key={`${line.productId}:${line.optionId ?? ""}`}
                  line={line}
                  currency={shop.currency}
                  editable={editable}
                  onQuantity={(q) => setQuantity(line, q)}
                  onRemove={() => remove(line)}
                />
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-3 rounded-2xl border border-border p-4 md:p-5">
          <SectionTitle>{t("howToGetIt")}</SectionTitle>
          <fieldset className="space-y-2" disabled={!editable}>
            <legend className="sr-only">{t("howToGetIt")}</legend>
            {offered.map((way) => (
              <label
                key={way}
                className={`flex cursor-pointer gap-3 rounded-xl border px-4 py-3 text-sm ${
                  fulfilment === way
                    ? "border-primary bg-primary/5"
                    : "border-border"
                }`}
              >
                <input
                  type="radio"
                  name="fulfilment"
                  className="mt-1"
                  checked={fulfilment === way}
                  onChange={() => setFulfilment(way)}
                />
                <span>
                  <span className="block font-medium">
                    {t(`fulfilment.${way}`)}
                  </span>
                  <span className="block text-muted-foreground">
                    {way === "pickup"
                      ? shop.pickupAddress
                        ? t("pickupOptionBody", {
                            address: shop.pickupAddress,
                          })
                        : t("pickupOptionBodyNoAddress")
                      : shop.deliveryFeeMinor > 0
                        ? t("deliveryOptionBody", {
                            fee: formatMoney(
                              {
                                amountMinor: shop.deliveryFeeMinor,
                                currency: shop.currency,
                              },
                              { locale },
                            ),
                          })
                        : t("deliveryOptionFree")}
                  </span>
                  {way === "delivery" && shop.deliveryAreas ? (
                    <span className="block text-xs text-muted-foreground">
                      {t("deliveryAreas", { areas: shop.deliveryAreas })}
                    </span>
                  ) : null}
                </span>
              </label>
            ))}
          </fieldset>

          {fulfilment === "delivery" ? (
            <div className="space-y-3">
              <div className="space-y-1">
                <label htmlFor={addressId} className="text-sm font-medium">
                  {t("deliveryAddress")}
                </label>
                <Textarea
                  id={addressId}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  maxLength={SHOP_LIMITS.addressMax}
                  rows={2}
                  disabled={!editable}
                  autoComplete="street-address"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor={phoneId} className="text-sm font-medium">
                  {t("deliveryPhone")}
                </label>
                <Input
                  id={phoneId}
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  maxLength={40}
                  disabled={!editable}
                  autoComplete="tel"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor={deliveryNoteId} className="text-sm font-medium">
                  {t("deliveryNote")}
                </label>
                <Input
                  id={deliveryNoteId}
                  value={deliveryNote}
                  onChange={(e) => setDeliveryNote(e.target.value)}
                  maxLength={SHOP_LIMITS.noteMax}
                  disabled={!editable}
                />
              </div>
            </div>
          ) : null}

          <div className="space-y-1">
            <label htmlFor={buyerNoteId} className="text-sm font-medium">
              {t("buyerNote")}
            </label>
            <Textarea
              id={buyerNoteId}
              value={buyerNote}
              onChange={(e) => setBuyerNote(e.target.value)}
              maxLength={SHOP_LIMITS.noteMax}
              rows={2}
              disabled={!editable}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {fulfilment === "delivery"
              ? t("detailsSharedDelivery")
              : t("detailsSharedPickup")}
          </p>
        </section>
      </div>

      <aside className="space-y-4 md:sticky md:top-24 md:self-start">
        <section className="space-y-4 rounded-2xl border border-border p-4 md:p-5">
          <SectionTitle>{t("summaryHeading")}</SectionTitle>
          {quote.isPending && !priced ? (
            <div className="space-y-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
              <p className="text-xs text-muted-foreground">
                {t("quoteLoading")}
              </p>
            </div>
          ) : quote.isError ? (
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>{t("couldNotLoad")}</p>
              <button
                type="button"
                className="font-medium underline"
                onClick={() => void quote.refetch()}
              >
                {t("tryAgain")}
              </button>
            </div>
          ) : quoteProblem ? (
            <p className="text-sm text-destructive">{quoteProblem}</p>
          ) : priced ? (
            <OrderTotals
              currency={priced.currency}
              subtotalMinor={priced.subtotalMinor}
              deliveryFeeMinor={priced.deliveryFeeMinor}
              serviceFeeMinor={priced.serviceFeeMinor}
              totalMinor={priced.totalMinor}
              delivery={fulfilment === "delivery"}
            />
          ) : null}

          {!shop.takingOrders ? (
            <p className="rounded-lg border border-warning/50 bg-warning/5 px-3 py-2 text-sm">
              {t("notTakingOrders")}
            </p>
          ) : paying || placedCode ? (
            <div className="space-y-3">
              <SupportingText>
                {t("holdNote", { minutes: program.holdMinutes })}
              </SupportingText>
              <PaymentMethodSelector
                kind="shop-order"
                shopId={shop.id}
                amount={toMajor({
                  amountMinor: totalMinor,
                  currency: shop.currency,
                })}
                currency={shop.currency}
                start={start}
                succeededMessage={t("paymentReceivedForYourOrder")}
                orderHref={placedCode ? orderHref(placedCode) : null}
                onPurchaseSucceeded={() => {
                  if (placed.current) router.push(orderHref(placed.current));
                }}
              />
              {placedCode ? null : (
                <button
                  type="button"
                  onClick={() => setPaying(false)}
                  className="text-sm font-medium underline"
                >
                  {t("changeOrder")}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {deliveryMissing ? (
                <p className="text-xs text-muted-foreground">
                  {t("deliveryDetailsMissing")}
                </p>
              ) : null}
              <Button
                className="w-full"
                size="lg"
                disabled={!priced || deliveryMissing || offered.length === 0}
                onClick={() => setPaying(true)}
              >
                {t("continueToPay")}
              </Button>
              <p className="text-xs text-muted-foreground">
                {t("cancelUntilAccepted")}
              </p>
            </div>
          )}
        </section>
      </aside>
    </div>
  );
}

function CartLineRow({
  line,
  currency,
  editable,
  onQuantity,
  onRemove,
}: {
  line: CartLine;
  currency: string;
  editable: boolean;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
}) {
  const t = useTranslations("shop");
  const locale = useLocale();
  const max = Math.min(line.maxPerOrder ?? 100, 100);
  return (
    <li className="flex gap-3 py-3">
      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
        <Image
          src={shopPhotoSrc(line.photo, 56, 56)}
          alt=""
          fill
          sizes="56px"
          className="object-cover"
        />
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate text-sm font-medium">{line.name}</p>
        {line.optionName ? (
          <p className="truncate text-xs text-muted-foreground">
            {line.optionName}
          </p>
        ) : null}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            className="h-7 w-7"
            aria-label={t("fewer")}
            disabled={!editable || line.quantity <= 1}
            onClick={() => onQuantity(line.quantity - 1)}
          >
            <IoRemove />
          </Button>
          <span className="w-6 text-center text-sm tabular-nums">
            {line.quantity}
          </span>
          <Button
            variant="outline"
            size="icon"
            className="h-7 w-7"
            aria-label={t("more")}
            disabled={!editable || line.quantity >= max}
            onClick={() => onQuantity(line.quantity + 1)}
          >
            <IoAdd />
          </Button>
          <button
            type="button"
            aria-label={t("removeLine", { name: line.name })}
            disabled={!editable}
            onClick={onRemove}
            className="ml-1 text-muted-foreground hover:text-destructive disabled:opacity-50"
          >
            <IoTrashOutline />
          </button>
        </div>
      </div>
      <p className="shrink-0 text-sm font-medium tabular-nums">
        {formatMoney(
          { amountMinor: line.unitMinor * line.quantity, currency },
          { locale },
        )}
      </p>
    </li>
  );
}
