# Roadmap

## v0.1 — Local motion studio (implemented)

- [x] Countdown, worship, sermon title, lower third and scripture scene types
- [x] Four procedural visual palettes
- [x] Canvas live preview and timeline controls
- [x] Landscape, portrait and square compositions
- [x] Full HD / 4K output options and frame-rate selector
- [x] Optional local audio input
- [x] Browser MediaRecorder export
- [x] Local image and video backgrounds
- [x] Still PNG export
- [x] Editable typography and safe-area preview guides
- [x] Ambient, Waves and Particles motion presets
- [x] Pure local rendering; no paid AI API

## v0.2 — Production workflow (implemented)

- [x] Automatic localStorage save/restore for scene settings and layers
- [x] Portable JSON project save/load with v1 migration
- [x] Editable typography controls (font family, scale, alignment, vertical position)
- [x] Three procedural motion presets
- [x] Safe-area guides for LED walls and livestream layouts (preview only)
- [x] Background media, dimming, typography and title-position controls
- [x] Still-frame PNG export

## v0.3 — Layered worship motion editor (implemented)

- [x] Layer stack with visibility, reorder, and custom text layers
- [x] Timeline keyframes for position, scale, rotation and opacity
- [x] Linear and ease-in-out interpolation
- [x] Local BPM estimation from an imported audio file
- [x] Beat-synchronized layer pulse and beat grid
- [x] Four worship visual starting presets

## v0.4 — Stage-ready composition and reliability (implemented)

- [x] Dedicated composition layouts for countdown, lower-third and scripture scenes
- [x] Front-to-back layer stack with intuitive ordering controls
- [x] Layer sliders update keyframes at the current playhead when a track exists
- [x] Atmosphere visibility and timing follow the selected layer
- [x] Safe local project import: bounded file size, schema normalization and no external media fetches
- [x] Export cleanup for MediaRecorder, canvas streams, video and audio resources
- [x] Background-media load race protection
- [x] Version and documentation consistency

## v0.5 — Service workflow

- [x] Ordered service rundown with multiple editable scenes per project
- [x] Add, duplicate, rename, reorder and delete scenes
- [x] Version 3 project format with v1/v2 migration and per-scene media embedding
- [x] Per-scene settings, layer stacks, BPM and beat-sync state
- [x] Export the full rundown as one continuous video with hard cuts and one continuous optional audio track
- [ ] Song setlists and reusable scene collections
- [ ] Scripture templates with editable reference and body
- [ ] Lower-third variants for speakers, guests and announcements
- [ ] Countdown variants (numeric, progress bar, minimal)
- [ ] Audio-reactive preview option
- [ ] Export presets for common LED and livestream canvas sizes

## v1.0 — Reliable weekly-production tool

- [ ] Deterministic offline renderer (not real-time MediaRecorder)
- [ ] MP4 export through bundled/local FFmpeg where legally and technically appropriate
- [ ] Automated browser tests
- [ ] Accessibility and keyboard shortcuts
- [ ] Performance profiling on Apple Silicon and Windows production PCs
- [ ] Additional project-format migration tests

## Design principles

1. **No recurring cost by default.** Core editing and rendering must remain local.
2. **Exact text.** Lyrics and scripture are user-entered text, never AI-rendered inside generated imagery.
3. **Predictability.** The same project settings should render the same visual frames.
4. **Stage-first design.** Keep contrast, safe areas and readability in mind.
5. **No surprise uploads.** User media stays on the device unless a future feature explicitly explains and asks for a remote service.
