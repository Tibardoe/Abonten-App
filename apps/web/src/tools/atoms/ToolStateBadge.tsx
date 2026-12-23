import { cn } from "@/components/lib/utils";
import type { ToolState } from "@abonten/types/toolsType";
import { useTranslations } from "next-intl";

const TONE: Record<ToolState, string> = {
  on: "bg-success/15 text-success",
  setup: "bg-primary/10 text-primary",
  off: "bg-muted text-muted-foreground",
  soon: "bg-muted text-muted-foreground",
};

/** A tool card's state: On, Set up, Off for your account, Coming soon. */
export default function ToolStateBadge({
  state,
  className,
}: {
  state: ToolState;
  className?: string;
}) {
  const t = useTranslations("tools");
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium",
        TONE[state],
        className,
      )}
    >
      {t(`hub.state.${state}`)}
    </span>
  );
}
