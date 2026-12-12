import { DEFAULT_CONFIG, DEFAULT_LAYERS, DEFAULT_BPM } from "../types";
import type { MotionLayer, SceneConfig } from "../types";

const PROJECT_FORMAT = "studio-motion-project";
const PROJECT_VERSION = 2;
const MAX_EMBEDDED_MEDIA_BYTES = 25 * 1024 * 1024;

interface SerializedMedia {
  name: string;
  type: string;
  dataUrl: string;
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
}

export interface LoadedProject {
  config: SceneConfig;
  layers: MotionLayer[];
  bpm: number;
  beatSync: boolean;
  backgroundFile: File | null;
  mediaWasIncluded: boolean;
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
  if (!["aurora", "ember", "ocean", "mono"].includes(candidate.theme)) throw new Error("Tema din proiect nu este recunoscută.");
  if (!["16:9", "9:16", "1:1"].includes(candidate.aspectRatio)) throw new Error("Formatul canvasului nu este recunoscut.");
  if (!["1080p", "4k"].includes(candidate.quality)) throw new Error("Rezoluția din proiect nu este recunoscută.");
  if (!["sans", "serif"].includes(candidate.fontFamily)) throw new Error("Fontul din proiect nu este recunoscut.");
  if (!["left", "center", "right"].includes(candidate.titleAlign)) throw new Error("Alinierea textului din proiect nu este recunoscută.");
  if (!["ambient", "waves", "particles"].includes(candidate.motionPreset)) throw new Error("Presetul de animație din proiect nu este recunoscut.");
  if (![24, 30, 60].includes(candidate.fps)) throw new Error("Frame rate-ul din proiect nu este recunoscut.");
  return {
    ...candidate,
    durationSeconds: Math.min(3600, Math.max(1, Number(candidate.durationSeconds) || DEFAULT_CONFIG.durationSeconds)),
    titleScale: Math.min(1.6, Math.max(0.6, Number(candidate.titleScale) || 1)),
    titleOffsetY: Math.min(25, Math.max(-25, Number(candidate.titleOffsetY) || 0)),
    backgroundDim: Math.min(90, Math.max(0, Number(candidate.backgroundDim) || 0)),
    safeAreaMargin: Math.min(15, Math.max(3, Number(candidate.safeAreaMargin) || 7))
  };
}

function normalizeLayers(value: unknown, durationSeconds: number): MotionLayer[] {
  if (!Array.isArray(value) || value.length === 0) return DEFAULT_LAYERS.map((layer) => ({ ...layer, endAt: durationSeconds }));
  if (value.length > 32) throw new Error("Proiectul conține prea multe layere (maximum 32).");

  const roles = ["background", "headline", "subtitle", "eyebrow", "accent", "particles", "custom"];
  const properties = ["x", "y", "scale", "opacity", "rotation"];
  return value.map((entry, index) => {
    if (!entry || typeof entry !== "object") throw new Error("Un layer din proiect nu este valid.");
    const layer = entry as Partial<MotionLayer>;
    if (!roles.includes(String(layer.role))) throw new Error("Un layer are un rol necunoscut.");
    const tracks = Array.isArray(layer.tracks) ? layer.tracks.slice(0, 5).map((track) => {
      if (!track || !properties.includes(String(track.property))) throw new Error("Un keyframe track are o proprietate necunoscută.");
      const keyframes = Array.isArray(track.keyframes) ? track.keyframes.slice(0, 100).map((frame) => ({
        id: String(frame.id || "key-" + index),
        time: Math.min(durationSeconds, Math.max(0, Number(frame.time) || 0)),
        value: Math.max(-10000, Math.min(10000, Number(frame.value) || 0)),
        easing: frame.easing === "ease-in-out" ? "ease-in-out" as const : "linear" as const
      })) : [];
      return { property: track.property, keyframes };
    }) : [];

    return {
      id: String(layer.id || "layer-" + index).slice(0, 80),
      name: String(layer.name || "Layer " + (index + 1)).slice(0, 80),
      role: layer.role!,
      visible: layer.visible !== false,
      locked: Boolean(layer.locked),
      opacity: Math.max(0, Math.min(1, Number(layer.opacity ?? 1))),
      x: Math.max(-100, Math.min(100, Number(layer.x) || 0)),
      y: Math.max(-100, Math.min(100, Number(layer.y) || 0)),
      scale: Math.max(0.1, Math.min(5, Number(layer.scale) || 1)),
      rotation: Math.max(-360, Math.min(360, Number(layer.rotation) || 0)),
      startAt: Math.max(0, Math.min(durationSeconds, Number(layer.startAt) || 0)),
      endAt: Math.max(0, Math.min(durationSeconds, Number(layer.endAt) || durationSeconds)),
      content: String(layer.content || "").slice(0, 500),
      color: /^#[0-9a-f]{3,8}$/i.test(String(layer.color || "")) ? String(layer.color) : "#ffffff",
      beatPulse: Boolean(layer.beatPulse),
      tracks
    };
  });
}

export async function createProjectBlob(
  config: SceneConfig,
  backgroundFile: File | null,
  layers: MotionLayer[] = DEFAULT_LAYERS,
  bpm = DEFAULT_BPM,
  beatSync = false
): Promise<{ blob: Blob; mediaIncluded: boolean }> {
  const project: SerializedProject = {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    savedAt: new Date().toISOString(),
    config,
    layers,
    bpm: Math.max(40, Math.min(220, Math.round(bpm))),
    beatSync
  };
  let mediaIncluded = false;

  if (backgroundFile && backgroundFile.size <= MAX_EMBEDDED_MEDIA_BYTES) {
    project.backgroundMedia = {
      name: backgroundFile.name,
      type: backgroundFile.type,
      dataUrl: await readAsDataUrl(backgroundFile)
    };
    mediaIncluded = true;
  }

  return {
    blob: new Blob([JSON.stringify(project, null, 2)], { type: "application/json" }),
    mediaIncluded
  };
}

export async function readProjectFile(file: File): Promise<LoadedProject> {
  let parsed: SerializedProject;
  try {
    parsed = JSON.parse(await file.text()) as SerializedProject;
  } catch {
    throw new Error("Fișierul nu conține un proiect JSON valid.");
  }

  if (!parsed || parsed.format !== PROJECT_FORMAT || ![1, PROJECT_VERSION].includes(parsed.version) || !parsed.config) {
    throw new Error("Format de proiect Studio necunoscut sau incompatibil.");
  }

  let backgroundFile: File | null = null;
  if (parsed.backgroundMedia?.dataUrl) {
    const response = await fetch(parsed.backgroundMedia.dataUrl);
    const blob = await response.blob();
    backgroundFile = new File([blob], parsed.backgroundMedia.name || "background-media", {
      type: parsed.backgroundMedia.type || blob.type
    });
  }

  const config = normalizeConfig(parsed.config);
  return {
    config,
    layers: normalizeLayers(parsed.layers, config.durationSeconds),
    bpm: Math.max(40, Math.min(220, Math.round(Number(parsed.bpm) || DEFAULT_BPM))),
    beatSync: Boolean(parsed.beatSync),
    backgroundFile,
    mediaWasIncluded: Boolean(backgroundFile)
  };
}
