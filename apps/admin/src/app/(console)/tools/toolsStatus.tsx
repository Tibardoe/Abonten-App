import { Badge, cn } from "@/components/ui";
import { formatMoney } from "@abonten/core/money/formatMoney";
import type {
  ToolAudience,
  ToolKey,
  ToolPurchaseKind,
  ToolPurchaseStatus,
} from "@abonten/types/toolsType";
import Link from "next/link";

// Words and tones for Admin › Tools. The admin console is English-only; the
// words organizers and places see live in the tools catalogs.

type Tone = "neutral" | "info" | "success" | "warning" | "danger";

export const TOOL_LABEL: Record<
  ToolKey,
  { title: string; what: string; off: string; killSwitch: string }
> = {
  announcements: {
    title: "Announcements",
    what: "Organizers and places post a short update to their followers (in-app, and a push within the daily limit). It shows under Updates until it expires.",
    off: "Off: nobody posts a new update or buys a boost. Updates already posted keep showing until they expire, and boosts already paid for run to their end.",
    killSwitch: "ANNOUNCEMENTS_KILL_SWITCH",
  },
  waitlist: {
    title: "Waiting lists",
    what: "When every ticket type of an event is sold out, buyers join a waiting list and are told when tickets come back, the first ones with a head start.",
    off: "Off: nobody new joins a list. People already waiting are still told when tickets come back.",
    killSwitch: "WAITLIST_KILL_SWITCH",
  },
  page_extras: {
    title: "Links and questions",
    what: "Events, places and profiles show the organizer's own links and a short list of questions and answers.",
    off: "Off: links and questions are neither edited nor shown.",
    killSwitch: "PAGE_EXTRAS_KILL_SWITCH",
  },
  paid_tools: {
    title: "Boosts and featured shops",
    what: "Pay per use (BT4): a boosted update shows as a Sponsored card to people nearby; a featured shop shows in the Shop's Featured row. Never sold in the iPhone app.",
    off: "Off: no new boost or featuring is sold. Windows already paid for run to their end and can still be refunded here.",
    killSwitch: "PAID_TOOLS_KILL_SWITCH",
  },
};

/** What the console asks before a tool is opened to everyone. */
export const OPEN_TO_ALL: Record<ToolKey, string> = {
  announcements:
    "Open announcements to everyone? Every organizer and place can then message their followers. Legal item Q8 (announcements as marketing messages to followers) waits on counsel; opening it is the founder's decision.",
  waitlist:
    "Open waiting lists to everyone? Buyers of every sold-out event can then join one and are told when tickets come back.",
  page_extras:
    "Open links and questions to everyone? They then show on public event, place and profile pages.",
  paid_tools:
    "Open boosts and featured shops to everyone? People are then charged real money for them. Legal item Q7 (the Sponsored label on boosted updates) waits on counsel; opening it is the founder's decision.",
};

export const AUDIENCE_LABEL: Record<ToolAudience, string> = {
  staff: "Staff only",
  beta: "Staff + beta users",
  all: "Everyone",
};

/** The numbers each tool carries, in words. Bounds come from the service. */
export const CONFIG_LABEL: Record<string, { label: string; hint: string }> = {
  freePerWeek: {
    label: "Free updates per account, per week",
    hint: "BT10. Deleted updates count, so posting and deleting cannot reset it.",
  },
  updatesDays: {
    label: "An update shows for this many days",
    hint: "Then it expires from Updates.",
  },
  pushesPerFollowerPerDay: {
    label: "Update pushes per follower per day, at most",
    hint: "BT10. 0 sends none: followers see updates in the app only.",
  },
  headStartMinutes: {
    label: "Head start, in minutes",
    hint: "BT11. The first people on a list are told this long before the rest.",
  },
  headStartPeople: {
    label: "People who get the head start",
    hint: "BT11. Counted in the order they joined.",
  },
  maxLinks: {
    label: "Links per page, at most",
    hint: "0 lets nobody add one.",
  },
  maxFaqs: {
    label: "Questions per page, at most",
    hint: "0 lets nobody add one.",
  },
  holdMinutes: {
    label: "Minutes to pay before a purchase lapses",
    hint: "An unpaid boost or featuring ends after this (a charge still in flight gets 30 more minutes).",
  },
  boostRadiusKm: {
    label: "A boosted update reaches people within this many km",
    hint: "Fixed when the boost starts; boosts already running keep theirs.",
  },
};

export const PURCHASE_KIND: Record<ToolPurchaseKind, string> = {
  announcement_boost: "Boosted update",
  shop_feature: "Featured shop",
};

const PURCHASE_STATUS: Record<
  ToolPurchaseStatus,
  { label: string; tone: Tone }
> = {
  pending_payment: { label: "Not paid yet", tone: "warning" },
  paid: { label: "Paid", tone: "info" },
  expired: { label: "Lapsed unpaid", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  refunded: { label: "Refunded", tone: "success" },
};

export function purchaseStatusBadge(status: ToolPurchaseStatus) {
  const s = PURCHASE_STATUS[status] ?? { label: status, tone: "neutral" };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

const REFUND: Record<string, { label: string; tone: Tone } | null> = {
  none: null,
  planned: { label: "Refund planned", tone: "info" },
  requesting: { label: "Refund being asked", tone: "warning" },
  requested: { label: "Refund asked, waiting for the provider", tone: "info" },
  refunded: { label: "Refunded", tone: "success" },
  failed: { label: "Refund needs staff", tone: "danger" },
};

export function toolRefundBadge(status: string) {
  // `none` maps to null (no badge); `??` would turn that into a "none" pill.
  const r =
    status in REFUND
      ? REFUND[status]
      : { label: status, tone: "neutral" as const };
  return r ? <Badge tone={r.tone}>{r.label}</Badge> : null;
}

/** Where a paid window stands now: queued, running or over. */
export function windowBadge(p: {
  status: ToolPurchaseStatus;
  startsAt: string | null;
  endsAt: string | null;
}) {
  if (!p.startsAt || !p.endsAt) return null;
  if (p.status !== "paid" && p.status !== "refunded") return null;
  const now = Date.now();
  const starts = Date.parse(p.startsAt);
  const ends = Date.parse(p.endsAt);
  if (ends <= now) return <Badge tone="neutral">Window over</Badge>;
  if (starts > now) return <Badge tone="info">Queued</Badge>;
  return <Badge tone="success">Running</Badge>;
}

export function moderationBadge(state: string) {
  if (!state || state === "visible") return null;
  return (
    <Badge tone={state === "removed" ? "danger" : "warning"}>
      {state === "removed"
        ? "Removed by staff"
        : state === "hidden"
          ? "Hidden by staff"
          : "Restricted by staff"}
    </Badge>
  );
}

export const PLATFORM: Record<string, string> = {
  web: "Website",
  android: "Android app",
  ios: "iPhone app",
};

export function minor(amountMinor: number, currency: string): string {
  return formatMoney({ amountMinor, currency }, { locale: "en" });
}

const TABS = [
  { href: "/tools", label: "Overview" },
  { href: "/tools/updates", label: "Updates" },
  { href: "/tools/purchases", label: "Purchases" },
  { href: "/tools/prices", label: "Prices" },
  { href: "/tools/settings", label: "Settings" },
];

export function ToolsTabs({ active }: { active: string }) {
  return (
    <div className="mb-4 flex flex-wrap gap-1 border-b border-border pb-2">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={active === t.href ? "page" : undefined}
          className={cn(
            "rounded px-3 py-1.5 text-xs",
            active === t.href
              ? "bg-primary text-primary-foreground"
              : "border border-border hover:bg-muted",
          )}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}
