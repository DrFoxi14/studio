import type { MotionLayer, SceneConfig } from "../types";
import { drawLayeredScene } from "./layers";
import type { BackgroundMedia } from "./render";
import { getOutputDimensions } from "./utils";

export interface ExportResult {
  blob: Blob;
  extension: "webm" | "mp4";
  mimeType: string;
}

export interface ExportOptions {
  config: SceneConfig;
  layers: MotionLayer[];
  bpm: number;
  beatSync: boolean;
  audioFile?: File | null;
  backgroundMedia?: BackgroundMedia | null;
  onProgress?: (progress: number) => void;
}

export interface RundownExportScene {
  id: string;
  name: string;
  config: SceneConfig;
  layers: MotionLayer[];
  bpm: number;
  beatSync: boolean;
  backgroundFile?: File | null;
}

export interface RundownExportOptions {
  scenes: RundownExportScene[];
  audioFile?: File | null;
  onProgress?: (progress: number) => void;
  onSceneChange?: (index: number, total: number, name: string) => void;
}

interface PreparedBackground {
  media: BackgroundMedia | null;
  video: HTMLVideoElement | null;
  objectUrl: string | null;
}

const MAX_RUNDOWN_DURATION_SECONDS = 4 * 60 * 60;

export function getRundownDuration(scenes: Pick<RundownExportScene, "config">[]): number {
  if (scenes.length === 0) throw new Error("Rundown-ul nu conține nicio scenă.");
  if (scenes.length > 32) throw new Error("Rundown-ul poate conține maximum 32 de scene.");

  const first = scenes[0].config;
  let total = 0;
  for (const scene of scenes) {
    const config = scene.config;
    if (config.aspectRatio !== first.aspectRatio || config.quality !== first.quality || config.fps !== first.fps) {
      throw new Error("Pentru exportul continuu, toate scenele trebuie să folosească același format, rezoluție și FPS.");
    }
    if (!Number.isFinite(config.durationSeconds) || config.durationSeconds < 1 || config.durationSeconds > 3600) {
      throw new Error("Durata unei scene trebuie să fie între 1 și 3600 de secunde.");
    }
    total += config.durationSeconds;
  }

  if (total > MAX_RUNDOWN_DURATION_SECONDS) {
    throw new Error("Exportul continuu este limitat la 4 ore. Împarte serviciul în două proiecte.");
  }
  return total;
}

async function prepareBackground(file?: File | null): Promise<PreparedBackground> {
  if (!file) return { media: null, video: null, objectUrl: null };
  if (file.size === 0) throw new Error("Un fundal din rundown este un fișier gol.");
  const objectUrl = URL.createObjectURL(file);

  try {
    if (file.type.startsWith("image/")) {
      const image = new window.Image();
      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => {
          cleanup();
          reject(new Error("Imaginea de fundal nu s-a încărcat la timp."));
        }, 15000);
        const cleanup = () => {
          window.clearTimeout(timeout);
          image.removeEventListener("load", onLoad);
          image.removeEventListener("error", onError);
        };
        const onLoad = () => { cleanup(); resolve(); };
        const onError = () => { cleanup(); reject(new Error("Nu s-a putut decoda o imagine de fundal din rundown.")); };
        image.addEventListener("load", onLoad);
        image.addEventListener("error", onError);
        image.src = objectUrl;
      });
      return { media: image, video: null, objectUrl };
    }

    if (file.type.startsWith("video/")) {
      const video = document.createElement("video");
      video.src = objectUrl;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;
      video.preload = "auto";
      video.load();
      await waitForVideoFrame(video);
      return { media: video, video, objectUrl };
    }

    throw new Error("Un fundal din rundown nu este un format imagine/video acceptat.");
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

function chooseMimeType() {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return "";
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4"
  ];
  return candidates.find((candidate) => MediaRecorder.isTypeSupported(candidate)) ?? "";
}

