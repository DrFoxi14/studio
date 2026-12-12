import { DEFAULT_CONFIG, DEFAULT_LAYERS, DEFAULT_BPM } from "../types";
import type { MotionLayer, SceneConfig, StudioScene } from "../types";

const PROJECT_FORMAT = "studio-motion-project";
const PROJECT_VERSION = 3;
const MAX_EMBEDDED_MEDIA_BYTES = 25 * 1024 * 1024;
const MAX_PROJECT_FILE_BYTES = 40 * 1024 * 1024;
const MAX_SCENES = 32;

interface SerializedMedia {
  name: string;
  type: string;
  dataUrl: string;
}

interface SerializedScene {
  id: string;
  name: string;
  config: Partial<SceneConfig>;
  layers?: MotionLayer[];
  bpm?: number;
  beatSync?: boolean;
  backgroundMedia?: SerializedMedia;
}

interface SerializedProject {
  format: string;
  version: number;
  savedAt: string;
  config: Partial<SceneConfig>;
  layers?: MotionLayer[];
  bpm?: number;
  beatSync?: boolean;
  backgroundMedia?: SerializedMedia;
  scenes?: SerializedScene[];
  activeSceneId?: string;
}

export interface ProjectSceneInput extends StudioScene {
  backgroundFile?: File | null;
}

export interface LoadedScene extends StudioScene {
  backgroundFile: File | null;
}

export interface LoadedProject {
  config: SceneConfig;
  layers: MotionLayer[];
  bpm: number;
  beatSync: boolean;
  backgroundFile: File | null;
  mediaWasIncluded: boolean;
  scenes: LoadedScene[];
  activeSceneId: string;
}

function finiteNumber(value: unknown, fallback: number): number {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function boundedNumber(value: unknown, min: number, max: number, fallback: number): number {
  return Math.min(max, Math.max(min, finiteNumber(value, fallback)));
}

function boundedText(value: unknown, fallback: string, maxLength: number): string {
  return (typeof value === "string" ? value : fallback).slice(0, maxLength);
}

function readAsDataUrl(file: File): Promise<string> {
  if (typeof FileReader !== "undefined") {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Nu am putut citi fișierul media."));
      reader.onload = () => {
        if (typeof reader.result === "string") resolve(reader.result);
        else reject(new Error("Fișierul media nu a putut fi transformat pentru proiect."));
      };
      reader.readAsDataURL(file);
    });
  }

  return file.arrayBuffer().then((buffer) => {
    const bytes = new Uint8Array(buffer);
    const chunks: string[] = [];
    const chunkSize = 0x8000;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + chunkSize)));
    }
    const mimeType = file.type || "application/octet-stream";
    return "data:" + mimeType + ";base64," + btoa(chunks.join(""));
  });
}

function isSceneType(value: unknown): value is SceneConfig["type"] {
  return ["countdown", "worship", "sermon", "lower-third", "scripture"].includes(String(value));
}

function normalizeConfig(value: Partial<SceneConfig>): SceneConfig {
  const candidate = { ...DEFAULT_CONFIG, ...value };
  if (!isSceneType(candidate.type)) throw new Error("Tipul scenei din proiect nu este recunoscut.");
  if (!["aurora", "ember", "ocean", "mono"].includes(String(candidate.theme))) throw new Error("Tema din proiect nu este recunoscută.");
  if (!["16:9", "9:16", "1:1"].includes(String(candidate.aspectRatio))) throw new Error("Formatul canvasului nu este recunoscut.");
  if (!["1080p", "4k"].includes(String(candidate.quality))) throw new Error("Rezoluția din proiect nu este recunoscută.");
  if (!["sans", "serif"].includes(String(candidate.fontFamily))) throw new Error("Fontul din proiect nu este recunoscut.");
  if (!["left", "center", "right"].includes(String(candidate.titleAlign))) throw new Error("Alinierea textului din proiect nu este recunoscută.");
  if (!["ambient", "waves", "particles"].includes(String(candidate.motionPreset))) throw new Error("Presetul de animație din proiect nu este recunoscut.");
  if (![24, 30, 60].includes(Number(candidate.fps))) throw new Error("Frame rate-ul din proiect nu este recunoscut.");

  return {
    ...candidate,
    title: boundedText(candidate.title, DEFAULT_CONFIG.title, 90),
    subtitle: boundedText(candidate.subtitle, DEFAULT_CONFIG.subtitle, 120),
    body: boundedText(candidate.body, DEFAULT_CONFIG.body, 500),
    durationSeconds: boundedNumber(candidate.durationSeconds, 1, 3600, DEFAULT_CONFIG.durationSeconds),
    titleScale: boundedNumber(candidate.titleScale, 0.6, 1.6, DEFAULT_CONFIG.titleScale),
    titleOffsetY: boundedNumber(candidate.titleOffsetY, -25, 25, DEFAULT_CONFIG.titleOffsetY),
    backgroundDim: boundedNumber(candidate.backgroundDim, 0, 90, DEFAULT_CONFIG.backgroundDim),
    safeAreaMargin: boundedNumber(candidate.safeAreaMargin, 3, 15, DEFAULT_CONFIG.safeAreaMargin),
    showSafeArea: candidate.showSafeArea === true
  };
}

