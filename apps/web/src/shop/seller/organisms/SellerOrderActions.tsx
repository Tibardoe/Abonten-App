"use client";

import { shopOrderSellerAction } from "@/actions/shop/shopOrderSellerAction";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useConfirm } from "@/hooks/useConfirm";
import { useToast } from "@/hooks/useToast";
import { actionUnreachable } from "@/utils/actionUnreachable";
import { formatDateTimeIn } from "@abonten/core/i18n/format";
import {
  SHOP_DECLINE_REASONS,
  SHOP_LIMITS,
  SHOP_SELLER_CANCEL_REASONS,
} from "@abonten/core/shop/rules";
import type {
  ShopCancelReason,
  ShopSellerAction,
  ShopSellerOrder,
} from "@abonten/types/shopType";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";

type Mode = "decline" | "cancel_seller" | "complete" | null;

/** The reasons a seller may give (SHOP_DECLINE_REASONS, SHOP_SELLER_CANCEL_REASONS). */
type SellerReason = Extract<
  ShopCancelReason,
  "out_of_stock" | "cannot_fulfil" | "not_collected" | "shop_closed" | "other"
>;

/**
 * What the seller can do with the order now (order.actions, the same rule
 * shop_order_transition applies). Declining and cancelling refund the buyer
 * in full and need a reason; handing over a pickup needs the buyer's code.
 */
