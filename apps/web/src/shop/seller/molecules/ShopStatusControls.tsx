"use client";

import { setShopStatus } from "@/actions/shop/setShopStatus";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/hooks/useConfirm";
import { useToast } from "@/hooks/useToast";
import { actionUnreachable } from "@/utils/actionUnreachable";
import type { ShopManage } from "@abonten/types/shopType";
import { useTranslations } from "next-intl";
import { useState } from "react";

/** Pause, reopen or close the shop. Closing is for good; the service refuses
 * it while orders are still open. */
export default function ShopStatusControls({
  shop,
  onChanged,
  onClosed,
}: {
  shop: ShopManage;
  onChanged: (shop: ShopManage) => void;
  onClosed: () => void;
}) {
  const t = useTranslations("shopSeller");
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const pausedByStaff =
    shop.status === "paused" && shop.pausedReason === "staff";

  const change = async (status: "open" | "paused" | "closed") => {
    if (busy) return;
    if (status === "paused") {
      const ok = await confirm({
        title: t("status.pauseTitle"),
        message: t("status.pauseBody"),
        confirmLabel: t("status.pause"),
      });
      if (!ok) return;
    }
    if (status === "closed") {
      const ok = await confirm({
        title: t("status.closeTitle"),
        message: t("status.closeBody"),
        confirmLabel: t("status.close"),
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const res = await setShopStatus({ shopId: shop.id, status }).catch(
        actionUnreachable,
      );
      if (res.status !== 200 || !("data" in res) || !res.data) {
        toast.error(res.message || t("status.couldNotChange"));
        return;
      }
      if (status === "closed") {
        toast.success(t("status.closed"));
        onClosed();
        return;
      }
      toast.success(
        status === "open" ? t("status.reopened") : t("status.paused"),
      );
      onChanged(res.data);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <h2 className="font-semibold">{t("status.title")}</h2>
      {pausedByStaff ? (
        <p className="text-sm text-muted-foreground">
          {t("status.pausedByStaffBody")}
        </p>
      ) : shop.status === "paused" ? (
        <p className="text-sm text-muted-foreground">
          {t("status.pausedBody")}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">{t("status.openBody")}</p>
      )}
      <div className="flex flex-wrap gap-3">
        {!pausedByStaff && shop.status === "open" ? (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => void change("paused")}
          >
            {t("status.pause")}
          </Button>
        ) : null}
        {!pausedByStaff && shop.status === "paused" ? (
          <Button
            type="button"
            disabled={busy}
            onClick={() => void change("open")}
          >
            {t("status.reopen")}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="destructive"
          disabled={busy}
          onClick={() => void change("closed")}
        >
          {t("status.close")}
        </Button>
      </div>
    </section>
  );
}
