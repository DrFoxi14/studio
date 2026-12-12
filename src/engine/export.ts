import type { SceneConfig } from "../types";
import { drawScene } from "./render";
import { getOutputDimensions } from "./utils";

export interface ExportResult {
  blob: Blob;
  extension: "webm" | "mp4";
  mimeType: string;
}

export interface ExportOptions {
  config: SceneConfig;
  audioFile?: File | null;
  onProgress?: (progress: number) => void;
}

function chooseMimeType(): string {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4"
  ];
  return candidates.find((candidate) => MediaRecorder.isTypeSupported(candidate)) ?? "";
}

export async function exportScene(canvas: HTMLCanvasElement, options: ExportOptions): Promise<ExportResult> {
  const { config, audioFile, onProgress } = options;
  if (typeof MediaRecorder === "undefined") {
    throw new Error("Acest browser nu oferă MediaRecorder. Încearcă Chrome sau Safari actualizat.");
  }
  if (typeof canvas.captureStream !== "function") {
    throw new Error("Browserul nu poate captura canvas-ul. Încearcă un browser desktop actualizat.");
  }

  const mimeType = chooseMimeType();
  if (!mimeType) {
    throw new Error("Nu a fost găsit un format video acceptat de browser.");
  }

  const dimensions = getOutputDimensions(config.aspectRatio, config.quality);
  const renderCanvas = document.createElement("canvas");
  renderCanvas.width = dimensions.width;
  renderCanvas.height = dimensions.height;
  const context = renderCanvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Nu s-a putut inițializa canvas-ul de export.");

  drawScene(context, config, 0, dimensions.width, dimensions.height);
  const videoStream = renderCanvas.captureStream(config.fps);
  let audioContext: AudioContext | null = null;
  let audioSource: AudioBufferSourceNode | null = null;
  let audioStream: MediaStream | null = null;

  if (audioFile) {
    const AudioContextConstructor = window.AudioContext;
    audioContext = new AudioContextConstructor();
    await audioContext.resume();
    const audioBytes = await audioFile.arrayBuffer();
    const decoded = await audioContext.decodeAudioData(audioBytes);
    audioSource = audioContext.createBufferSource();
    audioSource.buffer = decoded;
    const destination = audioContext.createMediaStreamDestination();
    audioSource.connect(destination);
    audioStream = destination.stream;
  }

  const combinedStream = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...(audioStream ? audioStream.getAudioTracks() : [])
  ]);

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: config.quality === "4k" ? 32_000_000 : 12_000_000,
    audioBitsPerSecond: 192_000
  });

  const chunks: BlobPart[] = [];
  const startedAt = performance.now();
  let animationFrame = 0;

  return await new Promise<ExportResult>((resolve, reject) => {
    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data.size > 0) chunks.push(event.data);
    };

    recorder.onerror = () => {
      cancelAnimationFrame(animationFrame);
      videoStream.getTracks().forEach((track) => track.stop());
      combinedStream.getTracks().forEach((track) => track.stop());
      if (audioContext) void audioContext.close();
      reject(new Error("Înregistrarea video a eșuat. Redu rezoluția sau încearcă alt browser."));
    };

    recorder.onstop = () => {
      cancelAnimationFrame(animationFrame);
      videoStream.getTracks().forEach((track) => track.stop());
      combinedStream.getTracks().forEach((track) => track.stop());
      if (audioContext) void audioContext.close();

      const blob = new Blob(chunks, { type: mimeType });
      const extension = mimeType.includes("mp4") ? "mp4" : "webm";
      if (blob.size === 0) {
        reject(new Error("Exportul a rezultat într-un fișier gol. Încearcă din nou."));
        return;
      }
      onProgress?.(100);
      resolve({ blob, extension, mimeType });
    };

    recorder.start(500);
    if (audioSource) audioSource.start(0);

    const renderFrame = (now: number) => {
      const elapsed = Math.min(config.durationSeconds, (now - startedAt) / 1000);
      drawScene(context, config, elapsed, dimensions.width, dimensions.height);
      onProgress?.(Math.min(99, Math.round((elapsed / config.durationSeconds) * 100)));

      if (elapsed >= config.durationSeconds) {
        recorder.stop();
        return;
      }
      animationFrame = requestAnimationFrame(renderFrame);
    };

    animationFrame = requestAnimationFrame(renderFrame);
  });
}

export function downloadExport(blob: Blob, extension: string, title: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const cleanTitle = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "studio-export";
  anchor.href = url;
  anchor.download = cleanTitle + "." + extension;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
