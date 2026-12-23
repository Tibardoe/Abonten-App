import type { ShopManage, ShopProgram } from "@abonten/types/shopType";
import { AppText, Button, Card, Overline, useToast } from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { router } from "expo-router";
import { Alert, View } from "react-native";
import { shopMoney } from "./sellerMoney";
import { useSetShopStatus } from "./useSellerShop";

// The shop's settings at a glance, a way into the form, and its state:
// pause (buyers see the shop but cannot order), open again, or close for
// good (refused while orders are still open; the service says so). A shop
// Abonten paused can only be closed by its seller.

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View className="gap-0.5">
      <AppText variant="caption">{label}</AppText>
      <AppText variant="body">{value}</AppText>
    </View>
  );
}

export function ShopSettingsTab({
  shop,
  program,
}: {
  shop: ShopManage;
  program: ShopProgram;
}) {
  const t = useTranslations("shopAppSeller");
  const { locale } = useLocale();
  const toast = useToast();
  const setStatus = useSetShopStatus();
  const pausedByAbonten = shop.pausedReason === "staff";

  async function change(status: "open" | "paused" | "closed") {
    try {
      const res = await setStatus.mutateAsync({ shopId: shop.id, status });
      if (res.status === 200) {
        toast.success(t(`status.done.${status}`));
        if (status === "closed") router.replace("/(app)/organizer/shop");
        return;
      }
      toast.error(t("status.couldNotChange"), { description: res.message });
    } catch {
      toast.error(t("status.couldNotChange"), {
        description: t("checkConnection"),
      });
    }
  }

  function confirm(status: "open" | "paused" | "closed") {
    Alert.alert(
      t(`status.confirm.${status}.title`),
      t(`status.confirm.${status}.body`),
      [
        { text: t("notNow"), style: "cancel" },
        {
          text: t(`status.confirm.${status}.action`),
          style: status === "closed" ? "destructive" : "default",
          onPress: () => void change(status),
        },
      ],
    );
  }

  return (
    <View className="gap-4">
      <Card className="gap-3">
        <Overline>{t("settings.summary")}</Overline>
        <Line
          label={t("settings.pickup")}
          value={
            shop.pickupEnabled
              ? (shop.pickupAddress ?? t("settings.pickupOnNoAddress"))
              : t("settings.off")
          }
        />
        {program.deliveryEnabled || shop.deliveryEnabled ? (
          <Line
            label={t("settings.delivery")}
            value={
              shop.deliveryEnabled && shop.deliveryFeeMinor <= 0
                ? t("settings.deliveryOnFree")
                : shop.deliveryEnabled
                  ? t("settings.deliveryOnFee", {
                      fee: shopMoney(
                        shop.deliveryFeeMinor,
                        shop.currency,
                        locale,
                      ),
                    })
                  : t("settings.off")
            }
          />
        ) : null}
        <Line
          label={t("settings.autoAccept")}
          value={shop.autoAccept ? t("settings.on") : t("settings.off")}
        />
        {shop.readyMinutes != null ? (
          <Line
            label={t("settings.readyMinutes")}
            value={t("settings.minutes", { count: shop.readyMinutes })}
          />
        ) : null}
        <Button
          title={t("settings.edit")}
          variant="outline"
          disabled={shop.status === "closed"}
          onPress={() =>
            router.push(`/(app)/organizer/shop/settings?shop=${shop.id}`)
          }
        />
        {shop.status !== "closed" ? (
          <Button
            title={t("settings.viewAsBuyer")}
            variant="ghost"
            onPress={() => router.push(`/(app)/shop/${shop.slug}`)}
          />
        ) : null}
      </Card>

      <Card className="gap-3">
        <Overline>{t("status.title")}</Overline>
        <AppText variant="body">
          {pausedByAbonten
            ? t("status.pausedByAbonten")
            : t(`status.now.${shop.status}`)}
        </AppText>
        {shop.status === "open" ? (
          <Button
            title={t("status.pause")}
            variant="outline"
            loading={setStatus.isPending}
            disabled={setStatus.isPending}
            onPress={() => confirm("paused")}
          />
        ) : null}
        {shop.status === "paused" && !pausedByAbonten ? (
          <Button
            title={t("status.reopen")}
            loading={setStatus.isPending}
            disabled={setStatus.isPending}
            onPress={() => confirm("open")}
          />
        ) : null}
        {shop.status !== "closed" ? (
          <Button
            title={t("status.close")}
            variant="ghost"
            disabled={setStatus.isPending}
            onPress={() => confirm("closed")}
          />
        ) : null}
      </Card>
    </View>
  );
}
