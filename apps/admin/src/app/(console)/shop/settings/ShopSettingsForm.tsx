"use client";

import { useConfirm } from "@/components/ConfirmProvider";
import { StepUpButton } from "@/components/StepUpButton";
import { Button, Card, cn } from "@/components/ui";
import { actionUnreachable } from "@/lib/actionUnreachable";
import { updateShopSettings } from "@/server/actions/shop";
import type { ShopAdminSettings } from "@abonten/types/shopType";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

const input =
  "w-full rounded border border-border bg-background px-2 py-1.5 text-sm";

type Audience = ShopAdminSettings["audience"];

type NumberKey =
  | "hold_minutes"
  | "accept_within_hours"
  | "uncollected_cancel_days"
  | "settle_hours"
  | "max_products_per_shop"
  | "max_photos_per_product"
  | "max_lines_per_order";

const NUMBERS: {
  key: NumberKey;
  label: string;
  hint: string;
  min: number;
  max: number;
}[] = [
  {
    key: "hold_minutes",
    label: "Hold the stock this many minutes while unpaid",
    hint: "Like a ticket checkout's hold (BT5). An unpaid order ends after this and its stock comes back.",
    min: 10,
    max: 240,
  },
  {
    key: "accept_within_hours",
    label: "A paid order not accepted within this many hours is cancelled",
    hint: "Refunded in full and the seller is told (BT9).",
    min: 1,
    max: 168,
  },
  {
    key: "uncollected_cancel_days",
    label: "The seller may cancel an uncollected pickup after this many days",
    hint: "Counted from Ready; the buyer gets everything back (BT13).",
    min: 1,
    max: 60,
  },
  {
    key: "settle_hours",
    label: "A sale is payable this many hours after the order is completed",
    hint: "The ticket rule's wait (BT8). A reported problem holds it until closed.",
    min: 1,
    max: 720,
  },
  {
    key: "max_products_per_shop",
    label: "Products per shop, at most",
    hint: "Archived products don't count (BT7).",
    min: 1,
    max: 2000,
  },
  {
    key: "max_photos_per_product",
    label: "Photos per product, at most",
    hint: "BT7.",
    min: 1,
    max: 12,
  },
  {
    key: "max_lines_per_order",
    label: "Different items in one order, at most",
    hint: "Bounds one checkout.",
    min: 1,
    max: 100,
  },
];

