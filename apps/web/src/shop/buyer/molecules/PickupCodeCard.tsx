"use client";

import { SectionTitle, SupportingText } from "@/components/ui/typography";
import { useTranslations } from "next-intl";
import QRCode from "qrcode";
import { useEffect, useState } from "react";

// The buyer's pickup code and a QR of it (docs/architecture/shop.md).
// The QR holds the six digits only, exactly what the seller would type, so
// scanning it and typing the code find the order the same way
// (findPickupOrdersCore). Shown only while the code can still be used.
export default function PickupCodeCard({ code }: { code: string }) {
  const t = useTranslations("shop");
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(code, { margin: 1, width: 480 })
      .then((url) => {
        if (!cancelled) setQr(url);
      })
      .catch(() => setQr(null));
    return () => {
      cancelled = true;
    };
  }, [code]);

  return (
    <section className="space-y-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/5 p-5 text-center">
      <div className="space-y-1">
        <SectionTitle>{t("pickupCodeTitle")}</SectionTitle>
        <SupportingText>{t("pickupCodeBody")}</SupportingText>
      </div>
      <div className="flex justify-center">
        {qr ? (
          <img
            src={qr}
            alt={t("pickupCodeQrAlt")}
            className="h-48 w-48 rounded-lg bg-white p-2"
          />
        ) : (
          <div className="h-48 w-48 rounded-lg bg-muted" />
        )}
      </div>
      <p
        className="font-mono text-3xl font-bold tracking-[0.3em] tabular-nums"
        aria-label={t("pickupCodeAria", { code: code.split("").join(" ") })}
      >
        {code}
      </p>
    </section>
  );
}
