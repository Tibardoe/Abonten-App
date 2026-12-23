"use client";

import { useConfirm } from "@/components/ConfirmProvider";
import { StepUpButton } from "@/components/StepUpButton";
import { Button, Card, cn } from "@/components/ui";
import { actionUnreachable } from "@/lib/actionUnreachable";
import { refundToolPurchase, resolveToolRefund } from "@/server/actions/tools";
import type { ToolPurchaseStatus } from "@abonten/types/toolsType";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

// Staff on one boost or featured shop. A refund is always the whole amount,
// through the purchase's own charge; its window ends at once and the
// provider is asked once. A refund the provider refused is asked again only
// after checking its dashboard (asking twice can refund twice), or recorded
// as refunded once the money reached the buyer another way. Every action
// needs a reason, is audited, and needs tools.manage + a fresh re-auth.

export function PurchaseStaffActions({
  purchaseId,
  status,
  refundStatus,
  hasTransaction,
  amount,
  canManage,
  stepUpFresh,
}: {
  purchaseId: string;
  status: ToolPurchaseStatus;
  refundStatus: string;
  hasTransaction: boolean;
  /** What was paid, already formatted. */
  amount: string;
  canManage: boolean;
  stepUpFresh: boolean;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const [pending, start] = useTransition();
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const refundable =
    status === "paid" && hasTransaction && refundStatus === "none";
  const canRetry = refundStatus === "failed";
  // Refused (failed), stuck while being asked (requesting) or asked and
  // never confirmed by the provider (requested).
  const canRecord =
    hasTransaction &&
    (refundStatus === "failed" ||
      refundStatus === "requesting" ||
      refundStatus === "requested");
  if (!refundable && !canRetry && !canRecord) return null;

  const done = (res: { status: number; message?: string }) => {
    setMsg({
      ok: res.status === 200,
      text: res.message ?? (res.status === 200 ? "Done." : "Couldn't do that."),
    });
    if (res.status === 200) {
      setReason("");
      router.refresh();
    }
  };

  const refund = () =>
    start(async () => {
      setMsg(null);
      const res = await refundToolPurchase({
        purchaseId,
        reason: reason.trim(),
      }).catch(actionUnreachable);
      done(res);
    });

  const resolve = (action: "retry" | "mark_refunded") =>
    start(async () => {
      setMsg(null);
      const res = await resolveToolRefund({
        purchaseId,
        action,
        note: reason.trim(),
      }).catch(actionUnreachable);
      done(res);
    });

  const reasonOk = reason.trim().length >= 5;
  const ready = canManage && stepUpFresh;

  return (
    <Card className="space-y-4 p-4">
      <p className="text-sm font-semibold">Staff actions</p>
      {canManage && !stepUpFresh ? (
        <p className="flex items-center gap-2 text-sm">
          Refund actions move money and need a fresh identity check.
          <StepUpButton next={`/tools/purchases?id=${purchaseId}`} />
        </p>
      ) : null}
      {!canManage ? (
        <p className="text-sm text-muted-foreground">
          Refunding a purchase or handling its refund needs the “Manage business
          tools” permission.
        </p>
      ) : null}

      {ready ? (
        <label className="block text-sm">
          <span className="font-medium">
            Reason (kept in the audit log, 5 characters or more)
          </span>
          <input
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
            className="mt-1 w-full rounded border border-border bg-background px-2 py-1.5 text-sm"
          />
        </label>
      ) : null}

      {refundable && ready ? (
        <div className="space-y-1 border-t border-border pt-3">
          <p className="text-sm font-semibold">Refund in full</p>
          <p className="text-xs text-muted-foreground">
            The buyer gets {amount} back on the card or wallet they paid with.
            The boost or featuring stops now, even if days are left.
          </p>
          <Button
            size="sm"
            variant="danger"
            disabled={pending || !reasonOk}
            onClick={async () => {
              if (
                await confirm(
                  `Refund ${amount} in full? The window ends now and the refund starts at once.`,
                  { confirmLabel: "Refund", danger: true },
                )
              ) {
                refund();
              }
            }}
          >
            Refund {amount}
          </Button>
        </div>
      ) : null}

      {(canRetry || canRecord) && ready ? (
        <div className="space-y-1 border-t border-border pt-3">
          <p className="text-sm font-semibold">The refund didn&apos;t finish</p>
          <p className="text-xs text-muted-foreground">
            Check the provider&apos;s dashboard for this charge first.
          </p>
          <div className="flex flex-wrap gap-2">
            {canRetry ? (
              <Button
                size="sm"
                variant="outline"
                disabled={pending || !reasonOk}
                onClick={async () => {
                  if (
                    await confirm(
                      "Ask the provider again? Only if its dashboard shows no refund for this charge yet: asking twice can refund twice.",
                      { confirmLabel: "Ask again" },
                    )
                  ) {
                    resolve("retry");
                  }
                }}
              >
                Ask the provider again
              </Button>
            ) : null}
            {canRecord ? (
              <Button
                size="sm"
                variant="outline"
                disabled={pending || !reasonOk}
                onClick={async () => {
                  if (
                    await confirm(
                      "Record this purchase as refunded? Only once the money has reached the buyer (the provider's dashboard shows it, or it was sent another way).",
                      { confirmLabel: "Record as refunded" },
                    )
                  ) {
                    resolve("mark_refunded");
                  }
                }}
              >
                Record as refunded
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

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
