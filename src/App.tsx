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
  Layers,
  Eye,
  EyeOff,
  Plus,
  Copy,
  Trash2,
  KeyRound,
  Activity,
  ArrowUp,
  ArrowDown,
  Monitor,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Save,
  FolderOpen,
  FileImage,
  Type,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Square,
  Upload,
  WandSparkles
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { DEFAULT_CONFIG, DEFAULT_LAYERS, DEFAULT_BPM } from "./types";
import type { AnimatedProperty, AspectRatio, MotionLayer, OutputQuality, SceneConfig, SceneType, StudioScene } from "./types";
import { THEMES } from "./engine/themes";
import type { BackgroundMedia } from "./engine/render";
import { drawLayeredScene, getLayerTransform, WORSHIP_PRESETS } from "./engine/layers";
import { estimateBpmFromAudio } from "./engine/audio";
import { downloadExport, exportRundown, exportScene, exportStill } from "./engine/export";
import { createProjectBlob, readProjectFile } from "./engine/project";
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

const APP_VERSION = "0.6.0";

function cloneLayers(source: MotionLayer[]): MotionLayer[] {
  return source.map((layer) => ({
    ...layer,
    tracks: layer.tracks.map((track) => ({
      ...track,
      keyframes: track.keyframes.map((frame) => ({ ...frame }))
    }))
  }));
}

function readStoredWorkspace(): { scenes: StudioScene[]; activeSceneId: string } {
  const defaultScene: StudioScene = {
    id: "scene-main",
    name: "Main scene",
    config: DEFAULT_CONFIG,
    layers: cloneLayers(DEFAULT_LAYERS),
    bpm: DEFAULT_BPM,
    beatSync: false
  };
  if (typeof window === "undefined") return { scenes: [defaultScene], activeSceneId: defaultScene.id };

  try {
    const saved = window.localStorage.getItem("studio-project-v1");
    if (!saved) return { scenes: [defaultScene], activeSceneId: defaultScene.id };
    const parsed = JSON.parse(saved) as {
      config?: Partial<SceneConfig>;
      layers?: MotionLayer[];
      bpm?: number;
      beatSync?: boolean;
      scenes?: unknown[];
      activeSceneId?: string;
    } & Partial<SceneConfig>;

    if (Array.isArray(parsed.scenes) && parsed.scenes.length > 0) {
      const usedIds = new Set<string>();
      const scenes = parsed.scenes.slice(0, 32).map((value, index): StudioScene => {
        const candidate = value && typeof value === "object" ? value as Partial<StudioScene> : {};
        let id = typeof candidate.id === "string" && candidate.id.trim() ? candidate.id.slice(0, 80) : "scene-" + (index + 1);
        while (usedIds.has(id)) id = "scene-" + (index + 1) + "-" + (usedIds.size + 1);
        usedIds.add(id);
        const config = { ...DEFAULT_CONFIG, ...(candidate.config ?? {}) };
        return {
          id,
          name: typeof candidate.name === "string" && candidate.name.trim() ? candidate.name.slice(0, 60) : "Scene " + (index + 1),
          config,
          layers: Array.isArray(candidate.layers) && candidate.layers.length ? candidate.layers : cloneLayers(DEFAULT_LAYERS),
          bpm: Math.min(220, Math.max(40, Number(candidate.bpm) || DEFAULT_BPM)),
          beatSync: candidate.beatSync === true
        };
      });
      const activeSceneId = scenes.some((scene) => scene.id === parsed.activeSceneId) ? parsed.activeSceneId as string : scenes[0].id;
      return { scenes, activeSceneId };
    }

    const config = { ...DEFAULT_CONFIG, ...(parsed.config ?? parsed) };
    const layers = Array.isArray(parsed.layers) && parsed.layers.length ? parsed.layers : cloneLayers(DEFAULT_LAYERS);
    const bpm = Math.min(220, Math.max(40, Number(parsed.bpm) || DEFAULT_BPM));
    const legacyScene: StudioScene = {
      id: "scene-main",
      name: typeof config.title === "string" && config.title.trim() ? config.title.slice(0, 60) : "Main scene",
      config,
      layers,
      bpm,
      beatSync: parsed.beatSync === true
    };
    return { scenes: [legacyScene], activeSceneId: legacyScene.id };
  } catch {
    return { scenes: [defaultScene], activeSceneId: defaultScene.id };
  }
}

function createSceneId(scenes: StudioScene[]): string {
  const stamp = Date.now().toString(36);
  let suffix = 1;
  let id = "scene-" + stamp;
  while (scenes.some((scene) => scene.id === id)) {
    suffix += 1;
    id = "scene-" + stamp + "-" + suffix;
  }
  return id;
}

