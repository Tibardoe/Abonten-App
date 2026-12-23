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
import { loadShopOrder } from "@/lib/data";
import { OPS_TIME_ZONE_LABEL, formatOpsDateTime } from "@/lib/format";
import { STEP_UP_MAX_AGE_MS } from "@abonten/core/adminPermissions";
import type { ShopCancelReason } from "@abonten/types/shopType";
import Link from "next/link";
import {
  CANCELLED_BY,
  CANCEL_REASON,
  FULFILMENT,
  HISTORY_BY,
  HISTORY_KIND,
  ShopTabs,
  minor,
  orderStatusBadge,
  photoUrl,
  problemBadge,
  shopRefundBadge,
} from "../../shopStatus";
import { OrderStaffActions } from "./OrderStaffActions";

// One shop order: its lines and money (the buyer pays the service fee on
// top; the seller is owed items + delivery), how it is handed over, its
// refund and any reported problem, its full record, and what staff can do.

function detailText(detail: Record<string, unknown>): string | null {
  const parts: string[] = [];
  const reason = detail.reason;
  if (typeof reason === "string" && reason) {
    parts.push(CANCEL_REASON[reason as ShopCancelReason] ?? reason);
  }
  const resolution = detail.resolution;
  if (resolution === "dismissed") parts.push("sale stands");
  if (resolution === "refunded") parts.push("refunded");
  const note = detail.note;
  if (typeof note === "string" && note.trim()) parts.push(`“${note.trim()}”`);
  const failure = detail.failure ?? detail.error;
  if (typeof failure === "string" && failure) parts.push(failure);
  return parts.length > 0 ? parts.join(" · ") : null;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <p className="flex justify-between gap-3">
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </p>
  );
}

