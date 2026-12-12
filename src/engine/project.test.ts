import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, DEFAULT_LAYERS, DEFAULT_BPM } from "../types";
import { createProjectBlob, readProjectFile } from "./project";

describe("Studio project files", () => {
  it("round-trips scene settings through JSON", async () => {
    const config = {
      ...DEFAULT_CONFIG,
      title: "Dumnezeu este credincios",
      theme: "ocean" as const,
      titleScale: 1.2,
      motionPreset: "waves" as const,
      showSafeArea: true
    };
    const saved = await createProjectBlob(config, null);
    const file = new File([saved.blob], "service.studio.json", { type: "application/json" });
    const loaded = await readProjectFile(file);

    expect(saved.mediaIncluded).toBe(false);
    expect(loaded.config).toEqual(config);
    expect(loaded.backgroundFile).toBeNull();
  });

  it("embeds and restores small local media files", async () => {
    const media = new File([new Uint8Array([137, 80, 78, 71])], "background.png", { type: "image/png" });
    const saved = await createProjectBlob(DEFAULT_CONFIG, media);
    const file = new File([saved.blob], "project.json", { type: "application/json" });
    const loaded = await readProjectFile(file);

    expect(saved.mediaIncluded).toBe(true);
    expect(loaded.mediaWasIncluded).toBe(true);
    expect(loaded.backgroundFile?.name).toBe("background.png");
    expect(loaded.backgroundFile?.type).toBe("image/png");
  });

  it("round-trips layer keyframes and beat-sync settings", async () => {
    const layers = DEFAULT_LAYERS.map((layer) => layer.id === "layer-headline" ? {
      ...layer,
      tracks: [{
        property: "opacity" as const,
        keyframes: [
          { id: "in", time: 0, value: 0, easing: "ease-in-out" as const },
          { id: "out", time: 2, value: 1, easing: "ease-in-out" as const }
        ]
      }]
    } : layer);
    const saved = await createProjectBlob(DEFAULT_CONFIG, null, layers, 126, true);
    const loaded = await readProjectFile(new File([saved.blob], "motion.json", { type: "application/json" }));

    expect(loaded.bpm).toBe(126);
    expect(loaded.beatSync).toBe(true);
    expect(loaded.layers.find((layer) => layer.id === "layer-headline")?.tracks[0].keyframes).toHaveLength(2);
  });

  it("migrates version 1 projects to default layers", async () => {
    const legacy = {
      format: "studio-motion-project",
      version: 1,
      savedAt: "2026-01-01T00:00:00.000Z",
      config: DEFAULT_CONFIG
    };
    const loaded = await readProjectFile(new File([JSON.stringify(legacy)], "legacy.json", { type: "application/json" }));
    expect(loaded.layers.length).toBeGreaterThan(0);
    expect(loaded.bpm).toBe(DEFAULT_BPM);
    expect(loaded.beatSync).toBe(false);
  });

  it("rejects invalid project formats", async () => {
    const invalid = new File([JSON.stringify({ format: "other", version: 1, config: {} })], "bad.json", { type: "application/json" });
    await expect(readProjectFile(invalid)).rejects.toThrow("Format de proiect Studio necunoscut");
  });

  it("normalizes malformed numeric values and text fields", async () => {
    const value = {
      format: "studio-motion-project",
      version: 2,
      config: { ...DEFAULT_CONFIG, title: 42, durationSeconds: -50, titleScale: 99 },
      layers: DEFAULT_LAYERS.map((layer) => layer.id === "layer-headline" ? { ...layer, opacity: 4, scale: 0 } : layer)
    };
    const loaded = await readProjectFile(new File([JSON.stringify(value)], "normalization.json", { type: "application/json" }));
    expect(loaded.config.title).toBe(DEFAULT_CONFIG.title);
    expect(loaded.config.durationSeconds).toBe(1);
    expect(loaded.config.titleScale).toBe(1.6);
    const headline = loaded.layers.find((layer) => layer.id === "layer-headline");
    expect(headline?.opacity).toBe(1);
    expect(headline?.scale).toBe(0.1);
  });

  it("rejects duplicate layer IDs", async () => {
    const duplicate = {
      format: "studio-motion-project",
      version: 2,
      config: DEFAULT_CONFIG,
      layers: [DEFAULT_LAYERS[0], { ...DEFAULT_LAYERS[1], id: DEFAULT_LAYERS[0].id }]
    };
    await expect(readProjectFile(new File([JSON.stringify(duplicate)], "duplicate.json", { type: "application/json" })))
      .rejects.toThrow("ID-uri de layer lipsă sau duplicate");
  });

  it("rejects external media URLs instead of fetching them", async () => {
    const externalMedia = {
      format: "studio-motion-project",
      version: 2,
      config: DEFAULT_CONFIG,
      backgroundMedia: {
        name: "background.png",
        type: "image/png",
        dataUrl: "https://example.com/background.png"
      }
    };
    await expect(readProjectFile(new File([JSON.stringify(externalMedia)], "external.json", { type: "application/json" })))
      .rejects.toThrow("linkurile externe nu sunt acceptate");
  });


  it("adds a missing background layer without duplicate IDs", async () => {
    const noBackground = {
      format: "studio-motion-project",
      version: 2,
      config: DEFAULT_CONFIG,
      layers: [{ ...DEFAULT_LAYERS[1], id: "layer-background", role: "custom" as const }]
    };
    const loaded = await readProjectFile(new File([JSON.stringify(noBackground)], "missing-background.json", { type: "application/json" }));
    const ids = loaded.layers.map((layer) => layer.id);
    expect(loaded.layers.some((layer) => layer.role === "background")).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("rejects empty embedded media", async () => {
    const emptyMedia = {
      format: "studio-motion-project",
      version: 2,
      config: DEFAULT_CONFIG,
      backgroundMedia: {
        name: "empty.png",
        type: "image/png",
        dataUrl: "data:image/png;base64,"
      }
    };
    await expect(readProjectFile(new File([JSON.stringify(emptyMedia)], "empty-media.json", { type: "application/json" })))
      .rejects.toThrow("Fișierul media încorporat este gol");
  });

});
