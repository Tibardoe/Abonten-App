"use client";

import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { IoBagHandleOutline } from "react-icons/io5";
import { useShopProgram } from "../useShopProgram";

// "Orders" (the buyer's shop orders) in the account menu and the side
// drawer, once the Shop is open to this person. Both render it only while
// they are open, so the programme is asked then and not on every page.
export function ShopOrdersMenuItem() {
  const t = useTranslations("shop");
  const { program } = useShopProgram();
  if (!program.enabled) return null;
  return (
    <DropdownMenuItem asChild className="gap-2">
      <Link href="/orders">
        <IoBagHandleOutline className="text-lg" />
        {t("ordersNav")}
      </Link>
    </DropdownMenuItem>
  );
}

export default function ShopOrdersNavLink({
  onNavigate,
  className,
}: {
  onNavigate?: () => void;
  className?: string;
}) {
  const t = useTranslations("shop");
  const { program } = useShopProgram();
  if (!program.enabled) return null;
  return (
    <Link
      href="/orders"
      onClick={onNavigate}
      className={
        className ??
        "flex items-center gap-1 transition-colors hover:text-primary"
      }
    >
      <IoBagHandleOutline aria-hidden className="text-2xl opacity-70" />
      {t("ordersNav")}
    </Link>
  );
}
