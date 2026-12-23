"use client";

import { useConfirm } from "@/components/ConfirmProvider";
import { StepUpButton } from "@/components/StepUpButton";
import { Button, Card, cn, timeAgo } from "@/components/ui";
import { actionUnreachable } from "@/lib/actionUnreachable";
import { updateToolSetting } from "@/server/actions/tools";
import type { ToolAdminSetting, ToolAudience } from "@abonten/types/toolsType";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

const input =
  "w-full rounded border border-border bg-background px-2 py-1.5 text-sm";

const USER_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type NumberField = {
  key: string;
  label: string;
  hint: string;
  min: number;
  max: number;
};

export function ToolSettingForm({
  setting,
  title,
  what,
  off,
  killSwitchName,
  killSwitch,
  openToAll,
  numbers,
  canManage,
  stepUpFresh,
}: {
  setting: ToolAdminSetting;
  title: string;
  what: string;
  off: string;
  killSwitchName: string;
  killSwitch: boolean;
  /** What the confirm says before the tool opens to everyone. */
  openToAll: string;
  numbers: NumberField[];
  canManage: boolean;
  stepUpFresh: boolean;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [enabled, setEnabled] = useState(setting.enabled);
  const [audience, setAudience] = useState<ToolAudience>(setting.audience);
  const [reason, setReason] = useState("");
  const [beta, setBeta] = useState(setting.beta_user_ids.join("\n"));
  const [values, setValues] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const n of numbers) {
      out[n.key] =
        setting.config[n.key] === undefined
          ? ""
          : String(setting.config[n.key]);
    }
    return out;
  });
  const editable = canManage && stepUpFresh;
  const id = `tool-${setting.tool}`;

  const save = () =>
    start(async () => {
      setMsg(null);
      const betaIds = [
        ...new Set(
          beta
            .split(/[\s,]+/)
            .map((v) => v.trim())
            .filter(Boolean),
        ),
      ];
      const notAnId = betaIds.find((v) => !USER_ID.test(v));
      if (notAnId) {
        setMsg({ ok: false, text: `Not a user id: ${notAnId}` });
        return;
      }
      if (betaIds.length > 500) {
        setMsg({ ok: false, text: "At most 500 beta users." });
        return;
      }

      const patch: {
        enabled?: boolean;
        audience?: ToolAudience;
        beta_user_ids?: string[];
        config?: Record<string, number>;
      } = {};
      if (enabled !== setting.enabled) patch.enabled = enabled;
      if (audience !== setting.audience) patch.audience = audience;
      const before = [...new Set(setting.beta_user_ids)];
      if (
        betaIds.length !== before.length ||
        betaIds.some((v) => !before.includes(v))
      ) {
        patch.beta_user_ids = betaIds;
      }
      const config: Record<string, number> = {};
      for (const n of numbers) {
        const raw = values[n.key]?.trim() ?? "";
        if (raw === "" && setting.config[n.key] === undefined) continue;
        const value = Number(raw);
        if (
          raw === "" ||
          !Number.isInteger(value) ||
          value < n.min ||
          value > n.max
        ) {
          setMsg({
            ok: false,
            text: `${n.label}: a whole number from ${n.min} to ${n.max}.`,
          });
          return;
        }
        if (value !== setting.config[n.key]) config[n.key] = value;
      }
      if (Object.keys(config).length > 0) patch.config = config;

      if (Object.keys(patch).length === 0) {
        setMsg({ ok: true, text: "Nothing changed." });
        return;
      }
      if (
        enabled &&
        audience === "all" &&
        (!setting.enabled || setting.audience !== "all") &&
        !(await confirm(openToAll, { confirmLabel: "Open to everyone" }))
      ) {
        return;
      }

      const res = await updateToolSetting({
        tool: setting.tool,
        expectedUpdatedAt: setting.updated_at,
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
    <Card className="space-y-4 p-4">
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs text-muted-foreground">{what}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Last changed {timeAgo(setting.updated_at)}.
        </p>
      </div>

      {killSwitch ? (
        <p
          role="note"
          className="rounded border border-destructive/40 p-2 text-xs text-destructive"
        >
          {killSwitchName} is set: the tool is off for everyone, whatever these
          settings say, until it is removed. (This console reads its own
          deployment&apos;s value; organizers and buyers are stopped by the one
          on the web deployment.)
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Kill switch {killSwitchName}: not set on this console&apos;s
          deployment.
        </p>
      )}

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          checked={enabled}
          disabled={!editable}
          onChange={(e) => setEnabled(e.target.checked)}
        />
        <span>
          <span className="block">{title} switched on</span>
          <span className="block text-xs text-muted-foreground">{off}</span>
        </span>
      </label>

      <div className="text-sm">
        <label htmlFor={`${id}-audience`} className="block font-medium">
          Audience
        </label>
        <select
          id={`${id}-audience`}
          value={audience}
          disabled={!editable}
          onChange={(e) => setAudience(e.target.value as ToolAudience)}
          className={cn(input, "mt-1 w-64")}
        >
          <option value="staff">Staff only (active admins)</option>
          <option value="beta">Staff + beta users</option>
          <option value="all">Everyone</option>
        </select>
        <span className="mt-1 block text-xs text-muted-foreground">
          Checked against the signed-in person&apos;s user id. With “Everyone”
          signed-out visitors see what the tool shows too.
        </span>
      </div>

      {audience === "beta" ? (
        <label className="block text-sm">
          <span className="font-medium">Beta user ids</span>
          <span className="block text-xs text-muted-foreground">
            One user id per line (copy it from the user&apos;s admin page), at
            most 500.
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

      {numbers.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {numbers.map((n) => (
            <label key={n.key} className="block text-sm">
              <span className="font-medium">{n.label}</span>
              <input
                type="number"
                min={n.min}
                max={n.max}
                step={1}
                value={values[n.key] ?? ""}
                disabled={!editable}
                onChange={(e) =>
                  setValues((prev) => ({ ...prev, [n.key]: e.target.value }))
                }
                className={cn(input, "mt-1")}
              />
              <span className="mt-1 block text-xs text-muted-foreground">
                {n.hint ? `${n.hint} ` : ""}From {n.min} to {n.max}.
              </span>
            </label>
          ))}
        </div>
      ) : null}

      {canManage && !stepUpFresh ? (
        <p className="flex items-center gap-2 text-sm">
          Changing these settings needs a fresh identity check.
          <StepUpButton next="/tools/settings" />
        </p>
      ) : null}
      {!canManage ? (
        <p className="text-sm text-muted-foreground">
          You can view these settings. Changing them needs the “Manage business
          tools” permission.
        </p>
      ) : null}

      {editable ? (
        <label className="block text-sm">
          <span className="font-medium">Reason for this change</span>
          <span className="block text-xs text-muted-foreground">
            Kept in the audit log. At least 5 characters.
          </span>
          <input
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
            className={cn(input, "mt-1")}
          />
        </label>
      ) : null}

      {editable ? (
        <div className="flex items-center gap-2">
          <Button disabled={pending || reason.trim().length < 5} onClick={save}>
            {pending ? "Saving…" : `Save ${title.toLowerCase()}`}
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
      ) : null}
    </Card>
  );
}
