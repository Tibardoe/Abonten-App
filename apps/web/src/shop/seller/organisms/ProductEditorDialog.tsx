"use client";

import getOrganizerEvents from "@/actions/getOrganizerEvents";
import { saveShopProduct } from "@/actions/shop/saveShopProduct";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/useToast";
import { actionUnreachable } from "@/utils/actionUnreachable";
import { formatDate } from "@abonten/core/i18n/format";
import { currencySymbol } from "@abonten/core/money/formatMoney";
import { toMajorString, tryFromMajor } from "@abonten/core/money/money";
import { SHOP_CATEGORIES, SHOP_LIMITS } from "@abonten/core/shop/rules";
import type {
  ShopCategory,
  ShopManage,
  ShopPhoto,
  ShopProductManage,
  ShopProgram,
} from "@abonten/types/shopType";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { IoAddOutline, IoTrashOutline } from "react-icons/io5";
import { z } from "zod";
import ShopPhotosField from "../molecules/ShopPhotosField";
import { sellerShopKeys } from "../sellerShopKeys";

type Translator = ReturnType<typeof useTranslations>;

const WHOLE = /^\d+$/;

function buildSchema(t: Translator, currency: string) {
  const amount = (text: string) => tryFromMajor(text.trim(), currency);
  const wholeOrEmpty = (min: number, max: number) =>
    z.string().refine(
      (text) => {
        const v = text.trim();
        if (!v) return true;
        if (!WHOLE.test(v)) return false;
        const n = Number(v);
        return n >= min && n <= max;
      },
      t("product.wholeNumber", { min, max }),
    );
  return z
    .object({
      name: z
        .string()
        .trim()
        .min(SHOP_LIMITS.nameMin, t("product.nameLength"))
        .max(SHOP_LIMITS.productNameMax, t("product.nameLength")),
      description: z
        .string()
        .max(SHOP_LIMITS.descriptionMax, t("form.tooLong")),
      category: z
        .string()
        .refine(
          (code) => (SHOP_CATEGORIES as readonly string[]).includes(code),
          t("product.chooseCategory"),
        ),
      price: z.string(),
      stock: wholeOrEmpty(0, 1_000_000),
      maxPerOrder: wholeOrEmpty(1, SHOP_LIMITS.maxPerOrderMax),
      sellOnline: z.boolean(),
      visible: z.boolean(),
      eventId: z.string(),
      pickupAtEvent: z.boolean(),
      options: z
        .array(
          z.object({
            optionId: z.string().nullable(),
            name: z
              .string()
              .trim()
              .min(1, t("product.optionNameLength"))
              .max(SHOP_LIMITS.optionNameMax, t("product.optionNameLength")),
            price: z.string().refine((text) => {
              if (!text.trim()) return true;
              const m = amount(text);
              return !!m && m.amountMinor > 0;
            }, t("product.priceInvalid")),
            stock: wholeOrEmpty(0, 1_000_000),
          }),
        )
        .max(
          SHOP_LIMITS.optionsMax,
          t("product.tooManyOptions", { max: SHOP_LIMITS.optionsMax }),
        ),
    })
    .superRefine((v, ctx) => {
      const text = v.price.trim();
      const m = text ? amount(text) : { amountMinor: 0 };
      if (!m || m.amountMinor < 0) {
        ctx.addIssue({
          code: "custom",
          path: ["price"],
          message: t("product.priceInvalid"),
        });
      } else if (v.sellOnline && m.amountMinor <= 0) {
        ctx.addIssue({
          code: "custom",
          path: ["price"],
          message: t("product.priceNeeded"),
        });
      }
    });
}

type Values = z.infer<ReturnType<typeof buildSchema>>;

function minorOf(text: string, currency: string): number | null {
  const v = text.trim();
  if (!v) return null;
  return tryFromMajor(v, currency)?.amountMinor ?? null;
}

function majorText(amountMinor: number | null, currency: string): string {
  return amountMinor == null ? "" : toMajorString({ amountMinor, currency });
}

/**
 * Adds an item to the shop or changes one: its photos, price, options
 * (each with its own price and stock if it has one), stock, how many one
 * order may take, whether it can be ordered online or is on the menu only,
 * and the seller's own event it belongs to.
 */
