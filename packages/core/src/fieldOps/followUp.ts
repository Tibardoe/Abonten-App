// More events with one code (docs/architecture/field-ops.md, "More events
// with one code"). An owner who entered the code for one onboarding has
// agreed to list with Abonten; the same team member may then add that
// owner's other events for a while without sending a new code. Each one is
// still an onboarding of its own (reviewed by the team lead like any other),
// the owner is texted every time one goes live, and it earns no commission:
// one owner, one commission, as before.

/** How long after the owner entered their code more events may be added. */
export const FOLLOW_UP_WINDOW_DAYS = 30;

const CLOSED = new Set(["rejected", "withdrawn"]);

export type FollowUpSource = {
  status: string;
  ownerVerified: boolean;
  /** When the owner entered their code (the first listing's, for a follow-up). */
  ownerPhoneVerifiedAt: string | null;
};

/** The moment adding more events stops, or null when it never opened. */
export function followUpOpenUntil(
  ownerPhoneVerifiedAt: string | null,
): Date | null {
  if (!ownerPhoneVerifiedAt) return null;
  const at = new Date(ownerPhoneVerifiedAt).getTime();
  if (Number.isNaN(at)) return null;
  return new Date(at + FOLLOW_UP_WINDOW_DAYS * 86_400_000);
}

/** Whether another event may be added for this onboarding's owner now. */
export function canAddFollowUp(
  source: FollowUpSource,
  now: Date = new Date(),
): boolean {
  if (!source.ownerVerified || CLOSED.has(source.status)) return false;
  const until = followUpOpenUntil(source.ownerPhoneVerifiedAt);
  return until !== null && now.getTime() < until.getTime();
}
