import SegmentMessages from "@/i18n/SegmentMessages";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

// The Shop (docs/architecture/shop.md). While the programme is open to
// staff only, none of it is offered to search engines (and it is not in the
// sitemap): the pages answer per visitor.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shop");
  return {
    // A layout that sets its own title must restate the template, or its
    // pages' titles lose " | Abonten Hub".
    title: { default: t("title"), template: "%s | Abonten Hub" },
    robots: { index: false, follow: false },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <SegmentMessages segment="shop">{children}</SegmentMessages>;
}
