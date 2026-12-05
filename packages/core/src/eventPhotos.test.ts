import { describe, expect, it } from "vitest";
import {
  MAX_EVENT_PHOTOS,
  isEventPhotoKind,
  isUploadedBy,
  readEventPhotos,
} from "./eventPhotos";

describe("event photos", () => {
  it("reads rows in their order, with known kinds only", () => {
    const photos = readEventPhotos([
      { public_id: "b", version: "2", kind: "past_edition", position: 1 },
      { public_id: "a", version: "1", kind: "event", position: 0 },
      { public_id: "c", version: "3", kind: "poster", position: 2 },
    ]);
    expect(photos.map((p) => p.publicId)).toEqual(["a", "b", "c"]);
    expect(photos.map((p) => p.kind)).toEqual([
      "event",
      "past_edition",
      "event",
    ]);
    expect(readEventPhotos(null)).toEqual([]);
  });

  it("never shows more than the limit", () => {
    const rows = Array.from({ length: MAX_EVENT_PHOTOS + 3 }, (_, i) => ({
      public_id: `p${i}`,
      version: "1",
      kind: "event",
      position: i,
    }));
    expect(readEventPhotos(rows)).toHaveLength(MAX_EVENT_PHOTOS);
  });

  it("knows its kinds and the uploader's folder", () => {
    expect(isEventPhotoKind("past_edition")).toBe(true);
    expect(isEventPhotoKind("flyer")).toBe(false);
    expect(isUploadedBy("event_photos/u1/abc", "u1")).toBe(true);
    expect(isUploadedBy("event_photos/u2/abc", "u1")).toBe(false);
    expect(isUploadedBy("event_flyers/u1/abc", "u1")).toBe(false);
  });
});
