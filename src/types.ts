export type SceneType = "countdown" | "worship" | "sermon" | "lower-third" | "scripture";
export type ThemeId = "aurora" | "ember" | "ocean" | "mono";
export type AspectRatio = "16:9" | "9:16" | "1:1";
export type OutputQuality = "1080p" | "4k";
export type FontFamily = "sans" | "serif";
export type TextAlignment = "left" | "center" | "right";
export type MotionPreset = "ambient" | "waves" | "particles";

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
