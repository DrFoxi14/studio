# STUDIO — Church Motion Studio

A free, local-first motion graphics workspace for church screens, worship backgrounds and livestream graphics.

**The first version is deliberately subscription-free.** It does not call paid video-generation APIs, upload media to a backend, or require an account. Motion is drawn locally with Canvas 2D and exported using the browser's MediaRecorder API.

## What is included

- **Local media backgrounds:** import an image or muted looping video (up to 150 MB) and crop it to cover the output.
- **Typography controls:** sans / serif, title scaling, left / center / right alignment and vertical positioning.
- **Three procedural motion presets:** Ambient, Waves and Particles.
- **Stage safe-area guides** visible in preview but excluded from exports.
- **Still-frame PNG export** at the selected output dimensions.
- **Portable project JSON:** save and reopen the scene settings, with media embedded when the file is 25 MB or smaller.

- **Five scene types:** service countdown, worship visual, sermon title, speaker lower third and scripture slide.
- **Four visual themes:** Aurora, Ember, Ocean and Monochrome.
- **Live canvas preview** with play, pause, reset and timeline scrubbing.
- **Output layouts:** 16:9 landscape, 9:16 portrait and 1:1 square.
- **Output settings:** Full HD / 4K and 24 / 30 / 60 FPS.
- **Optional local audio track** mixed into the recorded output.
- **WebM or MP4 export**, depending on the formats supported by the browser.
- **No account, paid API, analytics or media upload.**

This is a deterministic motion-graphics renderer, not a text-to-video model. It gives the church a reusable base for clean, editable, accurate graphics without recurring AI credits.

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
npm test       # unit tests for time and output dimensions
npm run build  # TypeScript check + production build
npm run preview
```

## Export notes

- Export is recorded in **real time**. A five-minute countdown therefore takes approximately five minutes to export. The browser records the actual animated canvas; it is not an accelerated offline renderer.
- Browser support determines whether the downloaded container is MP4 or WebM. The export button reports errors from unsupported capture/recording APIs.
- The selected frame rate and resolution are requested from the browser. Hardware encoders and browser limits can affect the actual result, especially at 4K/60 FPS. Test a short clip before a full service countdown.
- If the browser exports WebM and the production workflow requires MP4, install FFmpeg and run:

```bash
./scripts/webm-to-mp4.sh input.webm output.mp4
```

- A supplied audio track is read locally by the browser. It is not uploaded. The recorded video stops at the configured scene duration.

## Privacy and project data

The application does not send project text, images or audio to a server. Scene settings are automatically saved in this browser's localStorage on this device and restored on the next visit. Audio files are used only during the current browser session and are not saved in localStorage.

## Project structure

```
src/
  App.tsx              React editor and controls
  engine/
    render.ts          Procedural Canvas 2D scene renderer
    export.ts          Browser recording and download
    themes.ts          Color palettes
    utils.ts           Time and output-dimension helpers
    utils.test.ts      Unit tests
    project.ts         Portable JSON project import/export
    project.test.ts    Project serialization tests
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
- Use **Save** to download a `.studio.json` project and **Open** to restore it.
- Small background media files (up to 25 MB) are embedded in the project JSON. Larger media files are not embedded; keep the original file beside the project.
- Imported image/video files stay on the device. Background video audio is muted; use the separate audio track if you need soundtrack audio in the export.
- The 150 MB media-import limit is intended to keep browser memory use manageable. Browser codecs still determine which video files can be previewed.

## License

MIT. Third-party dependencies retain their own licenses.
