import { EmptyState, PageHeader } from "@/components/ui";
import { requirePermissionPage } from "@/lib/adminGuard";
import { loadToolSettings } from "@/lib/data";
import { STEP_UP_MAX_AGE_MS } from "@abonten/core/adminPermissions";
import { TOOL_CONFIG_BOUNDS } from "@abonten/services/admin/tools/toolsAdminCore";
import {
  CONFIG_LABEL,
  OPEN_TO_ALL,
  TOOL_LABEL,
  ToolsTabs,
} from "../toolsStatus";
import { ToolSettingForm } from "./ToolSettingForm";

// Admin › Tools › Settings: one card per tool (its switch, audience, beta
// list and numbers). Each saves on its own and is audited
// (tools.settings.update). The kill switch shown is this console's own
// deployment's value; people are stopped by the one on the web deployment.

export default async function ToolSettingsPage() {
  await requirePermissionPage("tools.view");
  const { ctx, settings } = await loadToolSettings();
  const stepUpFresh =
    !!ctx.reauthenticatedAt &&
    Date.now() - ctx.reauthenticatedAt < STEP_UP_MAX_AGE_MS;
  const canManage = ctx.permissions.includes("tools.manage");

  return (
    <div>
      <PageHeader
        title="Tools settings"
        description="Who can use each tool, and its numbers. Every change is audited."
      />
      <ToolsTabs active="/tools/settings" />
      {settings.status !== 200 || !settings.data ? (
        <EmptyState>
          {settings.message ?? "Couldn't load the settings."}
        </EmptyState>
      ) : settings.data.settings.length === 0 ? (
        <EmptyState>No tool has settings yet.</EmptyState>
      ) : (
        <div className="max-w-3xl space-y-6">
          {settings.data.settings.map((s) => {
            const label = TOOL_LABEL[s.tool];
            const bounds = TOOL_CONFIG_BOUNDS[s.tool];
            return (
              <ToolSettingForm
                key={s.tool}
                setting={s}
                title={label.title}
                what={label.what}
                off={label.off}
                killSwitchName={label.killSwitch}
                killSwitch={settings.data?.killSwitches[s.tool] ?? false}
                openToAll={OPEN_TO_ALL[s.tool]}
                numbers={Object.entries(bounds).map(([key, b]) => ({
                  key,
                  min: b.min,
                  max: b.max,
                  label: CONFIG_LABEL[key]?.label ?? key,
                  hint: CONFIG_LABEL[key]?.hint ?? "",
                }))}
                canManage={canManage}
                stepUpFresh={stepUpFresh}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