function normalizeLayers(value: unknown, durationSeconds: number): MotionLayer[] {
  if (!Array.isArray(value) || value.length === 0) return DEFAULT_LAYERS.map((layer) => ({ ...layer, endAt: durationSeconds }));
  if (value.length > 32) throw new Error("Proiectul conține prea multe layere (maximum 32).");

  const roles = ["background", "headline", "subtitle", "eyebrow", "accent", "particles", "custom"];
  const properties = ["x", "y", "scale", "opacity", "rotation"];
  const ids = new Set<string>();
  const normalized = value.map((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new Error("Un layer din proiect nu este valid.");
    const layer = entry as Partial<MotionLayer>;
    if (!roles.includes(String(layer.role))) throw new Error("Un layer are un rol necunoscut.");

    const id = boundedText(layer.id, "layer-" + index, 80);
    if (!id || ids.has(id)) throw new Error("Proiectul conține ID-uri de layer lipsă sau duplicate.");
    ids.add(id);

    const tracksValue = Array.isArray(layer.tracks) ? layer.tracks.slice(0, 5) : [];
    const seenProperties = new Set<string>();
    const tracks = tracksValue.map((track) => {
      if (!track || !properties.includes(String(track.property))) throw new Error("Un keyframe track are o proprietate necunoscută.");
      if (seenProperties.has(String(track.property))) throw new Error("Un layer conține track-uri duplicate pentru aceeași proprietate.");
      seenProperties.add(String(track.property));
      const keyframesValue = Array.isArray(track.keyframes) ? track.keyframes : [];
      if (keyframesValue.length > 100) throw new Error("Un track conține prea multe keyframe-uri (maximum 100).");

      const ordered = keyframesValue.map((frame, frameIndex) => {
        if (!frame || typeof frame !== "object") throw new Error("Un keyframe din proiect nu este valid.");
        return {
          id: boundedText(frame.id, "key-" + index + "-" + frameIndex, 80),
          time: boundedNumber(frame.time, 0, durationSeconds, 0),
          value: boundedNumber(frame.value, -10000, 10000, 0),
          easing: frame.easing === "ease-in-out" ? "ease-in-out" as const : "linear" as const
        };
      }).sort((a, b) => a.time - b.time);

      const unique: typeof ordered = [];
      for (const frame of ordered) {
        const previousIndex = unique.findIndex((item) => Math.abs(item.time - frame.time) < 0.001);
        if (previousIndex >= 0) unique[previousIndex] = frame;
        else unique.push(frame);
      }
      return { property: track.property, keyframes: unique };
    });

    const startAt = boundedNumber(layer.startAt, 0, durationSeconds, 0);
    const endAt = Math.max(startAt, boundedNumber(layer.endAt, 0, durationSeconds, durationSeconds));
    const role = layer.role!;
    return {
      id,
      name: boundedText(layer.name, "Layer " + (index + 1), 80),
      role,
      visible: layer.visible !== false,
      locked: Boolean(layer.locked),
      opacity: boundedNumber(layer.opacity, 0, 1, 1),
      x: boundedNumber(layer.x, -100, 100, 0),
      y: boundedNumber(layer.y, -100, 100, 0),
      scale: boundedNumber(layer.scale, 0.1, 5, 1),
      rotation: boundedNumber(layer.rotation, -360, 360, 0),
      startAt,
      endAt,
      content: boundedText(layer.content, "", 500),
      color: /^#[0-9a-f]{3,8}$/i.test(String(layer.color || "")) ? String(layer.color) : "#ffffff",
      beatPulse: Boolean(layer.beatPulse),
      tracks
    };
  });

  const backgroundCount = normalized.filter((layer) => layer.role === "background").length;
  if (backgroundCount > 1) throw new Error("Proiectul poate conține un singur layer Background.");
  if (backgroundCount === 0) {
    let backgroundId = "layer-background";
    let suffix = 1;
    while (ids.has(backgroundId)) {
      backgroundId = "layer-background-auto-" + suffix;
      suffix += 1;
    }
    normalized.unshift({ ...DEFAULT_LAYERS[0], id: backgroundId, endAt: durationSeconds });
  }
  return normalized;
}

