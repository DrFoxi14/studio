import type { AspectRatio, OutputQuality } from "../types";

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");
}

export function getOutputDimensions(aspectRatio: AspectRatio, quality: OutputQuality): { width: number; height: number } {
  if (aspectRatio === "9:16") {
    return quality === "4k"
      ? { width: 2160, height: 3840 }
      : { width: 1080, height: 1920 };
  }
  if (aspectRatio === "1:1") {
    return quality === "4k"
      ? { width: 2160, height: 2160 }
      : { width: 1080, height: 1080 };
  }
  return quality === "4k"
    ? { width: 3840, height: 2160 }
    : { width: 1920, height: 1080 };
}

export function getPreviewDimensions(aspectRatio: AspectRatio): { width: number; height: number } {
  if (aspectRatio === "9:16") return { width: 540, height: 960 };
  if (aspectRatio === "1:1") return { width: 800, height: 800 };
  return { width: 1280, height: 720 };
}
