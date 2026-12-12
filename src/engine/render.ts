import type { SceneConfig } from "../types";
import { getTheme } from "./themes";
import { formatTime } from "./utils";

function rgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((part) => part + part).join("") : clean;
  const number = Number.parseInt(full, 16);
  const red = (number >> 16) & 255;
  const green = (number >> 8) & 255;
  const blue = number & 255;
  return "rgba(" + red + ", " + green + ", " + blue + ", " + alpha + ")";
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function drawBackground(ctx: CanvasRenderingContext2D, width: number, height: number, elapsed: number, themeId: SceneConfig["theme"]): void {
  const theme = getTheme(themeId);
  const base = ctx.createLinearGradient(0, 0, width * 0.9, height);
  base.addColorStop(0, theme.background[0]);
  base.addColorStop(0.52, theme.background[1]);
  base.addColorStop(1, theme.background[2]);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  const motion = elapsed * 0.16;
  const glowPoints = [
    { x: width * (0.18 + Math.sin(motion) * 0.08), y: height * (0.22 + Math.cos(motion * 0.8) * 0.06), radius: width * 0.43 },
    { x: width * (0.81 + Math.cos(motion * 0.7) * 0.07), y: height * (0.74 + Math.sin(motion * 0.9) * 0.05), radius: width * 0.38 },
    { x: width * 0.51, y: height * (0.48 + Math.sin(motion * 0.5) * 0.06), radius: width * 0.32 }
  ];

  for (const point of glowPoints) {
    const glow = ctx.createRadialGradient(point.x, point.y, 0, point.x, point.y, point.radius);
    glow.addColorStop(0, theme.glow);
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }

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

  for (let index = 0; index < 46; index += 1) {
    const seedA = Math.sin(index * 127.1 + 31.7) * 43758.5453;
    const seedB = Math.sin(index * 269.5 + 91.3) * 24634.6345;
    const x = (seedA - Math.floor(seedA)) * width;
    const baseY = (seedB - Math.floor(seedB)) * height;
    const y = (baseY - elapsed * (5 + (index % 5) * 2) + height * 2) % height;
    const pulse = 0.35 + (Math.sin(elapsed * 1.4 + index) + 1) * 0.22;
    ctx.fillStyle = rgba(theme.accent, pulse * 0.56);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, width * (0.0007 + (index % 3) * 0.00035)), 0, Math.PI * 2);
    ctx.fill();
  }

  const vignette = ctx.createRadialGradient(width / 2, height / 2, height * 0.12, width / 2, height / 2, width * 0.72);
  vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
  vignette.addColorStop(1, "rgba(0, 0, 0, 0.48)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}

function drawLabel(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center"): void {
  ctx.save();
  ctx.font = "600 " + size + "px 'Avenir Next', 'Helvetica Neue', Arial, sans-serif";
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(text.toLocaleUpperCase("ro-RO"), x, y);
  ctx.restore();
}

function drawWrappedText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number, font: string, color: string, maxLines = 3): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  ctx.save();
  ctx.font = font;
  ctx.textAlign = "center";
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

export function drawScene(
  ctx: CanvasRenderingContext2D,
  config: SceneConfig,
  elapsedSeconds: number,
  width: number,
  height: number
): void {
  const theme = getTheme(config.theme);
  const shortSide = Math.min(width, height);
  const safe = Math.max(0, elapsedSeconds);
  const centerX = width / 2;
  const centerY = height / 2;

  ctx.clearRect(0, 0, width, height);
  drawBackground(ctx, width, height, safe, config.theme);

  const isPortrait = height > width;
  const edge = shortSide * 0.085;
  const titleSize = shortSide * (isPortrait ? 0.078 : 0.075);
  const subtitleSize = shortSide * 0.021;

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
    ctx.font = "300 " + shortSide * 0.22 + "px 'Avenir Next', 'Helvetica Neue', Arial, sans-serif";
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
    drawLabel(ctx, config.title || "NUME PREZENTATOR", panelX + shortSide * 0.04, panelY + panelHeight * 0.38, shortSide * 0.045, "#ffffff", "left");
    drawLabel(ctx, config.subtitle || "DESCRIERE / ROL", panelX + shortSide * 0.04, panelY + panelHeight * 0.69, shortSide * 0.021, rgba(theme.accent, 0.92), "left");
    ctx.restore();
  } else if (config.type === "scripture") {
    drawLabel(ctx, "CUVÂNTUL LUI DUMNEZEU", centerX, centerY - shortSide * 0.27, shortSide * 0.019, rgba(theme.accent, 0.92));
    drawWrappedText(ctx, config.body || "Adaugă aici textul versetului.", centerX, centerY - shortSide * 0.015, width * 0.76, shortSide * 0.065, "400 " + shortSide * 0.043 + "px Georgia, 'Times New Roman', serif", "#ffffff", 5);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(centerX - shortSide * 0.055, centerY + shortSide * 0.22, shortSide * 0.11, Math.max(2, shortSide * 0.002));
    drawLabel(ctx, config.title || "REFERINȚĂ BIBLICĂ", centerX, centerY + shortSide * 0.285, shortSide * 0.021, rgba(theme.accent, 0.95));
  } else {
    const isWorship = config.type === "worship";
    const eyebrow = isWorship ? "WORSHIP • LIVE" : "MESAJUL DE ASTĂZI";
    drawLabel(ctx, eyebrow, centerX, centerY - shortSide * 0.16, shortSide * 0.019, rgba(theme.accent, 0.92));
    drawWrappedText(ctx, config.title || (isWorship ? "ÎN PREZENȚA TA" : "TITLUL PREDICII"), centerX, centerY - shortSide * 0.015, width * 0.78, titleSize * 1.17, "600 " + titleSize + "px 'Avenir Next', 'Helvetica Neue', Arial, sans-serif", "#ffffff", 3);
    if (config.subtitle.trim()) {
      drawWrappedText(ctx, config.subtitle, centerX, centerY + shortSide * 0.15, width * 0.7, subtitleSize * 1.6, "500 " + subtitleSize + "px 'Avenir Next', 'Helvetica Neue', Arial, sans-serif", rgba(theme.accent, 0.9), 2);
    }
  }

  ctx.save();
  ctx.globalAlpha = 0.5;
  drawLabel(ctx, "STUDIO  /  CHURCH MOTION", edge, height - edge * 0.44, shortSide * 0.012, "rgba(255,255,255,0.54)", "left");
  ctx.restore();
}
