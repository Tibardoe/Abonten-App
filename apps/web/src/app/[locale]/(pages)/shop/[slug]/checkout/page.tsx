import { getShopPage } from "@/actions/shop/getShopPage";
import PageHeader from "@/components/molecules/PageHeader";
import { createClient } from "@/config/supabase/server";
import { answerOrNotFound } from "@/shop/buyer/answerOrNotFound";
import ShopCheckoutView from "@/shop/buyer/organisms/ShopCheckoutView";
import { checkoutHref } from "@/shop/buyer/shopImages";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shop");
  return { title: t("checkoutTitle") };
}

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
// export const instant = false;

// A shop's checkout: the cart (kept in this browser), then the payment.
// Ordering needs an account; a signed-out visitor signs in and comes back
// to the same cart.
export default async function page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(`/auth/signin?next=${encodeURIComponent(checkoutHref(slug))}`);
  }
  const t = await getTranslations("shop");
  const { shop } = answerOrNotFound(await getShopPage({ slug }), "shop page");
  return (
    <div className="flex w-full max-w-5xl flex-col gap-6 md:mx-auto">
      <PageHeader title={t("checkoutTitle")} showBackButton />
      <ShopCheckoutView shop={shop} />
    </div>
  );
}