function waitForVideoFrame(video: HTMLVideoElement): Promise<void> {
  if (video.readyState >= 2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      window.clearTimeout(timeout);
      video.removeEventListener("loadeddata", onLoaded);
      video.removeEventListener("error", onError);
    };
    const onLoaded = () => { cleanup(); resolve(); };
    const onError = () => { cleanup(); reject(new Error("Nu s-a putut decoda videoclipul de fundal.")); };
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error("Videoclipul de fundal nu s-a încărcat la timp."));
    }, 15000);
    video.addEventListener("loadeddata", onLoaded);
    video.addEventListener("error", onError);
  });
}

export async function exportScene(_previewCanvas: HTMLCanvasElement, options: ExportOptions): Promise<ExportResult> {
  const { config, layers, bpm, beatSync, audioFile, backgroundMedia = null, onProgress } = options;
  if (typeof MediaRecorder === "undefined") {
    throw new Error("Acest browser nu oferă MediaRecorder. Încearcă Chrome sau Safari actualizat.");
  }

  const mimeType = chooseMimeType();
  if (!mimeType) throw new Error("Nu a fost găsit un format video acceptat de browser.");

  const dimensions = getOutputDimensions(config.aspectRatio, config.quality);
  const renderCanvas = document.createElement("canvas");
  renderCanvas.width = dimensions.width;
  renderCanvas.height = dimensions.height;
  const context = renderCanvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Nu s-a putut inițializa canvas-ul de export.");
  if (typeof renderCanvas.captureStream !== "function") {
    throw new Error("Browserul nu poate captura canvas-ul. Încearcă un browser desktop actualizat.");
  }

  const videoBackground = backgroundMedia instanceof HTMLVideoElement ? backgroundMedia : null;
  let videoStream: MediaStream | null = null;
  let combinedStream: MediaStream | null = null;
  let audioContext: AudioContext | null = null;
  let audioSource: AudioBufferSourceNode | null = null;
  let recorder: MediaRecorder | null = null;
  let animationFrame = 0;

  try {
    if (videoBackground) {
      videoBackground.pause();
      videoBackground.currentTime = 0;
      await waitForVideoFrame(videoBackground);
    }

    drawLayeredScene(context, config, layers, 0, dimensions.width, dimensions.height, backgroundMedia, bpm, beatSync, false);
    videoStream = renderCanvas.captureStream(config.fps);

    let audioStream: MediaStream | null = null;
    if (audioFile) {
      audioContext = new window.AudioContext();
      await audioContext.resume();
      const decoded = await audioContext.decodeAudioData(await audioFile.arrayBuffer());
      audioSource = audioContext.createBufferSource();
      audioSource.buffer = decoded;
      const destination = audioContext.createMediaStreamDestination();
      audioSource.connect(destination);
      audioStream = destination.stream;
    }

    const tracks = [
      ...videoStream.getVideoTracks(),
      ...(audioStream ? audioStream.getAudioTracks() : [])
    ];
    combinedStream = new MediaStream(tracks);
    recorder = new MediaRecorder(combinedStream, {
      mimeType,
      videoBitsPerSecond: config.quality === "4k" ? 32_000_000 : 12_000_000,
      audioBitsPerSecond: 192_000
    });

    const chunks: BlobPart[] = [];
    const startedAt = performance.now();
    const blob = await new Promise<Blob>((resolve, reject) => {
      recorder!.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder!.onerror = () => reject(new Error("Înregistrarea video a eșuat. Redu rezoluția sau încearcă alt browser."));
      recorder!.onstop = () => {
        const result = new Blob(chunks, { type: mimeType });
        if (result.size === 0) reject(new Error("Exportul a rezultat într-un fișier gol. Încearcă din nou."));
        else resolve(result);
      };

      recorder!.start(500);
      if (audioSource) audioSource.start(0);
      if (videoBackground) void videoBackground.play().catch(() => undefined);

      const renderFrame = (now: number) => {
        const elapsed = Math.min(config.durationSeconds, (now - startedAt) / 1000);
        drawLayeredScene(context, config, layers, elapsed, dimensions.width, dimensions.height, backgroundMedia, bpm, beatSync, false);
        onProgress?.(Math.min(99, Math.round((elapsed / config.durationSeconds) * 100)));
        if (elapsed >= config.durationSeconds) {
          if (recorder?.state === "recording") recorder.stop();
          return;
        }
        animationFrame = requestAnimationFrame(renderFrame);
      };
      animationFrame = requestAnimationFrame(renderFrame);
    });

    onProgress?.(100);
    const extension = mimeType.includes("mp4") ? "mp4" : "webm";
    return { blob, extension, mimeType };
  } finally {
    if (animationFrame) cancelAnimationFrame(animationFrame);
    if (recorder && recorder.state !== "inactive") {
      try { recorder.stop(); } catch { /* The recorder may already be stopping. */ }
    }
    try { audioSource?.stop(); } catch { /* A completed source cannot be stopped again. */ }
    audioSource?.disconnect();
    videoStream?.getTracks().forEach((track) => track.stop());
    combinedStream?.getTracks().forEach((track) => track.stop());
    if (videoBackground) videoBackground.pause();
    if (audioContext && audioContext.state !== "closed") await audioContext.close();
  }
}

