"use client";

import { saveShop } from "@/actions/shop/saveShop";
import PostAutoComplete from "@/components/atoms/PostAutoComplete";
import { Button } from "@/components/ui/button";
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
import { currencySymbol } from "@abonten/core/money/formatMoney";
import { toMajorString, tryFromMajor } from "@abonten/core/money/money";
import { SHOP_LIMITS } from "@abonten/core/shop/rules";
import type {
  ShopManage,
  ShopPhoto,
  ShopProgram,
} from "@abonten/types/shopType";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import ShopPhotosField from "../molecules/ShopPhotosField";

const READY_CHOICES = [15, 30, 60, 120, 240, 1440, 2880] as const;

type Translator = ReturnType<typeof useTranslations>;

function buildSchema(t: Translator, currency: string | null) {
  return z
    .object({
      name: z
        .string()
        .trim()
        .min(SHOP_LIMITS.nameMin, t("form.shopNameLength"))
        .max(SHOP_LIMITS.shopNameMax, t("form.shopNameLength")),
      about: z.string().max(SHOP_LIMITS.aboutMax, t("form.tooLong")),
      pickupEnabled: z.boolean(),
      pickupAddress: z.string().max(SHOP_LIMITS.addressMax, t("form.tooLong")),
      pickupInstructions: z
        .string()
        .max(SHOP_LIMITS.noteMax, t("form.tooLong")),
      deliveryEnabled: z.boolean(),
      deliveryFee: z.string(),
      deliveryAreas: z.string().max(500, t("form.tooLong")),
      deliveryNote: z.string().max(SHOP_LIMITS.noteMax, t("form.tooLong")),
      readyMinutes: z.string(),
      autoAccept: z.boolean(),
      contactPhone: z.string().max(40, t("form.tooLong")),
    })
    .superRefine((v, ctx) => {
      if (!v.pickupEnabled && !v.deliveryEnabled) {
        ctx.addIssue({
          code: "custom",
          path: ["deliveryEnabled"],
          message: t("form.chooseFulfilment"),
        });
      }
      if (v.pickupEnabled && !v.pickupAddress.trim()) {
        ctx.addIssue({
          code: "custom",
          path: ["pickupAddress"],
          message: t("form.pickupAddressNeeded"),
        });
      }
      if (v.deliveryEnabled) {
        const fee = v.deliveryFee.trim();
        // Before the shop exists its currency is not known yet: any
        // number that is not negative is accepted, and converted once it is.
        const parsed = fee
          ? currency
            ? tryFromMajor(fee, currency)
            : Number.isFinite(Number(fee))
              ? { amountMinor: Number(fee) }
              : null
          : { amountMinor: 0 };
        if (!parsed || parsed.amountMinor < 0) {
          ctx.addIssue({
            code: "custom",
            path: ["deliveryFee"],
            message: t("form.feeInvalid"),
          });
        }
        if (!v.deliveryAreas.trim()) {
          ctx.addIssue({
            code: "custom",
            path: ["deliveryAreas"],
            message: t("form.areasNeeded"),
          });
        }
      }
    });
}

type Values = z.infer<ReturnType<typeof buildSchema>>;

type Props = {
  program: ShopProgram;
  onSaved: (shop: ShopManage) => void;
  onCancel?: () => void;
} & (
  | {
      mode: "create";
      placeId: string | null;
      placeName: string | null;
      /** The currency the new shop will sell in (its market's). */
      currency?: string | null;
    }
  | { mode: "edit"; shop: ShopManage }
);

/**
 * Opens a shop or changes its details. A place's shop takes the place's
 * address and position; an account's own shop is found by the address
 * picked here. The delivery fee is typed in the shop's currency and sent
 * in minor units (a new shop learns its currency from its market, so its
 * fee is saved right after it opens).
 */