export default function ProductEditorDialog({
  shop,
  program,
  product,
  onClose,
  onSaved,
}: {
  shop: ShopManage;
  program: ShopProgram;
  /** Null: a new item. */
  product: ShopProductManage | null;
  onClose: () => void;
  onSaved: (product: ShopProductManage) => void;
}) {
  const t = useTranslations("shopSeller");
  const tShop = useTranslations("shop");
  const locale = useLocale();
  const toast = useToast();
  const currency = shop.currency;
  const schema = useMemo(() => buildSchema(t, currency), [t, currency]);
  const [photos, setPhotos] = useState<ShopPhoto[]>(product?.photos ?? []);
  const [submitting, setSubmitting] = useState(false);

  const events = useQuery({
    queryKey: sellerShopKeys.events(),
    queryFn: async () => getOrganizerEvents({ pageSize: 50 }),
    staleTime: 60_000,
  });
  const now = Date.now();
  const eventChoices = (
    events.data?.status === 200 ? events.data.data : []
  ).filter(
    (e) =>
      e.id === product?.eventId ||
      (e.status !== "canceled" &&
        e.status !== "archived" &&
        !(e.ends_at && new Date(e.ends_at).getTime() < now)),
  );

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: product?.name ?? "",
      description: product?.description ?? "",
      category: product?.category ?? "",
      price: product ? majorText(product.priceMinor, currency) : "",
      stock: product?.stock == null ? "" : String(product.stock),
      maxPerOrder:
        product?.maxPerOrder == null ? "" : String(product.maxPerOrder),
      sellOnline: product ? product.sellOnline : program.sellingEnabled,
      visible: product ? product.status !== "hidden" : true,
      eventId: product?.eventId ?? "",
      pickupAtEvent: product?.pickupAtEvent ?? false,
      options: (product?.options ?? []).map((o) => ({
        optionId: o.id,
        name: o.name,
        price: majorText(o.priceMinor, currency),
        stock: o.stock == null ? "" : String(o.stock),
      })),
    },
  });
  const options = useFieldArray({ control: form.control, name: "options" });
  const eventId = form.watch("eventId");
  const sellOnline = form.watch("sellOnline");

  const onSubmit = form.handleSubmit(async (v) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await saveShopProduct({
        shopId: shop.id,
        productId: product?.id ?? null,
        name: v.name.trim(),
        description: v.description.trim() || null,
        category: v.category as ShopCategory,
        priceMinor: minorOf(v.price, currency) ?? 0,
        photos,
        stock: v.options.length > 0 || !v.stock.trim() ? null : Number(v.stock),
        maxPerOrder: v.maxPerOrder.trim() ? Number(v.maxPerOrder) : null,
        sellOnline: v.sellOnline,
        status: v.visible ? "active" : "hidden",
        eventId: v.eventId || null,
        pickupAtEvent: !!v.eventId && v.pickupAtEvent,
        options: v.options.map((o) => ({
          id: o.optionId,
          name: o.name.trim(),
          priceMinor: minorOf(o.price, currency),
          stock: o.stock.trim() ? Number(o.stock) : null,
        })),
      }).catch(actionUnreachable);
      if (res.status !== 200 || !("data" in res) || !res.data) {
        toast.error(res.message || t("product.couldNotSave"));
        return;
      }
      toast.success(product ? t("product.saved") : t("product.added"));
      onSaved(res.data);
    } finally {
      setSubmitting(false);
    }
  });

  const symbol = currencySymbol(currency);

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {product ? t("product.editTitle") : t("product.addTitle")}
          </DialogTitle>
          <DialogDescription>
            {shop.trusted
              ? t("product.trustedHint")
              : t("product.firstCheckHint")}
          </DialogDescription>
        </DialogHeader>

        {product?.reviewState === "rejected" && product.reviewReason ? (
          <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
            {t("product.rejectedBecause", { reason: product.reviewReason })}
          </p>
        ) : null}

        <Form {...form}>
          <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("product.name")}</FormLabel>
                  <FormControl>
                    <Input {...field} maxLength={SHOP_LIMITS.productNameMax} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("product.description")}</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      rows={3}
                      maxLength={SHOP_LIMITS.descriptionMax}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("product.category")}</FormLabel>
                    <FormControl>
                      <Select {...field}>
                        <option value="" disabled>
                          {t("product.chooseCategoryOption")}
                        </option>
                        {SHOP_CATEGORIES.map((code) => (
                          <option key={code} value={code}>
                            {tShop(`category.${code}`)}
                          </option>
                        ))}
                      </Select>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="price"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("product.priceIn", { symbol })}</FormLabel>
                    <FormControl>
                      <Input {...field} inputMode="decimal" />
                    </FormControl>
                    {options.fields.length > 0 ? (
                      <FormDescription>
                        {t("product.priceWithOptionsHint")}
                      </FormDescription>
                    ) : null}
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <ShopPhotosField
              photos={photos}
              onChange={(update) => setPhotos((previous) => update(previous))}
              max={program.maxPhotosPerProduct}
              label={t("product.photos")}
              hint={t("product.photosHint")}
            />

            <fieldset className="space-y-3">
              <legend className="text-sm font-medium">
                {t("product.options")}
              </legend>
              <p className="text-xs text-muted-foreground">
                {t("product.optionsHint")}
              </p>
              {options.fields.map((row, index) => (
                <div
                  key={row.id}
                  className="grid grid-cols-[1fr_7rem_6rem_auto] items-start gap-2"
                >
                  <FormField
                    control={form.control}
                    name={`options.${index}.name`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="sr-only">
                          {t("product.optionName")}
                        </FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            placeholder={t("product.optionNamePlaceholder")}
                            maxLength={SHOP_LIMITS.optionNameMax}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name={`options.${index}.price`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="sr-only">
                          {t("product.optionPrice")}
                        </FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            inputMode="decimal"
                            placeholder={t("product.optionPricePlaceholder", {
                              symbol,
                            })}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name={`options.${index}.stock`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="sr-only">
                          {t("product.optionStock")}
                        </FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            inputMode="numeric"
                            placeholder={t("product.stockPlaceholder")}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => options.remove(index)}
                    className="mt-2 p-1 text-destructive hover:text-destructive/80"
                    aria-label={t("product.removeOption")}
                  >
                    <IoTrashOutline aria-hidden />
                  </button>
                </div>
              ))}
              {options.fields.length < SHOP_LIMITS.optionsMax ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    options.append({
                      optionId: null,
                      name: "",
                      price: "",
                      stock: "",
                    })
                  }
                >
                  <IoAddOutline aria-hidden />
                  {t("product.addOption")}
                </Button>
              ) : null}
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              {options.fields.length === 0 ? (
                <FormField
                  control={form.control}
                  name="stock"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("product.stock")}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          inputMode="numeric"
                          placeholder={t("product.stockPlaceholder")}
                        />
                      </FormControl>
                      <FormDescription>
                        {t("product.stockHint")}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : null}
              <FormField
                control={form.control}
                name="maxPerOrder"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("product.maxPerOrder")}</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        inputMode="numeric"
                        placeholder={t("product.noLimit")}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="sellOnline"
              render={({ field }) => (
                <FormItem>
                  <label className="flex items-start gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 accent-primary"
                      checked={field.value}
                      onChange={(e) => field.onChange(e.target.checked)}
                    />
                    <span>
                      <span className="font-medium">
                        {t("product.sellOnline")}
                      </span>
                      <span className="block text-muted-foreground">
                        {sellOnline
                          ? t("product.sellOnlineHint")
                          : t("product.menuOnlyHint")}
                      </span>
                    </span>
                  </label>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="visible"
              render={({ field }) => (
                <FormItem>
                  <label className="flex items-start gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 accent-primary"
                      checked={field.value}
                      onChange={(e) => field.onChange(e.target.checked)}
                    />
                    <span>
                      <span className="font-medium">
                        {t("product.visible")}
                      </span>
                      <span className="block text-muted-foreground">
                        {t("product.visibleHint")}
                      </span>
                    </span>
                  </label>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="eventId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("product.event")}</FormLabel>
                  <FormControl>
                    <Select {...field} disabled={events.isPending}>
                      <option value="">{t("product.noEvent")}</option>
                      {eventChoices.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.starts_at
                            ? t("product.eventChoice", {
                                title: e.title,
                                date: formatDate(e.starts_at, locale, {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                  timeZone: e.timezone ?? undefined,
                                }),
                              })
                            : e.title}
                        </option>
                      ))}
                    </Select>
                  </FormControl>
                  <FormDescription>
                    {events.isError ||
                    (events.data && events.data.status !== 200)
                      ? t("product.eventsUnavailable")
                      : t("product.eventHint")}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            {eventId ? (
              <FormField
                control={form.control}
                name="pickupAtEvent"
                render={({ field }) => (
                  <FormItem>
                    <label className="flex items-start gap-3 text-sm">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 accent-primary"
                        checked={field.value}
                        onChange={(e) => field.onChange(e.target.checked)}
                      />
                      <span>
                        <span className="font-medium">
                          {t("product.pickupAtEvent")}
                        </span>
                        <span className="block text-muted-foreground">
                          {t("product.pickupAtEventHint")}
                        </span>
                      </span>
                    </label>
                  </FormItem>
                )}
              />
            ) : null}

            <p className="text-xs text-muted-foreground">
              {t("product.allowedGoods")}
            </p>

            <div className="flex flex-wrap justify-end gap-3">
              <Button type="button" variant="outline" onClick={onClose}>
                {t("form.cancel")}
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting
                  ? t("form.saving")
                  : product
                    ? t("form.save")
                    : t("product.add")}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
