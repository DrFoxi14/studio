import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  BookOpen,
  Check,
  ChevronDown,
  Clapperboard,
  Clock3,
  Download,
  Film,
  Image,
  LoaderCircle,
  Monitor,
  Music2,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Square,
  Upload,
  WandSparkles
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { DEFAULT_CONFIG } from "./types";
import type { AspectRatio, OutputQuality, SceneConfig, SceneType } from "./types";
import { THEMES } from "./engine/themes";
import { drawScene } from "./engine/render";
import { downloadExport, exportScene } from "./engine/export";
import { getPreviewDimensions, formatTime } from "./engine/utils";

const sceneOptions: { type: SceneType; label: string; description: string; icon: LucideIcon }[] = [
  { type: "countdown", label: "Countdown", description: "Startul serviciului", icon: Clock3 },
  { type: "worship", label: "Worship", description: "Fundal de închinare", icon: Music2 },
  { type: "sermon", label: "Sermon title", description: "Titlul predicii", icon: Clapperboard },
  { type: "lower-third", label: "Lower third", description: "Nume și rol", icon: Film },
  { type: "scripture", label: "Scripture", description: "Verset biblic", icon: BookOpen }
];

const aspectOptions: { value: AspectRatio; label: string; icon: LucideIcon }[] = [
  { value: "16:9", label: "Landscape", icon: Monitor },
  { value: "9:16", label: "Portrait", icon: Smartphone },
  { value: "1:1", label: "Square", icon: Square }
];

