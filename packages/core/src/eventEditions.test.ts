import { describe, expect, it } from "vitest";
import {
  editionTitleScore,
  editionTitleWords,
  rankPreviousEditions,
} from "./eventEditions";

describe("previous editions", () => {
  it("names an event by its words, not its year or number", () => {
    expect([...editionTitleWords("Detty Rave 2026: Vol. 3")]).toEqual([
      "detty",
      "rave",
    ]);
    expect(editionTitleScore("Detty Rave 2025", "DETTY RAVE 2026")).toBe(1);
    expect(editionTitleScore("Afrobeats & Paint", "Paint Night")).toBeCloseTo(
      1 / 3,
    );
    expect(editionTitleScore("2025", "2026")).toBe(0);
  });

  it("offers earlier events, best match first, then the latest", () => {
    const current = {
      id: "now",
      title: "Paint & Sip December",
      startsAt: "2026-12-07T19:00:00Z",
    };
    const ranked = rankPreviousEditions(current, [
      { id: "now", title: "Paint & Sip December", startsAt: current.startsAt },
      { id: "later", title: "Paint & Sip", startsAt: "2027-01-05T19:00:00Z" },
      { id: "jazz", title: "Jazz Night", startsAt: "2026-11-01T19:00:00Z" },
      {
        id: "nov",
        title: "Paint & Sip November",
        startsAt: "2026-11-02T19:00:00Z",
      },
      {
        id: "oct",
        title: "Paint & Sip October",
        startsAt: "2026-10-05T19:00:00Z",
      },
    ]);
    expect(ranked.map((r) => r.id)).toEqual(["nov", "oct", "jazz"]);
  });
});

describe("edition links", () => {
  it("reads the previous edition with its photos first, and the next one", async () => {
    const { readEditionLinks } = await import("./eventEditions");
    const links = readEditionLinks({
      previous: {
        id: "p",
        event_code: "PAST1",
        title: "Paint Night",
        timezone: "Africa/Accra",
        first_start: "2026-11-02T19:00:00Z",
        average_rating: "4.50",
        total_ratings: 12,
        photos: [{ public_id: "a", version: "1", kind: "past_edition" }],
        review_photos: [
          { public_id: "b", version: 2 },
          { public_id: "a", version: "1" },
          { version: "3" },
        ],
      },
      next: {
        id: "n",
        event_code: "NEXT1",
        title: "Paint Night",
        first_start: null,
      },
    });
    expect(links.previous?.averageRating).toBe(4.5);
    expect(links.previous?.photos.map((p) => p.publicId)).toEqual(["a", "b"]);
    expect(links.next?.eventCode).toBe("NEXT1");
    expect(readEditionLinks(null)).toEqual({ previous: null, next: null });
  });
});
