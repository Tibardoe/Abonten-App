import { logger } from "@abonten/core/logger";
import { eventPath } from "@abonten/core/seo/paths";
import type { ServiceRoleClient } from "@abonten/types/supabaseClientType";
import { trFor } from "../../i18n/requestLocale";
import { canTextNumber } from "../../safety/safetyPeople";
import { sendHubtelSms } from "../../sms/hubtelSms";

// More events with one code (@abonten/core/fieldOps/followUp): no code was
// sent for an event a team member added under the owner's earlier consent,
// so the owner is told by text, in their own language, as soon as it is
// listed, with the link and who to write to if it is not right.
// Best-effort: a text that fails never undoes the listing.

export async function textOwnerAboutAddedEvent(
  supabase: ServiceRoleClient,
  input: {
    onboardingId: string;
    ownerUserId: string;
    ownerPhoneE164: string | null;
    eventId: string;
  },
): Promise<void> {
  try {
    const phone = input.ownerPhoneE164;
    if (!phone || !(await canTextNumber(phone))) return;
    const [{ data: event }, { data: info }] = await Promise.all([
      supabase
        .from("event")
        .select("title, event_code")
        .eq("id", input.eventId)
        .maybeSingle(),
      supabase
        .from("user_info")
        .select("locale")
        .eq("id", input.ownerUserId)
        .maybeSingle(),
    ]);
    if (!event?.event_code) return;
    const base = (
      process.env.NEXT_PUBLIC_BASE_URL ?? "https://abontenhub.com"
    ).replace(/\/+$/, "");
    const t = trFor(info?.locale ?? "en");
    const sent = await sendHubtelSms({
      toE164: phone,
      content: t("fieldOpsSmsEventAddedUnderYourCode", {
        title: event.title,
        link: `${base}${eventPath(event.event_code)}`,
      }),
      clientReference: `fo-${input.onboardingId}`,
    });
    if (!sent.ok) {
      logger.warn(`textOwnerAboutAddedEvent: not sent (${sent.detail})`);
    }
  } catch (error) {
    logger.error(
      `textOwnerAboutAddedEvent: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
