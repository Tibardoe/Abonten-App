import { UploadProgress } from "@/components/UploadProgress";
import { useOrganizerEvents } from "@/features/organizer/useOrganizer";
import { useUploadProgress } from "@/features/uploads/useUploadProgress";
import { formatDate } from "@abonten/core/i18n/format";
import { currencySymbol, isKnownCurrency } from "@abonten/core/money";
import { SHOP_CATEGORIES, SHOP_LIMITS } from "@abonten/core/shop/rules";
import type {
  ShopCategory,
  ShopManage,
  ShopPhoto,
  ShopProductManage,
  ShopProductSaveInput,
  ShopProgram,
} from "@abonten/types/shopType";
import {
  AppText,
  Button,
  Chip,
  Field,
  Icon,
  Input,
  KeyboardAwareScrollView,
  Sheet,
  useToast,
} from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { useMemo, useState } from "react";
import { Alert, Pressable, Switch, View } from "react-native";
import { ShopThumb } from "./ShopThumb";
import { inputToCount, inputToMinor, minorToInput } from "./sellerMoney";
import { pickShopPhotos, uploadShopPhoto } from "./shopPhotos";
import { useSaveProduct } from "./useSellerShop";

// Adding or changing an item: name, description, category (BT6), price in
// the shop's currency, up to maxPhotosPerProduct photos, options with their
// own price and stock (sizes, flavours), stock (empty = unlimited), a most
// per order, Sell online (off = a menu item: shown with its price, never
// ordered), shown or hidden, and an optional link to one of the account's
// own events, picked up there on the day. The server checks it all again.

type OptionDraft = {
  key: string;
  id: string | null;
  name: string;
  price: string;
  stock: string;
};

let draftKey = 0;
const nextKey = () => {
  draftKey += 1;
  return `opt-${draftKey}`;
};

function SwitchRow({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View className="flex-row items-center gap-3">
      <View className="flex-1 gap-0.5">
        <AppText variant="bodyStrong">{label}</AppText>
        {hint ? <AppText variant="meta">{hint}</AppText> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
      />
    </View>
  );
}

function EventPickerSheet({
  open,
  onClose,
  selectedId,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  selectedId: string | null;
  onPick: (event: { id: string; title: string } | null) => void;
}) {
  const t = useTranslations("shopAppSeller");
  const { locale } = useLocale();
  const q = useOrganizerEvents({ enabled: open });
  const events = (q.data?.pages ?? [])
    .flatMap((p) => (p.status === 200 ? p.data : []))
    .filter((e) => e.status !== "canceled" && e.status !== "archived");

  return (
    <Sheet open={open} onClose={onClose} title={t("editor.pickEvent")}>
      <View className="gap-2">
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ selected: selectedId === null }}
          onPress={() => onPick(null)}
          className="flex-row items-center gap-3 rounded-xl border border-border px-4 py-3 active:opacity-80"
        >
          <Icon
            name={selectedId === null ? "radio-button-on" : "radio-button-off"}
            size={20}
            tone={selectedId === null ? "primary" : "muted"}
          />
          <AppText variant="body">{t("editor.noEvent")}</AppText>
        </Pressable>
        {q.isPending ? (
          <AppText variant="muted">{t("editor.loadingEvents")}</AppText>
        ) : null}
        {events.map((e) => {
          const selected = e.id === selectedId;
          // On the event's own clock (the venue's zone).
          const day = e.starts_at
            ? formatDate(e.starts_at, locale, {
                year: "numeric",
                month: "short",
                day: "numeric",
                timeZone: e.timezone ?? undefined,
              })
            : "";
          return (
            <Pressable
              key={e.id}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onPick({ id: e.id, title: e.title })}
              className="flex-row items-center gap-3 rounded-xl border border-border px-4 py-3 active:opacity-80"
            >
              <Icon
                name={selected ? "radio-button-on" : "radio-button-off"}
                size={20}
                tone={selected ? "primary" : "muted"}
              />
              <View className="flex-1">
                <AppText variant="body" numberOfLines={2}>
                  {e.title}
                </AppText>
                {day ? <AppText variant="caption">{day}</AppText> : null}
              </View>
            </Pressable>
          );
        })}
        {q.hasNextPage ? (
          <Button
            title={t("editor.moreEvents")}
            variant="ghost"
            loading={q.isFetchingNextPage}
            onPress={() => void q.fetchNextPage()}
          />
        ) : null}
        {!q.isPending && events.length === 0 ? (
          <AppText variant="muted">{t("editor.noEvents")}</AppText>
        ) : null}
      </View>
    </Sheet>
  );
}

