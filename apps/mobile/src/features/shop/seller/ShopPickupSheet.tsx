import type { ShopSellerOrder } from "@abonten/types/shopType";
import {
  AppText,
  Button,
  Field,
  Icon,
  Input,
  Sheet,
  useToast,
} from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import {
  type BarcodeScanningResult,
  CameraView,
  useCameraPermissions,
} from "expo-camera";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Platform, View } from "react-native";
import { shopMoney } from "./sellerMoney";
import { usePickupLookup, useSellerOrderAction } from "./useSellerShop";

// Handing over a pickup order. The buyer shows a QR (or reads out the
// 6-digit pickup code from their order screen); the seller scans it or
// types it. In "lookup" mode the code finds the shop's open pickup orders
// that carry it (shop.manage.pickup) and each can be handed over; in
// "order" mode it completes the one order being looked at. The server
// checks the code either way (shop_order_transition), so a wrong one is
// refused there, not guessed here.

const SCAN_COOLDOWN_MS = 2500;

/**
 * The 6-digit pickup code in a scanned QR: the bare code, a quoted one, or
 * a link carrying it as `pickup=` / `code=`. Never a digit run inside a
 * longer one (an order code such as SHP-23456789 is not a pickup code).
 */
export function parsePickupCode(raw: string): string | null {
  let value = raw.trim();
  if (value.startsWith('"') && value.endsWith('"')) {
    try {
      value = JSON.parse(value);
    } catch {
      value = value.slice(1, -1);
    }
  }
  if (/^[0-9]{6}$/.test(value)) return value;
  const param = value.match(
    /[?&#](?:pickup|pickupCode|code)=([0-9]{6})(?![0-9])/i,
  );
  if (param) return param[1];
  const lone = value.match(/(?:^|[^0-9A-Z-])([0-9]{6})(?![0-9])/i);
  return lone ? lone[1] : null;
}

export type PickupMode =
  | { kind: "lookup"; shopId: string }
  | { kind: "order"; code: string };

export function ShopPickupSheet({
  open,
  onClose,
  mode,
  onHandedOver,
}: {
  open: boolean;
  onClose: () => void;
  mode: PickupMode;
  /** After an order is handed over (its code). */
  onHandedOver?: (code: string) => void;
}) {
  const t = useTranslations("shopAppSeller");
  const { locale } = useLocale();
  const toast = useToast();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanning, setScanning] = useState(false);
  const [typed, setTyped] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [matches, setMatches] = useState<ShopSellerOrder[] | null>(null);
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const lockedRef = useRef(false);
  const cooldownRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lookup = usePickupLookup(mode.kind === "lookup" ? mode.shopId : "");
  const act = useSellerOrderAction();
  const busy = lookup.isPending || act.isPending;

  useEffect(() => {
    if (!open) {
      setScanning(false);
      setTyped("");
      setMessage(null);
      setMatches(null);
      setActiveCode(null);
      lockedRef.current = false;
    }
    return () => {
      if (cooldownRef.current) clearTimeout(cooldownRef.current);
    };
  }, [open]);

  const handOver = useCallback(
    async (orderCode: string, pickupCode: string) => {
      setMessage(null);
      try {
        const res = await act.mutateAsync({
          code: orderCode,
          body: { action: "complete", pickupCode },
        });
        if (res.status === 200) {
          toast.success(t("pickup.handedOver", { code: orderCode }));
          setMatches((list) =>
            list ? list.filter((o) => o.code !== orderCode) : list,
          );
          onHandedOver?.(orderCode);
          if (mode.kind === "order") onClose();
          return;
        }
        setMessage(res.message ?? t("pickup.couldNotHandOver"));
      } catch {
        setMessage(t("checkConnection"));
      }
    },
    [act, mode.kind, onClose, onHandedOver, t, toast],
  );

  const submitCode = useCallback(
    async (code: string) => {
      setActiveCode(code);
      setMessage(null);
      if (mode.kind === "order") {
        await handOver(mode.code, code);
        return;
      }
      try {
        const res = await lookup.mutateAsync(code);
        if (res.status !== 200) {
          setMatches(null);
          setMessage(res.message ?? t("pickup.couldNotFind"));
          return;
        }
        setMatches(res.data);
        if (res.data.length === 0) setMessage(t("pickup.noOrderWithCode"));
      } catch {
        setMessage(t("checkConnection"));
      }
    },
    [handOver, lookup, mode, t],
  );

  const onScanned = useCallback(
    (result: BarcodeScanningResult) => {
      if (lockedRef.current || busy) return;
      const code = parsePickupCode(result.data);
      lockedRef.current = true;
      cooldownRef.current = setTimeout(() => {
        lockedRef.current = false;
      }, SCAN_COOLDOWN_MS);
      if (!code) {
        setMessage(t("pickup.notAPickupCode"));
        return;
      }
      setScanning(false);
      setTyped(code);
      void submitCode(code);
    },
    [busy, t, submitCode],
  );

  const denied = permission?.granted === false && !permission.canAskAgain;
  const validTyped = /^[0-9]{6}$/.test(typed);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={
        mode.kind === "order" ? t("pickup.completeTitle") : t("pickup.title")
      }
      footer={<Button title={t("done")} variant="outline" onPress={onClose} />}
    >
      <View className="gap-4">
        <AppText variant="body" tone="muted">
          {mode.kind === "order"
            ? t("pickup.completeIntro")
            : t("pickup.intro")}
        </AppText>

        {scanning ? (
          denied ? (
            <View className="items-center gap-3 py-2">
              <Icon name="camera-outline" size={36} tone="muted" />
              <AppText variant="bodyStrong" className="text-center">
                {t("pickup.cameraOff")}
              </AppText>
              <Button
                title={t("pickup.openSettings")}
                variant="outline"
                size="sm"
                onPress={() =>
                  Platform.OS === "ios"
                    ? Linking.openURL("app-settings:")
                    : Linking.openSettings()
                }
              />
            </View>
          ) : !permission?.granted ? (
            <View className="items-center gap-3 py-2">
              <AppText variant="muted" className="text-center">
                {t("pickup.allowCamera")}
              </AppText>
              <Button
                title={t("pickup.allowCameraButton")}
                size="sm"
                onPress={() => requestPermission()}
              />
            </View>
          ) : (
            <View className="gap-2">
              <View
                className="overflow-hidden rounded-2xl bg-black"
                style={{ aspectRatio: 1 }}
              >
                <CameraView
                  style={{ flex: 1 }}
                  facing="back"
                  barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                  onBarcodeScanned={onScanned}
                />
              </View>
              <AppText variant="caption" className="text-center">
                {t("pickup.pointCamera")}
              </AppText>
            </View>
          )
        ) : (
          <Button
            title={t("pickup.scanQr")}
            variant="outline"
            leftIcon="qr-code-outline"
            onPress={() => {
              setMessage(null);
              setScanning(true);
              if (permission && !permission.granted && permission.canAskAgain) {
                void requestPermission();
              }
            }}
          />
        )}

        <Field label={t("pickup.typeCode")}>
          <Input
            value={typed}
            onChangeText={(v) => setTyped(v.replace(/[^0-9]/g, "").slice(0, 6))}
            keyboardType="number-pad"
            maxLength={6}
            accessibilityLabel={t("pickup.typeCode")}
            style={{ letterSpacing: 4, fontSize: 20 }}
          />
        </Field>
        <Button
          title={
            mode.kind === "order" ? t("pickup.handOver") : t("pickup.find")
          }
          loading={busy}
          disabled={!validTyped || busy}
          onPress={() => void submitCode(typed)}
        />

        {message ? (
          <View className="flex-row items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2.5">
            <Icon name="alert-circle" size={18} tone="destructive" />
            <AppText variant="small" tone="error" className="flex-1">
              {message}
            </AppText>
          </View>
        ) : null}

        {mode.kind === "lookup" && matches && matches.length > 0 && activeCode
          ? matches.map((order) => (
              <View
                key={order.id}
                className="gap-2 rounded-xl border border-border bg-card p-3"
              >
                <View className="flex-row items-center justify-between gap-2">
                  <AppText variant="bodyStrong">{order.code}</AppText>
                  <AppText variant="metaStrong">
                    {shopMoney(
                      order.subtotalMinor + order.deliveryFeeMinor,
                      order.currency,
                      locale,
                    )}
                  </AppText>
                </View>
                {order.buyerName ? (
                  <AppText variant="meta">
                    {t("pickup.forBuyer", { name: order.buyerName })}
                  </AppText>
                ) : null}
                {order.lines.map((line) => (
                  <AppText key={line.id} variant="small">
                    {line.optionName
                      ? t("orders.lineWithOption", {
                          quantity: line.quantity,
                          name: line.name,
                          option: line.optionName,
                        })
                      : t("orders.line", {
                          quantity: line.quantity,
                          name: line.name,
                        })}
                  </AppText>
                ))}
                <Button
                  title={t("pickup.handOver")}
                  size="sm"
                  loading={act.isPending}
                  disabled={busy}
                  onPress={() => void handOver(order.code, activeCode)}
                />
              </View>
            ))
          : null}
      </View>
    </Sheet>
  );
}
