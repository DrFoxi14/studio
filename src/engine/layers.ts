import type { AnimatedProperty, LayerKeyframe, MotionLayer, SceneConfig, ThemeId, WorshipPreset } from "../types";
import { getTheme } from "./themes";
import { formatTime } from "./utils";

export interface LayerTransform {
  x: number;
  y: number;
  scale: number;
  opacity: number;
  rotation: number;
}

export function interpolateKeyframes(keyframes: LayerKeyframe[], time: number, fallback: number): number {
  if (keyframes.length === 0) return fallback;
  const ordered = [...keyframes].sort((a, b) => a.time - b.time);
  const sorted: LayerKeyframe[] = [];
  for (const frame of ordered) {
    const previous = sorted[sorted.length - 1];
    if (previous && Math.abs(previous.time - frame.time) < 0.001) sorted[sorted.length - 1] = frame;
    else sorted.push(frame);
  }
  if (time <= sorted[0].time) return sorted[0].value;
  if (time >= sorted[sorted.length - 1].time) return sorted[sorted.length - 1].value;

  for (let index = 0; index < sorted.length - 1; index += 1) {
    const left = sorted[index];
    const right = sorted[index + 1];
    if (time < left.time || time > right.time) continue;
    const span = right.time - left.time;
    if (span <= 0) return right.value;
    let progress = (time - left.time) / span;
    if (left.easing === "ease-in-out") progress = progress * progress * (3 - 2 * progress);
    return left.value + (right.value - left.value) * progress;
  }
  return fallback;
}

export function getLayerTransform(layer: MotionLayer, elapsed: number, bpm: number, beatSync: boolean): LayerTransform {
  const values: LayerTransform = {
    x: layer.x,
    y: layer.y,
    scale: layer.scale,
    opacity: layer.opacity,
    rotation: layer.rotation
  };
  for (const track of layer.tracks) {
    const property: AnimatedProperty = track.property;
    values[property] = interpolateKeyframes(track.keyframes, elapsed, values[property]);
  }
  if (beatSync && layer.beatPulse && Number.isFinite(bpm) && bpm > 0) {
    const beatPhase = ((elapsed * bpm / 60) % 1 + 1) % 1;
    const pulse = Math.max(0, 1 - beatPhase / 0.24);
    values.scale *= 1 + pulse * 0.045;
  }
  return values;
}

function rgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((part) => part + part).join("") : clean;
  const value = Number.parseInt(full, 16);
  if (!Number.isFinite(value)) return "rgba(255,255,255," + alpha + ")";
  return "rgba(" + ((value >> 16) & 255) + ", " + ((value >> 8) & 255) + ", " + (value & 255) + ", " + alpha + ")";
}

