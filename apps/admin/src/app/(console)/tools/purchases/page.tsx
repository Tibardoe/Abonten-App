import {
  Card,
  EmptyState,
  PageHeader,
  Table,
  Td,
  Th,
  timeAgo,
} from "@/components/ui";
import { requirePermissionPage } from "@/lib/adminGuard";
import { type ToolPurchaseListView, loadToolPurchases } from "@/lib/data";
import { OPS_TIME_ZONE_LABEL, formatOpsDateTime } from "@/lib/format";
import { STEP_UP_MAX_AGE_MS } from "@abonten/core/adminPermissions";
import type { ToolAdminPurchaseRow } from "@abonten/types/toolsType";
import Link from "next/link";
import {
  PLATFORM,
  PURCHASE_KIND,
  ToolsTabs,
  minor,
  purchaseStatusBadge,
  toolRefundBadge,
  windowBadge,
} from "../toolsStatus";
import { PurchaseStaffActions } from "./PurchaseStaffActions";

// Admin › Tools › Purchases: every boost and featured shop, newest first.
// "Refunds" are refunds still planned, being asked, waiting for the
// provider's answer, or refused by it. ?id=<purchase> shows one purchase
// with what staff can do (Finance › Payment attempts links here).

const VIEWS: { value: ToolPurchaseListView; label: string }[] = [
  { value: "all", label: "All" },
  { value: "paid", label: "Paid" },
  { value: "running", label: "Running now" },
  { value: "refunds", label: "Refunds not finished" },
];

const KINDS: { value: string | null; label: string }[] = [
  { value: null, label: "Boosts and featured shops" },
  { value: "announcement_boost", label: "Boosts" },
  { value: "shop_feature", label: "Featured shops" },
];

function hrefWith(params: {
  view?: string;
  kind?: string | null;
  before?: string;
}): string {
  const next = new URLSearchParams();
  if (params.view && params.view !== "all") next.set("view", params.view);
  if (params.kind) next.set("kind", params.kind);
  if (params.before) next.set("before", params.before);
  const qs = next.toString();
  return `/tools/purchases${qs ? `?${qs}` : ""}`;
}

function subjectHref(p: ToolAdminPurchaseRow): string {
  return p.kind === "shop_feature"
    ? `/shop/shops/${p.subjectId}`
    : "/tools/updates?view=boosted";
}

function Who({ p }: { p: ToolAdminPurchaseRow }) {
  return (
    <>
      <Link
        href={`/users/${p.buyerId}`}
        className="underline underline-offset-2"
      >
        {p.buyerName ?? p.buyerId.slice(0, 8)}
      </Link>
      {p.accountId !== p.buyerId ? (
        <span className="block text-xs text-muted-foreground">
          for{" "}
          <Link
            href={`/users/${p.accountId}`}
            className="underline underline-offset-2"
          >
            {p.accountName ?? p.accountId.slice(0, 8)}
          </Link>
        </span>
      ) : null}
    </>
  );
}

