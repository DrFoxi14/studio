import { describe, expect, it } from "vitest";
import { estimateBpmFromEnvelope } from "./audio";

function pulseEnvelope(bpm: number, seconds: number, sampleRate = 100): number[] {
  const frames = seconds * sampleRate;
  const period = 60 * sampleRate / bpm;
  const data = new Array<number>(frames).fill(0.02);
  for (let beat = 0; beat < frames; beat += period) {
    const start = Math.round(beat);
    for (let offset = 0; offset < 5 && start + offset < frames; offset += 1) {
      data[start + offset] = 0.8 - offset * 0.13;
    }
  }
  return data;
}

describe("BPM estimation", () => {
  it("finds a steady 120 BPM pulse", () => {
    expect(estimateBpmFromEnvelope(pulseEnvelope(120, 30))).toBe(120);
  });

  it("finds a steady 90 BPM pulse", () => {
    expect(estimateBpmFromEnvelope(pulseEnvelope(90, 30))).toBe(90);
  });

  it("returns null for silence and very short inputs", () => {
    expect(estimateBpmFromEnvelope(new Array(3000).fill(0))).toBeNull();
    expect(estimateBpmFromEnvelope(new Array(100).fill(0.1))).toBeNull();
  });
});
