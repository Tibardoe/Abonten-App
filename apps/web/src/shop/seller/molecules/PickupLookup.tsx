"use client";

import { findShopPickupOrders } from "@/actions/shop/findShopPickupOrders";
import { shopOrderSellerAction } from "@/actions/shop/shopOrderSellerAction";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useConfirm } from "@/hooks/useConfirm";
import { useToast } from "@/hooks/useToast";
import { actionUnreachable } from "@/utils/actionUnreachable";
import { formatMoney } from "@abonten/core/money/formatMoney";
import type { ShopSellerOrder } from "@abonten/types/shopType";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useId, useState } from "react";

/**
 * The counter: the buyer says (or shows) their 6-digit pickup code, the
 * seller types it, sees the order it opens and hands it over. Completing
 * sends the code again, which the database checks.
 */
export default function PickupLookup({
  shopId,
  onCompleted,
}: {
  shopId: string;
  onCompleted: () => void;
}) {
  const t = useTranslations("shopSeller");
  const locale = useLocale();
  const toast = useToast();
  const confirm = useConfirm();
  const inputId = useId();
  const [code, setCode] = useState("");
  const [found, setFound] = useState<ShopSellerOrder[] | null>(null);
  const [busy, setBusy] = useState(false);
  const valid = /^[0-9]{6}$/.test(code);

  const lookUp = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    try {
      const res = await findShopPickupOrders({
        shopId,
        pickupCode: code,
      }).catch(actionUnreachable);
      if (res.status !== 200 || !("data" in res) || !res.data) {
        toast.error(res.message || t("pickup.couldNotLookUp"));
        setFound(null);
        return;
      }
      setFound(res.data);
    } finally {
      setBusy(false);
    }
  };

  const handOver = async (order: ShopSellerOrder) => {
    if (busy) return;
    const ok = await confirm({
      title: t("pickup.handOverTitle", { code: order.code }),
      message: t("pickup.handOverBody"),
      confirmLabel: t("pickup.handOver"),
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await shopOrderSellerAction({
        code: order.code,
        action: "complete",
        pickupCode: code,
      }).catch(actionUnreachable);
      if (res.status !== 200) {
        toast.error(res.message || t("pickup.couldNotComplete"));
        return;
      }
      toast.success(t("pickup.completed"));
      setCode("");
      setFound(null);
      onCompleted();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <div>
        <h3 className="font-semibold">{t("pickup.title")}</h3>
        <p className="text-sm text-muted-foreground">{t("pickup.body")}</p>
      </div>
      <form onSubmit={lookUp} className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <label htmlFor={inputId} className="text-sm font-medium">
            {t("pickup.codeLabel")}
          </label>
          <Input
            id={inputId}
            value={code}
            onChange={(e) => {
              setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
              setFound(null);
            }}
            inputMode="numeric"
            autoComplete="off"
            className="w-40 font-mono tracking-widest"
            maxLength={6}
          />
        </div>
        <Button type="submit" disabled={!valid || busy}>
          {t("pickup.find")}
        </Button>
      </form>
      {found ? (
        found.length === 0 ? (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {t("pickup.noMatch")}
          </p>
        ) : (
          <ul className="space-y-2" aria-live="polite">
            {found.map((order) => (
              <li
                key={order.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-muted p-3 text-sm"
              >
                <div className="min-w-0">
                  <Link
                    href={`/manage/shop/orders/${order.code}`}
                    className="font-mono font-semibold hover:underline"
                  >
                    {order.code}
                  </Link>
                  <p className="text-muted-foreground">
                    {t("pickup.matchSummary", {
                      buyer: order.buyerName ?? t("orders.aBuyer"),
                      count: order.lines.reduce(
                        (acc, l) => acc + l.quantity,
                        0,
                      ),
                      amount: formatMoney(
                        {
                          amountMinor:
                            order.subtotalMinor + order.deliveryFeeMinor,
                          currency: order.currency,
                        },
                        { locale },
                      ),
                    })}
                  </p>
                </div>
                {order.actions.includes("complete") ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handOver(order)}
                  >
                    {t("pickup.handOver")}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )
      ) : null}
    </section>
  );
}