export default async function ToolPurchasesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermissionPage("tools.view");
  const params = await searchParams;
  const { ctx, id, view, kind, list } = await loadToolPurchases(params);
  const stepUpFresh =
    !!ctx.reauthenticatedAt &&
    Date.now() - ctx.reauthenticatedAt < STEP_UP_MAX_AGE_MS;
  const when = (iso: string | null) =>
    iso ? `${formatOpsDateTime(iso)} ${OPS_TIME_ZONE_LABEL}` : "—";

  if (id) {
    const p = list.data?.items[0];
    return (
      <div className="space-y-6">
        <PageHeader
          title={p ? (PURCHASE_KIND[p.kind] ?? p.kind) : "Purchase"}
          description={
            p ? (
              <>
                Started {timeAgo(p.createdAt)} ·{" "}
                <Link
                  href="/tools/purchases"
                  className="underline underline-offset-2"
                >
                  every purchase
                </Link>
              </>
            ) : undefined
          }
        />
        <ToolsTabs active="/tools/purchases" />
        {list.status !== 200 || !list.data ? (
          <EmptyState>
            {list.message ?? "Couldn't load the purchase."}
          </EmptyState>
        ) : !p ? (
          <EmptyState>That purchase is gone.</EmptyState>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {purchaseStatusBadge(p.status)}
              {windowBadge(p)}
              {toolRefundBadge(p.refundStatus)}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <Card className="space-y-1 p-4 text-sm">
                <p className="font-semibold">What was bought</p>
                <p>
                  {PURCHASE_KIND[p.kind] ?? p.kind}, {p.days}{" "}
                  {p.days === 1 ? "day" : "days"}:{" "}
                  <Link
                    href={subjectHref(p)}
                    className="underline underline-offset-2"
                  >
                    {p.subjectTitle || p.subjectId.slice(0, 8)}
                  </Link>
                </p>
                <p className="flex justify-between gap-3 border-t border-border pt-2 font-semibold">
                  <span>Paid</span>
                  <span className="tabular-nums">
                    {minor(p.amountMinor, p.currency)}
                  </span>
                </p>
                {p.transactionId ? (
                  <p>
                    <Link
                      href={`/finance/transactions/${p.transactionId}`}
                      className="underline underline-offset-2"
                    >
                      Payment trace
                    </Link>
                  </p>
                ) : null}
                <div className="space-y-0.5 border-t border-border pt-2 text-xs text-muted-foreground">
                  <p>Started: {when(p.createdAt)}</p>
                  <p>Paid: {when(p.paidAt)}</p>
                  <p>Window starts: {when(p.startsAt)}</p>
                  <p>Window ends: {when(p.endsAt)}</p>
                  {p.platform ? (
                    <p>Bought on: {PLATFORM[p.platform] ?? p.platform}</p>
                  ) : null}
                </div>
              </Card>

              <Card className="space-y-1 p-4 text-sm">
                <p className="font-semibold">Who</p>
                <p>
                  Bought by <Who p={p} />
                </p>
                {p.refundReason ? (
                  <p className="border-t border-border pt-2">
                    Refund reason: {p.refundReason}
                  </p>
                ) : null}
                {p.refundFailure ? (
                  <div className="border-t border-border pt-2">
                    <p className="font-semibold">Refund problem</p>
                    <p className="text-destructive">{p.refundFailure}</p>
                  </div>
                ) : null}
              </Card>
            </div>

            <PurchaseStaffActions
              purchaseId={p.id}
              status={p.status}
              refundStatus={p.refundStatus}
              hasTransaction={!!p.transactionId}
              amount={minor(p.amountMinor, p.currency)}
              canManage={ctx.permissions.includes("tools.manage")}
              stepUpFresh={stepUpFresh}
            />
          </>
        )}
      </div>
    );
  }

  const rows = list.data?.items ?? [];
  const nextBefore = list.data?.nextBefore ?? null;

  return (
    <div>
      <PageHeader
        title="Tools purchases"
        description="Boosted updates and featured shops, newest first. Open one for its payment, window and the refund actions."
      />
      <ToolsTabs active="/tools/purchases" />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {VIEWS.map((v) => (
          <Link
            key={v.value}
            href={hrefWith({ view: v.value, kind })}
            aria-current={view === v.value ? "page" : undefined}
            className={`rounded border px-2 py-1 text-xs ${view === v.value ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
          >
            {v.label}
          </Link>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {KINDS.map((k) => (
          <Link
            key={k.value ?? "any"}
            href={hrefWith({ view, kind: k.value })}
            aria-current={kind === k.value ? "page" : undefined}
            className={`rounded border px-2 py-1 text-xs ${kind === k.value ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
          >
            {k.label}
          </Link>
        ))}
      </div>

      {list.status !== 200 || !list.data ? (
        <EmptyState>
          {list.message ?? "Couldn't load the purchases."}
        </EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState>No purchases match.</EmptyState>
      ) : (
        <>
          <Table>
            <thead>
              <tr>
                <Th>Purchase</Th>
                <Th>For</Th>
                <Th>Bought by</Th>
                <Th>State</Th>
                <Th>Amount</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <Td>
                    <Link
                      href={`/tools/purchases?id=${p.id}`}
                      className="underline underline-offset-2"
                    >
                      {PURCHASE_KIND[p.kind] ?? p.kind}, {p.days}{" "}
                      {p.days === 1 ? "day" : "days"}
                    </Link>
                    <span className="block text-xs text-muted-foreground">
                      {timeAgo(p.createdAt)}
                    </span>
                  </Td>
                  <Td className="max-w-xs">
                    <span className="line-clamp-2">
                      {p.subjectTitle || p.subjectId.slice(0, 8)}
                    </span>
                  </Td>
                  <Td>
                    <Who p={p} />
                  </Td>
                  <Td>
                    <span className="flex flex-wrap gap-1">
                      {purchaseStatusBadge(p.status)}
                      {windowBadge(p)}
                      {toolRefundBadge(p.refundStatus)}
                    </span>
                  </Td>
                  <Td className="tabular-nums">
                    {minor(p.amountMinor, p.currency)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          {nextBefore ? (
            <div className="mt-3">
              <Link
                className="text-sm underline underline-offset-2"
                href={hrefWith({ view, kind, before: nextBefore })}
              >
                Older purchases
              </Link>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
