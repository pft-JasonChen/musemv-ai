import { describe, expect, it } from "vitest";
import {
  MAX_COVER_UPLOAD_BYTES,
  coverImageFits,
  formatCoverTime,
  locateFrame,
  validateCoverFile,
} from "@/lib/mv/customCover";

describe("validateCoverFile", () => {
  it("takes JPG and PNG within the size limit", () => {
    expect(validateCoverFile({ name: "a.jpg", type: "image/jpeg", size: 1000 })).toBe(true);
    expect(validateCoverFile({ name: "a.png", type: "image/png", size: 1000 })).toBe(true);
    // Some browsers leave `type` empty; the extension decides then.
    expect(validateCoverFile({ name: "a.JPEG", type: "", size: 1000 })).toBe(true);
  });

  it("refuses other types and files over 20 MB", () => {
    expect(validateCoverFile({ name: "a.gif", type: "image/gif", size: 1000 })).toBe(false);
    expect(
      validateCoverFile({ name: "a.jpg", type: "image/jpeg", size: MAX_COVER_UPLOAD_BYTES + 1 }),
    ).toBe(false);
  });
});

describe("coverImageFits", () => {
  it("needs a 720px short side at the MV ratio", () => {
    expect(coverImageFits({ width: 1280, height: 720 }, 16 / 9)).toBe(true);
    expect(coverImageFits({ width: 1280, height: 719 }, 16 / 9)).toBe(false);
    // A tall image cropped to 16:9 loses height to the crop, not width.
    expect(coverImageFits({ width: 1000, height: 3000 }, 16 / 9)).toBe(false);
    expect(coverImageFits({ width: 720, height: 1280 }, 9 / 16)).toBe(true);
  });
});

describe("locateFrame", () => {
  const scenes = [
    { video: "a.mp4", thumb: "a.jpg", length: 5 },
    { video: "b.mp4", thumb: "b.jpg", length: 3 },
  ];

  it("maps a second of the MV to its scene and offset", () => {
    expect(locateFrame(scenes, 0)).toEqual({ index: 0, offset: 0 });
    expect(locateFrame(scenes, 4)).toEqual({ index: 0, offset: 4 });
    expect(locateFrame(scenes, 5)).toEqual({ index: 1, offset: 0 });
    expect(locateFrame(scenes, 99)).toEqual({ index: 1, offset: 2 });
    expect(locateFrame([], 0)).toBeNull();
  });
});

describe("formatCoverTime", () => {
  it("is unpadded m:ss", () => {
    expect(formatCoverTime(4)).toBe("0:04");
    expect(formatCoverTime(75.9)).toBe("1:15");
  });
});