function App() {
  const [config, setConfig] = useState<SceneConfig>(() => {
    try {
      const saved = window.localStorage.getItem("studio-project-v1");
      if (saved) return { ...DEFAULT_CONFIG, ...(JSON.parse(saved) as Partial<SceneConfig>) };
    } catch {
      // Ignore unavailable or malformed local project data.
    }
    return DEFAULT_CONFIG;
  });
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [notice, setNotice] = useState("");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const configRef = useRef(config);
  const playheadRef = useRef(playhead);
  const playingRef = useRef(false);
  const startedAtRef = useRef(0);

  configRef.current = config;
  playheadRef.current = playhead;

  useEffect(() => {
    try {
      window.localStorage.setItem("studio-project-v1", JSON.stringify(config));
    } catch {
      setNotice("Browserul nu a putut salva automat setările locale.");
    }
  }, [config]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dimensions = getPreviewDimensions(config.aspectRatio);
    canvas.width = dimensions.width;
    canvas.height = dimensions.height;
  }, [config.aspectRatio]);

  useEffect(() => {
    let frameId = 0;
    let lastUiUpdate = 0;

    const tick = (now: number) => {
      if (playingRef.current) {
        const elapsed = Math.max(0, (now - startedAtRef.current) / 1000);
        const next = Math.min(configRef.current.durationSeconds, elapsed);
        playheadRef.current = next;
        if (now - lastUiUpdate > 180) {
          setPlayhead(next);
          lastUiUpdate = now;
        }
        if (next >= configRef.current.durationSeconds) {
          playingRef.current = false;
          setPlaying(false);
          setPlayhead(configRef.current.durationSeconds);
        }
      }

      const canvas = canvasRef.current;
      const context = canvas?.getContext("2d");
      if (canvas && context) {
        drawScene(context, configRef.current, playheadRef.current, canvas.width, canvas.height);
      }
      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, []);

  const updateConfig = (patch: Partial<SceneConfig>) => {
    setConfig((current) => ({ ...current, ...patch }));
  };

  const selectScene = (type: SceneType) => {
    const sceneDefaults: Record<SceneType, Partial<SceneConfig>> = {
      countdown: { title: "BINE AȚI VENIT", subtitle: "SERVICIUL DIVIN ÎNCEPE ÎN CURÂND", body: "Ne bucurăm că ești aici." },
      worship: { title: "ÎN PREZENȚA TA", subtitle: "WORSHIP NIGHT", body: "" },
      sermon: { title: "PUTEREA CREDINȚEI", subtitle: "PASTOR / NUMELE VORBITORULUI", body: "" },
      "lower-third": { title: "NUMELE VORBITORULUI", subtitle: "PASTOR / INVITAT", body: "" },
      scripture: { title: "IOAN 3:16", subtitle: "", body: "Fiindcă atât de mult a iubit Dumnezeu lumea, că a dat pe singurul Lui Fiu, pentru ca oricine crede în El să nu piară, ci să aibă viața veșnică." }
    };
    updateConfig({ type, ...sceneDefaults[type] });
    setPlayhead(0);
    playheadRef.current = 0;
    playingRef.current = false;
    setPlaying(false);
  };

  const togglePlayback = () => {
    if (playingRef.current) {
      playingRef.current = false;
      setPlaying(false);
      return;
    }
    const currentTime = playheadRef.current >= config.durationSeconds ? 0 : playheadRef.current;
    playheadRef.current = currentTime;
    setPlayhead(currentTime);
    startedAtRef.current = performance.now() - currentTime * 1000;
    playingRef.current = true;
    setPlaying(true);
  };

  const resetPlayback = () => {
    playingRef.current = false;
    setPlaying(false);
    playheadRef.current = 0;
    setPlayhead(0);
  };

  const handleExport = async () => {
    const canvas = canvasRef.current;
    if (!canvas || exporting) return;

    playingRef.current = false;
    setPlaying(false);
    setExporting(true);
    setExportProgress(0);
    setNotice("Se randează în timp real pe dispozitivul tău…");

    try {
      const result = await exportScene(canvas, {
        config,
        audioFile,
        onProgress: (progress) => setExportProgress(progress)
      });
      downloadExport(result.blob, result.extension, config.title);
      setNotice("Export terminat: " + result.extension.toUpperCase() + ". Fișierul a fost descărcat.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Exportul a eșuat.");
    } finally {
      setExporting(false);
    }
  };

  const onAudioSelected = (file?: File) => {
    setAudioFile(file ?? null);
    setNotice(file ? "Piesa a fost adăugată local. Va fi inclusă în următorul export." : "Piesa audio a fost eliminată.");
  };

  const ratioClass = config.aspectRatio === "9:16" ? "portrait" : config.aspectRatio === "1:1" ? "square" : "landscape";
  const progress = (playhead / Math.max(1, config.durationSeconds)) * 100;

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Studio home">
          <span className="brand-mark"><AudioLines size={18} strokeWidth={2.2} /></span>
          <span className="brand-name">STUDIO<span className="brand-dot">.</span></span>
          <span className="brand-divider" />
          <span className="brand-subtitle">CHURCH MOTION</span>
        </a>
        <div className="topbar-right">
          <span className="local-indicator"><span className="status-dot" /> LOCAL PROJECT</span>
          <button className="top-reset" onClick={resetPlayback} title="Resetează preview-ul">
            <RotateCcw size={15} /> Reset
          </button>
          <button className="export-button" onClick={handleExport} disabled={exporting}>
            {exporting ? <LoaderCircle className="spin" size={16} /> : <Download size={16} />}
            {exporting ? "Export..." : "Export video"}
          </button>
        </div>
      </header>

      <main className="studio-layout">
        <aside className="left-panel">
          <div className="panel-kicker">WORKSPACE</div>
          <div className="project-card">
            <div className="project-icon"><WandSparkles size={17} /></div>
            <div className="project-info">
              <strong>Untitled project</strong>
              <span>Local session</span>
            </div>
            <span className="saved-pill"><span /> Ready</span>
          </div>

          <div className="section-heading">CREATE SCENE <span>01</span></div>
          <nav className="scene-nav" aria-label="Tipuri de scene">
            {sceneOptions.map((option) => {
              const Icon = option.icon;
              return (
                <button
                  className={"scene-item " + (config.type === option.type ? "active" : "")}
                  key={option.type}
                  onClick={() => selectScene(option.type)}
                >
                  <span className="scene-icon"><Icon size={17} /></span>
                  <span className="scene-copy"><strong>{option.label}</strong><small>{option.description}</small></span>
                  {config.type === option.type && <span className="active-mark"><Check size={13} /></span>}
                </button>
              );
            })}
          </nav>

          <div className="left-note">
            <div className="note-icon"><Sparkles size={15} /></div>
            <strong>Made for ministry.</strong>
            <p>Unelte simple pentru vizualuri bune, fără abonamente și fără upload în cloud.</p>
          </div>

          <div className="left-footer">
            <div className="version-line"><span>STUDIO</span><span>v0.1.0</span></div>
            <span className="privacy-line"><span className="privacy-dot" /> Nothing leaves this device</span>
          </div>
        </aside>

        <section className="workspace">
          <div className="workspace-header">
            <div>
              <div className="breadcrumb">PROJECT <span>/</span> {sceneOptions.find((item) => item.type === config.type)?.label.toUpperCase()}</div>
              <h1>{config.type === "countdown" ? "Service countdown" : config.type === "worship" ? "Worship visuals" : config.type === "sermon" ? "Sermon title" : config.type === "scripture" ? "Scripture slide" : "Speaker lower third"}</h1>
              <p>Construiește scena, previzualizează și exportă local.</p>
            </div>
            <div className="workspace-badges">
              <span className="badge"><span className="badge-live" /> LIVE PREVIEW</span>
              <span className="badge"><Film size={12} /> {config.fps} FPS</span>
            </div>
          </div>

          <div className={"preview-stage " + ratioClass}>
            <div className="preview-frame">
              <canvas ref={canvasRef} className="preview-canvas" aria-label="Previzualizare animație" />
              <div className="preview-overlay">
                <span><span className="record-dot" /> PREVIEW</span>
                <span>{config.aspectRatio} · {config.quality.toUpperCase()}</span>
              </div>
            </div>
          </div>

          <div className="timeline-panel">
            <div className="timeline-controls">
              <button className="transport-button primary" onClick={togglePlayback} disabled={exporting} aria-label={playing ? "Pause" : "Play"}>
                {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
              </button>
              <button className="transport-button" onClick={resetPlayback} aria-label="Reset"><RotateCcw size={15} /></button>
              <span className="timecode">{formatTime(playhead)} <span>/</span> {formatTime(config.durationSeconds)}</span>
            </div>
            <div className="timeline-track-wrap">
              <input
                className="timeline-scrubber"
                type="range"
                min="0"
                max={config.durationSeconds}
                step="1"
                value={Math.min(config.durationSeconds, playhead)}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  playingRef.current = false;
                  setPlaying(false);
                  playheadRef.current = value;
                  setPlayhead(value);
                }}
                aria-label="Poziția în animație"
                style={{ "--progress": progress + "%" } as React.CSSProperties}
              />
              <div className="timeline-ticks"><span>00:00</span><span>{formatTime(config.durationSeconds / 2)}</span><span>{formatTime(config.durationSeconds)}</span></div>
            </div>
            <div className="timeline-duration">
              <Clock3 size={14} /> {Math.floor(config.durationSeconds / 60)}:{String(config.durationSeconds % 60).padStart(2, "0")}
            </div>
          </div>

          {exporting && (
            <div className="export-progress">
              <div className="progress-top"><span>RENDERING LOCALLY</span><strong>{exportProgress}%</strong></div>
              <div className="progress-bar"><span style={{ width: exportProgress + "%" }} /></div>
              <small>Exportul rulează în timp real. Nu închide această filă.</small>
            </div>
          )}
          {notice && <div className={"notice " + (notice.includes("eșuat") || notice.includes("nu ") ? "notice-error" : "")}>{notice}</div>}

          <div className="workspace-footnote">
            <span><Sparkles size={13} /> Procedural motion engine</span>
            <span>Preview animat · Render local · Fără cloud</span>
          </div>
        </section>

        <aside className="inspector">
          <div className="inspector-header">
            <div><SlidersHorizontal size={16} /><strong>Scene settings</strong></div>
            <span className="inspector-step">02</span>
          </div>

          <section className="inspector-section">
            <div className="field-heading"><label htmlFor="title">TITLE</label><span>TEXT</span></div>
            <input id="title" className="text-input" value={config.title} onChange={(event) => updateConfig({ title: event.target.value })} maxLength={90} placeholder="Introdu titlul..." />
            {config.type !== "scripture" && (
              <>
                <div className="field-heading field-gap"><label htmlFor="subtitle">SUBTITLE</label><span>OPTIONAL</span></div>
                <input id="subtitle" className="text-input" value={config.subtitle} onChange={(event) => updateConfig({ subtitle: event.target.value })} maxLength={120} placeholder="Subtitlu sau descriere..." />
              </>
            )}
            {config.type === "scripture" && (
              <>
                <div className="field-heading field-gap"><label htmlFor="body">VERSE TEXT</label><span>TEXT</span></div>
                <textarea id="body" className="text-area" value={config.body} onChange={(event) => updateConfig({ body: event.target.value })} rows={5} maxLength={500} placeholder="Introdu textul versetului..." />
              </>
            )}
          </section>

          <section className="inspector-section">
            <div className="section-title-row"><div className="field-heading"><label>VISUAL THEME</label></div><span className="tiny-label">04 PRESETS</span></div>
            <div className="theme-grid">
              {THEMES.map((theme) => (
                <button key={theme.id} className={"theme-option " + (config.theme === theme.id ? "selected" : "")} onClick={() => updateConfig({ theme: theme.id })} title={theme.description}>
                  <span className={"theme-swatch theme-" + theme.id}><i /><i /><i /></span>
                  <span>{theme.name}</span>
                  {config.theme === theme.id && <Check size={12} className="theme-check" />}
                </button>
              ))}
            </div>
          </section>

          {config.type === "countdown" && (
            <section className="inspector-section">
              <div className="field-heading"><label htmlFor="duration">COUNTDOWN DURATION</label><span>{formatTime(config.durationSeconds)}</span></div>
              <input
                id="duration"
                className="range-input"
                type="range"
                min="30"
                max="900"
                step="30"
                value={config.durationSeconds}
                onChange={(event) => {
                  const durationSeconds = Number(event.target.value);
                  updateConfig({ durationSeconds });
                  if (playheadRef.current > durationSeconds) {
                    playheadRef.current = durationSeconds;
                    setPlayhead(durationSeconds);
                  }
                }}
              />
              <div className="range-labels"><span>00:30</span><span>15:00</span></div>
            </section>
          )}

          <section className="inspector-section">
            <div className="field-heading"><label>OUTPUT FORMAT</label><span>CANVAS</span></div>
            <div className="aspect-options">
              {aspectOptions.map((option) => {
                const Icon = option.icon;
                return (
                  <button key={option.value} className={"aspect-option " + (config.aspectRatio === option.value ? "selected" : "")} onClick={() => updateConfig({ aspectRatio: option.value })}>
                    <Icon size={17} /><span>{option.value}</span>
                  </button>
                );
              })}
            </div>
            <div className="field-heading field-gap"><label>RESOLUTION</label></div>
            <div className="segmented">
              {(["1080p", "4k"] as OutputQuality[]).map((quality) => (
                <button key={quality} className={config.quality === quality ? "active" : ""} onClick={() => updateConfig({ quality })}>{quality === "4k" ? "4K UHD" : "Full HD"}</button>
              ))}
            </div>
            <div className="field-heading field-gap"><label>FRAME RATE</label></div>
            <div className="segmented">
              {([24, 30, 60] as const).map((fps) => (
                <button key={fps} className={config.fps === fps ? "active" : ""} onClick={() => updateConfig({ fps })}>{fps} FPS</button>
              ))}
            </div>
          </section>

          <section className="inspector-section audio-section">
            <div className="field-heading"><label htmlFor="audio-file">AUDIO TRACK</label><span>OPTIONAL</span></div>
            <label className="upload-zone" htmlFor="audio-file">
              <span className="upload-icon"><Upload size={16} /></span>
              <span><strong>{audioFile ? audioFile.name : "Add a music track"}</strong><small>{audioFile ? "Audio is stored only in this browser session" : "MP3, WAV, M4A or other browser-supported audio"}</small></span>
              <ChevronDown size={14} className="upload-chevron" />
            </label>
            <input id="audio-file" type="file" accept="audio/*" className="visually-hidden" onChange={(event) => onAudioSelected(event.target.files?.[0])} />
            {audioFile && <button className="remove-audio" onClick={() => onAudioSelected(undefined)}>Remove track</button>}
          </section>

          <div className="inspector-bottom">
            <button className="export-full-button" onClick={handleExport} disabled={exporting}>
              {exporting ? <LoaderCircle size={16} className="spin" /> : <Download size={16} />}
              {exporting ? "Rendering..." : "Export scene"}
            </button>
            <p><Image size={12} /> Export WebM or MP4, depending on browser support.</p>
          </div>
        </aside>
      </main>

      <footer className="app-footer">
        <span>STUDIO <b>0.1.0</b></span>
        <span>Built for local church production</span>
        <span><span className="footer-status" /> NO SUBSCRIPTION REQUIRED</span>
      </footer>
    </div>
  );
}

export default App;
