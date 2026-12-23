"use client";

import { useConfirm } from "@/components/ConfirmProvider";
import { StepUpButton } from "@/components/StepUpButton";
import { Button, Card, cn } from "@/components/ui";
import { actionUnreachable } from "@/lib/actionUnreachable";
import { adminShopAction } from "@/server/actions/shop";
import type { ShopStatus } from "@abonten/types/shopType";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

// Staff pause a shop (no new orders; the seller cannot reopen it) or lift a
// pause staff made. Paid orders carry on either way: the seller can still
// fulfil, cancel and refund them. shop.manage + a fresh re-auth + a reason,
// audited.

export function ShopStaffActions({
  shopId,
  status,
  pausedReason,
  canManage,
  stepUpFresh,
}: {
  shopId: string;
  status: ShopStatus;
  pausedReason: string | null;
  canManage: boolean;
  stepUpFresh: boolean;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const [pending, start] = useTransition();
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (status === "closed") return null;
  const canPause = status === "open" || pausedReason !== "staff";
  const canResume = status === "paused" && pausedReason === "staff";

  if (!canManage) {
    return (
      <Card className="p-3 text-sm text-muted-foreground">
        Pausing a shop needs the “Manage the Shop” permission.
      </Card>
    );
  }
  if (!stepUpFresh) {
    return (
      <Card className="flex items-center gap-2 p-3 text-sm">
        Pausing or reopening a shop needs a fresh identity check.
        <StepUpButton next={`/shop/shops/${shopId}`} />
      </Card>
    );
  }

  const run = (action: "pause" | "resume") =>
    start(async () => {
      setMsg(null);
      const res = await adminShopAction({
        shopId,
        action,
        reason: reason.trim(),
      }).catch(actionUnreachable);
      setMsg({
        ok: res.status === 200,
        text:
          res.message ?? (res.status === 200 ? "Done." : "Couldn't do that."),
      });
      if (res.status === 200) {
        setReason("");
        router.refresh();
      }
    });

  return (
    <Card className="space-y-3 p-4">
      <p className="text-sm font-semibold">Staff actions</p>
      <label className="block text-sm">
        <span className="font-medium">Reason (kept in the audit log)</span>
        <input
          value={reason}
          maxLength={500}
          onChange={(e) => setReason(e.target.value)}
          className="mt-1 w-full rounded border border-border bg-background px-2 py-1.5 text-sm"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        {canPause && !canResume ? (
          <Button
            size="sm"
            variant="danger"
            disabled={pending || reason.trim().length < 5}
            onClick={async () => {
              if (
                await confirm(
                  "Pause this shop? It takes no new orders and the seller can't reopen it. Paid orders carry on.",
                  { confirmLabel: "Pause shop", danger: true },
                )
              ) {
                run("pause");
              }
            }}
          >
            Pause shop
          </Button>
        ) : null}
        {canResume ? (
          <Button
            size="sm"
            disabled={pending || reason.trim().length < 5}
            onClick={async () => {
              if (
                await confirm(
                  "Lift the pause? The shop takes orders again at once.",
                  { confirmLabel: "Reopen shop" },
                )
              ) {
                run("resume");
              }
            }}
          >
            Lift the pause
          </Button>
        ) : null}
      </div>
      {msg ? (
        <p
          role={msg.ok ? "status" : "alert"}
          className={cn(
            "text-sm",
            msg.ok ? "text-muted-foreground" : "text-destructive",
          )}
        >
          {msg.text}
        </p>
      ) : null}
    </Card>
  );
}
