import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../types";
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

  it("rejects invalid project formats", async () => {
    const invalid = new File([JSON.stringify({ format: "other", version: 1, config: {} })], "bad.json", { type: "application/json" });
    await expect(readProjectFile(invalid)).rejects.toThrow("Format de proiect Studio necunoscut");
  });
});
