import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../types";
import { getRundownDuration } from "./export";

describe("Rundown export validation", () => {
  it("calculates the total duration in scene order", () => {
    const scenes = [
      { config: { ...DEFAULT_CONFIG, durationSeconds: 240 } },
      { config: { ...DEFAULT_CONFIG, durationSeconds: 180 } },
      { config: { ...DEFAULT_CONFIG, durationSeconds: 90 } }
    ];
    expect(getRundownDuration(scenes)).toBe(510);
  });

  it("rejects an empty rundown", () => {
    expect(() => getRundownDuration([])).toThrow("nu conține nicio scenă");
  });

  it("rejects scenes with different output formats", () => {
    const scenes = [
      { config: DEFAULT_CONFIG },
      { config: { ...DEFAULT_CONFIG, aspectRatio: "9:16" as const } }
    ];
    expect(() => getRundownDuration(scenes)).toThrow("același format, rezoluție și FPS");
  });

  it("rejects rundowns longer than four hours", () => {
    const scenes = Array.from({ length: 5 }, () => ({
      config: { ...DEFAULT_CONFIG, durationSeconds: 3600 }
    }));
    expect(() => getRundownDuration(scenes)).toThrow("limitat la 4 ore");
  });
});
