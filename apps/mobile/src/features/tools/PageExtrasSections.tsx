import { openExternalLink } from "@/lib/legalLinks";
import type { PageOwnerKind } from "@abonten/types/toolsType";
import { AppText, Icon, SectionTitle } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { usePageExtras, useToolPrograms } from "./useTools";

// A page's Links and Questions (docs/architecture/business-tools.md),
// as its owner set them in Tools › Your page. Each section shows nothing
// when there is nothing to show, when the tool is off for the reader or
// when the read failed — they are additions to the page.
//
// Links are https or wa.me (the server refuses anything else). A WhatsApp
// link goes to the phone, which opens WhatsApp; any other opens in the
// in-app browser.

function openPageLink(url: string) {
  if (/^https:\/\/wa\.me\//i.test(url)) {
    void Linking.openURL(url).catch(() => openExternalLink(url));
    return;
  }
  void openExternalLink(url);
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function PageLinksSection({
  ownerKind,
  ownerId,
  className,
}: {
  ownerKind: Exclude<PageOwnerKind, "event">;
  ownerId: string | null | undefined;
  className?: string;
}) {
  const t = useTranslations("toolsApp");
  const programs = useToolPrograms();
  const q = usePageExtras(ownerKind, ownerId, programs.pageExtras.enabled);
  const links = q.data?.status === 200 ? q.data.data.links : [];
  if (!programs.pageExtras.enabled || links.length === 0) return null;

  return (
    <View className={["gap-2", className ?? ""].join(" ")}>
      <SectionTitle>{t("pageExtras.links")}</SectionTitle>
      {links.map((link) => {
        const whatsapp = /^https:\/\/wa\.me\//i.test(link.url);
        return (
          <Pressable
            key={`${link.label}:${link.url}`}
            accessibilityRole="link"
            accessibilityLabel={link.label}
            onPress={() => openPageLink(link.url)}
            className="flex-row items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 active:opacity-80"
          >
            <Icon
              name={whatsapp ? "logo-whatsapp" : "link-outline"}
              size={18}
              tone={whatsapp ? "success" : "primary"}
            />
            <View className="flex-1">
              <AppText variant="bodyStrong" numberOfLines={1}>
                {link.label}
              </AppText>
              <AppText variant="caption" numberOfLines={1}>
                {whatsapp ? t("pageExtras.whatsapp") : hostOf(link.url)}
              </AppText>
            </View>
            <Icon name="open-outline" size={16} tone="muted" />
          </Pressable>
        );
      })}
    </View>
  );
}

export function PageFaqSection({
  ownerKind,
  ownerId,
  className,
}: {
  ownerKind: PageOwnerKind;
  ownerId: string | null | undefined;
  className?: string;
}) {
  const t = useTranslations("toolsApp");
  const programs = useToolPrograms();
  const q = usePageExtras(ownerKind, ownerId, programs.pageExtras.enabled);
  const faqs = q.data?.status === 200 ? q.data.data.faqs : [];
  const [open, setOpen] = useState<number | null>(null);
  if (!programs.pageExtras.enabled || faqs.length === 0) return null;

  return (
    <View className={["gap-2", className ?? ""].join(" ")}>
      <SectionTitle>{t("pageExtras.questions")}</SectionTitle>
      <View className="overflow-hidden rounded-xl border border-border bg-card">
        {faqs.map((faq, index) => {
          const expanded = open === index;
          return (
            <View
              key={`${index}:${faq.question}`}
              className={index > 0 ? "border-t border-border" : ""}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                onPress={() => setOpen(expanded ? null : index)}
                className="flex-row items-center gap-3 px-4 py-3 active:opacity-80"
              >
                <AppText variant="bodyStrong" className="flex-1">
                  {faq.question}
                </AppText>
                <Icon
                  name={expanded ? "chevron-up" : "chevron-down"}
                  size={18}
                  tone="muted"
                />
              </Pressable>
              {expanded ? (
                <AppText variant="body" tone="muted" className="px-4 pb-3">
                  {faq.answer}
                </AppText>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}
