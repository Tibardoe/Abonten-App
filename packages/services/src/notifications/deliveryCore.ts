import { timingSafeEqual } from "node:crypto";
import { logger } from "@abonten/core/logger";
import { localizeNotificationRow } from "@abonten/core/notifications/notices";
import { tr } from "../i18n/requestLocale";
import { getSupabaseServiceClient } from "../supabase/serviceClient";
import {
  type NotificationWords,
  notificationWordsFor,
} from "./createNotification";
import { type PushResult, sendPushToUser } from "./sendPushNotification";

// Push + email delivery for notifications written in SQL: the reward
// engine's notices (push + email, migrations 20260911152213 / 20260911163306),
// the "New review" / "Event cancelled" notices (push only) and recommendation
// digests (push, plus email for people who opted in once legal item G1
// allows it to be switched on -- migration 20260915100300), and organizer
// money notices (ticket earnings ready to withdraw, payout sent / failed /
// cancelled / returned: push + an email that is never held behind the
// 12-hour gap -- migration 20261212100000). The
// `notification-delivery` pg_cron job calls POST /api/notifications/deliver
// while anything is due; that route checks the token and runs this. The
// database decides what is due (quiet hours, one email per 12 hours); this
// only sends what it is handed and records the outcome.

export type RewardEmailItem = {
  title: string;
  body: string | null;
  at: string;
};

export type RewardEmail = {
  /** For the signed unsubscribe link. */
  userId: string;
  to: string;
  name: string | null;
  items: RewardEmailItem[];
  /**
   * The notices are copies of a team's (its credit, not the reader's): the
   * email says whose, and its link switches "Managing as" to the team
   * through /notifications/open (team accounts §4j).
   */
  team?: { id: string; name: string | null; notificationId: string } | null;
};

export type RecommendationEmailItem = {
  subjectType: "event" | "place";
  title: string;
  /** Venue or place category / address. */
  subtitle: string | null;
  startsAt: string | null;
  /** The event's zone: the email states the time on the venue's clock. */
  timeZone: string | null;
  imagePublicId: string | null;
  imageVersion: string | null;
  /** Site path, e.g. /events/abc123 or /places/some-slug. */
  path: string;
  reason: string;
  organizerUsername: string | null;
};

export type RecommendationEmail = {
  /** For the signed unsubscribe link. */
  userId: string;
  to: string;
  name: string | null;
  /** Links go through /notifications/open so opening counts for the caps. */
  notificationId: string;
  /** The push title ("3 picks for you", "New event from @x"). */
  headline: string;
  items: RecommendationEmailItem[];
};

/**
 * One organizer money notice (source `money`): earnings ready to withdraw,
 * a reminder, or what became of a payout. Transactional: it has no
 * unsubscribe link and is not held behind the 12-hour email gap.
 */
export type MoneyEmail = {
  userId: string;
  to: string;
  name: string | null;
  /** The button goes through /notifications/open so the tap reads it. */
  notificationId: string;
  title: string;
  body: string | null;
  /**
   * A copy of a team's notice (its Owners and Finance): the email names the
   * team and its button opens Finances managing as the team.
   */
  team?: { id: string; name: string | null } | null;
};

/** How the transport's email send went. `retry` = try again next run. */
export type EmailSendResult =
  | { ok: true }
  | { ok: false; error: string; outcome: "retry" | "skip" };

export type DeliveryDeps = {
  /** Renders and sends one reward email (React email + Resend, in the web app). */
  sendEmail: (email: RewardEmail) => Promise<EmailSendResult>;
  /**
   * Renders and sends one recommendation digest email. Omitted (or the
   * web deployment's RECOMMENDATION_EMAIL_KILL_SWITCH set) = those emails
   * are skipped, never sent.
   */
  sendRecommendationEmail?: (
    email: RecommendationEmail,
  ) => Promise<EmailSendResult>;
  /** Renders and sends one money email. Omitted = those emails are skipped. */
  sendMoneyEmail?: (email: MoneyEmail) => Promise<EmailSendResult>;
  /** Defaults to the Expo push sender. */
  sendPush?: (
    userId: string,
    payload: {
      title: string;
      body?: string | null;
      link?: string | null;
      data?: Record<string, unknown>;
    },
  ) => Promise<PushResult>;
};

