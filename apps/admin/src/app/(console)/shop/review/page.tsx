import { Badge, Card, EmptyState, PageHeader, timeAgo } from "@/components/ui";
import { requirePermissionPage } from "@/lib/adminGuard";
import { loadShopReviewQueue } from "@/lib/data";
import Link from "next/link";
import { ProductReviewButtons } from "../ProductReviewButtons";
import {
  CATEGORY,
  ShopTabs,
  minor,
  photoUrl,
  publicShopUrl,
} from "../shopStatus";

// Admin › Shop › First checks (BT3): a seller's products stay hidden until
// staff approve the first ones; after a shop's first approval its new
// products show at once. Oldest first. Prohibited goods (alcohol and
// tobacco, medicines, weapons, adult content, live animals, counterfeits,
// tickets for other events, gift cards and stored value) are turned down.

export default async function ShopReviewPage() {
  await requirePermissionPage("shop.view");
  const { ctx, queue } = await loadShopReviewQueue();
  const items = queue.data ?? [];
  const canReview = ctx.permissions.includes("shop.review");

  return (
    <div>
      <PageHeader
        title="First checks"
        description="New sellers' products, oldest first. Approve what may be sold; turn down anything prohibited (alcohol and tobacco, medicines, weapons, adult content, live animals, counterfeits, tickets for other events, gift cards and stored value) or misleading, with a reason the seller reads. Only physical goods may be sold."
      />
      <ShopTabs active="/shop/review" />

      {!canReview ? (
        <Card className="mb-4 p-3 text-sm text-muted-foreground">
          You can see the queue. Deciding needs the “Check shop products”
          permission.
        </Card>
      ) : null}

      {queue.status !== 200 || !queue.data ? (
        <EmptyState>{queue.message ?? "Couldn't load the queue."}</EmptyState>
      ) : items.length === 0 ? (
        <EmptyState>Nothing is waiting for a check.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {items.map((p) => (
            <li key={p.productId}>
              <Card className="grid gap-4 p-4 md:grid-cols-[minmax(0,1fr)_16rem]">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold">{p.name}</p>
                    <Badge tone="neutral">{CATEGORY[p.category]}</Badge>
                    {p.sellOnline ? (
                      <Badge tone="info">Sold online</Badge>
                    ) : (
                      <Badge tone="neutral">Menu item (not ordered)</Badge>
                    )}
                  </div>
                  <p className="text-sm tabular-nums">
                    {minor(p.priceMinor, p.currency)}
                  </p>
                  {p.description ? (
                    <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                      {p.description}
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No description.
                    </p>
                  )}
                  {p.photos.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {p.photos.map((photo) => (
                        <a
                          key={photo.publicId}
                          href={photoUrl(photo, { width: 1600 })}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <img
                            src={photoUrl(photo, { width: 120, height: 120 })}
                            alt={p.name}
                            className="h-24 w-24 rounded object-cover"
                          />
                        </a>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">No photos.</p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    <Link
                      href={`/shop/shops/${p.shopId}`}
                      className="underline underline-offset-2"
                    >
                      {p.shopName || "Shop"}
                    </Link>
                    {p.sellerName ? ` · ${p.sellerName}` : ""} · added{" "}
                    {timeAgo(p.createdAt)} ·{" "}
                    <a
                      href={publicShopUrl(p.shopSlug)}
                      target="_blank"
                      rel="noreferrer"
                      className="underline underline-offset-2"
                    >
                      public page
                    </a>
                  </p>
                </div>
                <ProductReviewButtons
                  productId={p.productId}
                  current="waiting"
                  canReview={canReview}
                />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
