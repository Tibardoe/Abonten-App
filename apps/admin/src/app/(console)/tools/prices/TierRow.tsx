"use client";

import { useConfirm } from "@/components/ConfirmProvider";
import { Badge, Button, Td, cn } from "@/components/ui";
import { actionUnreachable } from "@/lib/actionUnreachable";
import { updateToolTier } from "@/server/actions/tools";
import { formatMoney } from "@abonten/core/money/formatMoney";
import type { ToolAdminTier } from "@abonten/services/admin/tools/toolsAdminCore";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

// One price: edited in the tier's own currency, in minor units (what the
// database keeps), with the formatted amount shown beside it so a missing
// or extra zero is visible before saving.

const MAX_MINOR = 100_000_000;

export function TierRow({
  tier,
  kindLabel,
  editable,
}: {
  tier: ToolAdminTier;
  kindLabel: string;
  editable: boolean;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const [pending, start] = useTransition();
  const [price, setPrice] = useState(String(tier.priceMinor));
  const [reason, setReason] = useState("");
  const reasonOk = reason.trim().length >= 5;
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const money = (amountMinor: number) =>
    formatMoney({ amountMinor, currency: tier.currency }, { locale: "en" });
  const typed = Number(price.trim());
  const typedOk =
    price.trim() !== "" &&
    Number.isInteger(typed) &&
    typed >= 1 &&
    typed <= MAX_MINOR;
  const changed = typedOk && typed !== tier.priceMinor;

  const send = (patch: { priceMinor?: number; isActive?: boolean }) =>
    start(async () => {
      setMsg(null);
      const res = await updateToolTier({
        id: tier.id,
        expectedUpdatedAt: tier.updatedAt,
        reason: reason.trim(),
        ...patch,
      }).catch(actionUnreachable);
      setMsg({
        ok: res.status === 200,
        text: res.message ?? (res.status === 200 ? "Saved." : "Couldn't save."),
      });
      if (res.status === 200) {
        setReason("");
        router.refresh();
      }
    });

  const savePrice = async () => {
    if (!changed) return;
    if (
      await confirm(
        `Change the ${tier.days}-day ${kindLabel.toLowerCase()} price in ${tier.countryCode} from ${money(tier.priceMinor)} to ${money(typed)}? Purchases already started keep their price.`,
        { confirmLabel: "Change the price" },
      )
    ) {
      send({ priceMinor: typed });
    }
  };

  const toggle = async () => {
    if (tier.isActive) {
      if (
        !(await confirm(
          `Stop selling the ${tier.days}-day ${kindLabel.toLowerCase()} in ${tier.countryCode}? Nobody can choose it until it is switched back on. Windows already paid for run to their end.`,
          { confirmLabel: "Stop selling", danger: true },
        ))
      ) {
        return;
      }
      send({ isActive: false });
    } else {
      send({ isActive: true });
    }
  };

  return (
    <tr>
      <Td>{kindLabel}</Td>
      <Td className="tabular-nums">
        {tier.days} {tier.days === 1 ? "day" : "days"}
      </Td>
      <Td>
        <span className="tabular-nums">{money(tier.priceMinor)}</span>
        <span className="block text-xs text-muted-foreground">
          {tier.priceMinor} minor units ({tier.currency})
        </span>
      </Td>
      <Td>
        {tier.isActive ? (
          <Badge tone="success">On sale</Badge>
        ) : (
          <Badge tone="neutral">Switched off</Badge>
        )}
      </Td>
      <Td>
        {editable ? (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor={`tier-${tier.id}`}>
                New price in minor units ({tier.currency})
              </label>
              <input
                id={`tier-${tier.id}`}
                type="number"
                min={1}
                max={MAX_MINOR}
                step={1}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-28 rounded border border-border bg-background px-2 py-1 text-sm tabular-nums"
              />
              <span
                className={cn(
                  "text-xs tabular-nums",
                  typedOk ? "text-muted-foreground" : "text-destructive",
                )}
              >
                {typedOk ? `= ${money(typed)}` : "A whole number above 0"}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={pending || !changed || !reasonOk}
                onClick={savePrice}
              >
                Save price
              </Button>
              <Button
                size="sm"
                variant={tier.isActive ? "ghost" : "outline"}
                disabled={pending || !reasonOk}
                onClick={toggle}
              >
                {tier.isActive ? "Stop selling" : "Sell again"}
              </Button>
            </div>
            <label className="block">
              <span className="sr-only">
                Reason for changing the {tier.days}-day price
              </span>
              <input
                value={reason}
                maxLength={500}
                placeholder="Reason (kept in the audit log)"
                onChange={(e) => setReason(e.target.value)}
                className="w-full max-w-sm rounded border border-border bg-background px-2 py-1 text-xs"
              />
            </label>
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
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </Td>
    </tr>
  );
}