export function ShopSettingsForm({
  settings,
  killSwitch,
  canManage,
  stepUpFresh,
}: {
  settings: ShopAdminSettings;
  killSwitch: boolean;
  canManage: boolean;
  stepUpFresh: boolean;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [enabled, setEnabled] = useState(settings.enabled);
  const [audience, setAudience] = useState<Audience>(settings.audience);
  const [beta, setBeta] = useState(settings.beta_user_ids.join("\n"));
  const [selling, setSelling] = useState(settings.selling_enabled);
  const [delivery, setDelivery] = useState(settings.delivery_enabled);
  const [numbers, setNumbers] = useState<Record<NumberKey, string>>(() => {
    const out = {} as Record<NumberKey, string>;
    for (const n of NUMBERS) out[n.key] = String(settings[n.key]);
    return out;
  });
  const [reason, setReason] = useState("");
  const editable = canManage && stepUpFresh;

  const save = () =>
    start(async () => {
      setMsg(null);
      if (
        enabled &&
        audience === "all" &&
        (!settings.enabled || settings.audience !== "all") &&
        !(await confirm(
          "Open the Shop to everyone? Legal items Q1 to Q9 (marketplace terms for sellers and buyers, consumer rights on goods, prohibited goods and food licences, sharing a buyer's delivery details, tax on the fee, the Sponsored label, announcements, delivery liability) are still open in the legal register. Opening it is the founder's decision.",
          { confirmLabel: "Open to everyone" },
        ))
      ) {
        return;
      }
      const betaIds = beta
        .split(/[\s,]+/)
        .map((v) => v.trim())
        .filter(Boolean);
      const patch: Record<string, unknown> = {
        enabled,
        audience,
        beta_user_ids: betaIds,
        selling_enabled: selling,
        delivery_enabled: delivery,
      };
      for (const n of NUMBERS) patch[n.key] = Number(numbers[n.key]);
      const res = await updateShopSettings({
        expectedUpdatedAt: settings.updated_at,
        reason: reason.trim(),
        patch,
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

  return (
    <div className="max-w-3xl space-y-4">
      {killSwitch ? (
        <Card className="border-destructive/40 p-3 text-sm">
          SHOP_KILL_SWITCH is set. Nobody can open a shop, list a product or
          place an order until it is removed, whatever these settings say.
          Orders already paid can still be fulfilled, cancelled and refunded,
          and the jobs keep expiring, cancelling and settling them. (This
          console reads its own deployment&apos;s value; buyers and sellers are
          stopped by the one on the web deployment.)
        </Card>
      ) : null}
      {canManage && !stepUpFresh ? (
        <Card className="flex items-center gap-2 p-3 text-sm">
          Changing these settings needs a fresh identity check.
          <StepUpButton next="/shop/settings" />
        </Card>
      ) : null}
      {!canManage ? (
        <Card className="p-3 text-sm text-muted-foreground">
          You can view these settings. Changing them needs the “Manage the Shop”
          permission.
        </Card>
      ) : null}

      <Card className="space-y-3 p-4">
        <p className="text-sm font-semibold">Who can use the Shop</p>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={enabled}
            disabled={!editable}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          <span>
            <span className="block">Shop switched on</span>
            <span className="block text-xs text-muted-foreground">
              Off hides every shop and product and stops new orders. Orders
              already paid carry on: fulfilment, cancelling, refunds and
              settlement still work.
            </span>
          </span>
        </label>
        <div className="text-sm">
          <label htmlFor="shop-audience" className="block font-medium">
            Audience
          </label>
          <select
            id="shop-audience"
            value={audience}
            disabled={!editable}
            onChange={(e) => setAudience(e.target.value as Audience)}
            className={cn(input, "mt-1 w-64")}
          >
            <option value="staff">Staff only (active admins)</option>
            <option value="beta">Staff + beta users</option>
            <option value="all">Everyone</option>
          </select>
          <span className="mt-1 block text-xs text-muted-foreground">
            Sellers and buyers must both be in it. With “Everyone” signed-out
            visitors see shops and products too.
          </span>
        </div>
        {audience === "all" ? (
          <p
            role="note"
            className="rounded border border-warning/40 bg-warning/10 p-2 text-xs text-warning"
          >
            Opening the Shop to everyone waits on legal items Q1 to Q9 in the
            legal register (docs/LEGAL_REVIEW_REQUIRED.md, section Q) and on
            decision BT14. The founder decides when; check the register before
            saving.
          </p>
        ) : null}
        {audience === "beta" ? (
          <label className="block text-sm">
            <span className="font-medium">Beta user ids</span>
            <span className="block text-xs text-muted-foreground">
              One user id per line (copy it from the user&apos;s admin page). A
              team is in the audience when its id is listed.
            </span>
            <textarea
              value={beta}
              disabled={!editable}
              rows={4}
              onChange={(e) => setBeta(e.target.value)}
              className={cn(input, "mt-1 font-mono text-xs")}
            />
          </label>
        ) : null}
      </Card>

      <Card className="space-y-3 p-4">
        <p className="text-sm font-semibold">What sellers can offer</p>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={selling}
            disabled={!editable}
            onChange={(e) => setSelling(e.target.checked)}
          />
          <span>
            <span className="block">Orders can be placed</span>
            <span className="block text-xs text-muted-foreground">
              Off turns every shop into a menu: products show with their prices
              and nobody can order.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={delivery}
            disabled={!editable}
            onChange={(e) => setDelivery(e.target.checked)}
          />
          <span>
            <span className="block">Sellers may offer their own delivery</span>
            <span className="block text-xs text-muted-foreground">
              A flat fee and the areas they cover (BT2). Abonten is never the
              courier. Off leaves pickup only.
            </span>
          </span>
        </label>
      </Card>

      <Card className="grid gap-4 p-4 md:grid-cols-2">
        {NUMBERS.map((n) => (
          <label key={n.key} className="block text-sm">
            <span className="font-medium">{n.label}</span>
            <input
              type="number"
              min={n.min}
              max={n.max}
              value={numbers[n.key]}
              disabled={!editable}
              onChange={(e) =>
                setNumbers((prev) => ({ ...prev, [n.key]: e.target.value }))
              }
              className={cn(input, "mt-1")}
            />
            <span className="mt-1 block text-xs text-muted-foreground">
              {n.hint}
            </span>
          </label>
        ))}
      </Card>

      {editable ? (
        <Card className="space-y-2 p-4">
          <label className="block text-sm">
            <span className="font-medium">Reason for this change</span>
            <input
              value={reason}
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
              className={cn(input, "mt-1")}
            />
          </label>
          <div className="flex items-center gap-2">
            <Button
              disabled={pending || reason.trim().length < 5}
              onClick={save}
            >
              {pending ? "Saving…" : "Save settings"}
            </Button>
            {msg ? (
              <span
                role={msg.ok ? "status" : "alert"}
                className={cn(
                  "text-sm",
                  msg.ok ? "text-muted-foreground" : "text-destructive",
                )}
              >
                {msg.text}
              </span>
            ) : null}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
