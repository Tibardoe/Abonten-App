import SegmentMessages from "@/i18n/SegmentMessages";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

// The business tools (docs/architecture/business-tools.md): signed in only
// (the proxy sends a visitor to sign in first), per account, never indexed.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("tools");
  return {
    // A layout that sets its own title must restate the template, or its
    // pages' titles lose " | Abonten Hub".
    title: { default: t("meta.hub"), template: "%s | Abonten Hub" },
    robots: { index: false, follow: false },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <SegmentMessages segment="tools">{children}</SegmentMessages>;
}
