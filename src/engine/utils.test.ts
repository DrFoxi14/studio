import { describe, expect, it } from "vitest";
import { formatTime, getOutputDimensions, getPreviewDimensions } from "./utils";

describe("formatTime", () => {
  it("formats minutes and seconds", () => {
    expect(formatTime(300)).toBe("05:00");
    expect(formatTime(65)).toBe("01:05");
    expect(formatTime(0)).toBe("00:00");
  });

  it("clamps negative values to zero", () => {
    expect(formatTime(-12)).toBe("00:00");
  });
});

describe("output dimensions", () => {
  it("returns 16:9 full HD and 4K dimensions", () => {
    expect(getOutputDimensions("16:9", "1080p")).toEqual({ width: 1920, height: 1080 });
    expect(getOutputDimensions("16:9", "4k")).toEqual({ width: 3840, height: 2160 });
  });

  it("returns vertical and square dimensions", () => {
    expect(getOutputDimensions("9:16", "1080p")).toEqual({ width: 1080, height: 1920 });
    expect(getOutputDimensions("1:1", "4k")).toEqual({ width: 2160, height: 2160 });
  });

  it("creates preview dimensions for each aspect ratio", () => {
    expect(getPreviewDimensions("9:16")).toEqual({ width: 540, height: 960 });
    expect(getPreviewDimensions("1:1")).toEqual({ width: 800, height: 800 });
  });
});
