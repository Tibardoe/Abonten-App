import type { EmailWords } from "@/lib/email/emailWords";
import { Text } from "@react-email/components";
import {
  EmailButton,
  EmailDivider,
  EmailFinePrint,
  EmailFooter,
  EmailIntro,
  EmailSection,
  EmailShell,
  emailText,
} from "./EmailParts";

interface MoneyNoticeEmailProps {
  words: EmailWords;
  /** The in-app notice, already worded in the reader's language. */
  title: string;
  body: string | null;
  financesUrl: string;
  /**
   * A team's money (a copy sent to its Owners and Finance): the email says
   * whose. Null for the reader's own.
   */
  teamName?: string | null;
}

/**
 * An organizer money email: ticket earnings ready to withdraw, a reminder,
 * or what became of a payout (sendMoneyNoticeEmail.ts, one per notice).
 * The words are the in-app notice's, so the two never disagree. It is about
 * the person's own money, so it has no unsubscribe link.
 */
export default function MoneyNoticeEmailTemplate({
  words,
  title,
  body,
  financesUrl,
  teamName = null,
}: MoneyNoticeEmailProps) {
  const { t, locale, greeting } = words;
  const team = teamName !== null;
  return (
    <EmailShell
      locale={locale}
      preview={body ?? title}
      heading={title}
      intro={
        <EmailIntro>
          {team
            ? t("money.introTeam", { greeting, team: teamName })
            : t("money.intro", { greeting })}
        </EmailIntro>
      }
    >
      <EmailDivider />
      {body ? (
        <EmailSection>
          <Text style={{ ...emailText, margin: 0 }}>{body}</Text>
        </EmailSection>
      ) : null}

      <EmailButton href={financesUrl}>
        {team ? t("money.openTeam", { team: teamName }) : t("money.open")}
      </EmailButton>

      <EmailFooter words={words}>
        <EmailFinePrint>
          {team ? t("money.whyTeam", { team: teamName }) : t("money.why")}
        </EmailFinePrint>
      </EmailFooter>
    </EmailShell>
  );
}