export function ProductEditor({
  shop,
  program,
  product,
  onSaved,
}: {
  shop: ShopManage;
  program: ShopProgram;
  /** Null: a new item. */
  product: ShopProductManage | null;
  onSaved: (product: ShopProductManage) => void;
}) {
  const t = useTranslations("shopAppSeller");
  const ts = useTranslations("shop");
  const toast = useToast();
  const save = useSaveProduct(shop.id);
  const progress = useUploadProgress();
  const currency = shop.currency;
  const known = isKnownCurrency(currency);

  const [name, setName] = useState(product?.name ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [category, setCategory] = useState<ShopCategory | null>(
    product?.category ?? null,
  );
  const [price, setPrice] = useState(
    product ? minorToInput(product.priceMinor, currency) : "",
  );
  const [photos, setPhotos] = useState<ShopPhoto[]>(product?.photos ?? []);
  const [uploading, setUploading] = useState(false);
  const [options, setOptions] = useState<OptionDraft[]>(
    (product?.options ?? []).map((o) => ({
      key: nextKey(),
      id: o.id,
      name: o.name,
      price: o.priceMinor != null ? minorToInput(o.priceMinor, currency) : "",
      stock: o.stock != null ? String(o.stock) : "",
    })),
  );
  const [stock, setStock] = useState(
    product?.stock != null ? String(product.stock) : "",
  );
  const [maxPerOrder, setMaxPerOrder] = useState(
    product?.maxPerOrder != null ? String(product.maxPerOrder) : "",
  );
  const [sellOnline, setSellOnline] = useState(product?.sellOnline ?? true);
  const [shown, setShown] = useState(
    product ? product.status !== "hidden" : true,
  );
  const [event, setEvent] = useState<{ id: string; title: string } | null>(
    product?.eventId ? { id: product.eventId, title: "" } : null,
  );
  const [pickupAtEvent, setPickupAtEvent] = useState(
    product?.pickupAtEvent ?? false,
  );
  const [eventSheet, setEventSheet] = useState(false);
  const events = useOrganizerEvents({ enabled: !!product?.eventId });
  const eventTitle = useMemo(() => {
    if (!event) return null;
    if (event.title) return event.title;
    const found = (events.data?.pages ?? [])
      .flatMap((p) => (p.status === 200 ? p.data : []))
      .find((e) => e.id === event.id);
    return found?.title ?? null;
  }, [event, events.data]);

  const room = program.maxPhotosPerProduct - photos.length;
  const priceMinor = known
    ? price.trim() === ""
      ? sellOnline
        ? null
        : 0
      : inputToMinor(price, currency)
    : null;
  const stockValue = stock.trim() === "" ? null : inputToCount(stock);
  const maxValue = maxPerOrder.trim() === "" ? null : inputToCount(maxPerOrder);
  const optionValues = options.map((o) => ({
    id: o.id,
    name: o.name.trim(),
    priceMinor: o.price.trim() === "" ? null : inputToMinor(o.price, currency),
    stock: o.stock.trim() === "" ? null : inputToCount(o.stock),
    priceBad:
      o.price.trim() !== "" && (inputToMinor(o.price, currency) ?? 0) <= 0,
    stockBad: o.stock.trim() !== "" && inputToCount(o.stock) == null,
  }));

  const nameOk =
    name.trim().length >= SHOP_LIMITS.nameMin &&
    name.trim().length <= SHOP_LIMITS.productNameMax;
  const priceOk = priceMinor != null && (!sellOnline || (priceMinor ?? 0) > 0);
  const stockOk = stock.trim() === "" || stockValue != null;
  const maxOk =
    maxPerOrder.trim() === "" ||
    (maxValue != null &&
      maxValue >= 1 &&
      maxValue <= SHOP_LIMITS.maxPerOrderMax);
  const optionsOk = optionValues.every(
    (o) =>
      o.name.length >= 1 &&
      o.name.length <= SHOP_LIMITS.optionNameMax &&
      !o.priceBad &&
      !o.stockBad,
  );
  const canSave =
    nameOk &&
    !!category &&
    priceOk &&
    stockOk &&
    maxOk &&
    optionsOk &&
    !uploading &&
    !save.isPending;

  async function addPhotos() {
    const uris = await pickShopPhotos(room);
    if (uris.length === 0) return;
    setUploading(true);
    progress.start();
    const added: ShopPhoto[] = [];
    try {
      for (const [i, uri] of uris.entries()) {
        try {
          added.push(
            await uploadShopPhoto(uri, (f) =>
              progress.onProgress((i + f) / uris.length),
            ),
          );
        } catch {
          toast.error(t("editor.photoFailed"), {
            description: t("checkConnection"),
          });
        }
      }
    } finally {
      progress.reset();
      setUploading(false);
    }
    if (added.length > 0) {
      setPhotos((list) =>
        [...list, ...added].slice(0, program.maxPhotosPerProduct),
      );
    }
  }

  function movePhoto(index: number, by: -1 | 1) {
    const target = index + by;
    if (target < 0 || target >= photos.length) return;
    const next = [...photos];
    [next[index], next[target]] = [next[target], next[index]];
    setPhotos(next);
  }

  function updateOption(key: string, patch: Partial<OptionDraft>) {
    setOptions((list) =>
      list.map((o) => (o.key === key ? { ...o, ...patch } : o)),
    );
  }

  function removeOption(key: string) {
    setOptions((list) => list.filter((o) => o.key !== key));
  }

  async function submit() {
    if (!canSave || !category || priceMinor == null) return;
    const body: ShopProductSaveInput & { productId?: string | null } = {
      productId: product?.id ?? null,
      name: name.trim(),
      description: description.trim() || null,
      category,
      priceMinor,
      photos,
      stock: options.length > 0 ? null : stockValue,
      maxPerOrder: maxValue,
      sellOnline,
      status: shown ? "active" : "hidden",
      eventId: event?.id ?? null,
      pickupAtEvent: !!event && pickupAtEvent,
      options: optionValues.map((o) => ({
        id: o.id,
        name: o.name,
        priceMinor: o.priceMinor,
        stock: o.stock,
      })),
    };
    try {
      const res = await save.mutateAsync(body);
      if (res.status === 200) {
        toast.success(
          res.data.reviewState === "waiting"
            ? t("editor.savedWaiting")
            : t("editor.saved"),
        );
        onSaved(res.data);
        return;
      }
      toast.error(t("editor.couldNotSave"), { description: res.message });
    } catch {
      toast.error(t("editor.couldNotSave"), {
        description: t("checkConnection"),
      });
    }
  }

  function confirmRemovePhoto(index: number) {
    Alert.alert(t("editor.removePhotoTitle"), undefined, [
      { text: t("notNow"), style: "cancel" },
      {
        text: t("editor.removePhoto"),
        style: "destructive",
        onPress: () => setPhotos((list) => list.filter((_, i) => i !== index)),
      },
    ]);
  }

  const symbol = known ? currencySymbol(currency) : currency;

  return (
    <KeyboardAwareScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 p-4 pb-16"
      keyboardShouldPersistTaps="handled"
    >
      {product?.reviewState === "rejected" && product.reviewReason ? (
        <View className="gap-1 rounded-xl border border-destructive/40 bg-destructive/10 p-3">
          <AppText variant="bodyStrong" tone="error">
            {t("editor.rejectedTitle")}
          </AppText>
          <AppText variant="small">{product.reviewReason}</AppText>
          <AppText variant="caption">{t("editor.rejectedHint")}</AppText>
        </View>
      ) : null}
      {!shop.trusted && !product ? (
        <AppText variant="small" tone="muted">
          {t("editor.firstCheckHint")}
        </AppText>
      ) : null}

      <Field
        label={t("editor.name")}
        error={name.length > 0 && !nameOk ? t("editor.nameLength") : undefined}
      >
        <Input
          value={name}
          onChangeText={setName}
          maxLength={SHOP_LIMITS.productNameMax}
        />
      </Field>

      <Field label={t("editor.description")}>
        <Input
          value={description}
          onChangeText={setDescription}
          maxLength={SHOP_LIMITS.descriptionMax}
          multiline
          style={{ minHeight: 96, textAlignVertical: "top" }}
        />
      </Field>

      <Field label={t("editor.category")} hint={t("editor.categoryHint")}>
        <View className="flex-row flex-wrap gap-2">
          {SHOP_CATEGORIES.map((c) => (
            <Chip
              key={c}
              label={ts(`category.${c}`)}
              selected={c === category}
              onPress={() => setCategory(c)}
            />
          ))}
        </View>
      </Field>

      <SwitchRow
        label={t("editor.sellOnline")}
        hint={sellOnline ? t("editor.sellOnlineOn") : t("editor.sellOnlineOff")}
        value={sellOnline}
        onChange={setSellOnline}
      />

      <Field
        label={options.length > 0 ? t("editor.basePrice") : t("editor.price")}
        hint={options.length > 0 ? t("editor.basePriceHint") : undefined}
        error={
          price.trim() !== "" && !priceOk
            ? sellOnline && priceMinor === 0
              ? t("editor.priceNeeded")
              : t("editor.amountInvalid")
            : undefined
        }
      >
        <Input
          value={price}
          onChangeText={setPrice}
          keyboardType="decimal-pad"
          prefix={symbol}
        />
      </Field>

      <View className="gap-3">
        <AppText variant="label">
          {t("editor.photos", {
            count: photos.length,
            max: program.maxPhotosPerProduct,
          })}
        </AppText>
        {photos.length > 0 ? (
          <View className="flex-row flex-wrap gap-3">
            {photos.map((photo, index) => (
              <View key={photo.publicId} className="w-[30%] gap-1">
                <ShopThumb photo={photo} size={96} radius={10} />
                <View className="flex-row items-center justify-between">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("editor.photoEarlier")}
                    accessibilityState={{ disabled: index === 0 }}
                    disabled={index === 0}
                    onPress={() => movePhoto(index, -1)}
                    className="p-1 active:opacity-60 disabled:opacity-30"
                  >
                    <Icon name="arrow-back" size={16} tone="muted" />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("editor.removePhoto")}
                    onPress={() => confirmRemovePhoto(index)}
                    className="p-1 active:opacity-60"
                  >
                    <Icon name="trash-outline" size={16} tone="destructive" />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("editor.photoLater")}
                    accessibilityState={{
                      disabled: index === photos.length - 1,
                    }}
                    disabled={index === photos.length - 1}
                    onPress={() => movePhoto(index, 1)}
                    className="p-1 active:opacity-60 disabled:opacity-30"
                  >
                    <Icon name="arrow-forward" size={16} tone="muted" />
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        ) : null}
        {room > 0 ? (
          <Button
            title={t("editor.addPhotos")}
            variant="outline"
            leftIcon="images-outline"
            loading={uploading}
            disabled={uploading}
            onPress={() => void addPhotos()}
          />
        ) : null}
        <UploadProgress state={progress} />
      </View>

      <View className="h-px bg-border" />

      <View className="gap-3">
        <View className="gap-0.5">
          <AppText variant="bodyStrong">{t("editor.options")}</AppText>
          <AppText variant="meta">{t("editor.optionsHint")}</AppText>
        </View>
        {options.map((o, i) => {
          const v = optionValues[i];
          return (
            <View
              key={o.key}
              className="gap-2 rounded-xl border border-border p-3"
            >
              <View className="flex-row items-center gap-2">
                <View className="flex-1">
                  <Input
                    value={o.name}
                    onChangeText={(text) => updateOption(o.key, { name: text })}
                    placeholder={t("editor.optionName")}
                    accessibilityLabel={t("editor.optionName")}
                    maxLength={SHOP_LIMITS.optionNameMax}
                    invalid={o.name.length > 0 && v.name.length === 0}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("editor.removeOption")}
                  onPress={() => removeOption(o.key)}
                  className="p-2 active:opacity-60"
                >
                  <Icon name="close-circle-outline" size={20} tone="muted" />
                </Pressable>
              </View>
              <View className="flex-row gap-2">
                <View className="flex-1">
                  <Input
                    value={o.price}
                    onChangeText={(text) =>
                      updateOption(o.key, { price: text })
                    }
                    placeholder={t("editor.optionPrice")}
                    accessibilityLabel={t("editor.optionPrice")}
                    keyboardType="decimal-pad"
                    prefix={symbol}
                    invalid={v.priceBad}
                  />
                </View>
                <View className="flex-1">
                  <Input
                    value={o.stock}
                    onChangeText={(text) =>
                      updateOption(o.key, { stock: text })
                    }
                    placeholder={t("editor.optionStock")}
                    accessibilityLabel={t("editor.optionStock")}
                    keyboardType="number-pad"
                    invalid={v.stockBad}
                  />
                </View>
              </View>
            </View>
          );
        })}
        {options.length < SHOP_LIMITS.optionsMax ? (
          <Button
            title={t("editor.addOption")}
            variant="ghost"
            leftIcon="add"
            onPress={() =>
              setOptions((list) => [
                ...list,
                { key: nextKey(), id: null, name: "", price: "", stock: "" },
              ])
            }
          />
        ) : null}
      </View>

      {options.length === 0 ? (
        <Field
          label={t("editor.stock")}
          hint={t("editor.stockHint")}
          error={stockOk ? undefined : t("editor.countInvalid")}
        >
          <Input
            value={stock}
            onChangeText={setStock}
            keyboardType="number-pad"
            maxLength={7}
          />
        </Field>
      ) : null}

      <Field
        label={t("editor.maxPerOrder")}
        hint={t("editor.maxPerOrderHint")}
        error={maxOk ? undefined : t("editor.maxPerOrderInvalid")}
      >
        <Input
          value={maxPerOrder}
          onChangeText={setMaxPerOrder}
          keyboardType="number-pad"
          maxLength={3}
        />
      </Field>

      <View className="h-px bg-border" />

      <View className="gap-2">
        <AppText variant="label">{t("editor.event")}</AppText>
        <Pressable
          accessibilityRole="button"
          onPress={() => setEventSheet(true)}
          className="flex-row items-center justify-between rounded-lg border border-input px-3 py-3 active:opacity-80"
        >
          <AppText variant="body" tone={event ? "primary" : "muted"}>
            {event
              ? (eventTitle ?? t("editor.linkedEvent"))
              : t("editor.noEvent")}
          </AppText>
          <Icon name="chevron-down" size={18} tone="muted" />
        </Pressable>
        <AppText variant="caption">{t("editor.eventHint")}</AppText>
      </View>
      {event ? (
        <SwitchRow
          label={t("editor.pickupAtEvent")}
          hint={t("editor.pickupAtEventHint")}
          value={pickupAtEvent}
          onChange={setPickupAtEvent}
        />
      ) : null}

      <SwitchRow
        label={t("editor.shown")}
        hint={shown ? t("editor.shownOn") : t("editor.shownOff")}
        value={shown}
        onChange={setShown}
      />

      <Button
        title={product ? t("editor.save") : t("editor.add")}
        loading={save.isPending}
        disabled={!canSave}
        onPress={() => void submit()}
      />

      <EventPickerSheet
        open={eventSheet}
        onClose={() => setEventSheet(false)}
        selectedId={event?.id ?? null}
        onPick={(picked) => {
          setEvent(picked);
          if (!picked) setPickupAtEvent(false);
          setEventSheet(false);
        }}
      />
    </KeyboardAwareScrollView>
  );
}