export default async function ShopOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermissionPage("shop.view");
  const { id } = await params;
  const { ctx, order: res } = await loadShopOrder(id);
  const order = res.data;
  const stepUpFresh =
    !!ctx.reauthenticatedAt &&
    Date.now() - ctx.reauthenticatedAt < STEP_UP_MAX_AGE_MS;

  if (res.status !== 200 || !order) {
    return (
      <div>
        <PageHeader title="Shop order" />
        <ShopTabs active="/shop/orders" />
        <EmptyState>{res.message ?? "Couldn't load the order."}</EmptyState>
      </div>
    );
  }

  const c = order.currency;
  const problemOpen = !!order.problemReportedAt && !order.problemResolvedAt;
  const when = (iso: string | null) =>
    iso ? `${formatOpsDateTime(iso)} ${OPS_TIME_ZONE_LABEL}` : "—";

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Order ${order.code}`}
        description={
          <>
            Placed {timeAgo(order.createdAt)} at{" "}
            <Link
              href={`/shop/shops/${order.shopId}`}
              className="underline underline-offset-2"
            >
              {order.shopName}
            </Link>
          </>
        }
      />
      <ShopTabs active="/shop/orders" />

      <div className="flex flex-wrap gap-2">
        {orderStatusBadge(order.status)}
        {shopRefundBadge(order.refundStatus)}
        {problemBadge(order)}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-2 p-4 text-sm">
          <p className="font-semibold">What was bought</p>
          {order.lines.map((l) => (
            <div key={l.id} className="flex items-start justify-between gap-3">
              <span className="flex items-start gap-2">
                {l.photo ? (
                  <img
                    src={photoUrl(l.photo, { width: 40, height: 40 })}
                    alt=""
                    className="h-10 w-10 rounded object-cover"
                  />
                ) : null}
                <span>
                  {l.quantity} × {l.name}
                  {l.optionName ? (
                    <span className="block text-xs text-muted-foreground">
                      {l.optionName}
                    </span>
                  ) : null}
                  <span className="block text-xs text-muted-foreground">
                    {minor(l.unitPriceMinor, c)} each
                  </span>
                </span>
              </span>
              <span className="tabular-nums">{minor(l.lineTotalMinor, c)}</span>
            </div>
          ))}
          <div className="space-y-1 border-t border-border pt-2">
            <Row label="Items" value={minor(order.subtotalMinor, c)} />
            {order.fulfilment === "delivery" ? (
              <Row
                label="Seller's delivery"
                value={minor(order.deliveryFeeMinor, c)}
              />
            ) : null}
            <Row
              label="Seller's share (items and delivery)"
              value={minor(order.subtotalMinor + order.deliveryFeeMinor, c)}
            />
            <Row
              label="Service fee (Abonten)"
              value={minor(order.serviceFeeMinor, c)}
            />
          </div>
          <p className="flex justify-between gap-3 border-t border-border pt-2 font-semibold">
            <span>Buyer paid</span>
            <span className="tabular-nums">{minor(order.totalMinor, c)}</span>
          </p>
          {order.transactionId ? (
            <p>
              <Link
                href={`/finance/transactions/${order.transactionId}`}
                className="underline underline-offset-2"
              >
                Payment trace
              </Link>
            </p>
          ) : null}
        </Card>

        <Card className="space-y-1 p-4 text-sm">
          <p className="font-semibold">People and hand-over</p>
          <p>
            Buyer:{" "}
            <Link
              href={`/users/${order.buyerId}`}
              className="underline underline-offset-2"
            >
              {order.buyerName ?? order.buyerId}
            </Link>
          </p>
          <p>
            Seller:{" "}
            <Link
              href={`/finance/organizers/${order.sellerAccountId}`}
              className="underline underline-offset-2"
            >
              {order.sellerName ?? order.sellerAccountId}
            </Link>
          </p>
          <p>
            {FULFILMENT[order.fulfilment]}
            {order.eventTitle ? (
              <>
                {" "}
                at{" "}
                {order.eventId ? (
                  <Link
                    href={`/events/${order.eventId}`}
                    className="underline underline-offset-2"
                  >
                    {order.eventTitle}
                  </Link>
                ) : (
                  order.eventTitle
                )}
              </>
            ) : null}
          </p>
          {order.fulfilment === "pickup" ? (
            <p className="text-muted-foreground">
              {order.pickupAddress ?? "No pickup address"}
              {order.pickupInstructions ? ` · ${order.pickupInstructions}` : ""}
            </p>
          ) : (
            <p className="text-muted-foreground">
              {order.deliveryAddress ?? "No address"}
              {order.deliveryPhone ? ` · ${order.deliveryPhone}` : ""}
              {order.deliveryNote ? ` · ${order.deliveryNote}` : ""}
            </p>
          )}
          {order.buyerNote ? <p>Buyer&apos;s note: {order.buyerNote}</p> : null}
          <div className="space-y-0.5 border-t border-border pt-2 text-xs text-muted-foreground">
            <p>Paid: {when(order.paidAt)}</p>
            {order.status === "paid" && order.acceptBy ? (
              <p>
                Cancelled automatically if not accepted by:{" "}
                {when(order.acceptBy)}
              </p>
            ) : null}
            {order.acceptedAt ? (
              <p>Accepted: {when(order.acceptedAt)}</p>
            ) : null}
            {order.readyAt ? <p>Ready: {when(order.readyAt)}</p> : null}
            {order.outForDeliveryAt ? (
              <p>Sent out: {when(order.outForDeliveryAt)}</p>
            ) : null}
            {order.completedAt ? (
              <p>Completed: {when(order.completedAt)}</p>
            ) : null}
            {order.settlesAt ? (
              <p>
                Seller&apos;s money payable from: {when(order.settlesAt)}
                {problemOpen ? " (held while the report is open)" : ""}
              </p>
            ) : null}
            {order.cancelledAt ? (
              <p>
                Cancelled {when(order.cancelledAt)}
                {order.cancelledBy
                  ? ` by ${CANCELLED_BY[order.cancelledBy] ?? order.cancelledBy}`
                  : ""}
                {order.cancelReason
                  ? `: ${CANCEL_REASON[order.cancelReason] ?? order.cancelReason}`
                  : ""}
                {order.cancelNote ? ` (“${order.cancelNote}”)` : ""}
              </p>
            ) : null}
          </div>
        </Card>
      </div>

      {order.problemReportedAt || order.refundFailure ? (
        <Card className="space-y-2 p-4 text-sm">
          {order.problemReportedAt ? (
            <div>
              <p className="font-semibold">
                Problem reported {timeAgo(order.problemReportedAt)}
                {order.problemResolvedAt
                  ? `, closed ${timeAgo(order.problemResolvedAt)}${order.problemResolution === "refunded" ? " with a refund" : order.problemResolution === "dismissed" ? ", the sale stands" : ""}`
                  : ""}
              </p>
              {order.problemNote ? (
                <p className="whitespace-pre-wrap text-muted-foreground">
                  {order.problemNote}
                </p>
              ) : null}
            </div>
          ) : null}
          {order.refundFailure ? (
            <div>
              <p className="font-semibold">
                Refund problem
                {order.refundAttempts > 0
                  ? ` (${order.refundAttempts} attempt${order.refundAttempts === 1 ? "" : "s"})`
                  : ""}
              </p>
              <p className="text-destructive">{order.refundFailure}</p>
            </div>
          ) : null}
        </Card>
      ) : null}

      <OrderStaffActions
        orderId={order.id}
        status={order.status}
        refundStatus={order.refundStatus}
        problemOpen={problemOpen}
        total={minor(order.totalMinor, c)}
        canManage={ctx.permissions.includes("shop.manage")}
        canReview={ctx.permissions.includes("shop.review")}
        stepUpFresh={stepUpFresh}
      />

      <div>
        <h2 className="mb-2 text-sm font-semibold">Record</h2>
        {order.history.length === 0 ? (
          <EmptyState>Nothing recorded.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>When ({OPS_TIME_ZONE_LABEL})</Th>
                <Th>What</Th>
                <Th>By</Th>
                <Th>Detail</Th>
              </tr>
            </thead>
            <tbody>
              {order.history.map((h, i) => (
                <tr key={`${h.at}-${h.kind}-${i}`}>
                  <Td>{formatOpsDateTime(h.at)}</Td>
                  <Td>{HISTORY_KIND[h.kind] ?? h.kind}</Td>
                  <Td>{HISTORY_BY[h.by] ?? h.by}</Td>
                  <Td className="text-xs text-muted-foreground">
                    {detailText(h.detail) ?? "—"}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>
    </div>
  );
}
