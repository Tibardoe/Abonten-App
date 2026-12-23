import {
  EmptyState,
  PageHeader,
  Table,
  Td,
  Th,
  timeAgo,
} from "@/components/ui";
import { requirePermissionPage } from "@/lib/adminGuard";
import { loadShopOrders } from "@/lib/data";
import Link from "next/link";
import {
  FULFILMENT,
  ShopTabs,
  minor,
  orderStatusBadge,
  problemBadge,
  shopRefundBadge,
} from "../shopStatus";

// Admin › Shop › Orders: every paid order, newest first. "Problems" are
// reports a buyer made that nobody has closed (the seller's money waits);
// "Refunds" are refunds still planned, being asked, waiting for the
// provider's answer, or refused by the provider.

const VIEWS = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "problems", label: "Problems reported" },
  { value: "refunds", label: "Refunds not finished" },
] as const;

const PAGE = 50;

function hrefWith(params: {
  view?: string;
  q?: string;
  shop?: string;
  before?: string;
}): string {
  const next = new URLSearchParams();
  if (params.view && params.view !== "all") next.set("view", params.view);
  if (params.q) next.set("q", params.q);
  if (params.shop) next.set("shop", params.shop);
  if (params.before) next.set("before", params.before);
  const qs = next.toString();
  return `/shop/orders${qs ? `?${qs}` : ""}`;
}

export default async function ShopOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermissionPage("shop.view");
  const params = await searchParams;
  const { list, view, q } = await loadShopOrders(params);
  const shop = typeof params.shop === "string" ? params.shop : undefined;
  const rows = list.data ?? [];
  const last = rows.at(-1);

  return (
    <div>
      <PageHeader
        title="Shop orders"
        description="Paid orders, newest first. Open one for its lines, money, record and the staff actions."
      />
      <ShopTabs active="/shop/orders" />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <form action="/shop/orders" className="flex items-center gap-2">
          {view !== "all" ? (
            <input type="hidden" name="view" value={view} />
          ) : null}
          {shop ? <input type="hidden" name="shop" value={shop} /> : null}
          <label htmlFor="order-search" className="sr-only">
            Order code
          </label>
          <input
            id="order-search"
            name="q"
            defaultValue={q}
            placeholder="Order code"
            maxLength={40}
            className="w-40 rounded border border-border bg-background px-2 py-1 font-mono text-sm"
          />
          <button
            type="submit"
            className="rounded border border-border px-2 py-1 text-xs hover:bg-muted"
          >
            Find
          </button>
        </form>
        {VIEWS.map((v) => (
          <Link
            key={v.value}
            href={hrefWith({ view: v.value, q, shop })}
            aria-current={view === v.value ? "page" : undefined}
            className={`rounded border px-2 py-1 text-xs ${view === v.value ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
          >
            {v.label}
          </Link>
        ))}
        {shop ? (
          <Link
            href={hrefWith({ view, q })}
            className="text-xs underline underline-offset-2"
          >
            One shop only · show every shop
          </Link>
        ) : null}
      </div>

      {list.status !== 200 || !list.data ? (
        <EmptyState>{list.message ?? "Couldn't load the orders."}</EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState>No orders match.</EmptyState>
      ) : (
        <>
          <Table>
            <thead>
              <tr>
                <Th>Order</Th>
                <Th>Shop</Th>
                <Th>Buyer</Th>
                <Th>How</Th>
                <Th>State</Th>
                <Th>Total paid</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id}>
                  <Td>
                    <Link
                      href={`/shop/orders/${o.id}`}
                      className="font-mono underline underline-offset-2"
                    >
                      {o.code}
                    </Link>
                    <span className="block text-xs text-muted-foreground">
                      {timeAgo(o.createdAt)}
                    </span>
                  </Td>
                  <Td>
                    <Link
                      href={`/shop/shops/${o.shopId}`}
                      className="underline underline-offset-2"
                    >
                      {o.shopName}
                    </Link>
                  </Td>
                  <Td>
                    <Link
                      href={`/users/${o.buyerId}`}
                      className="underline underline-offset-2"
                    >
                      {o.buyerName ?? o.buyerId.slice(0, 8)}
                    </Link>
                  </Td>
                  <Td>{FULFILMENT[o.fulfilment]}</Td>
                  <Td>
                    <span className="flex flex-wrap gap-1">
                      {orderStatusBadge(o.status)}
                      {shopRefundBadge(o.refundStatus)}
                      {problemBadge(o)}
                    </span>
                  </Td>
                  <Td className="tabular-nums">
                    {minor(o.totalMinor, o.currency)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          {rows.length >= PAGE && last ? (
            <div className="mt-3">
              <Link
                className="text-sm underline underline-offset-2"
                href={hrefWith({ view, q, shop, before: last.createdAt })}
              >
                Older orders
              </Link>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
