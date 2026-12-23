import { getShopProduct } from "@/actions/shop/getShopProduct";
import { answerOrNotFound } from "@/shop/buyer/answerOrNotFound";
import ProductView from "@/shop/buyer/organisms/ProductView";
import { productHref } from "@/shop/buyer/shopImages";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cache } from "react";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// One read per request for the metadata and the page.
const loadProduct = cache(async (productId: string) =>
  answerOrNotFound(
    UUID.test(productId)
      ? await getShopProduct({ productId })
      : { status: 404 },
    "shop product",
  ),
);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ productId: string }>;
}): Promise<Metadata> {
  const { productId } = await params;
  const detail = await loadProduct(productId);
  return { title: detail.product.name };
}

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
// export const instant = false;

// A product (docs/architecture/shop.md), read for this visitor.
export default async function page({
  params,
}: {
  params: Promise<{ slug: string; productId: string }>;
}) {
  const { slug, productId } = await params;
  const detail = await loadProduct(productId);
  // The shop was renamed (its address changed) or the link named another
  // shop: go to the product's own address.
  if (detail.product.shopSlug !== slug) {
    redirect(productHref(detail.product.shopSlug, detail.product.id));
  }
  return (
    <div className="w-full max-w-5xl md:mx-auto">
      <ProductView detail={detail} />
    </div>
  );
}
