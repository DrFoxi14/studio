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

function chooseMimeType(): string {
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
