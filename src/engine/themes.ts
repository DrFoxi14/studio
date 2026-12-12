import type { ThemePalette, ThemeId } from "../types";

export const THEMES: ThemePalette[] = [
  {
    id: "aurora",
    name: "Aurora",
    description: "Albastru nocturn și lumină rece",
    background: ["#070b18", "#101c35", "#080d19"],
    accent: "#b7d7ff",
    accentSoft: "#75a8e8",
    glow: "rgba(91, 147, 255, 0.30)",
    particle: "rgba(203, 224, 255, 0.62)"
  },
  {
    id: "ember",
    name: "Ember",
    description: "Chihlimbar și lumină caldă",
    background: ["#160d0a", "#2a1715", "#100c12"],
    accent: "#f6c68b",
    accentSoft: "#dc8755",
    glow: "rgba(235, 119, 65, 0.28)",
    particle: "rgba(255, 220, 180, 0.56)"
  },
  {
    id: "ocean",
    name: "Ocean",
    description: "Verde marin și cyan",
    background: ["#061415", "#0b2930", "#071116"],
    accent: "#a7e7dc",
    accentSoft: "#56b9b1",
    glow: "rgba(44, 190, 174, 0.24)",
    particle: "rgba(180, 246, 232, 0.54)"
  },
  {
    id: "mono",
    name: "Monochrome",
    description: "Neutru, minimalist",
    background: ["#08090c", "#1a1b20", "#090a0d"],
    accent: "#f2f1ed",
    accentSoft: "#a8a8aa",
    glow: "rgba(210, 216, 225, 0.13)",
    particle: "rgba(245, 245, 245, 0.34)"
  }
];

export function getTheme(id: ThemeId): ThemePalette {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0];
}