function decodeEmbeddedMedia(media: SerializedMedia): File {
  if (!media || typeof media !== "object" || typeof media.dataUrl !== "string") {
    throw new Error("Datele media încorporate în proiect nu sunt valide.");
  }
  const match = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([a-z0-9+/]*={0,2})$/i.exec(media.dataUrl);
  if (!match) throw new Error("Fundalul trebuie să fie încorporat în proiect ca data URL local; linkurile externe nu sunt acceptate.");
  const mimeType = match[1].toLowerCase();
  if (!mimeType.startsWith("image/") && !mimeType.startsWith("video/")) {
    throw new Error("Tipul media încorporat trebuie să fie o imagine sau un videoclip.");
  }

  const base64 = match[2];
  if (!base64) throw new Error("Fișierul media încorporat este gol.");
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  const estimatedBytes = Math.floor(base64.length * 3 / 4) - padding;
  if (estimatedBytes > MAX_EMBEDDED_MEDIA_BYTES) throw new Error("Fundalul încorporat depășește limita de 25 MB.");
  const binary = atob(base64);
  if (binary.length === 0) throw new Error("Fișierul media încorporat este gol.");
  if (binary.length > MAX_EMBEDDED_MEDIA_BYTES) throw new Error("Fundalul încorporat depășește limita de 25 MB.");

  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  const name = boundedText(media.name, "background-media", 255);
  const declaredType = typeof media.type === "string" ? media.type.toLowerCase() : "";
  const type = declaredType === mimeType ? declaredType : mimeType;
  return new File([bytes], name || "background-media", { type });
}

function normalizeSerializedScene(value: unknown, index: number, usedIds: Set<string>): LoadedScene {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("O scenă din proiect nu este validă.");
  const scene = value as Partial<SerializedScene>;
  const id = boundedText(scene.id, "scene-" + (index + 1), 80);
  if (!id || usedIds.has(id)) throw new Error("Proiectul conține ID-uri de scenă lipsă sau duplicate.");
  usedIds.add(id);

  const config = normalizeConfig(scene.config ?? {});
  const layers = normalizeLayers(scene.layers, config.durationSeconds);
  const backgroundFile = scene.backgroundMedia ? decodeEmbeddedMedia(scene.backgroundMedia) : null;
  return {
    id,
    name: boundedText(scene.name, "Scene " + (index + 1), 60) || "Scene " + (index + 1),
    config,
    layers,
    bpm: Math.round(boundedNumber(scene.bpm, 40, 220, DEFAULT_BPM)),
    beatSync: scene.beatSync === true,
    backgroundFile
  };
}

