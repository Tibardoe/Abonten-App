import { describe, expect, it } from "vitest";
import {
  FOLLOW_UP_WINDOW_DAYS,
  canAddFollowUp,
  followUpOpenUntil,
} from "./followUp";

const verifiedAt = "2026-12-05T16:09:38.000Z";
const day = 86_400_000;

describe("more events with one code", () => {
  it("stays open for the window after the owner entered their code", () => {
    const until = followUpOpenUntil(verifiedAt);
    expect(until?.toISOString()).toBe(
      new Date(
        Date.parse(verifiedAt) + FOLLOW_UP_WINDOW_DAYS * day,
      ).toISOString(),
    );
    const source = {
      status: "submitted",
      ownerVerified: true,
      ownerPhoneVerifiedAt: verifiedAt,
    };
    expect(canAddFollowUp(source, new Date(Date.parse(verifiedAt) + day))).toBe(
      true,
    );
    expect(
      canAddFollowUp(
        source,
        new Date(Date.parse(verifiedAt) + FOLLOW_UP_WINDOW_DAYS * day),
      ),
    ).toBe(false);
  });

  it("never opens before the owner entered a code", () => {
    expect(followUpOpenUntil(null)).toBeNull();
    expect(
      canAddFollowUp({
        status: "draft",
        ownerVerified: false,
        ownerPhoneVerifiedAt: null,
      }),
    ).toBe(false);
  });

  it("closes when the first onboarding was rejected or withdrawn", () => {
    const now = new Date(Date.parse(verifiedAt) + day);
    for (const status of ["rejected", "withdrawn"]) {
      expect(
        canAddFollowUp(
          { status, ownerVerified: true, ownerPhoneVerifiedAt: verifiedAt },
          now,
        ),
      ).toBe(false);
    }
    for (const status of ["draft", "submitted", "verified", "succeeded"]) {
      expect(
        canAddFollowUp(
          { status, ownerVerified: true, ownerPhoneVerifiedAt: verifiedAt },
          now,
        ),
      ).toBe(true);
    }
  });
});
