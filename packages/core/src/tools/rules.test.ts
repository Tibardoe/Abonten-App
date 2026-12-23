import { describe, expect, it } from "vitest";
import {
  announcementAllowance,
  normalizePageLink,
  paidToolsSoldOn,
} from "./rules";

describe("normalizePageLink", () => {
  it("keeps https links and adds https to a bare address", () => {
    expect(normalizePageLink("https://example.com/menu")).toBe(
      "https://example.com/menu",
    );
    expect(normalizePageLink("example.com")).toBe("https://example.com/");
    expect(normalizePageLink("  instagram.com/abonten  ")).toBe(
      "https://instagram.com/abonten",
    );
  });

  it("turns a WhatsApp number or link into its wa.me address", () => {
    expect(normalizePageLink("+233 24 123 4567")).toBe(
      "https://wa.me/233241234567",
    );
    expect(normalizePageLink("wa.me/233241234567")).toBe(
      "https://wa.me/233241234567",
    );
    expect(
      normalizePageLink("https://api.whatsapp.com/send?phone=233241234567"),
    ).toBe("https://wa.me/233241234567");
    expect(normalizePageLink("whatsapp://send?phone=+233241234567")).toBe(
      "https://wa.me/233241234567",
    );
  });

  it("refuses anything that is not https", () => {
    expect(normalizePageLink("http://example.com")).toBeNull();
    expect(normalizePageLink("javascript:alert(1)")).toBeNull();
    expect(normalizePageLink("mailto:hi@example.com")).toBeNull();
    expect(normalizePageLink("ftp://example.com")).toBeNull();
    expect(normalizePageLink("https://user:pw@example.com")).toBeNull();
    expect(normalizePageLink("localhost")).toBeNull();
    expect(normalizePageLink("")).toBeNull();
    expect(
      normalizePageLink(`https://example.com/${"a".repeat(600)}`),
    ).toBeNull();
  });
});

describe("announcementAllowance", () => {
  const now = new Date("2026-12-23T12:00:00Z");
  const daysAgo = (d: number) =>
    new Date(now.getTime() - d * 24 * 60 * 60 * 1000).toISOString();

  it("counts only the last 7 days", () => {
    expect(
      announcementAllowance({ freePerWeek: 2, recent: [daysAgo(8)], now }),
    ).toEqual({ left: 2, nextFreeAt: null });
    expect(
      announcementAllowance({ freePerWeek: 2, recent: [daysAgo(1)], now }),
    ).toEqual({ left: 1, nextFreeAt: null });
  });

  it("says when the next free one comes once both are used", () => {
    const result = announcementAllowance({
      freePerWeek: 2,
      recent: [daysAgo(1), daysAgo(3)],
      now,
    });
    expect(result.left).toBe(0);
    expect(result.nextFreeAt).toBe(
      new Date(new Date(daysAgo(3)).getTime() + 7 * 86_400_000).toISOString(),
    );
  });

  it("waits for enough to expire when the allowance was lowered", () => {
    const result = announcementAllowance({
      freePerWeek: 2,
      recent: [daysAgo(1), daysAgo(2), daysAgo(3)],
      now,
    });
    expect(result.left).toBe(0);
    expect(result.nextFreeAt).toBe(
      new Date(new Date(daysAgo(2)).getTime() + 7 * 86_400_000).toISOString(),
    );
  });
});

describe("paidToolsSoldOn", () => {
  it("never sells a digital good in the iPhone app", () => {
    expect(paidToolsSoldOn("ios")).toBe(false);
    expect(paidToolsSoldOn("android")).toBe(true);
    expect(paidToolsSoldOn("web")).toBe(true);
  });
});