export async function exportRundown(options: RundownExportOptions): Promise<ExportResult> {
  const { scenes, audioFile, onProgress, onSceneChange } = options;
  const totalDuration = getRundownDuration(scenes);
  const referenceConfig = scenes[0].config;

  if (typeof MediaRecorder === "undefined") {
    throw new Error("Acest browser nu oferă MediaRecorder. Încearcă Chrome sau Safari actualizat.");
  }
  const mimeType = chooseMimeType();
  if (!mimeType) throw new Error("Nu a fost găsit un format video acceptat de browser.");

  const dimensions = getOutputDimensions(referenceConfig.aspectRatio, referenceConfig.quality);
  const renderCanvas = document.createElement("canvas");
  renderCanvas.width = dimensions.width;
  renderCanvas.height = dimensions.height;
  const context = renderCanvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Nu s-a putut inițializa canvas-ul de export.");
  if (typeof renderCanvas.captureStream !== "function") {
    throw new Error("Browserul nu poate captura canvas-ul. Încearcă un browser desktop actualizat.");
  }

  const prepared: PreparedBackground[] = [];
  let videoStream: MediaStream | null = null;
  let combinedStream: MediaStream | null = null;
  let audioContext: AudioContext | null = null;
  let audioSource: AudioBufferSourceNode | null = null;
  let recorder: MediaRecorder | null = null;
  let animationFrame = 0;

  try {
    for (let index = 0; index < scenes.length; index += 1) {
      prepared.push(await prepareBackground(scenes[index].backgroundFile));
      onProgress?.(Math.round((index / scenes.length) * 2));
    }

    drawLayeredScene(context, referenceConfig, scenes[0].layers, 0, dimensions.width, dimensions.height,
      prepared[0]?.media ?? null, scenes[0].bpm, scenes[0].beatSync, false);
    videoStream = renderCanvas.captureStream(referenceConfig.fps);

    let audioStream: MediaStream | null = null;
    if (audioFile) {
      audioContext = new window.AudioContext();
      await audioContext.resume();
      const decoded = await audioContext.decodeAudioData(await audioFile.arrayBuffer());
      audioSource = audioContext.createBufferSource();
      audioSource.buffer = decoded;
      const destination = audioContext.createMediaStreamDestination();
      audioSource.connect(destination);
      audioStream = destination.stream;
    }

    combinedStream = new MediaStream([
      ...videoStream.getVideoTracks(),
      ...(audioStream ? audioStream.getAudioTracks() : [])
    ]);
    recorder = new MediaRecorder(combinedStream, {
      mimeType,
      videoBitsPerSecond: referenceConfig.quality === "4k" ? 32_000_000 : 12_000_000,
      audioBitsPerSecond: 192_000
    });

    const chunks: BlobPart[] = [];
    let settled = false;
    const blob = await new Promise<Blob>((resolve, reject) => {
      const fail = (error: Error) => {
        if (settled) return;
        settled = true;
        if (recorder?.state === "recording") recorder.stop();
        reject(error);
      };

      recorder!.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder!.onerror = () => fail(new Error("Exportul rundown-ului a eșuat. Redu rezoluția sau încearcă alt browser."));
      recorder!.onstop = () => {
        if (settled) return;
        settled = true;
        const result = new Blob(chunks, { type: mimeType });
        if (result.size === 0) reject(new Error("Exportul rundown-ului a rezultat într-un fișier gol."));
        else resolve(result);
      };

      recorder!.start(500);
      if (audioSource) audioSource.start(0);

      const startedAt = performance.now();
      let activeIndex = -1;
      const renderFrame = (now: number) => {
        if (settled) return;
        try {
          const elapsed = Math.min(totalDuration, Math.max(0, (now - startedAt) / 1000));
          let sceneIndex = scenes.length - 1;
          let sceneStart = 0;
          for (let index = 0; index < scenes.length; index += 1) {
            const sceneEnd = sceneStart + scenes[index].config.durationSeconds;
            if (elapsed < sceneEnd || index === scenes.length - 1) {
              sceneIndex = index;
              break;
            }
            sceneStart = sceneEnd;
          }

          if (sceneIndex !== activeIndex) {
            if (activeIndex >= 0) prepared[activeIndex]?.video?.pause();
            activeIndex = sceneIndex;
            onSceneChange?.(sceneIndex, scenes.length, scenes[sceneIndex].name);
            const nextVideo = prepared[sceneIndex]?.video;
            if (nextVideo) {
              nextVideo.currentTime = 0;
              void nextVideo.play().catch(() => {
                fail(new Error("Browserul nu a putut reda videoclipul de fundal pentru scena „" + scenes[sceneIndex].name + "”."));
              });
            }
          }

          const scene = scenes[sceneIndex];
          const sceneElapsed = Math.min(scene.config.durationSeconds, Math.max(0, elapsed - sceneStart));
          drawLayeredScene(context, scene.config, scene.layers, sceneElapsed, dimensions.width, dimensions.height,
            prepared[sceneIndex]?.media ?? null, scene.bpm, scene.beatSync, false);
          onProgress?.(Math.min(99, Math.max(2, Math.round((elapsed / totalDuration) * 100))));
          if (elapsed >= totalDuration) {
            if (recorder?.state === "recording") recorder.stop();
            return;
          }
          animationFrame = requestAnimationFrame(renderFrame);
        } catch (error) {
          fail(error instanceof Error ? error : new Error("A apărut o eroare la randarea rundown-ului."));
        }
      };
      animationFrame = requestAnimationFrame(renderFrame);
    });

    onProgress?.(100);
    return { blob, extension: mimeType.includes("mp4") ? "mp4" : "webm", mimeType };
  } finally {
    if (animationFrame) cancelAnimationFrame(animationFrame);
    if (recorder && recorder.state !== "inactive") {
      try { recorder.stop(); } catch { /* The recorder may already be stopping. */ }
    }
    try { audioSource?.stop(); } catch { /* A completed source cannot be stopped again. */ }
    audioSource?.disconnect();
    videoStream?.getTracks().forEach((track) => track.stop());
    combinedStream?.getTracks().forEach((track) => track.stop());
    for (const background of prepared) {
      if (background.video) {
        background.video.pause();
        background.video.removeAttribute("src");
        background.video.load();
      }
      if (background.objectUrl) URL.revokeObjectURL(background.objectUrl);
    }
    if (audioContext && audioContext.state !== "closed") await audioContext.close();
  }
}

export async function exportStill(
  config: SceneConfig,
  elapsedSeconds: number,
  backgroundMedia: BackgroundMedia | null = null,
  layers: MotionLayer[] = [],
  bpm = 72,
  beatSync = false
): Promise<Blob> {
  const dimensions = getOutputDimensions(config.aspectRatio, config.quality);
  const canvas = document.createElement("canvas");
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Nu s-a putut inițializa exportul PNG.");
  drawLayeredScene(context, config, layers, elapsedSeconds, dimensions.width, dimensions.height, backgroundMedia, bpm, beatSync, false);
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Exportul PNG a eșuat."));
    }, "image/png");
  });
}

export function downloadExport(blob: Blob, extension: string, title: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const cleanTitle = title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "studio-export";
  anchor.href = url;
  anchor.download = cleanTitle + "." + extension;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
