import {
  Badge,
  EmptyState,
  PageHeader,
  Table,
  Td,
  Th,
  timeAgo,
} from "@/components/ui";
import { requirePermissionPage } from "@/lib/adminGuard";
import { loadShops } from "@/lib/data";
import Link from "next/link";
import { ShopTabs, moderationBadge, shopStatusBadge } from "../shopStatus";

// Admin › Shop › Shops: every shop, newest first. A place's shop picks up
// at the place; an account's own shop at an address or at one of its
// events. Staff pause or reopen a shop from its page.

const STATUS_FILTERS: { value: string | null; label: string }[] = [
  { value: null, label: "All" },
  { value: "open", label: "Open" },
  { value: "paused", label: "Paused" },
  { value: "closed", label: "Closed" },
];

function hrefWith(q: string, status: string | null): string {
  const next = new URLSearchParams();
  if (q) next.set("q", q);
  if (status) next.set("status", status);
  const qs = next.toString();
  return `/shop/shops${qs ? `?${qs}` : ""}`;
}

export default async function ShopShopsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermissionPage("shop.view");
  const { list, q, status } = await loadShops(await searchParams);
  const rows = list.data ?? [];

  return (
    <div>
      <PageHeader
        title="Shops"
        description="Every shop, newest first (at most 200 shown; search by name or slug)."
      />
      <ShopTabs active="/shop/shops" />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <form action="/shop/shops" className="flex items-center gap-2">
          {status ? <input type="hidden" name="status" value={status} /> : null}
          <label htmlFor="shop-search" className="sr-only">
            Search shops
          </label>
          <input
            id="shop-search"
            name="q"
            defaultValue={q}
            placeholder="Name or slug"
            maxLength={80}
            className="w-56 rounded border border-border bg-background px-2 py-1 text-sm"
          />
          <button
            type="submit"
            className="rounded border border-border px-2 py-1 text-xs hover:bg-muted"
          >
            Search
          </button>
        </form>
        {STATUS_FILTERS.map((f) => (
          <Link
            key={f.label}
            href={hrefWith(q, f.value)}
            aria-current={status === f.value ? "page" : undefined}
            className={`rounded border px-2 py-1 text-xs ${status === f.value ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      {list.status !== 200 || !list.data ? (
        <EmptyState>{list.message ?? "Couldn't load the shops."}</EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState>No shops match.</EmptyState>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Shop</Th>
              <Th>Seller</Th>
              <Th>Place</Th>
              <Th>Products</Th>
              <Th>State</Th>
              <Th>Opened</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <Td>
                  <Link
                    href={`/shop/shops/${s.id}`}
                    className="font-medium underline underline-offset-2"
                  >
                    {s.name}
                  </Link>
                  <span className="block font-mono text-xs text-muted-foreground">
                    {s.slug} · {s.countryCode} · {s.currency}
                  </span>
                </Td>
                <Td>
                  <Link
                    href={
                      s.isTeam
                        ? `/teams/${s.accountId}`
                        : `/users/${s.accountId}`
                    }
                    className="underline underline-offset-2"
                  >
                    {s.sellerName ??
                      (s.sellerUsername
                        ? `@${s.sellerUsername}`
                        : s.accountId.slice(0, 8))}
                  </Link>
                  {s.isTeam ? (
                    <Badge tone="neutral" className="ml-1">
                      Team
                    </Badge>
                  ) : null}
                </Td>
                <Td>
                  {s.placeId ? (
                    <Link
                      href={`/places/${s.placeId}`}
                      className="underline underline-offset-2"
                    >
                      {s.placeName ?? "Place"}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">Own shop</span>
                  )}
                </Td>
                <Td className="tabular-nums">{s.productCount}</Td>
                <Td>
                  <span className="flex flex-wrap gap-1">
                    {shopStatusBadge(s.status, s.pausedReason)}
                    {moderationBadge(s.moderationState)}
                    {s.trusted ? (
                      <Badge tone="success">Trusted</Badge>
                    ) : (
                      <Badge tone="warning">First check pending</Badge>
                    )}
                  </span>
                </Td>
                <Td>{timeAgo(s.createdAt)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
