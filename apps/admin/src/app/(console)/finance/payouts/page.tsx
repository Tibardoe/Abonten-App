import { StatusBadge } from "@/components/metrics/StatusBadge";
import {
  Badge,
  EmptyState,
  PageHeader,
  Table,
  Td,
  Th,
  money,
  timeAgo,
} from "@/components/ui";
import { requireAdmin } from "@/lib/adminGuard";
import { loadIdentitySummaries, loadPayouts } from "@/lib/data";
import { STEP_UP_MAX_AGE_MS } from "@abonten/core/adminPermissions";
import Link from "next/link";
import { IdentitySummaryLink } from "../../identity/identityStatus";
import { FinanceTabs } from "../FinanceTabs";
import { PayoutReviewClear } from "../PayoutReviewClear";
import { PayoutRowActions } from "../PayoutRowActions";
import { RevealPayoutDestination } from "../RevealPayoutDestination";

export default async function PayoutsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const [ctx, res] = await Promise.all([
    requireAdmin(),
    loadPayouts({
      status: sp.status || undefined,
      cursor: sp.cursor ?? null,
    }),
  ]);
  const canManage = ctx.permissions.includes("finance.payout");
  const canSeeDestination =
    canManage && ctx.permissions.includes("users.view_pii");
  // Whether the person being paid has proved who they are (status only).
  const identity =
    ctx.permissions.includes("identity.view") && res.status === 200
      ? await loadIdentitySummaries(res.data.map((p) => p.organizerId))
      : null;
  const stepUpFresh =
    !!ctx.reauthenticatedAt &&
    Date.now() - ctx.reauthenticatedAt < STEP_UP_MAX_AGE_MS;

  return (
    <div>
      <PageHeader
        title="Payouts"
        description="Organizer withdrawal requests and their processing state. Account numbers are masked; the admin sending a payout can show its full number (audited)."
      />
      <FinanceTabs active="/finance/payouts" />

      {res.status !== 200 ? (
        <EmptyState>{res.message ?? "Couldn't load payouts."}</EmptyState>
      ) : res.data.length === 0 ? (
        <EmptyState>No payout requests yet.</EmptyState>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Organizer</Th>
              <Th>Amount</Th>
              <Th>Destination</Th>
              <Th>Status</Th>
              <Th>Requested</Th>
              <Th>Processed</Th>
              {canManage && <Th />}
            </tr>
          </thead>
          <tbody>
            {res.data.map((p) => (
              <tr key={p.id} className="hover:bg-muted/40">
                <Td>
                  <Link
                    href={`/finance/organizers/${p.organizerId}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {p.organizerName ?? `${p.organizerId.slice(0, 8)}…`}
                  </Link>
                  {identity ? (
                    <span className="mt-0.5 block">
                      <IdentitySummaryLink
                        summary={identity.get(p.organizerId)}
                      />
                    </span>
                  ) : null}
                </Td>
                <Td className="tabular-nums">{money(p.amount, p.currency)}</Td>
                <Td className="text-muted-foreground">
                  {p.accountLabel ?? "—"}
                </Td>
                <Td>
                  <StatusBadge family="payout" value={p.status} />
                  {p.reviewStatus === "required" ? (
                    <div className="mt-1 space-y-0.5">
                      <StatusBadge family="payoutReview" value="required" />
                      {p.reviewEvents.map((e) => (
                        <div
                          key={e.eventId}
                          className="text-xs text-muted-foreground"
                        >
                          {e.title}: {(e.shareBps / 100).toFixed(0)}% of{" "}
                          {money(e.revenue, p.currency)} paid with credit
                        </div>
                      ))}
                    </div>
                  ) : p.reviewStatus === "cleared" ? (
                    <div className="text-xs text-muted-foreground">
                      Credit review cleared
                    </div>
                  ) : null}
                  {p.failureReason ? (
                    <div className="text-xs text-destructive">
                      {p.failureReason}
                    </div>
                  ) : null}
                </Td>
                <Td className="whitespace-nowrap text-muted-foreground">
                  {p.requestedAt ? timeAgo(p.requestedAt) : "—"}
                </Td>
                <Td className="whitespace-nowrap text-muted-foreground">
                  {p.processedAt ? timeAgo(p.processedAt) : "—"}
                </Td>
                {canManage && (
                  <Td>
                    {p.status === "processing" &&
                    p.reviewStatus === "required" ? (
                      <PayoutReviewClear
                        payoutId={p.id}
                        stepUpFresh={stepUpFresh}
                      />
                    ) : null}
                    {p.status === "processing" ? (
                      <div className="mb-1.5">
                        <RevealPayoutDestination
                          payoutId={p.id}
                          reference={p.reference}
                          canView={canSeeDestination}
                          stepUpFresh={stepUpFresh}
                          next="/finance/payouts?status=processing"
                        />
                      </div>
                    ) : null}
                    {p.status === "processing" ? (
                      <PayoutRowActions
                        payoutId={p.id}
                        canManage={canManage}
                        stepUpFresh={stepUpFresh}
                      />
                    ) : null}
                  </Td>
                )}
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      {res.hasNextPage && res.nextCursor ? (
        <div className="mt-3">
          <Link
            href={`/finance/payouts?cursor=${encodeURIComponent(res.nextCursor)}`}
            className="text-sm text-primary hover:underline"
          >
            Next page →
          </Link>
        </div>
      ) : null}
    </div>
  );
}
