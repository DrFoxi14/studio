# STUDIO 0.5.0 — Church Motion Studio

A free, local-first motion graphics editor for church screens, worship backgrounds and livestream graphics.

**The first version is deliberately subscription-free.** It does not call paid video-generation APIs, upload media to a backend, or require an account. Motion is drawn locally with Canvas 2D and exported using the browser's MediaRecorder API.

## What is included

- **Local media backgrounds:** import an image or muted looping video (up to 150 MB) and crop it to cover the output.
- **Typography controls:** sans / serif, title scaling, left / center / right alignment and vertical positioning.
- **Three procedural motion presets:** Ambient, Waves and Particles.
- **Stage safe-area guides** visible in preview but excluded from exports.
- **Still-frame PNG export** at the selected output dimensions.
- **Portable project JSON:** save and reopen the scene settings, layers, keyframes, tempo and media (embedded when the file is 25 MB or smaller).
- **Layer stack:** show/hide and reorder background, atmosphere, eyebrow, headline, subtitle, accent and custom text layers.
- **Keyframe timeline:** animate layer position, scale, rotation and opacity with linear or ease-in-out interpolation.
- **BPM tools:** estimate tempo locally from an imported audio track, set BPM manually and synchronize selected layer pulses to the beat.
- **Worship presets:** Stillness, Glory, Ocean and Celebration starting points.
- **Scene-aware layouts:** dedicated countdown, worship/sermon, speaker lower-third and scripture compositions.
- **Editable layer behavior:** front-to-back layer stack, keyframe-aware transform sliders and custom text color.
- **Service rundown:** build an ordered collection of up to 32 scenes, each with its own design, layers, tempo and local background.

- **Five scene types:** service countdown, worship visual, sermon title, speaker lower third and scripture slide.
- **Four visual themes:** Aurora, Ember, Ocean and Monochrome.
- **Live canvas preview** with play, pause, reset and timeline scrubbing.
- **Output layouts:** 16:9 landscape, 9:16 portrait and 1:1 square.
- **Output settings:** Full HD / 4K and 24 / 30 / 60 FPS.
- **Optional local audio track** mixed into the recorded output.
- **WebM or MP4 export**, depending on the formats supported by the browser.
- **No account, paid API, analytics or media upload.**

This is a deterministic motion-graphics renderer, not a text-to-video model. It gives the church a reusable base for clean, editable, accurate graphics without recurring AI credits.

## Layers, keyframes and music tempo

- Select a layer in the **Layers & keyframes** panel to edit it. Layer visibility and stack order affect the composition.
- Add a custom text layer for additional screen copy. Its content, transform, opacity and active time range can be edited.
- Move the playhead, choose a property (opacity, X/Y position, scale or rotation), then add a keyframe. Move the playhead and change the property again to create another keyframe. When a track exists, its sliders add or update a keyframe at the current playhead.
- Keyframe interpolation supports linear and ease-in-out curves. The default headline and eyebrow layers include simple entrance animation.
- Import the audio track, use **Detect BPM from audio**, and enable **Synchronize motion to beat**. Tempo detection runs locally on the decoded audio; it is an estimate, so check the BPM against the song. You can also enter BPM manually.
- Worship presets supply visual starting points and suggested tempos. They do not automatically identify the song or align every musical transition.
- The beat grid and playhead are editor guides; they are not rendered into the exported video.

## Requirements

- macOS, Windows or Linux.
- Node.js **20.19+** or **22.12+**.
- A recent desktop browser with Canvas capture and MediaRecorder support.
- For optional WebM-to-MP4 conversion outside the browser: FFmpeg.

## Run on macOS

1. Install Node.js 22.12 or newer from [nodejs.org](https://nodejs.org/).
2. Download or clone this repository.
3. Double-click the root-level `run-mac.command`. The first run installs dependencies; Vite opens the local app in your browser.

Or use Terminal:

```bash
npm install
npm run dev
```

Open the local address printed by Vite (normally `http://127.0.0.1:5173`).

## Development commands

```bash
npm test       # engine, project-file and audio-analysis tests
npm run build  # TypeScript check + production build
npm run preview
```

## Export notes

- Export is recorded in **real time**. A five-minute countdown therefore takes approximately five minutes to export. The browser records the actual animated canvas; it is not an accelerated offline renderer.
- The full rundown export uses hard cuts between scenes; each scene keeps its own theme, layers, BPM and local background. All scenes must share the same aspect ratio, resolution and FPS. The optional audio track runs continuously from the beginning of the rundown, and total duration is limited to four hours.
- Browser support determines whether the downloaded container is MP4 or WebM. The export button reports errors from unsupported capture/recording APIs.
- The selected frame rate and resolution are requested from the browser. Hardware encoders and browser limits can affect the actual result, especially at 4K/60 FPS. Test a short clip before a full service countdown.
- If the browser exports WebM and the production workflow requires MP4, install FFmpeg and run:

```bash
./scripts/webm-to-mp4.sh input.webm output.mp4
```

- A supplied audio track is read locally by the browser. It is not uploaded. The recorded video stops at the configured scene duration.

## Privacy and project data

The application does not send project text, images or audio to a server. Imported project files accept only embedded local media data; external media URLs are rejected. Scene settings and the rundown order are automatically saved in this browser's localStorage on this device and restored on the next visit. Background media binaries are not stored in localStorage; use **Save** to embed them in the project file. Audio files are used only during the current browser session and are not saved in localStorage.

## Project structure

```
src/
  App.tsx              React editor and controls
  engine/
    render.ts          Original Canvas 2D renderer retained for the media type
    export.ts          Browser recording and download
    themes.ts          Color palettes
    utils.ts           Time and output-dimension helpers
    utils.test.ts      Unit tests
    project.ts         Portable JSON project import/export
    project.test.ts    Project serialization and validation tests
    layers.ts          Active layered renderer, scene layouts and keyframe interpolation
    layers.test.ts     Keyframe and beat-pulse tests
    audio.ts           Local BPM estimation
    audio.test.ts      BPM estimation tests
  types.ts             Scene configuration types
  styles.css           Studio interface
scripts/
  run-mac.command      macOS local launcher
  webm-to-mp4.sh       Optional FFmpeg conversion helper
docs/
  ROADMAP.md           Next development stages
```

## Project portability and media

- Scene settings are autosaved in this browser on this device.
- Use **Save** to download a `.studio.json` project and **Open** to restore it. Version 3 projects preserve the full scene rundown; version 1 and 2 projects migrate to a single scene.
- Select a scene in the **Service rundown** to switch its editing state. Add, duplicate, rename, reorder and delete scenes. Keyboard shortcuts: **Space** plays/pauses, **Esc** stops, **⌘/Ctrl+S** saves, **⌘/Ctrl+O** opens and **⌘/Ctrl+E** exports the selected scene.
- **Export rundown** renders the ordered scenes into one continuous video with hard cuts and one optional continuous audio track. **Export active scene** and PNG remain available for the selected scene.
- Background media is embedded in the project JSON up to a **combined 25 MB raw-file budget across the whole rundown**. Larger files or files beyond that shared budget are not embedded; keep the originals beside the project.
- Imported image/video files stay on the device. Background video audio is muted; use the separate audio track if you need soundtrack audio in the export.
- The 150 MB media-import limit is intended to keep browser memory use manageable. Browser codecs still determine which video files can be previewed.

## License

MIT. Third-party dependencies retain their own licenses.