export type DeliverySummary = {
  claimed: number;
  pushSent: number;
  emailSent: number;
  skipped: number;
  retrying: number;
  failed: number;
};

type ClaimedRow = {
  delivery_id: number;
  notification_id: string;
  user_id: string;
  channel: string;
  source: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  data: unknown;
  created_at: string;
};

const BATCH = 200;
const PARALLEL = 5;

/** A copy of a team's notice names the team (notification_fan_out_to_team). */
function teamOf(row: {
  data: unknown;
}): { id: string; name: string | null } | null {
  const data = (row.data ?? {}) as { team_id?: unknown; team_name?: unknown };
  return typeof data.team_id === "string"
    ? {
        id: data.team_id,
        name: typeof data.team_name === "string" ? data.team_name : null,
      }
    : null;
}

/** Compares the caller's token with the one the cron job sends. */
export async function isDeliveryTokenValid(
  token: string | null,
): Promise<boolean> {
  if (!token) return false;
  const { data, error } = await getSupabaseServiceClient()
    .from("notification_delivery_config")
    .select("token")
    .eq("id", true)
    .maybeSingle();
  if (error || !data?.token) {
    if (error) logger.error(`delivery token read failed: ${error.message}`);
    return false;
  }
  const expected = Buffer.from(data.token);
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

// `notificationId` rides along so a tap can mark the in-app row read (which
// is also how a recommendation digest counts as opened).
const singlePush = (row: ClaimedRow) => ({
  title: row.title,
  body: row.body,
  link: row.link,
  data: {
    ...((row.data ?? {}) as Record<string, unknown>),
    notificationId: row.notification_id,
  },
});

/** Several reward notices for one person in a run go out as one push. */
function rewardPushFor(rows: ClaimedRow[], words: NotificationWords) {
  if (rows.length === 1) return singlePush(rows[0]);
  const summary = rows.map((r) => r.title).join(" · ");
  return {
    title: words.t("notifications.rewardsUpdates", { count: rows.length }),
    body: summary.length > 160 ? `${summary.slice(0, 157)}…` : summary,
    link: "/rewards",
    data: { kind: "rewards" },
  };
}

async function inChunks<T>(items: T[], run: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += PARALLEL) {
    await Promise.all(items.slice(i, i + PARALLEL).map(run));
  }
}

