"use client";

import { useConfirm } from "@/components/ConfirmProvider";
import { StepUpButton } from "@/components/StepUpButton";
import { Button, Card, cn } from "@/components/ui";
import { actionUnreachable } from "@/lib/actionUnreachable";
import { adminShopOrderAction } from "@/server/actions/shop";
import type {
  ShopOrderStatus,
  ShopRefundStatus,
} from "@abonten/types/shopType";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

// Staff on one order. Cancelling refunds everything the buyer paid (items,
// delivery and the service fee) through the order's own charge; with a
// problem open it is how the report is upheld. Closing a report leaves the
// sale standing and lets the seller's money settle. A refund the provider
// refused or never confirmed is asked again only after checking the
// provider's dashboard (asking twice can refund twice), or recorded as
// refunded once the money reached the buyer another way. Every action needs
// a reason and is audited; the money ones need shop.manage + a fresh
// re-auth.

const CANCELLABLE: ShopOrderStatus[] = [
  "paid",
  "accepted",
  "ready",
  "out_for_delivery",
  "completed",
];

export function OrderStaffActions({
  orderId,
  status,
  refundStatus,
  problemOpen,
  total,
  canManage,
  canReview,
  stepUpFresh,
}: {
  orderId: string;
  status: ShopOrderStatus;
  refundStatus: ShopRefundStatus;
  problemOpen: boolean;
  /** The total the buyer paid, already formatted. */
  total: string;
  canManage: boolean;
  canReview: boolean;
  stepUpFresh: boolean;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const [pending, start] = useTransition();
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const cancellable = CANCELLABLE.includes(status);
  const refundStuck =
    refundStatus === "failed" || refundStatus === "requesting";
  const moneyActions = cancellable || refundStuck;
  if (!moneyActions && !problemOpen) return null;

  const run = (
    action: "staff_cancel" | "resolve_problem" | "refund_retry" | "refund_done",
  ) =>
    start(async () => {
      setMsg(null);
      const res = await adminShopOrderAction({
        orderId,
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

  const reasonOk = reason.trim().length >= 5;
  const moneyReady = canManage && stepUpFresh;

  return (
    <Card className="space-y-4 p-4">
      <p className="text-sm font-semibold">Staff actions</p>
      {moneyActions && canManage && !stepUpFresh ? (
        <p className="flex items-center gap-2 text-sm">
          Cancelling and refund actions move money and need a fresh identity
          check.
          <StepUpButton next={`/shop/orders/${orderId}`} />
        </p>
      ) : null}
      {moneyActions && !canManage ? (
        <p className="text-sm text-muted-foreground">
          Cancelling an order or handling its refund needs the “Manage the Shop”
          permission.
        </p>
      ) : null}

      <label className="block text-sm">
        <span className="font-medium">Reason (kept in the audit log)</span>
        <input
          value={reason}
          maxLength={500}
          onChange={(e) => setReason(e.target.value)}
          className="mt-1 w-full rounded border border-border bg-background px-2 py-1.5 text-sm"
        />
      </label>

      {problemOpen ? (
        <div className="space-y-1 border-t border-border pt-3">
          <p className="text-sm font-semibold">The buyer reported a problem</p>
          <p className="text-xs text-muted-foreground">
            Uphold it by cancelling the order with a full refund, or close the
            report with the sale standing: the seller&apos;s money then settles
            as usual. Both sides are told.
          </p>
          {canReview ? (
            <Button
              size="sm"
              variant="outline"
              disabled={pending || !reasonOk}
              onClick={async () => {
                if (
                  await confirm(
                    "Close the report with the sale standing? The buyer gets nothing back and the seller's money settles.",
                    { confirmLabel: "Close report" },
                  )
                ) {
                  run("resolve_problem");
                }
              }}
            >
              Close the report, the sale stands
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">
              Closing a report needs the “Check shop products” permission.
            </p>
          )}
        </div>
      ) : null}

      {cancellable && moneyReady ? (
        <div className="space-y-1 border-t border-border pt-3">
          <p className="text-sm font-semibold">
            {problemOpen
              ? "Uphold the report: cancel with a full refund"
              : "Cancel with a full refund"}
          </p>
          <p className="text-xs text-muted-foreground">
            The buyer gets {total} back (items, delivery and the service fee) on
            the card or wallet they paid with, and the stock returns.
            {status === "completed"
              ? " The order is completed: if the seller has already been paid out, their balance goes negative and is netted against what they earn next."
              : ""}
          </p>
          <Button
            size="sm"
            variant="danger"
            disabled={pending || !reasonOk}
            onClick={async () => {
              if (
                await confirm(
                  `Cancel this order and refund ${total}? The buyer and the seller are told and the refund starts at once.`,
                  { confirmLabel: "Cancel and refund", danger: true },
                )
              ) {
                run("staff_cancel");
              }
            }}
          >
            Cancel and refund
          </Button>
        </div>
      ) : null}

      {refundStuck && moneyReady ? (
        <div className="space-y-1 border-t border-border pt-3">
          <p className="text-sm font-semibold">The refund didn&apos;t finish</p>
          <p className="text-xs text-muted-foreground">
            Check the provider&apos;s dashboard for this charge first.
          </p>
          <div className="flex flex-wrap gap-2">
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
                  run("refund_retry");
                }
              }}
            >
              Ask the provider again
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={pending || !reasonOk}
              onClick={async () => {
                if (
                  await confirm(
                    "Record this order as refunded? Only once the money has reached the buyer (the provider's dashboard shows it, or it was sent another way).",
                    { confirmLabel: "Record as refunded" },
                  )
                ) {
                  run("refund_done");
                }
              }}
            >
              Record as refunded
            </Button>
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
