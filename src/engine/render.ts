import type { SceneConfig, ThemeId } from "../types";
import { getTheme } from "./themes";
import { formatTime } from "./utils";

export type BackgroundMedia = HTMLImageElement | HTMLVideoElement;

function rgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((part) => part + part).join("") : clean;
  const number = Number.parseInt(full, 16);
  return "rgba(" + ((number >> 16) & 255) + ", " + ((number >> 8) & 255) + ", " + (number & 255) + ", " + alpha + ")";
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function mediaDimensions(media: BackgroundMedia): { width: number; height: number; ready: boolean } {
  if (media instanceof HTMLVideoElement) {
    return { width: media.videoWidth, height: media.videoHeight, ready: media.readyState >= 2 && media.videoWidth > 0 };
  }
  return { width: media.naturalWidth, height: media.naturalHeight, ready: media.complete && media.naturalWidth > 0 };
}

function drawCover(ctx: CanvasRenderingContext2D, media: BackgroundMedia, width: number, height: number): void {
  const dimensions = mediaDimensions(media);
  if (!dimensions.ready) return;
  const scale = Math.max(width / dimensions.width, height / dimensions.height);
  const drawWidth = dimensions.width * scale;
  const drawHeight = dimensions.height * scale;
  ctx.drawImage(media, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
}

function drawMotion(ctx: CanvasRenderingContext2D, width: number, height: number, elapsed: number, config: SceneConfig): void {
  const theme = getTheme(config.theme);
  const motion = elapsed * 0.16;

  if (config.motionPreset === "waves") {
    ctx.save();
    ctx.strokeStyle = rgba(theme.accent, 0.13);
    ctx.lineWidth = Math.max(1, width * 0.0011);
    for (let layer = 0; layer < 9; layer += 1) {
      ctx.beginPath();
      const baseY = height * (0.25 + layer * 0.075);
      for (let x = 0; x <= width; x += Math.max(8, width / 110)) {
        const y = baseY + Math.sin(x / width * Math.PI * 3 + motion + layer * 0.7) * height * (0.018 + layer * 0.001);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  } else if (config.motionPreset === "ambient") {
    ctx.save();
    ctx.globalAlpha = 0.32;
    ctx.strokeStyle = rgba(theme.accent, 0.17);
    ctx.lineWidth = Math.max(1, width * 0.0007);
    for (let index = 0; index < 5; index += 1) {
      const offset = (elapsed * (7 + index * 2)) % (height * 0.34);
      ctx.beginPath();
      ctx.ellipse(width * (0.5 + (index - 2) * 0.12), height * 0.52, width * (0.18 + index * 0.052), height * (0.12 + index * 0.035), -0.18 + index * 0.07, offset * 0.002, Math.PI * 1.65 + offset * 0.002);
      ctx.stroke();
    }
    ctx.restore();
  }

  const particleCount = config.motionPreset === "particles" ? 110 : 46;
  for (let index = 0; index < particleCount; index += 1) {
    const seedA = Math.sin(index * 127.1 + 31.7) * 43758.5453;
    const seedB = Math.sin(index * 269.5 + 91.3) * 24634.6345;
    const x = (seedA - Math.floor(seedA)) * width;
    const baseY = (seedB - Math.floor(seedB)) * height;
    const speed = 5 + (index % 5) * 2;
    const y = (baseY - elapsed * speed + height * 2) % height;
    const pulse = 0.35 + (Math.sin(elapsed * 1.4 + index) + 1) * 0.22;
    ctx.fillStyle = rgba(theme.accent, pulse * 0.56);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, width * (0.0007 + (index % 3) * 0.00035)), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  elapsed: number,
  config: SceneConfig,
  media: BackgroundMedia | null
): void {
  const theme = getTheme(config.theme);
  const base = ctx.createLinearGradient(0, 0, width * 0.9, height);
  base.addColorStop(0, theme.background[0]);
  base.addColorStop(0.52, theme.background[1]);
  base.addColorStop(1, theme.background[2]);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  if (media) {
    ctx.save();
    drawCover(ctx, media, width, height);
    ctx.restore();
  }

  if (config.backgroundDim > 0) {
    ctx.fillStyle = "rgba(3, 5, 10, " + Math.min(0.9, config.backgroundDim / 100) + ")";
    ctx.fillRect(0, 0, width, height);
  }

  const glowPoints = [
    { x: width * (0.18 + Math.sin(elapsed * 0.16) * 0.08), y: height * (0.22 + Math.cos(elapsed * 0.13) * 0.06), radius: width * 0.43 },
    { x: width * (0.81 + Math.cos(elapsed * 0.11) * 0.07), y: height * (0.74 + Math.sin(elapsed * 0.14) * 0.05), radius: width * 0.38 }
  ];
  for (const point of glowPoints) {
    const glow = ctx.createRadialGradient(point.x, point.y, 0, point.x, point.y, point.radius);
    glow.addColorStop(0, theme.glow);
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }

  drawMotion(ctx, width, height, elapsed, config);

  const vignette = ctx.createRadialGradient(width / 2, height / 2, height * 0.12, width / 2, height / 2, width * 0.72);
  vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
  vignette.addColorStop(1, "rgba(0, 0, 0, 0.48)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}

function fontStack(config: SceneConfig): string {
  return config.fontFamily === "serif"
    ? "Georgia, 'Times New Roman', serif"
    : "'Avenir Next', 'Helvetica Neue', Arial, sans-serif";
}

function drawLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
  align: CanvasTextAlign = "center"
): void {
  ctx.save();
  ctx.font = "600 " + size + "px 'Avenir Next', 'Helvetica Neue', Arial, sans-serif";
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(text.toLocaleUpperCase("ro-RO"), x, y);
  ctx.restore();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  font: string,
  color: string,
  maxLines = 3,
  align: CanvasTextAlign = "center"
): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  ctx.save();
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    const next = line ? line + " " + word : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  const visible = lines.slice(0, maxLines);
  const startY = y - ((visible.length - 1) * lineHeight) / 2;
  visible.forEach((value, index) => ctx.fillText(value, x, startY + index * lineHeight, maxWidth));
  ctx.restore();
  return visible.length;
}

function alignmentPosition(width: number, align: SceneConfig["titleAlign"], margin: number): number {
  if (align === "left") return margin;
  if (align === "right") return width - margin;
  return width / 2;
}

function drawSafeArea(ctx: CanvasRenderingContext2D, width: number, height: number, marginPercent: number): void {
  const marginX = width * marginPercent / 100;
  const marginY = height * marginPercent / 100;
  ctx.save();
  ctx.strokeStyle = "rgba(173, 203, 255, 0.62)";
  ctx.lineWidth = Math.max(1, Math.min(width, height) * 0.0012);
  ctx.setLineDash([Math.min(width, height) * 0.008, Math.min(width, height) * 0.007]);
  ctx.strokeRect(marginX, marginY, width - marginX * 2, height - marginY * 2);
  ctx.setLineDash([]);
  ctx.strokeStyle = "rgba(173, 203, 255, 0.22)";
  ctx.beginPath();
  ctx.moveTo(width / 2, marginY);
  ctx.lineTo(width / 2, height - marginY);
  ctx.moveTo(marginX, height / 2);
  ctx.lineTo(width - marginX, height / 2);
  ctx.stroke();
  ctx.restore();
}

export function drawScene(
  ctx: CanvasRenderingContext2D,
  config: SceneConfig,
  elapsedSeconds: number,
  width: number,
  height: number,
  media: BackgroundMedia | null = null,
  showGuides = true
): void {
  const theme = getTheme(config.theme);
  const shortSide = Math.min(width, height);
  const safe = Math.max(0, elapsedSeconds);
  const centerX = width / 2;
  const centerY = height / 2 + height * config.titleOffsetY / 100;
  const isPortrait = height > width;
  const edge = shortSide * 0.085;
  const titleSize = shortSide * (isPortrait ? 0.078 : 0.075) * config.titleScale;
  const subtitleSize = shortSide * 0.021 * config.titleScale;
  const x = alignmentPosition(width, config.titleAlign, edge * 1.35);
  const align: CanvasTextAlign = config.titleAlign;

  ctx.clearRect(0, 0, width, height);
  drawBackground(ctx, width, height, safe, config, media);

  ctx.save();
  ctx.globalAlpha = 0.8;
  ctx.strokeStyle = rgba(theme.accent, 0.22);
  ctx.lineWidth = Math.max(1, shortSide * 0.001);
  ctx.beginPath();
  ctx.moveTo(edge, edge);
  ctx.lineTo(edge + shortSide * 0.12, edge);
  ctx.moveTo(width - edge, height - edge);
  ctx.lineTo(width - edge - shortSide * 0.12, height - edge);
  ctx.stroke();
  ctx.restore();

  if (config.type === "countdown") {
    drawLabel(ctx, "BINE AȚI VENIT", centerX, centerY - shortSide * 0.19, shortSide * 0.019, rgba(theme.accent, 0.92));
    drawLabel(ctx, "SERVICIUL ÎNCEPE ÎN", centerX, centerY - shortSide * 0.105, shortSide * 0.027, "rgba(255,255,255,0.82)");
    const remaining = Math.max(0, Math.ceil(config.durationSeconds - safe));
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "300 " + shortSide * 0.22 * config.titleScale + "px " + fontStack(config);
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = theme.glow;
    ctx.shadowBlur = shortSide * 0.045;
    ctx.fillText(formatTime(remaining), centerX, centerY + shortSide * 0.045);
    ctx.restore();
    drawLabel(ctx, remaining === 0 ? "NE BUCURĂM CĂ EȘTI AICI" : config.subtitle, centerX, centerY + shortSide * 0.19, subtitleSize, rgba(theme.accent, 0.85));
  } else if (config.type === "lower-third") {
    const panelWidth = width * (isPortrait ? 0.84 : 0.62);
    const panelHeight = shortSide * 0.22;
    const panelX = edge * 0.65;
    const panelY = height - edge * 0.85 - panelHeight;
    ctx.save();
    roundRect(ctx, panelX, panelY, panelWidth, panelHeight, shortSide * 0.018);
    ctx.fillStyle = "rgba(5, 8, 15, 0.72)";
    ctx.fill();
    ctx.fillStyle = theme.accent;
    ctx.fillRect(panelX, panelY + panelHeight * 0.16, shortSide * 0.008, panelHeight * 0.68);
    drawLabel(ctx, config.title || "NUME PREZENTATOR", panelX + shortSide * 0.04, panelY + panelHeight * 0.38, shortSide * 0.045 * config.titleScale, "#ffffff", "left");
    drawLabel(ctx, config.subtitle || "DESCRIERE / ROL", panelX + shortSide * 0.04, panelY + panelHeight * 0.69, shortSide * 0.021 * config.titleScale, rgba(theme.accent, 0.92), "left");
    ctx.restore();
  } else if (config.type === "scripture") {
    drawLabel(ctx, "CUVÂNTUL LUI DUMNEZEU", centerX, centerY - shortSide * 0.27, shortSide * 0.019, rgba(theme.accent, 0.92));
    drawWrappedText(
      ctx,
      config.body || "Adaugă aici textul versetului.",
      x,
      centerY - shortSide * 0.015,
      width * 0.76,
      shortSide * 0.065 * config.titleScale,
      "400 " + shortSide * 0.043 * config.titleScale + "px " + fontStack(config),
      "#ffffff",
      5,
      align
    );
    ctx.fillStyle = theme.accent;
    ctx.fillRect(centerX - shortSide * 0.055, centerY + shortSide * 0.22, shortSide * 0.11, Math.max(2, shortSide * 0.002));
    drawLabel(ctx, config.title || "REFERINȚĂ BIBLICĂ", centerX, centerY + shortSide * 0.285, shortSide * 0.021, rgba(theme.accent, 0.95));
  } else {
    const isWorship = config.type === "worship";
    const eyebrow = isWorship ? "WORSHIP • LIVE" : "MESAJUL DE ASTĂZI";
    drawLabel(ctx, eyebrow, x, centerY - shortSide * 0.16, shortSide * 0.019, rgba(theme.accent, 0.92), align);
    drawWrappedText(
      ctx,
      config.title || (isWorship ? "ÎN PREZENȚA TA" : "TITLUL PREDICII"),
      x,
      centerY - shortSide * 0.015,
      width * 0.78,
      titleSize * 1.17,
      "600 " + titleSize + "px " + fontStack(config),
      "#ffffff",
      3,
      align
    );
    if (config.subtitle.trim()) {
      drawWrappedText(
        ctx,
        config.subtitle,
        x,
        centerY + shortSide * 0.15,
        width * 0.7,
        subtitleSize * 1.6,
        "500 " + subtitleSize + "px " + fontStack(config),
        rgba(theme.accent, 0.9),
        2,
        align
      );
    }
  }

  ctx.save();
  ctx.globalAlpha = 0.5;
  drawLabel(ctx, "STUDIO  /  CHURCH MOTION", edge, height - edge * 0.44, shortSide * 0.012, "rgba(255,255,255,0.54)", "left");
  ctx.restore();

  if (showGuides && config.showSafeArea) {
    drawSafeArea(ctx, width, height, config.safeAreaMargin);
  }
}
