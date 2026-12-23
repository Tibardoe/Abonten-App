import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
  Table,
  Td,
  Th,
  timeAgo,
} from "@/components/ui";
import { requirePermissionPage } from "@/lib/adminGuard";
import { loadShop } from "@/lib/data";
import { STEP_UP_MAX_AGE_MS } from "@abonten/core/adminPermissions";
import Link from "next/link";
import { ProductReviewButtons } from "../../ProductReviewButtons";
import {
  CATEGORY,
  PRODUCT_STATUS,
  ShopTabs,
  minor,
  moderationBadge,
  orderStatusBadge,
  photoUrl,
  problemBadge,
  publicShopUrl,
  reviewBadge,
  shopRefundBadge,
  shopStatusBadge,
} from "../../shopStatus";
import { ShopStaffActions } from "./ShopStaffActions";

// One shop: who sells, how buyers get their things, every product with its
// check and moderation state, and the latest orders. Staff pause it here;
// a product is approved or turned down here as in First checks; hiding or
// removing one is done from a report (Reports & moderation).

export default async function ShopDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermissionPage("shop.view");
  const { id } = await params;
  const { ctx, shop: res, orders } = await loadShop(id);
  const shop = res.data;
  const stepUpFresh =
    !!ctx.reauthenticatedAt &&
    Date.now() - ctx.reauthenticatedAt < STEP_UP_MAX_AGE_MS;

  if (res.status !== 200 || !shop) {
    return (
      <div>
        <PageHeader title="Shop" />
        <ShopTabs active="/shop/shops" />
        <EmptyState>{res.message ?? "Couldn't load the shop."}</EmptyState>
      </div>
    );
  }

  const canReview = ctx.permissions.includes("shop.review");
  const orderRows = orders?.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={shop.name}
        description={
          <>
            Opened {timeAgo(shop.createdAt)} ·{" "}
            <a
              href={publicShopUrl(shop.slug)}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2"
            >
              public page
            </a>
          </>
        }
      />
      <ShopTabs active="/shop/shops" />

      <div className="flex flex-wrap gap-2">
        {shopStatusBadge(shop.status, shop.pausedReason)}
        {moderationBadge(shop.moderationState)}
        {shop.trusted ? (
          <Badge tone="success">Trusted (new products show at once)</Badge>
        ) : (
          <Badge tone="warning">First check pending</Badge>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-1 p-4 text-sm">
          <p className="font-semibold">Seller</p>
          <p>
            <Link
              href={
                shop.isTeam
                  ? `/teams/${shop.accountId}`
                  : `/users/${shop.accountId}`
              }
              className="underline underline-offset-2"
            >
              {shop.sellerName ??
                (shop.sellerUsername
                  ? `@${shop.sellerUsername}`
                  : shop.accountId)}
            </Link>
            {shop.isTeam ? " (team)" : ""}
          </p>
          <p>
            {shop.placeId ? (
              <>
                Place&apos;s shop:{" "}
                <Link
                  href={`/places/${shop.placeId}`}
                  className="underline underline-offset-2"
                >
                  {shop.placeName ?? "place"}
                </Link>
              </>
            ) : (
              "The account's own shop"
            )}
          </p>
          <p>
            Market: {shop.countryCode} · {shop.currency} · {shop.timezone}
          </p>
          {shop.contactPhone ? <p>Contact phone: {shop.contactPhone}</p> : null}
          <p>
            Paid orders accepted{" "}
            {shop.autoAccept ? "automatically" : "by the seller"}
            {shop.readyMinutes
              ? `; usually ready in ${shop.readyMinutes} min`
              : ""}
          </p>
          {shop.moderationReason ? (
            <p>Moderation reason: {shop.moderationReason}</p>
          ) : null}
          {shop.closedAt ? <p>Closed {timeAgo(shop.closedAt)}</p> : null}
          <p>
            <Link
              href={`/finance/organizers/${shop.accountId}`}
              className="underline underline-offset-2"
            >
              Seller&apos;s money
            </Link>
          </p>
        </Card>

        <Card className="space-y-1 p-4 text-sm">
          <p className="font-semibold">How buyers get their things</p>
          {shop.pickupEnabled ? (
            <p>
              Pickup: {shop.pickupAddress ?? "no address given"}
              {shop.pickupInstructions ? (
                <span className="block text-xs text-muted-foreground">
                  {shop.pickupInstructions}
                </span>
              ) : null}
            </p>
          ) : (
            <p className="text-muted-foreground">No pickup</p>
          )}
          {shop.deliveryEnabled ? (
            <p>
              Seller&apos;s delivery:{" "}
              {minor(shop.deliveryFeeMinor, shop.currency)} flat
              {shop.deliveryAreas ? ` · ${shop.deliveryAreas}` : ""}
              {shop.deliveryNote ? (
                <span className="block text-xs text-muted-foreground">
                  {shop.deliveryNote}
                </span>
              ) : null}
            </p>
          ) : (
            <p className="text-muted-foreground">No delivery</p>
          )}
          {shop.about ? (
            <p className="whitespace-pre-wrap border-t border-border pt-2 text-muted-foreground">
              {shop.about}
            </p>
          ) : null}
        </Card>
      </div>

      <ShopStaffActions
        shopId={shop.id}
        status={shop.status}
        pausedReason={shop.pausedReason}
        canManage={ctx.permissions.includes("shop.manage")}
        stepUpFresh={stepUpFresh}
      />

      <div>
        <h2 className="mb-2 text-sm font-semibold">
          Products ({shop.productCount} not archived)
        </h2>
        {shop.products.length === 0 ? (
          <EmptyState>No products yet.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Product</Th>
                <Th>Price</Th>
                <Th>Stock / sold</Th>
                <Th>State</Th>
                <Th>Check</Th>
              </tr>
            </thead>
            <tbody>
              {shop.products.map((p) => (
                <tr
                  key={p.id}
                  className={p.status === "archived" ? "opacity-60" : undefined}
                >
                  <Td>
                    <div className="flex items-start gap-2">
                      {p.photos[0] ? (
                        <a
                          href={photoUrl(p.photos[0], { width: 1600 })}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <img
                            src={photoUrl(p.photos[0], {
                              width: 48,
                              height: 48,
                            })}
                            alt={p.name}
                            className="h-12 w-12 rounded object-cover"
                          />
                        </a>
                      ) : null}
                      <span>
                        <span className="block font-medium">{p.name}</span>
                        <span className="block text-xs text-muted-foreground">
                          {CATEGORY[p.category]}
                          {p.sellOnline ? "" : " · menu item"}
                          {p.photos.length > 1
                            ? ` · ${p.photos.length} photos`
                            : ""}
                          {p.eventId ? (
                            <>
                              {" · "}
                              <Link
                                href={`/events/${p.eventId}`}
                                className="underline underline-offset-2"
                              >
                                event extra
                              </Link>
                            </>
                          ) : null}
                        </span>
                      </span>
                    </div>
                  </Td>
                  <Td className="tabular-nums">
                    {minor(p.priceMinor, p.currency)}
                  </Td>
                  <Td className="tabular-nums">
                    {p.stock === null ? "Unlimited" : p.stock} / {p.soldCount}
                  </Td>
                  <Td>
                    <span className="flex flex-wrap gap-1">
                      <Badge tone="neutral">{PRODUCT_STATUS[p.status]}</Badge>
                      {moderationBadge(p.moderationState)}
                    </span>
                  </Td>
                  <Td>
                    <div className="space-y-1">
                      {reviewBadge(p.reviewState)}
                      {p.reviewReason ? (
                        <p className="text-xs text-muted-foreground">
                          {p.reviewReason}
                        </p>
                      ) : null}
                      {p.status !== "archived" ? (
                        <ProductReviewButtons
                          productId={p.id}
                          current={p.reviewState}
                          canReview={canReview}
                        />
                      ) : null}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Latest paid orders</h2>
          <Link
            href={`/shop/orders?shop=${shop.id}`}
            className="text-xs underline underline-offset-2"
          >
            All of this shop&apos;s orders
          </Link>
        </div>
        {!orders || orders.status !== 200 ? (
          <EmptyState>
            {orders?.message ?? "Couldn't load the orders."}
          </EmptyState>
        ) : orderRows.length === 0 ? (
          <EmptyState>No paid orders yet.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Order</Th>
                <Th>Buyer</Th>
                <Th>State</Th>
                <Th>Total</Th>
              </tr>
            </thead>
            <tbody>
              {orderRows.map((o) => (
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
                  <Td>{o.buyerName ?? o.buyerId.slice(0, 8)}</Td>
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
        )}
      </div>
    </div>
  );
}