export default function ShopSettingsForm(props: Props) {
  const t = useTranslations("shopSeller");
  const toast = useToast();
  const shop = props.mode === "edit" ? props.shop : null;
  const placeId = shop
    ? shop.placeId
    : props.mode === "create"
      ? props.placeId
      : null;
  const currency =
    shop?.currency ??
    (props.mode === "create" ? (props.currency ?? null) : null);
  const schema = useMemo(() => buildSchema(t, currency), [t, currency]);

  const [image, setImage] = useState<ShopPhoto[]>(
    shop?.image ? [shop.image] : [],
  );
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(
    shop?.location ?? null,
  );
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name:
        shop?.name ??
        (props.mode === "create" && props.placeName ? props.placeName : ""),
      about: shop?.about ?? "",
      pickupEnabled: shop ? shop.pickupEnabled : true,
      pickupAddress: shop?.pickupAddress ?? "",
      pickupInstructions: shop?.pickupInstructions ?? "",
      deliveryEnabled: shop ? shop.deliveryEnabled : false,
      deliveryFee:
        shop && shop.deliveryFeeMinor > 0
          ? toMajorString({
              amountMinor: shop.deliveryFeeMinor,
              currency: shop.currency,
            })
          : "",
      deliveryAreas: shop?.deliveryAreas ?? "",
      deliveryNote: shop?.deliveryNote ?? "",
      readyMinutes: shop?.readyMinutes ? String(shop.readyMinutes) : "",
      autoAccept: shop?.autoAccept ?? false,
      contactPhone: shop?.contactPhone ?? "",
    },
  });
  const pickupEnabled = form.watch("pickupEnabled");
  const deliveryEnabled = form.watch("deliveryEnabled");
  const readyMinutes = form.watch("readyMinutes");
  // Delivery stays editable for a shop that already offers it while
  // Abonten has paused delivery for everyone, so the seller can turn it off.
  const deliveryOffered =
    props.program.deliveryEnabled || !!shop?.deliveryEnabled;

  const feeMinor = (text: string, code: string): number => {
    const trimmed = text.trim();
    if (!trimmed) return 0;
    return tryFromMajor(trimmed, code)?.amountMinor ?? 0;
  };

  const onSubmit = form.handleSubmit(async (v) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const base = {
        name: v.name.trim(),
        about: v.about.trim() || null,
        image: image[0] ?? null,
        pickupEnabled: v.pickupEnabled,
        pickupAddress: v.pickupAddress.trim() || null,
        pickupInstructions: v.pickupInstructions.trim() || null,
        location: placeId ? null : location,
        deliveryEnabled: v.deliveryEnabled,
        deliveryAreas: v.deliveryAreas.trim() || null,
        deliveryNote: v.deliveryNote.trim() || null,
        readyMinutes: v.readyMinutes ? Number(v.readyMinutes) : null,
        autoAccept: v.autoAccept,
        contactPhone: v.contactPhone.trim() || null,
      };
      const res = await saveShop({
        ...base,
        shopId: shop?.id ?? null,
        placeId: shop ? undefined : placeId,
        deliveryFeeMinor:
          currency && v.deliveryEnabled ? feeMinor(v.deliveryFee, currency) : 0,
      }).catch(actionUnreachable);
      if (res.status !== 200 || !("data" in res) || !res.data) {
        toast.error(res.message || t("form.couldNotSave"));
        return;
      }
      let saved = res.data;
      // A new shop whose currency was not known before it opened: save its
      // delivery fee in it now.
      const fee =
        !shop && !currency && v.deliveryEnabled
          ? feeMinor(v.deliveryFee, saved.currency)
          : 0;
      if (fee > 0) {
        const again = await saveShop({
          ...base,
          shopId: saved.id,
          deliveryFeeMinor: fee,
        }).catch(actionUnreachable);
        if (again.status === 200 && "data" in again && again.data) {
          saved = again.data;
        } else {
          toast.error(again.message || t("form.feeNotSaved"));
        }
      }
      toast.success(shop ? t("form.saved") : t("form.opened"));
      props.onSaved(saved);
    } finally {
      setSubmitting(false);
    }
  });

  const readyOptions = useMemo(() => {
    const chosen = Number(readyMinutes);
    const list: number[] = [...READY_CHOICES];
    if (chosen && !list.includes(chosen)) list.push(chosen);
    return list.sort((a, b) => a - b);
  }, [readyMinutes]);

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
        <section className="space-y-4">
          <h2 className="font-semibold">{t("form.aboutSection")}</h2>
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("form.name")}</FormLabel>
                <FormControl>
                  <Input {...field} maxLength={SHOP_LIMITS.shopNameMax} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="about"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("form.about")}</FormLabel>
                <FormControl>
                  <Textarea
                    {...field}
                    maxLength={SHOP_LIMITS.aboutMax}
                    rows={3}
                  />
                </FormControl>
                <FormDescription>{t("form.aboutHint")}</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <ShopPhotosField
            photos={image}
            onChange={(update) => setImage((previous) => update(previous))}
            max={1}
            label={t("form.image")}
            hint={t("form.imageHint")}
          />
        </section>

        <section className="space-y-4">
          <h2 className="font-semibold">{t("form.pickupSection")}</h2>
          <FormField
            control={form.control}
            name="pickupEnabled"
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
                    <span className="font-medium">{t("form.pickupOn")}</span>
                    <span className="block text-muted-foreground">
                      {t("form.pickupOnHint")}
                    </span>
                  </span>
                </label>
              </FormItem>
            )}
          />
          {pickupEnabled ? (
            <>
              <FormField
                control={form.control}
                name="pickupAddress"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("form.pickupAddress")}</FormLabel>
                    {placeId ? (
                      <FormControl>
                        <Input {...field} maxLength={SHOP_LIMITS.addressMax} />
                      </FormControl>
                    ) : (
                      <PostAutoComplete
                        value={field.value}
                        address={{
                          address: (text: string) => {
                            field.onChange(text);
                            if (location) setLocation(null);
                          },
                        }}
                        onSelectCoordinates={(picked) => {
                          field.onChange(
                            picked.address.slice(0, SHOP_LIMITS.addressMax),
                          );
                          setLocation({ lat: picked.lat, lng: picked.lng });
                        }}
                        placeholderText={{
                          text: t("form.pickupAddressPlaceholder"),
                          svgUrl: "/assets/images/location.svg",
                        }}
                      />
                    )}
                    <FormDescription>
                      {placeId
                        ? t("form.pickupAddressPlaceHint")
                        : location
                          ? t("form.pickupAddressPinned")
                          : t("form.pickupAddressOwnHint")}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="pickupInstructions"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("form.pickupInstructions")}</FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        rows={2}
                        maxLength={SHOP_LIMITS.noteMax}
                        placeholder={t("form.pickupInstructionsPlaceholder")}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </>
          ) : null}
        </section>

        {deliveryOffered ? (
          <section className="space-y-4">
            <h2 className="font-semibold">{t("form.deliverySection")}</h2>
            <FormField
              control={form.control}
              name="deliveryEnabled"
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
                        {t("form.deliveryOn")}
                      </span>
                      <span className="block text-muted-foreground">
                        {t("form.deliveryOnHint")}
                      </span>
                    </span>
                  </label>
                  <FormMessage />
                </FormItem>
              )}
            />
            {deliveryEnabled ? (
              <>
                <FormField
                  control={form.control}
                  name="deliveryFee"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        {currency
                          ? t("form.deliveryFeeIn", {
                              symbol: currencySymbol(currency),
                            })
                          : t("form.deliveryFee")}
                      </FormLabel>
                      <FormControl>
                        <Input {...field} inputMode="decimal" placeholder="0" />
                      </FormControl>
                      <FormDescription>
                        {t("form.deliveryFeeHint")}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="deliveryAreas"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("form.deliveryAreas")}</FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          rows={2}
                          maxLength={500}
                          placeholder={t("form.deliveryAreasPlaceholder")}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="deliveryNote"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("form.deliveryNote")}</FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          rows={2}
                          maxLength={SHOP_LIMITS.noteMax}
                          placeholder={t("form.deliveryNotePlaceholder")}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <p className="rounded-md bg-muted p-3 text-xs text-muted-foreground">
                  {t("form.deliveryYours")}
                </p>
              </>
            ) : null}
          </section>
        ) : null}

        <section className="space-y-4">
          <h2 className="font-semibold">{t("form.ordersSection")}</h2>
          <FormField
            control={form.control}
            name="readyMinutes"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("form.readyIn")}</FormLabel>
                <FormControl>
                  <Select {...field}>
                    <option value="">{t("form.readyNotSaid")}</option>
                    {readyOptions.map((minutes) => (
                      <option key={minutes} value={String(minutes)}>
                        {t("form.readyChoice", { minutes })}
                      </option>
                    ))}
                  </Select>
                </FormControl>
                <FormDescription>{t("form.readyHint")}</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="autoAccept"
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
                    <span className="font-medium">{t("form.autoAccept")}</span>
                    <span className="block text-muted-foreground">
                      {t("form.autoAcceptHint", {
                        hours: props.program.acceptWithinHours,
                      })}
                    </span>
                  </span>
                </label>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="contactPhone"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("form.contactPhone")}</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    type="tel"
                    autoComplete="tel"
                    maxLength={40}
                  />
                </FormControl>
                <FormDescription>{t("form.contactPhoneHint")}</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </section>

        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={submitting}>
            {submitting
              ? t("form.saving")
              : shop
                ? t("form.save")
                : t("form.openShop")}
          </Button>
          {props.onCancel ? (
            <Button type="button" variant="outline" onClick={props.onCancel}>
              {t("form.cancel")}
            </Button>
          ) : null}
        </div>
      </form>
    </Form>
  );
}
