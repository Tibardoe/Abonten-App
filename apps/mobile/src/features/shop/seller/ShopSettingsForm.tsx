import { UploadProgress } from "@/components/UploadProgress";
import { usePlacesAutocomplete } from "@/features/discovery/usePlacesAutocomplete";
import { useUploadProgress } from "@/features/uploads/useUploadProgress";
import { currencySymbol, isKnownCurrency } from "@abonten/core/money";
import { SHOP_LIMITS } from "@abonten/core/shop/rules";
import type {
  ShopManage,
  ShopPhoto,
  ShopProgram,
  ShopSaveInput,
} from "@abonten/types/shopType";
import {
  AppText,
  Button,
  Field,
  Input,
  KeyboardAwareScrollView,
  useToast,
} from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { useState } from "react";
import { ActivityIndicator, Pressable, Switch, View } from "react-native";
import { ShopThumb } from "./ShopThumb";
import { inputToCount, inputToMinor, minorToInput } from "./sellerMoney";
import { pickShopPhotos, uploadShopPhoto } from "./shopPhotos";
import { useSaveShop } from "./useSellerShop";

// A shop's details, for opening one or changing it: its name and photo,
// pickup (address and instructions), the seller's own delivery (a flat fee
// in the shop's currency, the areas they cover, a note — BT2, only while
// the programme allows delivery), how long an order takes to prepare,
// accepting paid orders automatically, and a phone number for buyers.

type Mode =
  | { kind: "new"; placeId: string | null; defaultName: string }
  | { kind: "edit"; shop: ShopManage };

function SwitchRow({
  label,
  hint,
  value,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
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
        disabled={disabled}
        accessibilityLabel={label}
      />
    </View>
  );
}

