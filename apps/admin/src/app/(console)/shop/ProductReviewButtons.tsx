"use client";

import { useConfirm } from "@/components/ConfirmProvider";
import { Button, cn } from "@/components/ui";
import { actionUnreachable } from "@/lib/actionUnreachable";
import { reviewShopProduct } from "@/server/actions/shop";
import type { ShopReviewState } from "@abonten/types/shopType";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

// The first check of a seller's product (BT3), and a later change of mind.
// Approving a shop's first product makes the shop trusted: its new products
// show at once from then on. Turning one down needs a reason the seller
// reads in their notice.

export function ProductReviewButtons({
  productId,
  current,
  canReview,
}: {
  productId: string;
  current: ShopReviewState;
  canReview: boolean;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const [pending, start] = useTransition();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (!canReview) return null;

  const decide = (decision: "approved" | "rejected") =>
    start(async () => {
      setMsg(null);
      const res = await reviewShopProduct({
        productId,
        decision,
        reason: decision === "rejected" ? reason.trim() : null,
      }).catch(actionUnreachable);
      setMsg({
        ok: res.status === 200,
        text:
          res.message ?? (res.status === 200 ? "Done." : "Couldn't do that."),
      });
      if (res.status === 200) {
        setRejecting(false);
        setReason("");
        router.refresh();
      }
    });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {current !== "approved" ? (
          <Button
            size="sm"
            disabled={pending}
            onClick={async () => {
              if (
                current === "waiting" ||
                (await confirm(
                  "Approve this product after turning it down? It shows to buyers at once.",
                  { confirmLabel: "Approve" },
                ))
              ) {
                decide("approved");
              }
            }}
          >
            Approve
          </Button>
        ) : null}
        {current !== "rejected" && !rejecting ? (
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => setRejecting(true)}
          >
            Turn down
          </Button>
        ) : null}
      </div>
      {rejecting ? (
        <div className="space-y-2">
          <label className="block text-xs">
            <span className="font-medium">
              Why it can&apos;t be listed (the seller reads this)
            </span>
            <textarea
              value={reason}
              maxLength={500}
              rows={2}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1 w-full rounded border border-border bg-background px-2 py-1.5 text-sm"
            />
          </label>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="danger"
              disabled={pending || reason.trim().length < 5}
              onClick={async () => {
                if (
                  await confirm(
                    current === "approved"
                      ? "Turn down a product buyers can see now? It disappears from the shop and the seller is told why."
                      : "Turn this product down? The seller is told why.",
                    { confirmLabel: "Turn down", danger: true },
                  )
                ) {
                  decide("rejected");
                }
              }}
            >
              Turn down
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() => {
                setRejecting(false);
                setReason("");
              }}
            >
              Keep it
            </Button>
          </div>
        </div>
      ) : null}
      {msg ? (
        <p
          role={msg.ok ? "status" : "alert"}
          className={cn(
            "text-xs",
            msg.ok ? "text-muted-foreground" : "text-destructive",
          )}
        >
          {msg.text}
        </p>
      ) : null}
    </div>
  );
}
