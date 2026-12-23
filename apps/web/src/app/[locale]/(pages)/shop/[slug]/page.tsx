import { getShopPage } from "@/actions/shop/getShopPage";
import { answerOrNotFound } from "@/shop/buyer/answerOrNotFound";
import ShopPageView from "@/shop/buyer/organisms/ShopPageView";
import type { Metadata } from "next";
import { cache } from "react";

// One read per request for the metadata and the page.
const loadShop = cache(async (slug: string) =>
  answerOrNotFound(await getShopPage({ slug }), "shop page"),
);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = await loadShop(slug);
  return { title: page.shop.name };
}

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
// export const instant = false;

// A shop's page (docs/architecture/shop.md). Read for this visitor
// (the programme decides who sees it), so it is never cached.
export default async function page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const initial = await loadShop(slug);
  return (
    <div className="w-full max-w-5xl md:mx-auto">
      <ShopPageView initial={initial} />
    </div>
  );
}