export function ShopSettingsForm({
  mode,
  program,
  currency,
  onSaved,
}: {
  mode: Mode;
  program: ShopProgram;
  /** The shop's currency; for a new shop the seller's market's, if known. */
  currency: string | null;
  onSaved: (shop: ShopManage) => void;
}) {
  const t = useTranslations("shopAppSeller");
  const toast = useToast();
  const save = useSaveShop();
  const progress = useUploadProgress();
  const shop = mode.kind === "edit" ? mode.shop : null;

  const [name, setName] = useState(
    shop?.name ?? (mode.kind === "new" ? mode.defaultName : ""),
  );
  const [about, setAbout] = useState(shop?.about ?? "");
  const [image, setImage] = useState<ShopPhoto | null>(shop?.image ?? null);
  const [uploading, setUploading] = useState(false);
  const [pickupEnabled, setPickupEnabled] = useState(
    shop?.pickupEnabled ?? true,
  );
  const [pickupAddress, setPickupAddress] = useState(shop?.pickupAddress ?? "");
  // A place's shop is found by its place; an account's own shop by the
  // point its pickup address was picked at (as on the website).
  const placeShop = mode.kind === "new" ? !!mode.placeId : !!shop?.placeId;
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(
    shop?.location ?? null,
  );
  const autocomplete = usePlacesAutocomplete();
  const [resolving, setResolving] = useState(false);
  const [pickupInstructions, setPickupInstructions] = useState(
    shop?.pickupInstructions ?? "",
  );
  const [deliveryEnabled, setDeliveryEnabled] = useState(
    shop?.deliveryEnabled ?? false,
  );
  const [fee, setFee] = useState(
    currency ? minorToInput(shop?.deliveryFeeMinor ?? 0, currency) : "",
  );
  const [deliveryAreas, setDeliveryAreas] = useState(shop?.deliveryAreas ?? "");
  const [deliveryNote, setDeliveryNote] = useState(shop?.deliveryNote ?? "");
  const [readyMinutes, setReadyMinutes] = useState(
    shop?.readyMinutes != null ? String(shop.readyMinutes) : "",
  );
  const [autoAccept, setAutoAccept] = useState(shop?.autoAccept ?? false);
  const [contactPhone, setContactPhone] = useState(shop?.contactPhone ?? "");

  // Delivery is offered while the programme allows it; a shop that already
  // delivers keeps its settings visible so they can be switched off.
  const deliveryOffered = program.deliveryEnabled || !!shop?.deliveryEnabled;
  const knownCurrency = currency && isKnownCurrency(currency) ? currency : null;
  const feeMinor =
    deliveryEnabled && knownCurrency
      ? fee.trim() === ""
        ? 0
        : inputToMinor(fee, knownCurrency)
      : 0;
  const ready = readyMinutes.trim() === "" ? null : inputToCount(readyMinutes);

  const nameOk =
    name.trim().length >= SHOP_LIMITS.nameMin &&
    name.trim().length <= SHOP_LIMITS.shopNameMax;
  const fulfilmentOk = pickupEnabled || deliveryEnabled;
  const feeOk = feeMinor != null;
  const readyOk = ready === null || (ready >= 5 && ready <= 10080);
  const canSave =
    nameOk && fulfilmentOk && feeOk && readyOk && !uploading && !save.isPending;

  async function pickImage() {
    const [uri] = await pickShopPhotos(1);
    if (!uri) return;
    setUploading(true);
    progress.start();
    try {
      setImage(await uploadShopPhoto(uri, progress.onProgress));
    } catch {
      toast.error(t("settings.photoFailed"), {
        description: t("checkConnection"),
      });
    } finally {
      progress.reset();
      setUploading(false);
    }
  }

  async function submit() {
    if (!canSave || feeMinor == null) return;
    const body: ShopSaveInput & { shopId?: string | null } = {
      shopId: shop?.id ?? null,
      placeId: mode.kind === "new" ? mode.placeId : undefined,
      name: name.trim(),
      about: about.trim() || null,
      image,
      pickupEnabled,
      pickupAddress: pickupAddress.trim() || null,
      pickupInstructions: pickupInstructions.trim() || null,
      location: placeShop ? null : location,
      deliveryEnabled,
      deliveryFeeMinor: deliveryEnabled ? feeMinor : 0,
      deliveryAreas: deliveryAreas.trim() || null,
      deliveryNote: deliveryNote.trim() || null,
      readyMinutes: ready,
      autoAccept,
      contactPhone: contactPhone.trim() || null,
    };
    try {
      const res = await save.mutateAsync(body);
      if (res.status === 200) {
        toast.success(
          mode.kind === "new" ? t("settings.opened") : t("settings.saved"),
        );
        onSaved(res.data);
        return;
      }
      toast.error(t("settings.couldNotSave"), { description: res.message });
    } catch {
      toast.error(t("settings.couldNotSave"), {
        description: t("checkConnection"),
      });
    }
  }

  return (
    <KeyboardAwareScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 p-4 pb-16"
      keyboardShouldPersistTaps="handled"
    >
      <Field
        label={t("settings.name")}
        error={
          name.length > 0 && !nameOk ? t("settings.nameLength") : undefined
        }
      >
        <Input
          value={name}
          onChangeText={setName}
          maxLength={SHOP_LIMITS.shopNameMax}
        />
      </Field>

      <Field label={t("settings.about")} hint={t("settings.aboutHint")}>
        <Input
          value={about}
          onChangeText={setAbout}
          maxLength={SHOP_LIMITS.aboutMax}
          multiline
          style={{ minHeight: 96, textAlignVertical: "top" }}
        />
      </Field>

      <Field label={t("settings.photo")}>
        <View className="flex-row items-center gap-3">
          <ShopThumb photo={image} size={72} radius={14} />
          <View className="flex-1 gap-2">
            <Button
              title={image ? t("settings.changePhoto") : t("settings.addPhoto")}
              variant="outline"
              size="sm"
              loading={uploading}
              disabled={uploading}
              onPress={() => void pickImage()}
            />
            {image ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setImage(null)}
                className="active:opacity-60"
              >
                <AppText variant="small" tone="error">
                  {t("settings.removePhoto")}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        </View>
        <UploadProgress state={progress} />
      </Field>

      <View className="h-px bg-border" />

      <SwitchRow
        label={t("settings.pickup")}
        hint={t("settings.pickupHint")}
        value={pickupEnabled}
        onChange={setPickupEnabled}
      />
      {pickupEnabled ? (
        <>
          <Field
            label={t("settings.pickupAddress")}
            hint={
              placeShop
                ? undefined
                : location
                  ? t("settings.pickupAddressPinned")
                  : t("settings.pickupAddressOwnHint")
            }
          >
            <Input
              value={pickupAddress}
              onChangeText={(text) => {
                setPickupAddress(text);
                if (!placeShop) {
                  autocomplete.setQuery(text);
                  // Typing after a pick: the pin no longer holds.
                  if (location) setLocation(null);
                }
              }}
              placeholder={
                placeShop ? undefined : t("settings.pickupAddressPlaceholder")
              }
              maxLength={SHOP_LIMITS.addressMax}
              autoCorrect={false}
            />
            {resolving ? (
              <View className="py-1">
                <ActivityIndicator size="small" />
              </View>
            ) : null}
            {!placeShop && autocomplete.predictions.length > 0 ? (
              <View className="overflow-hidden rounded-lg border border-border">
                {autocomplete.predictions.map((p) => (
                  <Pressable
                    accessibilityRole="button"
                    key={p.placeId}
                    onPress={async () => {
                      setResolving(true);
                      const picked = await autocomplete.resolvePlace(p.placeId);
                      setResolving(false);
                      autocomplete.clear();
                      if (!picked) {
                        toast.error(t("settings.pickupAddressNotFound"));
                        return;
                      }
                      const text = picked.address.slice(
                        0,
                        SHOP_LIMITS.addressMax,
                      );
                      autocomplete.fill(text);
                      setPickupAddress(text);
                      setLocation({ lat: picked.lat, lng: picked.lng });
                    }}
                    className="border-border border-b px-3 py-2 active:opacity-70"
                  >
                    <AppText variant="small">{p.primary}</AppText>
                    {p.secondary ? (
                      <AppText variant="caption">{p.secondary}</AppText>
                    ) : null}
                  </Pressable>
                ))}
              </View>
            ) : null}
          </Field>
          <Field
            label={t("settings.pickupInstructions")}
            hint={t("settings.pickupInstructionsHint")}
          >
            <Input
              value={pickupInstructions}
              onChangeText={setPickupInstructions}
              maxLength={SHOP_LIMITS.noteMax}
              multiline
              style={{ minHeight: 72, textAlignVertical: "top" }}
            />
          </Field>
        </>
      ) : null}

      {deliveryOffered ? (
        <>
          <SwitchRow
            label={t("settings.delivery")}
            hint={t("settings.deliveryHint")}
            value={deliveryEnabled}
            onChange={setDeliveryEnabled}
          />
          {deliveryEnabled ? (
            <>
              {knownCurrency ? (
                <Field
                  label={t("settings.deliveryFee")}
                  hint={t("settings.deliveryFeeHint")}
                  error={feeOk ? undefined : t("settings.amountInvalid")}
                >
                  <Input
                    value={fee}
                    onChangeText={setFee}
                    keyboardType="decimal-pad"
                    prefix={currencySymbol(knownCurrency)}
                  />
                </Field>
              ) : null}
              <Field
                label={t("settings.deliveryAreas")}
                hint={t("settings.deliveryAreasHint")}
              >
                <Input
                  value={deliveryAreas}
                  onChangeText={setDeliveryAreas}
                  maxLength={500}
                  multiline
                  style={{ minHeight: 64, textAlignVertical: "top" }}
                />
              </Field>
              <Field label={t("settings.deliveryNote")}>
                <Input
                  value={deliveryNote}
                  onChangeText={setDeliveryNote}
                  maxLength={SHOP_LIMITS.noteMax}
                  multiline
                  style={{ minHeight: 64, textAlignVertical: "top" }}
                />
              </Field>
            </>
          ) : null}
        </>
      ) : null}
      {!fulfilmentOk ? (
        <AppText variant="small" tone="error">
          {t("settings.chooseFulfilment")}
        </AppText>
      ) : null}

      <View className="h-px bg-border" />

      <Field
        label={t("settings.readyMinutes")}
        hint={t("settings.readyMinutesHint")}
        error={readyOk ? undefined : t("settings.readyMinutesInvalid")}
      >
        <Input
          value={readyMinutes}
          onChangeText={setReadyMinutes}
          keyboardType="number-pad"
          maxLength={5}
        />
      </Field>

      <SwitchRow
        label={t("settings.autoAccept")}
        hint={t("settings.autoAcceptHint", {
          hours: program.acceptWithinHours,
        })}
        value={autoAccept}
        onChange={setAutoAccept}
      />

      <Field
        label={t("settings.contactPhone")}
        hint={t("settings.contactPhoneHint")}
      >
        <Input
          value={contactPhone}
          onChangeText={setContactPhone}
          keyboardType="phone-pad"
          maxLength={40}
        />
      </Field>

      <Button
        title={mode.kind === "new" ? t("settings.open") : t("settings.save")}
        loading={save.isPending}
        disabled={!canSave}
        onPress={() => void submit()}
      />
    </KeyboardAwareScrollView>
  );
}
