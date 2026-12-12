export type SceneType = "countdown" | "worship" | "sermon" | "lower-third" | "scripture";
export type ThemeId = "aurora" | "ember" | "ocean" | "mono";
export type AspectRatio = "16:9" | "9:16" | "1:1";
export type OutputQuality = "1080p" | "4k";
export type FontFamily = "sans" | "serif";
export type TextAlignment = "left" | "center" | "right";
export type MotionPreset = "ambient" | "waves" | "particles";
export type WorshipPreset = "stillness" | "glory" | "ocean" | "celebration";
export type LayerRole = "background" | "headline" | "subtitle" | "eyebrow" | "accent" | "particles" | "custom";
export type AnimatedProperty = "x" | "y" | "scale" | "opacity" | "rotation";
export type KeyframeEasing = "linear" | "ease-in-out";

export interface LayerKeyframe {
  id: string;
  time: number;
  value: number;
  easing: KeyframeEasing;
}

export interface PropertyTrack {
  property: AnimatedProperty;
  keyframes: LayerKeyframe[];
}

export interface MotionLayer {
  id: string;
  name: string;
  role: LayerRole;
  visible: boolean;
  locked: boolean;
  opacity: number;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  startAt: number;
  endAt: number;
  content: string;
  color: string;
  beatPulse: boolean;
  tracks: PropertyTrack[];
}

export interface SceneConfig {
  type: SceneType;
  title: string;
  subtitle: string;
  body: string;
  theme: ThemeId;
  durationSeconds: number;
  aspectRatio: AspectRatio;
  quality: OutputQuality;
  fps: 24 | 30 | 60;
  fontFamily: FontFamily;
  titleScale: number;
  titleAlign: TextAlignment;
  titleOffsetY: number;
  backgroundDim: number;
  showSafeArea: boolean;
  safeAreaMargin: number;
  motionPreset: MotionPreset;
}

export interface StudioScene {
  id: string;
  name: string;
  config: SceneConfig;
  layers: MotionLayer[];
  bpm: number;
  beatSync: boolean;
}

export interface ThemePalette {
  id: ThemeId;
  name: string;
  description: string;
  background: [string, string, string];
  accent: string;
  accentSoft: string;
  glow: string;
  particle: string;
}

export const DEFAULT_CONFIG: SceneConfig = {
  type: "countdown",
  title: "BINE AȚI VENIT",
  subtitle: "SERVICIUL DIVIN ÎNCEPE ÎN CURÂND",
  body: "Ne bucurăm că ești aici.",
  theme: "aurora",
  durationSeconds: 300,
  aspectRatio: "16:9",
  quality: "1080p",
  fps: 30,
  fontFamily: "sans",
  titleScale: 1,
  titleAlign: "center",
  titleOffsetY: 0,
  backgroundDim: 28,
  showSafeArea: false,
  safeAreaMargin: 7,
  motionPreset: "ambient"
};

export const DEFAULT_LAYERS: MotionLayer[] = [
  { id: "layer-background", name: "Background", role: "background", visible: true, locked: true, opacity: 1, x: 0, y: 0, scale: 1, rotation: 0, startAt: 0, endAt: 3600, content: "", color: "#ffffff", beatPulse: false, tracks: [] },
  { id: "layer-particles", name: "Atmosphere", role: "particles", visible: true, locked: false, opacity: 0.72, x: 0, y: 0, scale: 1, rotation: 0, startAt: 0, endAt: 3600, content: "", color: "#ffffff", beatPulse: true, tracks: [] },
  { id: "layer-eyebrow", name: "Eyebrow", role: "eyebrow", visible: true, locked: false, opacity: 0.9, x: 0, y: -19, scale: 1, rotation: 0, startAt: 0, endAt: 3600, content: "", color: "#ffffff", beatPulse: false, tracks: [{ property: "opacity", keyframes: [{ id: "eyebrow-in", time: 0, value: 0, easing: "ease-in-out" }, { id: "eyebrow-show", time: 1.2, value: 0.9, easing: "ease-in-out" }] }] },
  { id: "layer-headline", name: "Headline", role: "headline", visible: true, locked: false, opacity: 1, x: 0, y: 0, scale: 1, rotation: 0, startAt: 0, endAt: 3600, content: "", color: "#ffffff", beatPulse: false, tracks: [{ property: "y", keyframes: [{ id: "headline-start", time: 0, value: 6, easing: "ease-in-out" }, { id: "headline-rest", time: 1.4, value: 0, easing: "ease-in-out" }] }, { property: "opacity", keyframes: [{ id: "headline-fade", time: 0, value: 0, easing: "ease-in-out" }, { id: "headline-visible", time: 1.1, value: 1, easing: "ease-in-out" }] }] },
  { id: "layer-subtitle", name: "Subtitle", role: "subtitle", visible: true, locked: false, opacity: 0.88, x: 0, y: 17, scale: 1, rotation: 0, startAt: 0, endAt: 3600, content: "", color: "#ffffff", beatPulse: false, tracks: [] },
  { id: "layer-accent", name: "Accent line", role: "accent", visible: true, locked: false, opacity: 0.72, x: 0, y: 28, scale: 1, rotation: 0, startAt: 0, endAt: 3600, content: "", color: "#ffffff", beatPulse: false, tracks: [] }
];

export const DEFAULT_BPM = 72;