function drawCover(ctx: CanvasRenderingContext2D, media: HTMLImageElement | HTMLVideoElement, width: number, height: number): void {
  const mediaWidth = media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth;
  const mediaHeight = media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight;
  if (!mediaWidth || !mediaHeight) return;
  const scale = Math.max(width / mediaWidth, height / mediaHeight);
  const drawWidth = mediaWidth * scale;
  const drawHeight = mediaHeight * scale;
  ctx.drawImage(media, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
}

function drawAtmosphere(ctx: CanvasRenderingContext2D, width: number, height: number, elapsed: number, config: SceneConfig): void {
  const theme = getTheme(config.theme);
  const motion = elapsed * 0.16;
  if (config.motionPreset === "waves") {
    ctx.save();
    ctx.strokeStyle = rgba(theme.accent, 0.14);
    ctx.lineWidth = Math.max(1, width * 0.0011);
    for (let row = 0; row < 10; row += 1) {
      ctx.beginPath();
      const baseY = height * (0.18 + row * 0.075);
      for (let x = 0; x <= width; x += Math.max(8, width / 120)) {
        const y = baseY + Math.sin(x / width * Math.PI * 3 + motion + row * 0.7) * height * (0.018 + row * 0.001);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  } else {
    ctx.save();
    ctx.globalAlpha *= 0.27;
    ctx.strokeStyle = rgba(theme.accent, 0.19);
    ctx.lineWidth = Math.max(1, width * 0.0008);
    for (let index = 0; index < 6; index += 1) {
      const x = width * (0.15 + index * 0.14);
      ctx.beginPath();
      ctx.ellipse(x, height * 0.5, width * 0.22, height * (0.12 + index * 0.015), motion * 0.025, motion * 0.03, Math.PI * 1.8);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawSafeArea(ctx: CanvasRenderingContext2D, width: number, height: number, marginPercent: number): void {
  const marginX = width * marginPercent / 100;
  const marginY = height * marginPercent / 100;
  ctx.save();
  ctx.strokeStyle = "rgba(173, 203, 255, 0.68)";
  ctx.lineWidth = Math.max(1, Math.min(width, height) * 0.0012);
  ctx.setLineDash([Math.min(width, height) * 0.008, Math.min(width, height) * 0.007]);
  ctx.strokeRect(marginX, marginY, width - marginX * 2, height - marginY * 2);
  ctx.setLineDash([]);
  ctx.restore();
}

function fontStack(config: SceneConfig): string {
  return config.fontFamily === "serif" ? "Georgia, 'Times New Roman', serif" : "'Avenir Next', 'Helvetica Neue', Arial, sans-serif";
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
): void {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return;
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? line + " " + word : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);

  const visible = lines.slice(0, maxLines);
  if (lines.length > maxLines && visible.length > 0) {
    let last = visible[visible.length - 1];
    while (last.length > 1 && ctx.measureText(last + "…").width > maxWidth) last = last.slice(0, -1);
    visible[visible.length - 1] = last.trimEnd() + "…";
  }
  const firstY = y - ((visible.length - 1) * lineHeight) / 2;
  visible.forEach((value, index) => ctx.fillText(value, x, firstY + index * lineHeight, maxWidth));
}

function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  layer: MotionLayer,
  config: SceneConfig,
  elapsed: number,
  width: number,
  height: number
): void {
  const theme = getTheme(config.theme);
  const shortSide = Math.min(width, height);
  const font = fontStack(config);
  const isCountdown = config.type === "countdown";
  const isScripture = config.type === "scripture";
  const isLowerThird = config.type === "lower-third";
  const maxWidth = isLowerThird ? width * 0.5 : width * (isScripture ? 0.78 : 0.82);
  let text = layer.content;

  if (layer.role === "headline") {
    text = isCountdown
      ? formatTime(Math.max(0, Math.ceil(config.durationSeconds - elapsed)))
      : config.title;
  } else if (layer.role === "subtitle") {
    text = isScripture
      ? config.body || "Adaugă aici textul versetului."
      : isCountdown && elapsed >= config.durationSeconds
        ? "NE BUCURĂM CĂ EȘTI AICI"
        : config.subtitle;
  } else if (layer.role === "eyebrow") {
    if (isLowerThird) return;
    text = isCountdown ? "BINE AȚI VENIT" :
      config.type === "worship" ? "WORSHIP • LIVE" :
      isScripture ? "CUVÂNTUL LUI DUMNEZEU" : "MESAJUL DE ASTĂZI";
  }
  if (!text.trim()) return;

  const baseSize = layer.role === "headline"
    ? shortSide * (isCountdown ? 0.205 : isLowerThird ? 0.047 : 0.078) * config.titleScale
    : layer.role === "subtitle"
      ? shortSide * (isScripture ? 0.039 : isLowerThird ? 0.023 : 0.021) * config.titleScale
      : layer.role === "eyebrow" ? shortSide * 0.019 : shortSide * 0.044;
  const alignment: CanvasTextAlign = isLowerThird
    ? "left"
    : layer.role === "custom" ? "center" : config.titleAlign;
  const x = isLowerThird
    ? -width * 0.355
    : alignment === "left" ? -maxWidth / 2
      : alignment === "right" ? maxWidth / 2 : 0;
  let y = 0;
  if (isCountdown) {
    if (layer.role === "eyebrow") {
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = theme.accent;
      ctx.font = "600 " + shortSide * 0.019 + "px " + font;
      ctx.fillText("BINE AȚI VENIT", 0, -shortSide * 0.19);
      ctx.font = "500 " + shortSide * 0.026 + "px " + font;
      ctx.fillText("SERVICIUL ÎNCEPE ÎN", 0, -shortSide * 0.105);
      ctx.restore();
      return;
    }
    y = layer.role === "headline" ? shortSide * 0.045 : shortSide * 0.19;
  } else if (isLowerThird) {
    y = layer.role === "headline"
      ? height * (height > width ? 0.31 : 0.255)
      : height * (height > width ? 0.38 : 0.345);
  } else if (isScripture) {
    y = layer.role === "eyebrow" ? -shortSide * 0.27
      : layer.role === "headline" ? shortSide * 0.285
        : layer.role === "subtitle" ? -shortSide * 0.015 : 0;
  } else {
    y = layer.role === "eyebrow" ? -shortSide * 0.16
      : layer.role === "headline" ? -shortSide * 0.015
        : layer.role === "subtitle" ? shortSide * 0.15 : 0;
  }

  ctx.save();
  ctx.font = (layer.role === "subtitle" ? "400 " : layer.role === "eyebrow" ? "500 " : "600 ") + baseSize + "px " + font;
  ctx.textAlign = alignment;
  ctx.textBaseline = "middle";
  const isDefaultWhite = !layer.color || layer.color.toLowerCase() === "#ffffff";
  ctx.fillStyle = isDefaultWhite && (layer.role === "eyebrow" || layer.role === "subtitle") ? theme.accent : (layer.color || "#ffffff");
  ctx.shadowColor = layer.role === "headline" ? theme.glow : "transparent";
  ctx.shadowBlur = shortSide * (layer.role === "headline" && !isLowerThird ? 0.018 : 0);
  const lineHeight = baseSize * (isScripture && layer.role === "subtitle" ? 1.55 : 1.18);
  const maxLines = isScripture && layer.role === "subtitle" ? 6 : isLowerThird ? 2 : 3;
  drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines);
  ctx.restore();
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function applyLayerTransform(
  ctx: CanvasRenderingContext2D,
  transform: LayerTransform,
  width: number,
  height: number
): void {
  ctx.translate(width * (0.5 + transform.x / 100), height * (0.5 + transform.y / 100));
  ctx.rotate(transform.rotation * Math.PI / 180);
  ctx.scale(transform.scale, transform.scale);
}

function drawLowerThirdPanel(
  ctx: CanvasRenderingContext2D,
  layer: MotionLayer,
  config: SceneConfig,
  elapsed: number,
  width: number,
  height: number,
  bpm: number,
  beatSync: boolean
): void {
  const transform = getLayerTransform(layer, elapsed, bpm, beatSync);
  const shortSide = Math.min(width, height);
  const portrait = height > width;
  const panelWidth = width * (portrait ? 0.84 : 0.62);
  const panelHeight = shortSide * 0.22;
  const panelX = -width * 0.43;
  const panelY = height * (portrait ? 0.27 : 0.19);

  ctx.save();
  applyLayerTransform(ctx, transform, width, height);
  ctx.globalAlpha = transform.opacity;
  drawRoundedRect(ctx, panelX, panelY, panelWidth, panelHeight, shortSide * 0.018);
  ctx.fillStyle = "rgba(5, 8, 15, 0.78)";
  ctx.fill();
  ctx.strokeStyle = rgba(getTheme(config.theme).accent, 0.28);
  ctx.lineWidth = Math.max(1, shortSide * 0.001);
  ctx.stroke();
  ctx.fillStyle = getTheme(config.theme).accent;
  ctx.fillRect(panelX + shortSide * 0.035, panelY + panelHeight * 0.16, shortSide * 0.007, panelHeight * 0.68);
  ctx.restore();
}

export function drawLayeredScene(
  ctx: CanvasRenderingContext2D,
  config: SceneConfig,
  layers: MotionLayer[],
  elapsedSeconds: number,
  width: number,
  height: number,
  media: HTMLImageElement | HTMLVideoElement | null = null,
  bpm = 72,
  beatSync = false,
  showGuides = true
): void {
  const theme = getTheme(config.theme);
  const shortSide = Math.min(width, height);
  const elapsed = Math.max(0, elapsedSeconds);
  const background = layers.find((layer) => layer.role === "background");
  const backgroundActive = !background || (
    background.visible && elapsed >= background.startAt && elapsed <= background.endAt
  );

  ctx.clearRect(0, 0, width, height);
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, theme.background[0]);
  gradient.addColorStop(0.52, theme.background[1]);
  gradient.addColorStop(1, theme.background[2]);
  ctx.fillStyle = backgroundActive ? gradient : "#05070b";
  ctx.fillRect(0, 0, width, height);

  if (backgroundActive && media) drawCover(ctx, media, width, height);
  if (backgroundActive && config.backgroundDim > 0) {
    ctx.fillStyle = "rgba(3, 5, 10, " + Math.min(0.92, config.backgroundDim / 100) + ")";
    ctx.fillRect(0, 0, width, height);
  }

  const glow = ctx.createRadialGradient(width * 0.5, height * 0.48, 0, width * 0.5, height * 0.48, width * 0.72);
  glow.addColorStop(0, theme.glow);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  const activeLayers = [...layers]
    .filter((layer) => layer.role !== "background" && layer.visible && elapsed >= layer.startAt && elapsed <= layer.endAt)
    .sort((a, b) => layers.indexOf(a) - layers.indexOf(b));

  const atmosphereLayer = activeLayers.find((layer) => layer.role === "particles");
  if (atmosphereLayer) {
    const transform = getLayerTransform(atmosphereLayer, elapsed, bpm, beatSync);
    ctx.save();
    applyLayerTransform(ctx, transform, width, height);
    ctx.translate(-width / 2, -height / 2);
    ctx.globalAlpha = transform.opacity;
    drawAtmosphere(ctx, width, height, elapsed, config);
    ctx.restore();
  }

  if (config.type === "lower-third") {
    const accentLayer = activeLayers.find((layer) => layer.role === "accent");
    if (accentLayer) drawLowerThirdPanel(ctx, accentLayer, config, elapsed, width, height, bpm, beatSync);
  }

  for (const layer of activeLayers) {
    const transform = getLayerTransform(layer, elapsed, bpm, beatSync);
    ctx.save();
    applyLayerTransform(ctx, transform, width, height);
    ctx.globalAlpha = transform.opacity;

    if (layer.role === "particles") {
      const particleCount = config.motionPreset === "particles" ? 120 : 54;
      const beat = beatSync && layer.beatPulse && bpm > 0 ? (elapsed * bpm / 60) % 1 : 0;
      for (let index = 0; index < particleCount; index += 1) {
        const sx = Math.sin(index * 127.1 + 31.7) * 43758.5453;
        const sy = Math.sin(index * 269.5 + 91.3) * 24634.6345;
        const x = (sx - Math.floor(sx)) * width - width / 2;
        const y0 = (sy - Math.floor(sy)) * height - height / 2;
        const y = (y0 - elapsed * (4 + index % 6 * 1.7) + height * 2) % height;
        const radius = Math.max(1, width * (0.0008 + index % 3 * 0.00035)) * (1 + (beatSync && layer.beatPulse ? (1 - beat) * 0.5 : 0));
        ctx.fillStyle = theme.particle;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (layer.role === "accent") {
      if (config.type !== "lower-third") {
        const pulse = beatSync && layer.beatPulse && bpm > 0 ? 1 + (1 - (elapsed * bpm / 60 % 1)) * 0.24 : 1;
        const accentWidth = shortSide * 0.16 * pulse;
        const lineY = config.type === "scripture" ? shortSide * 0.22 : shortSide * 0.22;
        const gradientLine = ctx.createLinearGradient(-accentWidth / 2, 0, accentWidth / 2, 0);
        gradientLine.addColorStop(0, "rgba(255,255,255,0)");
        gradientLine.addColorStop(0.5, theme.accent);
        gradientLine.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = gradientLine;
        ctx.fillRect(-accentWidth / 2, lineY - Math.max(1, shortSide * 0.0013), accentWidth, Math.max(2, shortSide * 0.0026));
      }
    } else {
      drawTextLayer(ctx, layer, config, elapsed, width, height);
    }
    ctx.restore();
  }

  if (showGuides && config.showSafeArea) drawSafeArea(ctx, width, height, config.safeAreaMargin);
}

export const WORSHIP_PRESETS: { id: WorshipPreset; name: string; description: string; theme: ThemeId; motion: SceneConfig["motionPreset"]; dim: number; bpm: number }[] = [
  { id: "stillness", name: "Stillness", description: "Minimal, lent și contemplativ", theme: "mono", motion: "ambient", dim: 48, bpm: 58 },
  { id: "glory", name: "Glory", description: "Lumină amplă și atmosferă cinematică", theme: "aurora", motion: "waves", dim: 32, bpm: 74 },
  { id: "ocean", name: "Ocean", description: "Mișcare fluidă și tonuri marine", theme: "ocean", motion: "waves", dim: 34, bpm: 82 },
  { id: "celebration", name: "Celebration", description: "Particule și energie", theme: "ember", motion: "particles", dim: 22, bpm: 112 }
];
