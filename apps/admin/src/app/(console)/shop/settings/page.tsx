import { EmptyState, PageHeader, timeAgo } from "@/components/ui";
import { requirePermissionPage } from "@/lib/adminGuard";
import { loadShopSettings } from "@/lib/data";
import { STEP_UP_MAX_AGE_MS } from "@abonten/core/adminPermissions";
import { ShopTabs } from "../shopStatus";
import { ShopSettingsForm } from "./ShopSettingsForm";

export default async function ShopSettingsPage() {
  await requirePermissionPage("shop.view");
  const { ctx, settings } = await loadShopSettings();
  const stepUpFresh =
    !!ctx.reauthenticatedAt &&
    Date.now() - ctx.reauthenticatedAt < STEP_UP_MAX_AGE_MS;

  return (
    <div>
      <PageHeader
        title="Shop settings"
        description={
          settings.data
            ? `Last changed ${timeAgo(settings.data.settings.updated_at)}. Every change is audited.`
            : undefined
        }
      />
      <ShopTabs active="/shop/settings" />
      {settings.status !== 200 || !settings.data ? (
        <EmptyState>
          {settings.message ?? "Couldn't load the settings."}
        </EmptyState>
      ) : (
        <ShopSettingsForm
          settings={settings.data.settings}
          killSwitch={settings.data.killSwitch}
          canManage={ctx.permissions.includes("shop.manage")}
          stepUpFresh={stepUpFresh}
        />
      )}
    </div>
  );
}
