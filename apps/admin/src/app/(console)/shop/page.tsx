import { Card, EmptyState, PageHeader, Stat } from "@/components/ui";
import { requirePermissionPage } from "@/lib/adminGuard";
import { loadShopOverview } from "@/lib/data";
import { ShopTabs, minor } from "./shopStatus";

// Admin › Shop: what needs a person (products waiting for their first check,
// problems buyers reported, refunds the provider refused or never
// confirmed) and the last 30 days' paid orders, per currency.

export default async function ShopOverviewPage() {
  await requirePermissionPage("shop.view");
  const { overview } = await loadShopOverview();
  const o = overview.data;

  return (
    <div>
      <PageHeader
        title="Shop"
        description="Places and organizers selling goods: pickup with a code or the seller's own delivery. The buyer pays the service fee on top; the seller's money settles 48 hours after an order is completed."
      />
      <ShopTabs active="/shop" />

      {overview.status !== 200 || !o ? (
        <EmptyState>{overview.message ?? "Couldn't load the Shop."}</EmptyState>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Stat
              label="Products waiting for a first check"
              value={o.waitingProducts}
              href="/shop/review"
              tone={o.waitingProducts > 0 ? "warning" : undefined}
              hint="A seller's products stay hidden until staff approve the first ones."
            />
            <Stat
              label="Problems reported"
              value={o.openProblems}
              href="/shop/orders?view=problems"
              tone={o.openProblems > 0 ? "danger" : undefined}
              hint="The seller's money for these orders waits until a report is closed."
            />
            <Stat
              label="Refunds needing staff"
              value={o.refundsNeedingStaff}
              href="/shop/orders?view=refunds"
              tone={o.refundsNeedingStaff > 0 ? "danger" : undefined}
              hint="Refused or never confirmed by the provider."
            />
            <Stat
              label="Open orders"
              value={o.openOrders}
              href="/shop/orders?view=open"
              hint="Paid and not yet completed."
            />
            <Stat
              label="Shops open"
              value={o.openShops}
              href="/shop/shops?status=open"
            />
            <Stat
              label="Shops (not closed)"
              value={o.shops}
              href="/shop/shops"
            />
          </div>

          <div>
            <h2 className="mb-2 text-sm font-semibold">
              Paid orders, last 30 days
            </h2>
            {o.sales30d.length === 0 ? (
              <EmptyState>No paid orders in the last 30 days.</EmptyState>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {o.sales30d.map((s) => (
                  <Card key={s.currency} className="space-y-1 p-4 text-sm">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">
                      {s.currency}
                    </p>
                    <p className="flex justify-between gap-3">
                      <span>Orders (not cancelled)</span>
                      <span className="tabular-nums">{s.orders}</span>
                    </p>
                    <p className="flex justify-between gap-3">
                      <span>Sales to sellers (items and delivery)</span>
                      <span className="tabular-nums">
                        {minor(s.salesMinor, s.currency)}
                      </span>
                    </p>
                    <p className="flex justify-between gap-3">
                      <span>Service fees paid by buyers</span>
                      <span className="tabular-nums">
                        {minor(s.feesMinor, s.currency)}
                      </span>
                    </p>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