export default function SellerOrderActions({
  order,
  onDone,
}: {
  order: ShopSellerOrder;
  onDone: (order: ShopSellerOrder) => void;
}) {
  const t = useTranslations("shopSeller");
  const tShop = useTranslations("shop");
  const locale = useLocale();
  const toast = useToast();
  const confirm = useConfirm();
  const reasonId = useId();
  const noteId = useId();
  const codeId = useId();
  const [mode, setMode] = useState<Mode>(null);
  const [reason, setReason] = useState<ShopCancelReason | "">("");
  const [note, setNote] = useState("");
  const [pickupCode, setPickupCode] = useState("");
  const [busy, setBusy] = useState(false);

  const has = (action: ShopSellerAction) => order.actions.includes(action);
  const notCollectedOpen =
    !!order.notCollectedFrom &&
    new Date(order.notCollectedFrom).getTime() <= Date.now();
  const reasons = (
    mode === "decline"
      ? SHOP_DECLINE_REASONS
      : SHOP_SELLER_CANCEL_REASONS.filter(
          (r) => r !== "not_collected" || notCollectedOpen,
        )
  ) as readonly SellerReason[];

  const run = async (
    action: ShopSellerAction,
    extra: {
      reason?: ShopCancelReason | null;
      note?: string | null;
      pickupCode?: string | null;
    } = {},
  ) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await shopOrderSellerAction({
        code: order.code,
        action,
        ...extra,
      }).catch(actionUnreachable);
      if (res.status !== 200 || !("data" in res) || !res.data) {
        toast.error(res.message || t("order.couldNotUpdate"));
        return;
      }
      toast.success(t(`order.done.${action}`));
      setMode(null);
      setReason("");
      setNote("");
      setPickupCode("");
      onDone(res.data);
    } finally {
      setBusy(false);
    }
  };

  const completeDelivery = async () => {
    const ok = await confirm({
      title: t("order.deliveredTitle"),
      message: t("order.deliveredBody"),
      confirmLabel: t("order.markDelivered"),
    });
    if (ok) await run("complete");
  };

  const submitRefusal = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!mode || mode === "complete" || !reason) return;
    const ok = await confirm({
      title:
        mode === "decline" ? t("order.declineTitle") : t("order.cancelTitle"),
      message: t("order.refundBody"),
      confirmLabel:
        mode === "decline"
          ? t("order.declineConfirm")
          : t("order.cancelConfirm"),
    });
    if (!ok) return;
    await run(mode, { reason, note: note.trim() || null });
  };

  const submitPickup = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!/^[0-9]{6}$/.test(pickupCode)) return;
    await run("complete", { pickupCode });
  };

  if (order.actions.length === 0) return null;

  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <h2 className="font-semibold">{t("order.whatNext")}</h2>
      {order.status === "paid" && order.acceptBy ? (
        <p className="text-sm text-muted-foreground">
          {t("order.acceptBy", {
            when: formatDateTimeIn(order.acceptBy, locale, order.timezone),
          })}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {has("accept") ? (
          <Button
            type="button"
            disabled={busy}
            onClick={() => void run("accept")}
          >
            {tShop("sellerAction.accept")}
          </Button>
        ) : null}
        {has("ready") ? (
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => void run("ready")}
          >
            {tShop("sellerAction.ready")}
          </Button>
        ) : null}
        {has("out_for_delivery") ? (
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => void run("out_for_delivery")}
          >
            {tShop("sellerAction.out_for_delivery")}
          </Button>
        ) : null}
        {has("complete") ? (
          order.fulfilment === "pickup" ? (
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => setMode(mode === "complete" ? null : "complete")}
              aria-expanded={mode === "complete"}
            >
              {t("order.handOver")}
            </Button>
          ) : (
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => void completeDelivery()}
            >
              {t("order.markDelivered")}
            </Button>
          )
        ) : null}
        {has("decline") ? (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => {
              setMode(mode === "decline" ? null : "decline");
              setReason("");
            }}
            aria-expanded={mode === "decline"}
          >
            {tShop("sellerAction.decline")}
          </Button>
        ) : null}
        {has("cancel_seller") ? (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => {
              setMode(mode === "cancel_seller" ? null : "cancel_seller");
              setReason("");
            }}
            aria-expanded={mode === "cancel_seller"}
          >
            {tShop("sellerAction.cancel_seller")}
          </Button>
        ) : null}
      </div>

      {mode === "complete" ? (
        <form
          onSubmit={submitPickup}
          className="flex flex-wrap items-end gap-2 rounded-md bg-muted p-3"
        >
          <div className="space-y-1">
            <label htmlFor={codeId} className="text-sm font-medium">
              {t("order.pickupCode")}
            </label>
            <Input
              id={codeId}
              value={pickupCode}
              onChange={(e) =>
                setPickupCode(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              className="w-40 bg-background font-mono tracking-widest"
            />
            <p className="text-xs text-muted-foreground">
              {t("order.pickupCodeHint")}
            </p>
          </div>
          <Button
            type="submit"
            disabled={busy || !/^[0-9]{6}$/.test(pickupCode)}
          >
            {t("order.handOverConfirm")}
          </Button>
        </form>
      ) : null}

      {mode === "decline" || mode === "cancel_seller" ? (
        <form
          onSubmit={submitRefusal}
          className="space-y-3 rounded-md bg-muted p-3"
        >
          <p className="text-sm">{t("order.refundBody")}</p>
          <div className="space-y-1">
            <label htmlFor={reasonId} className="text-sm font-medium">
              {t("order.reason")}
            </label>
            <Select
              id={reasonId}
              value={reason}
              onChange={(e) =>
                setReason(e.target.value as ShopCancelReason | "")
              }
              className="bg-background"
            >
              <option value="" disabled>
                {t("order.chooseReason")}
              </option>
              {reasons.map((code) => (
                <option key={code} value={code}>
                  {t(`reasonChoice.${code}`)}
                </option>
              ))}
            </Select>
            {mode === "cancel_seller" &&
            order.status === "ready" &&
            !notCollectedOpen &&
            order.notCollectedFrom ? (
              <p className="text-xs text-muted-foreground">
                {t("order.notCollectedFrom", {
                  when: formatDateTimeIn(
                    order.notCollectedFrom,
                    locale,
                    order.timezone,
                  ),
                })}
              </p>
            ) : null}
          </div>
          <div className="space-y-1">
            <label htmlFor={noteId} className="text-sm font-medium">
              {t("order.noteToBuyer")}
            </label>
            <Textarea
              id={noteId}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              maxLength={SHOP_LIMITS.noteMax}
              className="bg-background"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              variant="destructive"
              disabled={busy || !reason}
            >
              {mode === "decline"
                ? t("order.declineConfirm")
                : t("order.cancelConfirm")}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setMode(null)}>
              {t("form.cancel")}
            </Button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
