import type { ShopCancelReason } from "@abonten/types/shopType";
import { AppText, Button, Field, Icon, Input, Sheet } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";

// Declining a paid order or cancelling an accepted one: the seller says why
// (the reason codes of SHOP_DECLINE_REASONS / SHOP_SELLER_CANCEL_REASONS)
// and may add a note the buyer reads. Both refund the buyer in full.

export function ReasonSheet({
  open,
  onClose,
  kind,
  reasons,
  busy,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  kind: "decline" | "cancel";
  reasons: readonly ShopCancelReason[];
  busy: boolean;
  onConfirm: (reason: ShopCancelReason, note: string | null) => void;
}) {
  const t = useTranslations("shopAppSeller");
  const ts = useTranslations("shop");
  const [reason, setReason] = useState<ShopCancelReason | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (open) {
      setReason(null);
      setNote("");
    }
  }, [open]);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={
        kind === "decline" ? t("reason.declineTitle") : t("reason.cancelTitle")
      }
      footer={
        <Button
          title={
            kind === "decline"
              ? t("reason.declineConfirm")
              : t("reason.cancelConfirm")
          }
          variant="destructive"
          loading={busy}
          disabled={!reason || busy}
          onPress={() => {
            if (reason) onConfirm(reason, note.trim() ? note.trim() : null);
          }}
        />
      }
    >
      <View className="gap-4">
        <AppText variant="body" tone="muted">
          {t("reason.refundInFull")}
        </AppText>
        <View className="gap-2" accessibilityRole="radiogroup">
          {reasons.map((code) => {
            const selected = reason === code;
            return (
              <Pressable
                key={code}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => setReason(code)}
                className={`flex-row items-center gap-3 rounded-xl border px-4 py-3 active:opacity-80 ${
                  selected ? "border-primary bg-primary/10" : "border-border"
                }`}
              >
                <Icon
                  name={selected ? "radio-button-on" : "radio-button-off"}
                  size={20}
                  tone={selected ? "primary" : "muted"}
                />
                <AppText variant="body" className="flex-1">
                  {ts(`cancelReason.${code}`)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        <Field label={t("reason.noteLabel")} hint={t("reason.noteHint")}>
          <Input
            value={note}
            onChangeText={setNote}
            maxLength={500}
            multiline
            style={{ minHeight: 72, textAlignVertical: "top" }}
          />
        </Field>
      </View>
    </Sheet>
  );
}
