import MoneyNoticeEmailTemplate from "@/components/organisms/MoneyNoticeEmailTemplate";
import { emailWordsFor } from "@/lib/email/emailWords";
import { emailIsConfigured, sendEmail } from "@/lib/email/sendEmail";
import { logger } from "@abonten/core/logger";
import type {
  EmailSendResult,
  MoneyEmail,
} from "@abonten/services/notifications/deliveryCore";

/**
 * Sends one organizer money email for the notification delivery queue
 * (@abonten/services/notifications/deliveryCore, source `money`): earnings
 * ready to withdraw, a reminder, or what became of a payout. Injected by
 * POST /api/notifications/deliver. Never throws: the result tells the
 * queue whether to retry.
 */
export async function sendMoneyNoticeEmail(
  email: MoneyEmail,
): Promise<EmailSendResult> {
  if (!emailIsConfigured()) {
    logger.warn("RESEND_API_KEY is not set; skipping money emails");
    return { ok: false, error: "email_not_configured", outcome: "skip" };
  }

  const words = await emailWordsFor(email.userId, email.name);
  const base = process.env.NEXT_PUBLIC_BASE_URL ?? "https://abontenhub.com";
  // Through /notifications/open: the tap reads the notice and opens the
  // Finances of the account it is about (the team's, or the person's own).
  const financesUrl = `${base}/notifications/open?id=${encodeURIComponent(
    email.notificationId,
  )}&to=${encodeURIComponent("/finances")}`;

  try {
    const { error } = await sendEmail({
      from: "Abonten Hub <payouts@abontenhub.com>",
      to: [email.to],
      subject: email.title,
      react: MoneyNoticeEmailTemplate({
        words,
        title: email.title,
        body: email.body,
        financesUrl,
        teamName: email.team ? (email.team.name ?? "") : null,
      }),
    });
    if (error) {
      logger.error(`Money email failed: ${error.message}`);
      // A rejected address or payload won't get better on retry.
      const permanent = /invalid|validation/i.test(
        `${error.name} ${error.message}`,
      );
      return {
        ok: false,
        error: error.message.slice(0, 200),
        outcome: permanent ? "skip" : "retry",
      };
    }
    return { ok: true };
  } catch (e) {
    logger.error(`Money email failed unexpectedly: ${e}`);
    return { ok: false, error: "send_failed", outcome: "retry" };
  }
}