export async function deliverQueuedNotificationsCore(
  deps: DeliveryDeps,
): Promise<{ status: 200 | 500; message?: string; data?: DeliverySummary }> {
  const service = getSupabaseServiceClient();
  const sendPush = deps.sendPush ?? sendPushToUser;

  const { data, error } = await service.rpc("notification_delivery_claim", {
    p_limit: BATCH,
  });
  if (error) {
    logger.error(`notification_delivery_claim failed: ${error.message}`);
    return { status: 500, message: tr("couldnTClaimDeliveries") };
  }
  const rows = (data ?? []) as ClaimedRow[];
  const summary: DeliverySummary = {
    claimed: rows.length,
    pushSent: 0,
    emailSent: 0,
    skipped: 0,
    retrying: 0,
    failed: 0,
  };
  if (rows.length === 0) return { status: 200, data: summary };

  const finish = async (
    ids: number[],
    status: "sent" | "skipped" | "failed" | "queued",
    detail?: string,
  ) => {
    const { error: finishError } = await service.rpc(
      "notification_delivery_finish",
      { p_ids: ids, p_status: status, p_detail: detail },
    );
    if (finishError) {
      // The claim expires after 5 minutes and the row is retried.
      logger.error(
        `notification_delivery_finish failed: ${finishError.message}`,
      );
    }
    if (status === "skipped") summary.skipped += ids.length;
    else if (status === "failed") summary.failed += ids.length;
    else if (status === "queued") summary.retrying += ids.length;
  };

  // Reward notices are batched per person (and, for copies of a team's
  // notices, per team: one email speaks for one account's credit); a
  // review or a cancellation is its own push (it opens its own screen).
  const groups = new Map<string, ClaimedRow[]>();
  for (const row of rows) {
    const key =
      row.source === "rewards"
        ? `${row.channel}:${row.user_id}:${teamOf(row)?.id ?? ""}`
        : `${row.channel}:${row.user_id}:${row.delivery_id}`;
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }

  await inChunks([...groups.values()], async (queued) => {
    const { channel, user_id: userId } = queued[0];
    const ids = queued.map((r) => r.delivery_id);
    try {
      // The database wrote these rows in English; the person they are for
      // gets them in the language saved on their account.
      const words = await notificationWordsFor(userId);
      const group = queued.map((row) =>
        localizeNotificationRow({ t: words.core, locale: words.locale }, row),
      );
      if (channel === "push") {
        const result = await sendPush(
          userId,
          group[0].source === "rewards"
            ? rewardPushFor(group, words)
            : singlePush(group[0]),
        );
        if (result === "sent") {
          await finish(ids, "sent");
          summary.pushSent += 1;
        } else if (result === "no_devices") {
          await finish(ids, "skipped", "no_device");
        } else {
          await finish(ids, "queued", "push_failed");
        }
        return;
      }

      const isRecommendation = group[0].source === "recommendations";
      const isMoney = group[0].source === "money";
      const sendMoney = deps.sendMoneyEmail;
      if (
        (isRecommendation && !deps.sendRecommendationEmail) ||
        (isMoney && !sendMoney)
      ) {
        await finish(ids, "skipped", "email_disabled");
        return;
      }
      let recommendationItems: RecommendationEmailItem[] = [];
      if (isRecommendation) {
        const items = await service.rpc("recommendation_digest_email_items", {
          p_notification_id: group[0].notification_id,
        });
        if (items.error) {
          logger.error(
            `recommendation_digest_email_items failed: ${items.error.message}`,
          );
          await finish(ids, "queued", "items_unavailable");
          return;
        }
        recommendationItems = (items.data ?? []).map((row) => ({
          subjectType: row.subject_type === "place" ? "place" : "event",
          title: row.title,
          subtitle: row.subtitle ?? null,
          startsAt: row.starts_at ?? null,
          timeZone: row.timezone ?? null,
          imagePublicId: row.image_public_id ?? null,
          imageVersion: row.image_version ?? null,
          path: row.path,
          reason: row.reason_kind,
          organizerUsername: row.organizer_username ?? null,
        }));
        // Everything in it was cancelled, hidden or opted out since the build.
        if (recommendationItems.length === 0) {
          await finish(ids, "skipped", "not_visible");
          return;
        }
      }

      const [authUser, profile] = await Promise.all([
        service.auth.admin.getUserById(userId),
        service
          .from("user_info")
          .select("full_name, username")
          .eq("id", userId)
          .maybeSingle(),
      ]);
      const email = authUser.data.user?.email;
      // A team account's address is a placeholder on the reserved
      // `.invalid` domain (it has no inbox; its members get the notice in
      // the app): never send to it, which would only bounce.
      if (!email || /\.invalid$/i.test(email)) {
        await finish(ids, "skipped", "no_email");
        return;
      }
      const name = profile.data?.full_name || profile.data?.username || null;
      let result: EmailSendResult;
      if (isMoney && sendMoney) {
        result = await sendMoney({
          userId,
          to: email,
          name,
          notificationId: group[0].notification_id,
          title: group[0].title,
          body: group[0].body,
          team: teamOf(group[0]),
        });
      } else if (isRecommendation && deps.sendRecommendationEmail) {
        result = await deps.sendRecommendationEmail({
          userId,
          to: email,
          name,
          notificationId: group[0].notification_id,
          headline: group[0].title,
          items: recommendationItems,
        });
      } else {
        result = await deps.sendEmail({
          userId,
          to: email,
          name,
          items: group
            .slice()
            .sort((a, b) => a.created_at.localeCompare(b.created_at))
            .map((r) => ({
              title: r.title,
              body: r.body,
              at: r.created_at,
            })),
          team: teamOf(group[0])
            ? {
                ...(teamOf(group[0]) as {
                  id: string;
                  name: string | null;
                }),
                notificationId: group[0].notification_id,
              }
            : null,
        });
      }
      if (result.ok) {
        await finish(ids, "sent");
        summary.emailSent += 1;
      } else {
        await finish(
          ids,
          result.outcome === "retry" ? "queued" : "skipped",
          result.error,
        );
      }
    } catch (e) {
      logger.error(`notification delivery (${channel}) failed: ${e}`);
      await finish(ids, "queued", "unexpected_error");
    }
  });

  return { status: 200, data: summary };
}
