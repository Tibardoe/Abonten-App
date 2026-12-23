import { cn } from "@/components/lib/utils";
import type { ToolCard } from "@abonten/types/toolsType";
import { useTranslations } from "next-intl";
import Link from "next/link";
import ToolStateBadge from "../atoms/ToolStateBadge";
import { TOOL_ICONS } from "../atoms/toolIcons";

/** One tool on the Tools hub: what it does, its state and where it opens. */
export default function ToolCardTile({ card }: { card: ToolCard }) {
  const t = useTranslations("tools");
  const Icon = TOOL_ICONS[card.id];
  const opens = !!card.href && card.state !== "soon" && card.state !== "off";

  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
            opens
              ? "bg-primary/10 text-primary"
              : "bg-muted text-muted-foreground",
          )}
        >
          <Icon aria-hidden className="text-xl" />
        </span>
        <span className="flex flex-wrap justify-end gap-1">
          {card.paid ? (
            <span className="inline-flex items-center rounded-full border border-border px-2 py-0.5 text-xs font-medium">
              {t("hub.paid")}
            </span>
          ) : null}
          <ToolStateBadge state={card.state} />
        </span>
      </div>
      <div className="space-y-1">
        <p className="font-semibold">{t(`hub.tool.${card.id}.title`)}</p>
        <p className="text-sm text-muted-foreground">
          {t(`hub.tool.${card.id}.body`)}
        </p>
        {card.count != null && card.count > 0 ? (
          <p className="text-sm font-medium">
            {card.id === "waitlist"
              ? t("hub.count.waitlist", { count: card.count })
              : card.id === "shop_orders"
                ? t("hub.count.shopOrders", { count: card.count })
                : t("hub.count.announcements", { count: card.count })}
          </p>
        ) : null}
      </div>
    </>
  );

  const frame =
    "flex h-full flex-col gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground";
  if (!opens || !card.href) {
    return <div className={cn(frame, "opacity-80")}>{body}</div>;
  }
  return (
    <Link
      href={card.href}
      className={cn(
        frame,
        "transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      )}
    >
      {body}
    </Link>
  );
}
