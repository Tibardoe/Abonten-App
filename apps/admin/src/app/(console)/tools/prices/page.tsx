import { StepUpButton } from "@/components/StepUpButton";
import { EmptyState, PageHeader, Table, Th } from "@/components/ui";
import { requirePermissionPage } from "@/lib/adminGuard";
import { loadToolTiers } from "@/lib/data";
import { STEP_UP_MAX_AGE_MS } from "@abonten/core/adminPermissions";
import { PURCHASE_KIND, ToolsTabs } from "../toolsStatus";
import { TierRow } from "./TierRow";

// Admin › Tools › Prices: what each boost and featuring length costs, per
// market (BT12). Prices are kept in the tier's currency, in minor units. A
// purchase already started keeps the price it was created with. Changing a
// price or switching a length off is tools.manage + step-up and audited
// (tools.tier.update).

export default async function ToolPricesPage() {
  await requirePermissionPage("tools.view");
  const { ctx, tiers } = await loadToolTiers();
  const stepUpFresh =
    !!ctx.reauthenticatedAt &&
    Date.now() - ctx.reauthenticatedAt < STEP_UP_MAX_AGE_MS;
  const canManage = ctx.permissions.includes("tools.manage");
  const rows = tiers.data ?? [];
  const markets = [...new Set(rows.map((t) => t.countryCode))];

  return (
    <div>
      <PageHeader
        title="Tools prices"
        description="What a boosted update and a featured shop cost, per market and length. A purchase already started keeps its price."
      />
      <ToolsTabs active="/tools/prices" />

      {canManage && !stepUpFresh ? (
        <p className="mb-3 flex items-center gap-2 text-sm">
          Changing a price needs a fresh identity check.
          <StepUpButton next="/tools/prices" />
        </p>
      ) : null}
      {!canManage ? (
        <p className="mb-3 text-sm text-muted-foreground">
          You can view the prices. Changing them needs the “Manage business
          tools” permission.
        </p>
      ) : null}

      {tiers.status !== 200 || !tiers.data ? (
        <EmptyState>{tiers.message ?? "Couldn't load the prices."}</EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState>No prices yet.</EmptyState>
      ) : (
        <div className="space-y-6">
          {markets.map((market) => (
            <div key={market}>
              <h2 className="mb-2 text-sm font-semibold">Market {market}</h2>
              <Table>
                <thead>
                  <tr>
                    <Th>What</Th>
                    <Th>Length</Th>
                    <Th>Price</Th>
                    <Th>Sold</Th>
                    <Th>Change</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows
                    .filter((t) => t.countryCode === market)
                    .map((t) => (
                      <TierRow
                        key={t.id}
                        tier={t}
                        kindLabel={PURCHASE_KIND[t.kind] ?? t.kind}
                        editable={canManage && stepUpFresh}
                      />
                    ))}
                </tbody>
              </Table>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
