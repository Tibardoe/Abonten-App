import { Card, EmptyState, PageHeader, Stat } from "@/components/ui";
import { requirePermissionPage } from "@/lib/adminGuard";
import { loadToolsOverview } from "@/lib/data";
import Link from "next/link";
import { ToolsTabs, minor } from "./toolsStatus";

// Admin › Tools: what needs a person (refunds the provider refused or never
// confirmed), what is running now, and the last 30 days' paid boosts and
// featured shops, per currency (never added across currencies).

export default async function ToolsOverviewPage() {
  await requirePermissionPage("tools.view");
  const { overview } = await loadToolsOverview();
  const o = overview.data;

  return (
    <div>
      <PageHeader
        title="Tools"
        description="The business tools organizers and places set up themselves: announcements to followers, waiting lists for sold-out events, links and questions on their pages, and the pay-per-use boosts and featured shops."
      />
      <ToolsTabs active="/tools" />

      {overview.status !== 200 || !o ? (
        <EmptyState>
          {overview.message ?? "Couldn't load the tools."}
        </EmptyState>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Stat
              label="Refunds needing staff"
              value={o.refundsNeedingStaff}
              href="/tools/purchases?view=refunds"
              tone={o.refundsNeedingStaff > 0 ? "danger" : undefined}
              hint="Refused or never confirmed by the provider."
            />
            <Stat
              label="Boosted updates running"
              value={o.activeBoosts}
              href="/tools/purchases?view=running&kind=announcement_boost"
            />
            <Stat
              label="Featured shops running"
              value={o.activeFeatures}
              href="/tools/purchases?view=running&kind=shop_feature"
            />
            <Stat
              label="Updates posted, last 7 days"
              value={o.announcementsThisWeek}
              href="/tools/updates"
            />
            <Stat
              label="Updates hidden or removed by staff"
              value={o.announcementsHidden}
              href="/tools/updates?view=moderated"
            />
            <Stat
              label="People on waiting lists"
              value={o.peopleWaiting}
              hint="Across every sold-out event."
            />
          </div>

          <div>
            <h2 className="mb-2 text-sm font-semibold">
              Paid boosts and featured shops, last 30 days
            </h2>
            {o.revenue30d.length === 0 ? (
              <EmptyState>Nothing paid in the last 30 days.</EmptyState>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {o.revenue30d.map((r) => (
                  <Card key={r.currency} className="space-y-1 p-4 text-sm">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">
                      {r.currency}
                    </p>
                    <p className="flex justify-between gap-3">
                      <span>Purchases paid</span>
                      <span className="tabular-nums">{r.purchases}</span>
                    </p>
                    <p className="flex justify-between gap-3">
                      <span>Paid to Abonten</span>
                      <span className="tabular-nums">
                        {minor(r.amountMinor, r.currency)}
                      </span>
                    </p>
                  </Card>
                ))}
              </div>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              A purchase refunded in full drops out once the provider confirms
              the refund.
            </p>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <Card className="space-y-1 p-4 text-sm">
              <p className="font-semibold">Where to go</p>
              <p>
                <Link
                  href="/tools/updates"
                  className="underline underline-offset-2"
                >
                  Updates
                </Link>{" "}
                · every announcement, hidden or removed like any other content.
              </p>
              <p>
                <Link
                  href="/tools/purchases"
                  className="underline underline-offset-2"
                >
                  Purchases
                </Link>{" "}
                · boosts and featured shops, and their refunds.
              </p>
              <p>
                <Link
                  href="/tools/prices"
                  className="underline underline-offset-2"
                >
                  Prices
                </Link>{" "}
                · what each length costs, per market.
              </p>
              <p>
                <Link
                  href="/tools/settings"
                  className="underline underline-offset-2"
                >
                  Settings
                </Link>{" "}
                · who can use each tool, and its numbers.
              </p>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
