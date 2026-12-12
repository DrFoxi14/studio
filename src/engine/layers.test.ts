import { describe, expect, it } from "vitest";
import { DEFAULT_LAYERS } from "../types";
import { getLayerTransform, interpolateKeyframes } from "./layers";

describe("keyframe interpolation", () => {
  const keys = [
    { id: "a", time: 0, value: 0, easing: "linear" as const },
    { id: "b", time: 10, value: 100, easing: "linear" as const }
  ];

  it("interpolates between adjacent keyframes", () => {
    expect(interpolateKeyframes(keys, 5, 0)).toBe(50);
    expect(interpolateKeyframes(keys, 2.5, 0)).toBe(25);
  });

  it("holds the nearest endpoint outside the keyframe range", () => {
    expect(interpolateKeyframes(keys, -1, 25)).toBe(0);
    expect(interpolateKeyframes(keys, 11, 25)).toBe(100);
  });

  it("uses the layer base value when a property has no track", () => {
    const layer = { ...DEFAULT_LAYERS[1], x: 12, opacity: 0.4 };
    expect(getLayerTransform(layer, 3, 90, false).x).toBe(12);
    expect(getLayerTransform(layer, 3, 90, false).opacity).toBe(0.4);
  });

  it("applies smooth easing for the ease-in-out curve", () => {
    const eased = [
      { id: "a", time: 0, value: 0, easing: "ease-in-out" as const },
      { id: "b", time: 10, value: 100, easing: "linear" as const }
    ];
    expect(interpolateKeyframes(eased, 5, 0)).toBe(50);
    expect(interpolateKeyframes(eased, 2, 0)).toBeCloseTo(10.4, 1);
  });

  it("adds a beat pulse only when beat sync is enabled", () => {
    const layer = { ...DEFAULT_LAYERS[1], beatPulse: true };
    const plain = getLayerTransform(layer, 0.05, 120, false);
    const synced = getLayerTransform(layer, 0.05, 120, true);
    expect(plain.scale).toBe(1);
    expect(synced.scale).toBeGreaterThan(1);
  });

  it("uses the last value when imported keyframes share a timestamp", () => {
    const duplicateTimes = [
      { id: "first", time: 1, value: 10, easing: "linear" as const },
      { id: "last", time: 1, value: 30, easing: "linear" as const },
      { id: "end", time: 3, value: 50, easing: "linear" as const }
    ];
    expect(interpolateKeyframes(duplicateTimes, 1, 0)).toBe(30);
  });

  it("does not apply beat modulation for invalid tempo values", () => {
    const layer = { ...DEFAULT_LAYERS[1], beatPulse: true };
    expect(getLayerTransform(layer, 0.1, Number.NaN, true).scale).toBe(1);
    expect(getLayerTransform(layer, 0.1, 0, true).scale).toBe(1);
  });

});