export async function createProjectBlob(
  config: SceneConfig,
  backgroundFile: File | null,
  layers: MotionLayer[] = DEFAULT_LAYERS,
  bpm = DEFAULT_BPM,
  beatSync = false,
  scenes?: ProjectSceneInput[],
  activeSceneId?: string
): Promise<{ blob: Blob; mediaIncluded: boolean; mediaOmittedCount: number }> {
  const project: SerializedProject = {
    format: PROJECT_FORMAT,
    version: scenes?.length ? PROJECT_VERSION : 2,
    savedAt: new Date().toISOString(),
    config,
    layers,
    bpm: Math.round(boundedNumber(bpm, 40, 220, DEFAULT_BPM)),
    beatSync
  };
  let mediaIncludedCount = 0;
  let mediaOmittedCount = 0;

  if (scenes?.length) {
    if (scenes.length > MAX_SCENES) throw new Error("Un proiect poate avea maximum 32 de scene.");
    const ids = new Set<string>();
    let mediaBudget = MAX_EMBEDDED_MEDIA_BYTES;
    const serializedScenes: SerializedScene[] = [];

    for (const scene of scenes) {
      if (!scene.id || ids.has(scene.id)) throw new Error("ID-urile scenelor trebuie să fie unice.");
      ids.add(scene.id);
      const serialized: SerializedScene = {
        id: scene.id,
        name: boundedText(scene.name, "Scene", 60),
        config: scene.config,
        layers: scene.layers,
        bpm: Math.round(boundedNumber(scene.bpm, 40, 220, DEFAULT_BPM)),
        beatSync: scene.beatSync
      };
      if (scene.backgroundFile) {
        if (scene.backgroundFile.size === 0) throw new Error("Fundalul scenei „" + serialized.name + "” este un fișier gol.");
        if (scene.backgroundFile.size <= mediaBudget) {
          serialized.backgroundMedia = {
            name: scene.backgroundFile.name,
            type: scene.backgroundFile.type,
            dataUrl: await readAsDataUrl(scene.backgroundFile)
          };
          mediaBudget -= scene.backgroundFile.size;
          mediaIncludedCount += 1;
        } else {
          mediaOmittedCount += 1;
        }
      }
      serializedScenes.push(serialized);
    }

    project.scenes = serializedScenes;
    project.activeSceneId = ids.has(activeSceneId ?? "") ? activeSceneId : scenes[0].id;
  } else if (backgroundFile) {
    if (backgroundFile.size === 0) throw new Error("Fișierul media de fundal este gol.");
    if (backgroundFile.size <= MAX_EMBEDDED_MEDIA_BYTES) {
      project.backgroundMedia = {
        name: backgroundFile.name,
        type: backgroundFile.type,
        dataUrl: await readAsDataUrl(backgroundFile)
      };
      mediaIncludedCount = 1;
    } else {
      mediaOmittedCount = 1;
    }
  }

  const blob = new Blob([JSON.stringify(project, null, 2)], { type: "application/json" });
  if (blob.size > MAX_PROJECT_FILE_BYTES) throw new Error("Proiectul rezultat depășește limita de 40 MB. Elimină sau micșorează fundalurile.");
  const mediaTotal = scenes?.length ? scenes.filter((scene) => scene.backgroundFile).length : (backgroundFile ? 1 : 0);
  return {
    blob,
    mediaIncluded: mediaTotal > 0 && mediaOmittedCount === 0,
    mediaOmittedCount
  };
}

export async function readProjectFile(file: File): Promise<LoadedProject> {
  if (file.size > MAX_PROJECT_FILE_BYTES) {
    throw new Error("Fișierul de proiect depășește limita de 40 MB.");
  }

  let parsed: SerializedProject;
  try {
    parsed = JSON.parse(await file.text()) as SerializedProject;
  } catch {
    throw new Error("Fișierul nu conține un proiect JSON valid.");
  }

  if (!parsed || parsed.format !== PROJECT_FORMAT || ![1, 2, PROJECT_VERSION].includes(parsed.version) || !parsed.config) {
    throw new Error("Format de proiect Studio necunoscut sau incompatibil.");
  }

  if (parsed.version === PROJECT_VERSION) {
    if (!Array.isArray(parsed.scenes) || parsed.scenes.length === 0 || parsed.scenes.length > MAX_SCENES) {
      throw new Error("Colecția de scene din proiect este invalidă sau depășește limita de 32.");
    }
    const usedIds = new Set<string>();
    const scenes = parsed.scenes.map((scene, index) => normalizeSerializedScene(scene, index, usedIds));
    const activeSceneId = scenes.some((scene) => scene.id === parsed.activeSceneId)
      ? parsed.activeSceneId as string
      : scenes[0].id;
    const active = scenes.find((scene) => scene.id === activeSceneId)!;
    return {
      config: active.config,
      layers: active.layers,
      bpm: active.bpm,
      beatSync: active.beatSync,
      backgroundFile: active.backgroundFile,
      mediaWasIncluded: scenes.some((scene) => Boolean(scene.backgroundFile)),
      scenes,
      activeSceneId
    };
  }

  const config = normalizeConfig(parsed.config);
  const layers = normalizeLayers(parsed.layers, config.durationSeconds);
  const backgroundFile = parsed.backgroundMedia ? decodeEmbeddedMedia(parsed.backgroundMedia) : null;
  const sceneId = "scene-1";
  const legacyScene: LoadedScene = {
    id: sceneId,
    name: config.title.trim().slice(0, 60) || "Scene 1",
    config,
    layers,
    bpm: Math.round(boundedNumber(parsed.bpm, 40, 220, DEFAULT_BPM)),
    beatSync: parsed.beatSync === true,
    backgroundFile
  };

  return {
    config,
    layers,
    bpm: legacyScene.bpm,
    beatSync: legacyScene.beatSync,
    backgroundFile,
    mediaWasIncluded: Boolean(backgroundFile),
    scenes: [legacyScene],
    activeSceneId: sceneId
  };
}
