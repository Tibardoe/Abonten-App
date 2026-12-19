"use client";

import { StepUpButton } from "@/components/StepUpButton";
import { Button, money } from "@/components/ui";
import { actionUnreachable } from "@/lib/actionUnreachable";
import { revealPayoutDestination } from "@/server/actions/finance";
import type { PayoutDestination } from "@abonten/types/adminTypes";
import { useState, useTransition } from "react";
import { CopyButton } from "../social/CopyButton";

// The full number a payout goes to, for the admin who sends it by hand.
// Masked everywhere else. Needs finance.payout + users.view_pii, a fresh
// identity check and a reason; each look is in the audit log. Kept in this
// component's state only: never cached, listed or put in the address.
export function RevealPayoutDestination({
  payoutId,
  reference,
  canView,
  stepUpFresh,
  next,
}: {
  payoutId: string;
  reference: string | null;
  canView: boolean;
  stepUpFresh: boolean;
  next: string;
}) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(
    reference ? `Paying ${reference}` : "Paying this payout",
  );
  const [shown, setShown] = useState<PayoutDestination | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!canView) {
    return (
      <p className="text-xs text-muted-foreground">
        The full number needs the payout and personal-details permissions.
      </p>
    );
  }

  if (shown) {
    const toDial = shown.localNumber ?? shown.accountNumber;
    return (
      <div className="space-y-1.5 rounded border border-border bg-background p-2 text-sm">
        <p className="text-xs text-muted-foreground">
          {[shown.provider, shown.accountType?.replace("_", " ")]
            .filter(Boolean)
            .join(" · ")}
          {shown.holderName ? ` · ${shown.holderName}` : ""}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="select-all font-mono text-base font-semibold">
            {toDial}
          </span>
          <CopyButton text={toDial.replace(/\s/g, "")} label="Copy number" />
        </div>
        {shown.localNumber ? (
          <p className="font-mono text-xs text-muted-foreground">
            {shown.accountNumber}
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          Send {money(shown.amount, shown.currency)}
          {shown.reference ? ` for ${shown.reference}` : ""}. Check the name the
          network shows matches before you confirm.
        </p>
        <Button size="sm" variant="ghost" onClick={() => setShown(null)}>
          Hide
        </Button>
      </div>
    );
  }

  if (!open) {
    return (
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        Show full number
      </Button>
    );
  }

  if (!stepUpFresh) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-xs">
        Seeing the number needs a fresh identity check.
        <StepUpButton next={next} />
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-1.5 rounded border border-border bg-background p-2">
      <p className="text-xs text-muted-foreground">
        Why you need it; it goes in the audit log.
      </p>
      <input
        value={reason}
        maxLength={500}
        onChange={(e) => setReason(e.target.value)}
        aria-label="Reason"
        className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
      />
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex gap-1">
        <Button
          size="sm"
          disabled={pending || reason.trim().length < 5}
          onClick={() =>
            start(async () => {
              setError(null);
              const res = await revealPayoutDestination({
                payoutId,
                reason: reason.trim(),
              }).catch(actionUnreachable);
              if (res.status === 200 && "data" in res && res.data) {
                setShown(res.data);
                setOpen(false);
              } else {
                setError(res.message ?? "Couldn't load the number.");
              }
            })
          }
        >
          Show
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={pending}
          onClick={() => setOpen(false)}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}