function App() {
  const [initialWorkspace] = useState(() => readStoredWorkspace());
  const [sceneCollection, setSceneCollection] = useState<StudioScene[]>(initialWorkspace.scenes);
  const [activeSceneId, setActiveSceneId] = useState(initialWorkspace.activeSceneId);
  const initialScene = initialWorkspace.scenes.find((scene) => scene.id === initialWorkspace.activeSceneId) ?? initialWorkspace.scenes[0];
  const [config, setConfig] = useState<SceneConfig>(initialScene.config);
  const [layers, setLayers] = useState<MotionLayer[]>(initialScene.layers);
  const [selectedLayerId, setSelectedLayerId] = useState("layer-headline");
  const [keyframeProperty, setKeyframeProperty] = useState<AnimatedProperty>("opacity");
  const [bpm, setBpm] = useState(initialScene.bpm);
  const [beatSync, setBeatSync] = useState(initialScene.beatSync);
  const [analyzingBpm, setAnalyzingBpm] = useState(false);
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [backgroundFile, setBackgroundFile] = useState<File | null>(null);
  const [backgroundName, setBackgroundName] = useState("");
  const backgroundMediaRef = useRef<BackgroundMedia | null>(null);
  const backgroundObjectUrlRef = useRef<string | null>(null);
  const backgroundFilesBySceneRef = useRef<Record<string, File | null>>({});
  const backgroundLoadTokenRef = useRef(0);
  const projectInputRef = useRef<HTMLInputElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [notice, setNotice] = useState("");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const configRef = useRef(config);
  const layersRef = useRef(layers);
  const bpmRef = useRef(bpm);
  const beatSyncRef = useRef(beatSync);
  const playheadRef = useRef(playhead);
  const playingRef = useRef(false);
  const startedAtRef = useRef(0);

  configRef.current = config;
  layersRef.current = layers;
  bpmRef.current = bpm;
  beatSyncRef.current = beatSync;
  playheadRef.current = playhead;

  useEffect(() => () => {
    if (backgroundObjectUrlRef.current) URL.revokeObjectURL(backgroundObjectUrlRef.current);
  }, []);

  useEffect(() => {
    try {
      const active = sceneCollection.find((scene) => scene.id === activeSceneId);
      const persistedScenes = sceneCollection.map((scene) => scene.id === activeSceneId
        ? { ...scene, config, layers, bpm, beatSync }
        : scene);
      window.localStorage.setItem("studio-project-v1", JSON.stringify({
        config,
        layers,
        bpm,
        beatSync,
        scenes: persistedScenes,
        activeSceneId
      }));
      void active;
    } catch {
      setNotice("Browserul nu a putut salva automat setările locale.");
    }
  }, [config, layers, bpm, beatSync, sceneCollection, activeSceneId]);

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
          if (backgroundMediaRef.current instanceof HTMLVideoElement) backgroundMediaRef.current.pause();
          setPlayhead(configRef.current.durationSeconds);
        }
      }

      const canvas = canvasRef.current;
      const context = canvas?.getContext("2d");
      if (canvas && context) {
        drawLayeredScene(context, configRef.current, layersRef.current, playheadRef.current, canvas.width, canvas.height, backgroundMediaRef.current, bpmRef.current, beatSyncRef.current);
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
    if (backgroundMediaRef.current instanceof HTMLVideoElement) backgroundMediaRef.current.pause();
    setPlayhead(0);
    playheadRef.current = 0;
    playingRef.current = false;
    setPlaying(false);
  };

  const togglePlayback = () => {
    const video = backgroundMediaRef.current instanceof HTMLVideoElement ? backgroundMediaRef.current : null;
    if (playingRef.current) {
      playingRef.current = false;
      setPlaying(false);
      if (video) video.pause();
      return;
    }
    const currentTime = playheadRef.current >= config.durationSeconds ? 0 : playheadRef.current;
    playheadRef.current = currentTime;
    setPlayhead(currentTime);
    startedAtRef.current = performance.now() - currentTime * 1000;
    playingRef.current = true;
    setPlaying(true);
    if (video) void video.play().catch(() => setNotice("Browserul nu a putut porni videoclipul de fundal."));
  };

  const resetPlayback = () => {
    playingRef.current = false;
    setPlaying(false);
    playheadRef.current = 0;
    setPlayhead(0);
    if (backgroundMediaRef.current instanceof HTMLVideoElement) {
      backgroundMediaRef.current.pause();
      backgroundMediaRef.current.currentTime = 0;
    }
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
        backgroundMedia: backgroundMediaRef.current,
        layers,
        bpm,
        beatSync,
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

  const handleExportRundown = async () => {
    if (exporting) return;
    const scenes = getProjectScenes();
    playingRef.current = false;
    setPlaying(false);
    if (backgroundMediaRef.current instanceof HTMLVideoElement) backgroundMediaRef.current.pause();
    setExporting(true);
    setExportProgress(0);
    setNotice("Pregătesc rundown-ul și fundalurile locale…");

    try {
      const result = await exportRundown({
        scenes,
        audioFile,
        onProgress: (progress) => setExportProgress(progress),
        onSceneChange: (index, total, name) => setNotice("Se exportă scena " + (index + 1) + "/" + total + ": " + name)
      });
      downloadExport(result.blob, result.extension, "service-rundown");
      setNotice("Rundown exportat: " + scenes.length + " scene într-un singur fișier " + result.extension.toUpperCase() + ".");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Exportul rundown-ului a eșuat.");
    } finally {
      setExporting(false);
    }
  };

  const onAudioSelected = (file?: File) => {
    setAudioFile(file ?? null);
    setNotice(file ? "Piesa a fost adăugată local. Va fi inclusă în următorul export." : "Piesa audio a fost eliminată.");
  };

  const clearBackgroundMedia = (sceneId = activeSceneId, forceCurrent = false) => {
    delete backgroundFilesBySceneRef.current[sceneId];
    if (!forceCurrent && sceneId !== activeSceneId) return;
    backgroundLoadTokenRef.current += 1;
    if (backgroundMediaRef.current instanceof HTMLVideoElement) backgroundMediaRef.current.pause();
    if (backgroundObjectUrlRef.current) URL.revokeObjectURL(backgroundObjectUrlRef.current);
    backgroundObjectUrlRef.current = null;
    backgroundMediaRef.current = null;
    setBackgroundFile(null);
    setBackgroundName("");
    setNotice("Fundalul media a fost eliminat.");
  };

  const onBackgroundSelected = async (file?: File, sceneId = activeSceneId) => {
    if (!file) return;
    if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
      setNotice("Alege o imagine sau un videoclip.");
      return;
    }
    if (file.size === 0) {
      setNotice("Fișierul media este gol.");
      return;
    }
    if (file.size > 150 * 1024 * 1024) {
      setNotice("Fișierul depășește limita locală de 150 MB pentru fundal.");
      return;
    }

    backgroundFilesBySceneRef.current[sceneId] = file;
    const loadToken = ++backgroundLoadTokenRef.current;
    if (backgroundMediaRef.current instanceof HTMLVideoElement) backgroundMediaRef.current.pause();
    if (backgroundObjectUrlRef.current) URL.revokeObjectURL(backgroundObjectUrlRef.current);
    const objectUrl = URL.createObjectURL(file);
    backgroundObjectUrlRef.current = objectUrl;
    setBackgroundFile(file);
    setBackgroundName(file.name);
    backgroundMediaRef.current = null;
    setNotice("Se încarcă fundalul local…");

    if (file.type.startsWith("image/")) {
      const image = new window.Image();
      image.onload = () => {
        if (loadToken !== backgroundLoadTokenRef.current) return;
        backgroundMediaRef.current = image;
        setNotice("Imaginea de fundal este pregătită.");
      };
      image.onerror = () => {
        if (loadToken !== backgroundLoadTokenRef.current) return;
        if (backgroundFilesBySceneRef.current[sceneId] === file) delete backgroundFilesBySceneRef.current[sceneId];
        backgroundMediaRef.current = null;
        setBackgroundFile(null);
        setBackgroundName("");
        if (backgroundObjectUrlRef.current === objectUrl) {
          URL.revokeObjectURL(objectUrl);
          backgroundObjectUrlRef.current = null;
        }
        setNotice("Imaginea nu a putut fi decodificată.");
      };
      image.src = objectUrl;
      return;
    }

    const video = document.createElement("video");
    video.src = objectUrl;
    video.loop = true;
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onloadeddata = () => {
      if (loadToken !== backgroundLoadTokenRef.current) return;
      backgroundMediaRef.current = video;
      setNotice("Videoclipul de fundal este pregătit. Audio-ul video este dezactivat; folosește pista audio separată.");
      if (playingRef.current) void video.play().catch(() => undefined);
    };
    video.onerror = () => {
      if (loadToken !== backgroundLoadTokenRef.current) return;
      if (backgroundFilesBySceneRef.current[sceneId] === file) delete backgroundFilesBySceneRef.current[sceneId];
      backgroundMediaRef.current = null;
      setBackgroundFile(null);
      setBackgroundName("");
      if (backgroundObjectUrlRef.current === objectUrl) {
        URL.revokeObjectURL(objectUrl);
        backgroundObjectUrlRef.current = null;
      }
      setNotice("Videoclipul nu a putut fi decodificat de browser.");
    };
    video.load();
  };

  const snapshotCurrentScene = (): StudioScene => ({
    id: activeSceneId,
    name: sceneCollection.find((scene) => scene.id === activeSceneId)?.name ?? "Scene",
    config,
    layers,
    bpm,
    beatSync
  });

  const applySceneSnapshot = (scene: StudioScene, nextCollection: StudioScene[]) => {
    setSceneCollection(nextCollection);
    setActiveSceneId(scene.id);
    setConfig(scene.config);
    setLayers(scene.layers);
    setBpm(scene.bpm);
    setBeatSync(scene.beatSync);
    setSelectedLayerId(scene.layers.find((layer) => layer.role === "headline")?.id ?? scene.layers[0]?.id ?? "");
    setPlayhead(0);
    playheadRef.current = 0;
    playingRef.current = false;
    setPlaying(false);
    const background = backgroundFilesBySceneRef.current[scene.id];
    if (background) void onBackgroundSelected(background, scene.id);
    else clearBackgroundMedia(scene.id, true);
    setNotice("Scena „" + scene.name + "” a fost activată.");
  };

  const activateScene = (sceneId: string) => {
    if (sceneId === activeSceneId) return;
    const current = snapshotCurrentScene();
    const nextCollection = sceneCollection.map((scene) => scene.id === activeSceneId ? current : scene);
    const target = nextCollection.find((scene) => scene.id === sceneId);
    if (target) applySceneSnapshot(target, nextCollection);
  };

  const addScene = () => {
    if (sceneCollection.length >= 32) {
      setNotice("Un rundown poate conține maximum 32 de scene.");
      return;
    }
    const current = snapshotCurrentScene();
    const nextCollection = sceneCollection.map((scene) => scene.id === activeSceneId ? current : scene);
    const scene: StudioScene = {
      id: createSceneId(nextCollection),
      name: "Scena nouă " + (nextCollection.length + 1),
      config: { ...DEFAULT_CONFIG },
      layers: cloneLayers(DEFAULT_LAYERS),
      bpm: DEFAULT_BPM,
      beatSync: false
    };
    applySceneSnapshot(scene, [...nextCollection, scene]);
  };

  const duplicateScene = () => {
    if (sceneCollection.length >= 32) {
      setNotice("Un rundown poate conține maximum 32 de scene.");
      return;
    }
    const current = snapshotCurrentScene();
    const nextCollection = sceneCollection.map((scene) => scene.id === activeSceneId ? current : scene);
    const duplicate: StudioScene = {
      ...current,
      id: createSceneId(nextCollection),
      name: (current.name + " — copie").slice(0, 60),
      layers: cloneLayers(current.layers)
    };
    const background = backgroundFilesBySceneRef.current[activeSceneId];
    if (background) backgroundFilesBySceneRef.current[duplicate.id] = background;
    applySceneSnapshot(duplicate, [...nextCollection, duplicate]);
  };

  const deleteScene = () => {
    if (sceneCollection.length <= 1) {
      setNotice("Păstrează cel puțin o scenă în rundown.");
      return;
    }
    const current = snapshotCurrentScene();
    const nextCollection = sceneCollection.map((scene) => scene.id === activeSceneId ? current : scene);
    const activeIndex = nextCollection.findIndex((scene) => scene.id === activeSceneId);
    const remaining = nextCollection.filter((scene) => scene.id !== activeSceneId);
    delete backgroundFilesBySceneRef.current[activeSceneId];
    const target = remaining[Math.min(activeIndex, remaining.length - 1)];
    applySceneSnapshot(target, remaining);
  };

  const moveScene = (sceneId: string, direction: -1 | 1) => {
    const current = snapshotCurrentScene();
    const nextCollection = sceneCollection.map((scene) => scene.id === activeSceneId ? current : scene);
    const index = nextCollection.findIndex((scene) => scene.id === sceneId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= nextCollection.length) return;
    [nextCollection[index], nextCollection[target]] = [nextCollection[target], nextCollection[index]];
    setSceneCollection(nextCollection);
  };

  const renameScene = (sceneId: string, name: string) => {
    setSceneCollection((current) => current.map((scene) => scene.id === sceneId
      ? { ...scene, name: name.slice(0, 60) }
      : scene));
  };

  const getProjectScenes = () => {
    const current = snapshotCurrentScene();
    return sceneCollection.map((scene) => {
      const snapshot = scene.id === activeSceneId ? current : scene;
      return { ...snapshot, backgroundFile: backgroundFilesBySceneRef.current[scene.id] ?? null };
    });
  };

  const handleExportPng = async () => {
    playingRef.current = false;
    setPlaying(false);
    if (backgroundMediaRef.current instanceof HTMLVideoElement) backgroundMediaRef.current.pause();
    try {
      const blob = await exportStill(config, playheadRef.current, backgroundMediaRef.current, layers, bpm, beatSync);
      downloadExport(blob, "png", config.title);
      setNotice("Cadru PNG exportat la rezoluția aleasă.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Exportul PNG a eșuat.");
    }
  };

  const handleSaveProject = async () => {
    try {
      const scenes = getProjectScenes();
      const result = await createProjectBlob(config, backgroundFile, layers, bpm, beatSync, scenes, activeSceneId);
      downloadExport(result.blob, "studio.json", config.title);
      if (result.mediaOmittedCount > 0) {
        setNotice("Proiect salvat cu " + scenes.length + " scene. " + result.mediaOmittedCount + " fundal(uri) nu au fost încorporate din cauza limitei totale de 25 MB; păstrează fișierele originale.");
      } else {
        setNotice("Rundown salvat: " + scenes.length + " scene, cu setările și fundalurile disponibile.");
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Salvarea proiectului a eșuat.");
    }
  };

  const handleLoadProject = async (file?: File) => {
    if (!file) return;
    try {
      const loaded = await readProjectFile(file);
      const active = loaded.scenes.find((scene) => scene.id === loaded.activeSceneId) ?? loaded.scenes[0];
      const nextFiles: Record<string, File | null> = {};
      for (const scene of loaded.scenes) nextFiles[scene.id] = scene.backgroundFile;
      backgroundFilesBySceneRef.current = nextFiles;
      setSceneCollection(loaded.scenes.map(({ backgroundFile: _backgroundFile, ...scene }) => scene));
      setActiveSceneId(active.id);
      setConfig(active.config);
      setLayers(active.layers);
      setSelectedLayerId(active.layers.find((layer) => layer.role === "headline")?.id ?? active.layers[0]?.id ?? "");
      setBpm(active.bpm);
      setBeatSync(active.beatSync);
      setAudioFile(null);
      if (active.backgroundFile) {
        await onBackgroundSelected(active.backgroundFile, active.id);
      } else {
        clearBackgroundMedia(active.id, true);
      }
      resetPlayback();
      setNotice("Rundown încărcat: " + loaded.scenes.length + " scene.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Fișierul de proiect nu a putut fi încărcat.");
    }
  };

  const selectedLayer = layers.find((layer) => layer.id === selectedLayerId) ?? layers[0];
  const selectedLayerTransform = selectedLayer
    ? getLayerTransform(selectedLayer, playhead, bpm, false)
    : null;

  const updateLayer = (id: string, patch: Partial<MotionLayer>) => {
    const animatedProperties: AnimatedProperty[] = ["x", "y", "scale", "opacity", "rotation"];
    const animatedProperty = animatedProperties.find((property) => typeof patch[property] === "number");
    setLayers((current) => current.map((layer) => {
      if (layer.id !== id || layer.locked) return layer;
      const next: MotionLayer = { ...layer, ...patch };

      if (typeof patch.startAt === "number" && next.startAt > next.endAt) next.endAt = next.startAt;
      if (typeof patch.endAt === "number" && next.endAt < next.startAt) next.startAt = next.endAt;

      if (animatedProperty && layer.tracks.some((track) => track.property === animatedProperty)) {
        const value = Number(patch[animatedProperty]);
        const time = Math.max(0, Math.min(configRef.current.durationSeconds, playheadRef.current));
        next.tracks = layer.tracks.map((track) => {
          if (track.property !== animatedProperty) return track;
          const existing = track.keyframes.find((frame) => Math.abs(frame.time - time) < 0.02);
          const frame = {
            id: existing?.id ?? "kf-" + Date.now().toString(36),
            time,
            value,
            easing: existing?.easing ?? "ease-in-out" as const
          };
          return {
            ...track,
            keyframes: [...track.keyframes.filter((item) => Math.abs(item.time - time) >= 0.02), frame]
              .sort((a, b) => a.time - b.time)
          };
        });
      }
      return next;
    }));
  };

  const addCustomLayer = () => {
    const id = "custom-" + Date.now().toString(36);
    const layer: MotionLayer = {
      id,
      name: "Text layer " + (layers.filter((item) => item.role === "custom").length + 1),
      role: "custom",
      visible: true,
      locked: false,
      opacity: 1,
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      startAt: 0,
      endAt: config.durationSeconds,
      content: "TEXT NOU",
      color: "#ffffff",
      beatPulse: false,
      tracks: []
    };
    setLayers((current) => [...current, layer]);
    setSelectedLayerId(id);
    setNotice("Layer text nou adăugat.");
  };

  const deleteSelectedLayer = () => {
    if (!selectedLayer || selectedLayer.role === "background") return;
    setLayers((current) => current.filter((layer) => layer.id !== selectedLayer.id));
    const fallback = layers.find((layer) => layer.id !== selectedLayer.id);
    setSelectedLayerId(fallback?.id ?? "layer-headline");
  };

  const moveLayer = (id: string, direction: -1 | 1) => {
    setLayers((current) => {
      const index = current.findIndex((layer) => layer.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const addKeyframeAtPlayhead = () => {
    if (!selectedLayer || selectedLayer.locked) return;
    const transform = getLayerTransform(selectedLayer, playheadRef.current, bpm, false);
    const value = transform[keyframeProperty];
    const frame = {
      id: "kf-" + Date.now().toString(36),
      time: Number(playheadRef.current.toFixed(2)),
      value,
      easing: "ease-in-out" as const
    };
    setLayers((current) => current.map((layer) => {
      if (layer.id !== selectedLayer.id) return layer;
      const existing = layer.tracks.find((track) => track.property === keyframeProperty);
      if (!existing) return { ...layer, tracks: [...layer.tracks, { property: keyframeProperty, keyframes: [frame] }] };
      const otherTracks = layer.tracks.filter((track) => track.property !== keyframeProperty);
      const nextTrack = {
        ...existing,
        keyframes: [...existing.keyframes.filter((key) => Math.abs(key.time - frame.time) > 0.02), frame].sort((a, b) => a.time - b.time)
      };
      return { ...layer, tracks: [...otherTracks, nextTrack] };
    }));
    setNotice("Keyframe adăugat la " + formatTime(playheadRef.current) + ".");
  };

  const removeKeyframeAtPlayhead = () => {
    if (!selectedLayer) return;
    setLayers((current) => current.map((layer) => layer.id !== selectedLayer.id ? layer : ({
      ...layer,
      tracks: layer.tracks
        .map((track) => ({ ...track, keyframes: track.keyframes.filter((frame) => Math.abs(frame.time - playheadRef.current) > 0.35) }))
        .filter((track) => track.keyframes.length > 0)
    })));
    setNotice("Keyframe-ul din apropierea cursorului a fost eliminat.");
  };

  const handleEstimateBpm = async () => {
    if (!audioFile || analyzingBpm) return;
    setAnalyzingBpm(true);
    setNotice("Analizez local pulsul piesei audio…");
    try {
      const detected = await estimateBpmFromAudio(audioFile);
      setBpm(detected);
      setBeatSync(true);
      setNotice("Tempo estimat: " + detected + " BPM. Sincronizarea pe beat este activată.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Analiza BPM nu a reușit.");
    } finally {
      setAnalyzingBpm(false);
    }
  };

  const applyWorshipPreset = (presetId: string) => {
    const preset = WORSHIP_PRESETS.find((item) => item.id === presetId);
    if (!preset) return;
    updateConfig({ type: "worship", theme: preset.theme, motionPreset: preset.motion, backgroundDim: preset.dim });
    setBpm(preset.bpm);
    setBeatSync(true);
    setNotice("Preset " + preset.name + " aplicat. Ajustează BPM-ul după piesă.");
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("input, textarea, select, button, a, [contenteditable='true']")) return;
      if (event.repeat) return;

      const key = event.key.toLowerCase();
      const modifier = event.metaKey || event.ctrlKey;
      if (modifier && key === "s") {
        event.preventDefault();
        void handleSaveProject();
      } else if (modifier && key === "o") {
        event.preventDefault();
        projectInputRef.current?.click();
      } else if (modifier && key === "e") {
        event.preventDefault();
        void handleExportRundown();
      } else if (!modifier && event.code === "Space" && !exporting) {
        event.preventDefault();
        togglePlayback();
      } else if (key === "escape" && playingRef.current) {
        resetPlayback();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [config, layers, bpm, beatSync, sceneCollection, activeSceneId, backgroundFile, exporting, audioFile]);

  const activeScene = sceneCollection.find((scene) => scene.id === activeSceneId) ?? sceneCollection[0];
  const activeSceneIndex = sceneCollection.findIndex((scene) => scene.id === activeSceneId);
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
          <button className="top-reset" onClick={() => projectInputRef.current?.click()} title="Încarcă proiect JSON (⌘/Ctrl+O)">
            <FolderOpen size={15} /> Open
          </button>
          <button className="top-reset" onClick={handleSaveProject} title="Salvează rundown (⌘/Ctrl+S)">
            <Save size={15} /> Save
          </button>
          <button className="top-reset" onClick={handleExportPng} title="Exportă cadrul curent ca PNG">
            <FileImage size={15} /> PNG
          </button>
          <button className="export-button" onClick={handleExportRundown} disabled={exporting} title="Exportă întregul rundown (⌘/Ctrl+E)">
            {exporting ? <LoaderCircle className="spin" size={16} /> : <Download size={16} />}
            {exporting ? "Export..." : "Export rundown"}
          </button>
          <input
            ref={projectInputRef}
            type="file"
            accept="application/json,.json"
            className="visually-hidden"
            onChange={(event) => {
              void handleLoadProject(event.target.files?.[0]);
              event.currentTarget.value = "";
            }}
          />
        </div>
      </header>

      <main className="studio-layout">
        <aside className="left-panel">
          <div className="panel-kicker">WORKSPACE</div>
          <div className="project-card">
            <div className="project-icon"><WandSparkles size={17} /></div>
            <div className="project-info">
              <strong>{activeScene?.name ?? "Service rundown"}</strong>
              <span>{sceneCollection.length} scene{sceneCollection.length === 1 ? "" : "s"} · local session</span>
            </div>
            <span className="saved-pill"><span /> Ready</span>
          </div>

          <div className="section-heading">SERVICE RUNDOWN <span>{sceneCollection.length}/32</span></div>
          <div className="scene-tools">
            <button title="Adaugă scenă" onClick={addScene} disabled={sceneCollection.length >= 32}><Plus size={13} /> Add</button>
            <button title="Duplică scena activă" onClick={duplicateScene} disabled={sceneCollection.length >= 32}><Copy size={13} /> Copy</button>
            <button title="Șterge scena activă" onClick={deleteScene} disabled={sceneCollection.length <= 1}><Trash2 size={13} /> Delete</button>
          </div>
          <div className="scene-collection-list" aria-label="Ordinea scenelor">
            {sceneCollection.map((scene, index) => (
              <div className={"scene-collection-row " + (scene.id === activeSceneId ? "selected" : "")} key={scene.id}>
                <button className="scene-collection-select" onClick={() => activateScene(scene.id)}>
                  <span className="scene-collection-index">{String(index + 1).padStart(2, "0")}</span>
                  <span className="scene-collection-copy">
                    <strong>{scene.name}</strong>
                    <small>{sceneOptions.find((option) => option.type === scene.config.type)?.label} · {formatTime(scene.config.durationSeconds)}</small>
                  </span>
                </button>
                <span className="scene-collection-order">
                  <button title="Mută scena în sus" disabled={index === 0} onClick={() => moveScene(scene.id, -1)}><ArrowUp size={11} /></button>
                  <button title="Mută scena în jos" disabled={index === sceneCollection.length - 1} onClick={() => moveScene(scene.id, 1)}><ArrowDown size={11} /></button>
                </span>
              </div>
            ))}
          </div>
          {activeScene && (
            <input
              className="scene-name-input"
              aria-label="Numele scenei active"
              value={activeScene.name}
              maxLength={60}
              onChange={(event) => renameScene(activeScene.id, event.target.value)}
              placeholder="Numele scenei"
            />
          )}

          <div className="section-heading scene-type-heading">SCENE TYPE <span>{String(activeSceneIndex + 1).padStart(2, "0")}</span></div>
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
            <div className="version-line"><span>STUDIO</span><span>v{APP_VERSION}</span></div>
            <span className="privacy-line"><span className="privacy-dot" /> Nothing leaves this device</span>
          </div>
        </aside>

        <section className="workspace">
          <div className="workspace-header">
            <div>
              <div className="breadcrumb">SCENE {String(activeSceneIndex + 1).padStart(2, "0")} <span>/</span> {sceneOptions.find((item) => item.type === config.type)?.label.toUpperCase()}</div>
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
                  if (backgroundMediaRef.current instanceof HTMLVideoElement) backgroundMediaRef.current.pause();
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

          <section className="layers-dock">
            <div className="layers-dock-header">
              <div className="layers-title"><Layers size={15} /><strong>Layers & keyframes</strong><span>{layers.length} LAYERS</span></div>
              <button className="small-action primary-small" onClick={addCustomLayer}><Plus size={13} /> Add text</button>
            </div>
            <div className="layer-list">
              {[...layers].reverse().map((layer, displayIndex) => {
                const frameCount = layer.tracks.reduce((total, track) => total + track.keyframes.length, 0);
                return (
                  <div className={"layer-row " + (selectedLayerId === layer.id ? "selected" : "")} key={layer.id}>
                    <button className="layer-select" onClick={() => setSelectedLayerId(layer.id)}>
                      <span className="layer-order">{String(displayIndex + 1).padStart(2, "0")}</span>
                      <span className="layer-name">{layer.name}</span>
                      <span className="layer-role">{layer.role}</span>
                    </button>
                    <div className="layer-timeline" title={frameCount + " keyframes"}>
                      <span className="layer-range" style={{
                        left: (layer.startAt / config.durationSeconds * 100) + "%",
                        width: (Math.max(0, layer.endAt - layer.startAt) / config.durationSeconds * 100) + "%"
                      }} />
                      {beatSync && Array.from({ length: Math.ceil(Math.ceil(config.durationSeconds / (240 / bpm)) / Math.ceil(Math.ceil(config.durationSeconds / (240 / bpm)) / 32)) }, (_, bar) => (
                        <span
                          key={layer.id + "-bar-" + bar}
                          className="beat-grid-marker"
                          style={{ left: (bar * Math.ceil(Math.ceil(config.durationSeconds / (240 / bpm)) / 32) * (240 / bpm) / config.durationSeconds * 100) + "%" }}
                        />
                      ))}
                      <span className="timeline-playhead" style={{ left: (playhead / config.durationSeconds * 100) + "%" }} />
                      {layer.tracks.flatMap((track) => track.keyframes.map((frame) => (
                        <button
                          key={layer.id + "-" + track.property + "-" + frame.id}
                          className="keyframe-marker"
                          style={{ left: (frame.time / config.durationSeconds * 100) + "%" }}
                          title={track.property + " · " + formatTime(frame.time)}
                          onClick={() => {
                            playingRef.current = false;
                            setPlaying(false);
                            if (backgroundMediaRef.current instanceof HTMLVideoElement) backgroundMediaRef.current.pause();
                            playheadRef.current = frame.time;
                            setPlayhead(frame.time);
                          }}
                        />
                      )))}
                    </div>
                    <button className="layer-visibility" title={layer.visible ? "Hide layer" : "Show layer"} onClick={() => setLayers((current) => current.map((item) => item.id === layer.id ? { ...item, visible: !item.visible } : item))}>
                      {layer.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                    </button>
                    <button className="layer-order-button" title="Move up" disabled={displayIndex === 0} onClick={() => moveLayer(layer.id, 1)}><ArrowUp size={13} /></button>
                    <button className="layer-order-button" title="Move down" disabled={displayIndex === layers.length - 1} onClick={() => moveLayer(layer.id, -1)}><ArrowDown size={13} /></button>
                  </div>
                );
              })}
            </div>
            {selectedLayer && selectedLayerTransform && (
              <div className="keyframe-editor">
                <div className="keyframe-editor-title">
                  <div><KeyRound size={14} /><strong>{selectedLayer.name}</strong></div>
                  <span>{selectedLayer.tracks.reduce((total, track) => total + track.keyframes.length, 0)} KEYFRAMES</span>
                </div>
                <div className="keyframe-tools">
                  <select className="text-input keyframe-property" value={keyframeProperty} onChange={(event) => setKeyframeProperty(event.target.value as AnimatedProperty)}>
                    <option value="opacity">Opacity</option>
                    <option value="x">Position X</option>
                    <option value="y">Position Y</option>
                    <option value="scale">Scale</option>
                    <option value="rotation">Rotation</option>
                  </select>
                  <button className="small-action primary-small" onClick={addKeyframeAtPlayhead} disabled={selectedLayer.locked}>
                    <Plus size={13} /> Keyframe at {formatTime(playhead)}
                  </button>
                  <button className="small-action" onClick={removeKeyframeAtPlayhead} disabled={selectedLayer.locked}>
                    <Trash2 size={13} /> Remove
                  </button>
                </div>
                <div className="keyframe-fields">
                  {selectedLayer.role === "custom" && (
                    <>
                      <label className="layer-field custom-content-field">
                        <span>TEXT CONTENT</span>
                        <input className="text-input" value={selectedLayer.content} maxLength={500} disabled={selectedLayer.locked} onChange={(event) => updateLayer(selectedLayer.id, { content: event.target.value })} />
                      </label>
                      <label className="layer-field custom-content-field">
                        <span>TEXT COLOR</span>
                        <input className="text-input custom-color" type="color" value={selectedLayer.color} disabled={selectedLayer.locked} onChange={(event) => updateLayer(selectedLayer.id, { color: event.target.value })} />
                      </label>
                    </>
                  )}
                  <label className="layer-field">
                    <span>POSITION X · {Math.round(selectedLayerTransform.x)}%</span>
                    <input type="range" min="-45" max="45" value={selectedLayerTransform.x} disabled={selectedLayer.locked} onChange={(event) => updateLayer(selectedLayer.id, { x: Number(event.target.value) })} />
                  </label>
                  <label className="layer-field">
                    <span>POSITION Y · {Math.round(selectedLayerTransform.y)}%</span>
                    <input type="range" min="-45" max="45" value={selectedLayerTransform.y} disabled={selectedLayer.locked} onChange={(event) => updateLayer(selectedLayer.id, { y: Number(event.target.value) })} />
                  </label>
                  <label className="layer-field">
                    <span>SCALE · {Math.round(selectedLayerTransform.scale * 100)}%</span>
                    <input type="range" min="50" max="200" value={Math.round(selectedLayerTransform.scale * 100)} disabled={selectedLayer.locked} onChange={(event) => updateLayer(selectedLayer.id, { scale: Number(event.target.value) / 100 })} />
                  </label>
                  <label className="layer-field">
                    <span>OPACITY · {Math.round(selectedLayerTransform.opacity * 100)}%</span>
                    <input type="range" min="0" max="100" value={Math.round(selectedLayerTransform.opacity * 100)} disabled={selectedLayer.locked} onChange={(event) => updateLayer(selectedLayer.id, { opacity: Number(event.target.value) / 100 })} />
                  </label>
                  <label className="layer-field">
                    <span>ROTATION · {Math.round(selectedLayerTransform.rotation)}°</span>
                    <input type="range" min="-180" max="180" value={selectedLayerTransform.rotation} disabled={selectedLayer.locked} onChange={(event) => updateLayer(selectedLayer.id, { rotation: Number(event.target.value) })} />
                  </label>
                  <label className="layer-field">
                    <span>START · {formatTime(selectedLayer.startAt)}</span>
                    <input type="range" min="0" max={config.durationSeconds} value={Math.min(config.durationSeconds, selectedLayer.startAt)} disabled={selectedLayer.locked} onChange={(event) => updateLayer(selectedLayer.id, { startAt: Number(event.target.value) })} />
                  </label>
                  <label className="layer-field">
                    <span>END · {formatTime(selectedLayer.endAt)}</span>
                    <input type="range" min="0" max={config.durationSeconds} value={Math.min(config.durationSeconds, selectedLayer.endAt)} disabled={selectedLayer.locked} onChange={(event) => updateLayer(selectedLayer.id, { endAt: Number(event.target.value) })} />
                  </label>
                  <label className="layer-field beat-toggle">
                    <input type="checkbox" checked={selectedLayer.beatPulse} disabled={selectedLayer.locked} onChange={(event) => updateLayer(selectedLayer.id, { beatPulse: event.target.checked })} />
                    <span>Pulse on beat</span>
                  </label>
                  <button className="small-action delete-layer" onClick={deleteSelectedLayer} disabled={selectedLayer.role === "background"}><Trash2 size={13} /> Delete layer</button>
                </div>
              </div>
            )}
          </section>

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
            <span>SPACE Play · ESC Stop · ⌘/Ctrl+S Save</span>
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

          <section className="inspector-section">
            <div className="field-heading"><label htmlFor="background-file">BACKGROUND MEDIA</label><span>LOCAL FILE</span></div>
            <label className="upload-zone" htmlFor="background-file">
              <span className="upload-icon"><Image size={16} /></span>
              <span><strong>{backgroundName || "Add image or video"}</strong><small>{backgroundFile ? "Cover crop · local playback" : "JPG, PNG, WebP, MP4, MOV or WebM · max 150 MB"}</small></span>
              <Upload size={14} className="upload-chevron" />
            </label>
            <input id="background-file" type="file" accept="image/*,video/*" className="visually-hidden" onChange={(event) => {
              void onBackgroundSelected(event.target.files?.[0]);
              event.currentTarget.value = "";
            }} />
            {backgroundFile && <button className="remove-audio" onClick={() => clearBackgroundMedia()}>Remove background</button>}
            <div className="field-heading field-gap"><label htmlFor="background-dim">BACKGROUND DIM</label><span>{config.backgroundDim}%</span></div>
            <input id="background-dim" className="range-input" type="range" min="0" max="80" step="5" value={config.backgroundDim} onChange={(event) => updateConfig({ backgroundDim: Number(event.target.value) })} />
          </section>

          <section className="inspector-section">
            <div className="field-heading"><label>TYPOGRAPHY</label><span><Type size={11} /></span></div>
            <div className="field-heading"><label htmlFor="font-family">FONT FAMILY</label></div>
            <select id="font-family" className="text-input" value={config.fontFamily} onChange={(event) => updateConfig({ fontFamily: event.target.value as SceneConfig["fontFamily"] })}>
              <option value="sans">Modern sans</option>
              <option value="serif">Editorial serif</option>
            </select>
            <div className="field-heading field-gap"><label htmlFor="title-scale">TITLE SCALE</label><span>{Math.round(config.titleScale * 100)}%</span></div>
            <input id="title-scale" className="range-input" type="range" min="60" max="140" step="5" value={Math.round(config.titleScale * 100)} onChange={(event) => updateConfig({ titleScale: Number(event.target.value) / 100 })} />
            <div className="field-heading field-gap"><label>ALIGNMENT</label></div>
            <div className="segmented three-way">
              {(["left", "center", "right"] as const).map((alignment) => (
                <button key={alignment} className={config.titleAlign === alignment ? "active" : ""} onClick={() => updateConfig({ titleAlign: alignment })}>{alignment.toUpperCase()}</button>
              ))}
            </div>
            <div className="field-heading field-gap"><label htmlFor="title-offset">VERTICAL POSITION</label><span>{config.titleOffsetY > 0 ? "+" : ""}{config.titleOffsetY}%</span></div>
            <input id="title-offset" className="range-input" type="range" min="-15" max="15" step="1" value={config.titleOffsetY} onChange={(event) => updateConfig({ titleOffsetY: Number(event.target.value) })} />
          </section>

          <section className="inspector-section">
            <div className="field-heading"><label>MOTION PRESET</label><span>PROCEDURAL</span></div>
            <div className="theme-grid motion-grid">
              {([
                ["ambient", "Ambient"],
                ["waves", "Waves"],
                ["particles", "Particles"]
              ] as const).map(([preset, label]) => (
                <button key={preset} className={"theme-option " + (config.motionPreset === preset ? "selected" : "")} onClick={() => updateConfig({ motionPreset: preset })}>
                  <span>{label}</span>
                  {config.motionPreset === preset && <Check size={12} className="theme-check" />}
                </button>
              ))}
            </div>
            <div className="field-heading field-gap"><label>WORSHIP LOOKS</label><span>4 PRESETS</span></div>
            <div className="worship-presets">
              {WORSHIP_PRESETS.map((preset) => (
                <button key={preset.id} className={"worship-preset " + (config.type === "worship" && config.theme === preset.theme && config.motionPreset === preset.motion ? "selected" : "")} onClick={() => applyWorshipPreset(preset.id)} title={preset.description}>
                  <span className={"preset-orb preset-" + preset.id} />
                  <span><strong>{preset.name}</strong><small>{preset.bpm} BPM starting point</small></span>
                </button>
              ))}
            </div>
            <div className="bpm-panel">
              <div className="field-heading"><label htmlFor="bpm-input">MUSIC TEMPO</label><span>BPM</span></div>
              <input id="bpm-input" className="text-input bpm-input" type="number" min="40" max="220" step="1" value={bpm} onChange={(event) => setBpm(Math.min(220, Math.max(40, Number(event.target.value) || 40)))} />
              <button className="small-action bpm-detect" onClick={handleEstimateBpm} disabled={!audioFile || analyzingBpm}>
                {analyzingBpm ? <LoaderCircle size={13} className="spin" /> : <Activity size={13} />}
                {analyzingBpm ? "Analyzing..." : "Detect BPM from audio"}
              </button>
              <label className="safe-area-toggle beat-sync-toggle">
                <input type="checkbox" checked={beatSync} onChange={(event) => setBeatSync(event.target.checked)} />
                <span>Synchronize motion to beat</span>
              </label>
              <small className="bpm-hint">Local audio analysis estimates tempo from rhythm energy. Results are suggestions; verify against the track.</small>
            </div>
            <label className="safe-area-toggle">
              <input type="checkbox" checked={config.showSafeArea} onChange={(event) => updateConfig({ showSafeArea: event.target.checked })} />
              <span><ShieldCheck size={14} /> Show safe-area guides in preview</span>
            </label>
            {config.showSafeArea && (
              <div className="field-heading field-gap"><label htmlFor="safe-margin">SAFE MARGIN</label><span>{config.safeAreaMargin}%</span></div>
            )}
            {config.showSafeArea && <input id="safe-margin" className="range-input" type="range" min="3" max="15" step="1" value={config.safeAreaMargin} onChange={(event) => updateConfig({ safeAreaMargin: Number(event.target.value) })} />}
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
              {exporting ? "Rendering..." : "Export active scene"}
            </button>
            <p><Image size={12} /> Export WebM or MP4, depending on browser support.</p>
          </div>
        </aside>
      </main>

      <footer className="app-footer">
        <span>STUDIO <b>{APP_VERSION}</b></span>
        <span>Built for local church production</span>
        <span><span className="footer-status" /> NO SUBSCRIPTION REQUIRED</span>
      </footer>
    </div>
  );
}

export default App;
