import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  Film,
  FolderOpen,
  Layers,
  Loader2,
  Maximize2,
  Mic,
  Monitor,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Square,
  Subtitles,
  Type,
  Undo2,
  Upload,
  Video,
  Volume2,
  VolumeX,
  Wand2,
  Save,
  FolderInput,
  SlidersHorizontal,
  Camera,
  ChevronLeft,
  ChevronRight,
  Circle,
  Shuffle,
} from "lucide-react";
import { INTRO_TEMPLATES } from "./data/introTemplates";
import { ChromaKeyProcessor } from "./engine/chromaKeyWebGL";
import { compositeTimelineFrame, FILMORA_TRANSITIONS, SPEED_RAMP_PRESETS } from "./engine/timelineCompositor";
import { BUILTIN_SFX, synthesizeSfxBlob } from "./utils/sfxGenerator";
import ExportModal from "./components/ExportModal";
import {
  autoAlignScriptToDuration,
  buildCuesFromWords,
  estimateCueWords,
  exportCuesToSrt,
  parseSrt,
} from "./utils/subtitleUtils";
import IntroLibraryPanel from "./components/IntroLibraryPanel";
import MultiTrackTimeline from "./components/MultiTrackTimeline";
import InspectorPanel from "./components/InspectorPanel";
import SubtitleEditorPanel from "./components/SubtitleEditorPanel";
import VoiceStudioPanel from "./components/VoiceStudioPanel";
import LicenseUpdateModal from "./components/LicenseUpdateModal";
import TopStatusBar from "./components/TopStatusBar";

function base64ToBlob(b64, mime = "audio/mpeg") {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

const INITIAL_CLIPS = [
  {
    id: "intro-default-1",
    track: "video",
    kind: "intro",
    templateId: INTRO_TEMPLATES[0].id,
    name: "Intro: Công nghệ AI Cyber",
    title: "ICTC PROCLIP STUDIO",
    subtitle: "PHẦN MỀM DỰNG PHIM & INTRO CHUYÊN NGHIỆP",
    primaryColor: "#22d3ee",
    accentColor: "#fbbf24",
    start: 0,
    duration: 4.5,
    transition: "fade",
    scale: 1,
    opacity: 1,
    x: 0.5,
    y: 0.5,
  },
];

export default function App() {
  // App Metadata, License & Auto-Update state
  const [appInfo, setAppInfo] = useState({ app_name: "ICTC Film", version: "3.0.0", github_repo: "huyictc-source/ICTC-ProClip-Studio" });
  const [license, setLicense] = useState({ status: "trial", trial_days_left: 7, machine_id: "ICTC-LOADING", can_export_hd: true });
  const [updateInfo, setUpdateInfo] = useState(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [showLicenseModal, setShowLicenseModal] = useState(false);

  // Project & NLE Timeline State
  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [leftTab, setLeftTab] = useState("intro"); // "intro" | "media" | "text" | "fx" | "subtitles"
  const [stageFX, setStageFX] = useState({ vignette: false, lightLeak: false, scanlines: false, progressBar: true, safeZone: false });
  const [beatMarkers, setBeatMarkers] = useState([]);
  const [audioDucking, setAudioDucking] = useState(true);
  const [trackStates, setTrackStates] = useState({}); // { [trackId]: { hidden, muted, locked } }
  const [magneticSnap, setMagneticSnap] = useState(true);
  const [toolMode, setToolMode] = useState("select"); // "select" (V) | "razor" (C)
  const [inPoint, setInPoint] = useState(null);
  const [outPoint, setOutPoint] = useState(null);
  const [shuttleSpeed, setShuttleSpeed] = useState(1); // J/K/L shuttle: -2, -1, 1, 2, 4
  const shuttleSpeedRef = useRef(1);
  shuttleSpeedRef.current = shuttleSpeed;
  const [waveformsMap, setWaveformsMap] = useState({}); // { [serverMediaId]: number[] }
  const [showExportModal, setShowExportModal] = useState(false);
  const [isScreenRec, setIsScreenRec] = useState(false);
  const screenRecRef = useRef(null);
  const trackStatesRef = useRef(trackStates);
  trackStatesRef.current = trackStates;
  const stageFXRef = useRef(stageFX);
  stageFXRef.current = stageFX;
  const [mediaBin, setMediaBin] = useState([]); // [{ id, serverMediaId, name, type, url, duration, width, height, file }]
  const [clips, setClips] = useState(INITIAL_CLIPS);
  const [historyPast, setHistoryPast] = useState([]);
  const [historyFuture, setHistoryFuture] = useState([]);
  const [selectedClipId, setSelectedClipId] = useState(INITIAL_CLIPS[0].id);
  const [pxPerSec, setPxPerSec] = useState(32);

  // Playback & Transport
  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState("");
  const [lastExportUrl, setLastExportUrl] = useState("");
  const [lastExportName, setLastExportName] = useState("ICTC_ProClip_Studio.mp4");
  const [volume, setVolume] = useState(0.9);
  const [muted, setMuted] = useState(false);

  // AI Voiceover (Edge-TTS) + Whisper + Subtitles
  const [ttsScript, setTtsScript] = useState(
    "Chào mừng đến với ICTC ProClip Studio. Phần mềm dựng phim chuyên nghiệp tích hợp thư viện Intro, Timeline đa track, tách phụ đề Whisper AI và xuất video MP4 tốc độ cao."
  );
  const [ttsVoice, setTtsVoice] = useState("vi-VN-NamMinhNeural");
  const [ttsRate, setTtsRate] = useState("+0%");
  const [isBusyAI, setIsBusyAI] = useState(false);
  const [isBurningSubs, setIsBurningSubs] = useState(false);
  const [isTranslatingSubs, setIsTranslatingSubs] = useState(false);
  const [dualLanguageSubs, setDualLanguageSubs] = useState(false);
  const [extraTracks, setExtraTracks] = useState([]);
  const [systemFonts, setSystemFonts] = useState(["Segoe UI", "Arial", "Roboto", "Tahoma", "Times New Roman", "Impact"]);
  const [hoverScrub, setHoverScrub] = useState(false);
  const [timelineTabs, setTimelineTabs] = useState([{ id: "main", name: "Timeline 1: Chính" }]);
  const [activeTimelineId, setActiveTimelineId] = useState("main");
  const timelineStoreRef = useRef({});
  const [layoutSizes, setLayoutSizes] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("ictc_film_layout") || "null");
      if (saved?.leftPct && saved?.rightPct && saved?.timelineH) return saved;
    } catch {}
    return { leftPct: 26, rightPct: 25, timelineH: 252 };
  });
  const [whisperConfig, setWhisperConfig] = useState({
    model: "base",
    language: "vi",
    task: "transcribe",
    useBatched: true,
    maxWords: 8,
    hotwords: "",
  });
  const [lastWhisperInfo, setLastWhisperInfo] = useState(null);

  const [subtitleCues, setSubtitleCues] = useState([]);
  const [subStyle, setSubStyle] = useState("karaoke");
  const [subPosition, setSubPosition] = useState("bottom");
  const [subFontScale, setSubFontScale] = useState(1.0);
  const [subOffsetMs, setSubOffsetMs] = useState(0);
  const [subPosXY, setSubPosXY] = useState({ x: 0.5, y: 0.89 });

  // Stage feedback & notifications
  const [statusText, setStatusText] = useState("Sẵn sàng • ICTC ProClip Studio v1.0.0");
  const [errorMsg, setErrorMsg] = useState("");
  const [notifications, setNotifications] = useState([]);

  // Refs for 60fps NLE engine
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const chromaKeyRef = useRef(null);
  const mediaElementsRef = useRef(new Map());
  const logoImagesRef = useRef(new Map());
  const hitBoxesRef = useRef({});
  const fpsRef = useRef(60);

  const playheadRef = useRef(0);
  const isPlayingRef = useRef(false);
  const clipsRef = useRef(clips);
  const subtitleCuesRef = useRef(subtitleCues);
  const subConfigRef = useRef({});
  const dragCanvasRef = useRef(null);

  // Web Audio mix bus for clean MP4/WebM recording of all video & audio clips
  const audioCtxRef = useRef(null);
  const mediaDestRef = useRef(null);
  const connectedMediaAudioRef = useRef(new WeakSet());

  const totalDuration = useMemo(() => {
    const maxClip = clips.reduce((acc, c) => Math.max(acc, c.start + c.duration), 0);
    const maxSub = subtitleCues.reduce((acc, s) => Math.max(acc, s.end_ms / 1000), 0);
    return Math.max(5, Number(Math.max(maxClip, maxSub).toFixed(2)));
  }, [clips, subtitleCues]);
  const totalDurationRef = useRef(totalDuration);
  totalDurationRef.current = totalDuration;

  clipsRef.current = clips;
  subtitleCuesRef.current = subtitleCues;
  subConfigRef.current = {
    style: subStyle,
    fontScale: subFontScale,
    offsetMs: subOffsetMs,
    dualLanguage: dualLanguageSubs,
    x: subPosXY.x,
    y: subPosition === "top" ? 0.11 : subPosition === "middle" ? 0.5 : subPosXY.y,
    visible: true,
  };

  // Load app version, license status, and auto-check GitHub Releases on mount
  const checkUpdates = useCallback(async () => {
    setIsCheckingUpdate(true);
    try {
      const res = await fetch("/api/app/update-check");
      if (res.ok) setUpdateInfo(await res.json());
    } catch {} finally {
      setIsCheckingUpdate(false);
    }
  }, []);

  useEffect(() => {
    fetch("/api/app/info")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.app) setAppInfo(d.app);
        if (d?.license) setLicense(d.license);
      })
      .catch(() => {});
    fetch("/api/system/fonts")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.fonts?.length) setSystemFonts(d.fonts);
      })
      .catch(() => {});
    checkUpdates();
  }, [checkUpdates]);

  useEffect(() => {
    try {
      localStorage.setItem("ictc_film_layout", JSON.stringify(layoutSizes));
    } catch {}
  }, [layoutSizes]);

  const startResizeLayout = (axis, e) => {
    e.preventDefault();
    const sx = e.clientX;
    const sy = e.clientY;
    const orig = { ...layoutSizes };
    const vw = Math.max(800, window.innerWidth);
    const onMove = (ev) => {
      if (axis === "left") {
        const next = Math.max(18, Math.min(38, orig.leftPct + ((ev.clientX - sx) / vw) * 100));
        setLayoutSizes((p) => ({ ...p, leftPct: Number(next.toFixed(1)) }));
      } else if (axis === "right") {
        const next = Math.max(18, Math.min(38, orig.rightPct - ((ev.clientX - sx) / vw) * 100));
        setLayoutSizes((p) => ({ ...p, rightPct: Number(next.toFixed(1)) }));
      } else if (axis === "timeline") {
        const next = Math.max(180, Math.min(420, orig.timelineH - (ev.clientY - sy)));
        setLayoutSizes((p) => ({ ...p, timelineH: Math.round(next) }));
      }
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  useEffect(() => {
    if (!statusText) return;
    const time = new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    setNotifications((prev) => [...prev.slice(-7), { id: `${Date.now()}-${Math.random()}`, text: statusText, time }]);
  }, [statusText]);

  // Undo / Redo helpers
  const commitClips = useCallback((updater) => {
    setClips((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      setHistoryPast((h) => [...h.slice(-24), prev]);
      setHistoryFuture([]);
      return next;
    });
  }, []);

  const handleUndo = () => {
    if (!historyPast.length) return;
    const prev = historyPast[historyPast.length - 1];
    setHistoryPast((h) => h.slice(0, -1));
    setHistoryFuture((f) => [clips, ...f]);
    setClips(prev);
  };

  const handleRedo = () => {
    if (!historyFuture.length) return;
    const next = historyFuture[0];
    setHistoryFuture((f) => f.slice(1));
    setHistoryPast((h) => [...h, clips]);
    setClips(next);
  };

  // Sync HTML5 video/audio elements to timeline playhead (with Speed, Audio Fade & Audio Ducking)
  const syncMediaToPlayhead = useCallback(
    (tSec, playing, forceSeek = false) => {
      const activeIds = new Set();
      const hasVoiceActive =
        audioDucking &&
        clipsRef.current.some(
          (c) => c.track === "audio" && String(c.name || "").includes("Giọng AI") && tSec >= c.start && tSec < c.start + c.duration
        );

      for (const clip of clipsRef.current) {
        if (!clip.mediaId) continue;
        const el = mediaElementsRef.current.get(clip.mediaId);
        if (!el || !(el instanceof HTMLMediaElement)) continue;

        const inRange = tSec >= clip.start && tSec < clip.start + clip.duration;
        if (inRange) {
          activeIds.add(clip.mediaId);
          const localSec = Math.max(0, tSec - clip.start);
          const rampFn = SPEED_RAMP_PRESETS.find((r) => r.id === (clip.speedRamp || "normal"))?.mult || (() => 1);
          const rampMult = rampFn(localSec / Math.max(0.2, clip.duration));
          const spd = Math.max(0.25, Math.min(4, (clip.speed ?? 1) * rampMult));
          if (Math.abs((el.playbackRate || 1) - spd) > 0.02) el.playbackRate = spd;

          const targetMediaTime = localSec * (clip.speed ?? 1) + (clip.mediaOffset || 0);
          const drift = Math.abs((el.currentTime || 0) - targetMediaTime);
          if (forceSeek || drift > 0.25) {
            try {
              el.currentTime = Math.min(el.duration || targetMediaTime, targetMediaTime);
            } catch {}
          }

          // Audio Fade-In / Fade-Out + Automatic Audio Ducking + Track Mute
          let fadeMult = 1;
          const fadeSec = clip.audioFade || 0;
          if (fadeSec > 0) {
            if (localSec < fadeSec) fadeMult = Math.min(fadeMult, localSec / fadeSec);
            const rem = clip.duration - localSec;
            if (rem < fadeSec) fadeMult = Math.min(fadeMult, Math.max(0, rem / fadeSec));
          }
          const isBgm = clip.track === "audio" && !String(clip.name || "").includes("Giọng AI");
          const duckMult = hasVoiceActive && isBgm ? 0.28 : 1;
          const trackMuted = Boolean(trackStatesRef.current[clip.track]?.muted);

          el.volume = muted || trackMuted ? 0 : Math.max(0, Math.min(1, (clip.volume ?? 1) * volume * fadeMult * duckMult));
          if (playing) {
            if (el.paused) el.play().catch(() => {});
          } else if (!el.paused) {
            el.pause();
          }
        }
      }
      // Pause inactive media elements
      for (const [mid, el] of mediaElementsRef.current.entries()) {
        if (el instanceof HTMLMediaElement && !activeIds.has(mid) && !el.paused) {
          el.pause();
        }
      }
    },
    [muted, volume, audioDucking]
  );

  // Main 60fps Master Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    canvas.width = aspectRatio === "9:16" ? 720 : aspectRatio === "1:1" ? 960 : 1280;
    canvas.height = aspectRatio === "9:16" ? 1280 : aspectRatio === "1:1" ? 960 : 720;
    if (!chromaKeyRef.current) chromaKeyRef.current = new ChromaKeyProcessor();

    let rafId = 0;
    let lastNow = performance.now();
    let uiSyncAcc = 0;
    let fpsFrames = 0;
    let fpsLast = lastNow;

    const loop = (now) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;

      fpsFrames++;
      if (now - fpsLast >= 500) {
        fpsRef.current = Math.round((fpsFrames * 1000) / (now - fpsLast));
        fpsFrames = 0;
        fpsLast = now;
      }

      if (isPlayingRef.current) {
        playheadRef.current += dt * shuttleSpeedRef.current;
        if (playheadRef.current < 0) {
          playheadRef.current = 0;
          isPlayingRef.current = false;
          setIsPlaying(false);
          setShuttleSpeed(1);
          setPlayheadSec(0);
          syncMediaToPlayhead(0, false, true);
        } else if (playheadRef.current >= totalDurationRef.current) {
          playheadRef.current = totalDurationRef.current;
          isPlayingRef.current = false;
          setIsPlaying(false);
          setShuttleSpeed(1);
          setPlayheadSec(totalDurationRef.current);
          syncMediaToPlayhead(playheadRef.current, false, false);
        } else {
          syncMediaToPlayhead(playheadRef.current, shuttleSpeedRef.current > 0, shuttleSpeedRef.current !== 1);
          uiSyncAcc += dt;
          if (uiSyncAcc >= 0.08) {
            uiSyncAcc = 0;
            setPlayheadSec(playheadRef.current);
          }
        }
      }

      compositeTimelineFrame(canvas, {
        clips: clipsRef.current,
        playheadSec: playheadRef.current,
        totalDuration: totalDurationRef.current,
        mediaElementsMap: mediaElementsRef.current,
        logoImagesMap: logoImagesRef.current,
        chromaKey: chromaKeyRef.current,
        subtitleCues: subtitleCuesRef.current,
        subConfig: subConfigRef.current,
        stageFX: stageFXRef.current,
        trackStates: trackStatesRef.current,
        hitBoxes: hitBoxesRef.current,
      });
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [aspectRatio, syncMediaToPlayhead]);

  const handleSeek = useCallback(
    (sec) => {
      const clamped = Math.max(0, Math.min(totalDurationRef.current, sec));
      playheadRef.current = clamped;
      setPlayheadSec(clamped);
      syncMediaToPlayhead(clamped, isPlayingRef.current, true);
    },
    [syncMediaToPlayhead]
  );

  const togglePlay = () => {
    if (isPlayingRef.current) {
      isPlayingRef.current = false;
      setIsPlaying(false);
      syncMediaToPlayhead(playheadRef.current, false, false);
    } else {
      if (playheadRef.current >= totalDuration - 0.05) {
        playheadRef.current = 0;
        setPlayheadSec(0);
      }
      isPlayingRef.current = true;
      setIsPlaying(true);
      syncMediaToPlayhead(playheadRef.current, true, true);
    }
  };

  // Insert Intro from 8-Template Library
  const handleInsertIntro = (introCfg) => {
    if (introCfg.logoUrl && !logoImagesRef.current.has(introCfg.logoUrl)) {
      const img = new Image();
      img.src = introCfg.logoUrl;
      logoImagesRef.current.set(introCfg.logoUrl, img);
    }
    const newClip = {
      id: `intro-${Date.now()}`,
      track: "video",
      kind: "intro",
      ...introCfg,
      start: 0,
      transition: "fade",
      scale: 1,
      opacity: 1,
      x: 0.5,
      y: 0.5,
    };
    commitClips((prev) => {
      // Shift existing Track 1 clips right so Intro opens cleanly at 00:00
      const shifted = prev.map((c) => (c.track === "video" ? { ...c, start: Number((c.start + introCfg.duration).toFixed(2)) } : c));
      return [newClip, ...shifted];
    });
    setSelectedClipId(newClip.id);
    handleSeek(0);
    setStatusText(`✅ Đã chèn ${introCfg.name} (${introCfg.duration}s) vào đầu Timeline.`);
  };

  // Upload Media (Video / Image / Audio / MC Overlay) -> registers in Media Bin + uploads to FFmpeg backend
  const handleUploadMedia = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setErrorMsg("");

    for (const file of files) {
      const localUrl = URL.createObjectURL(file);
      const id = `media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const isVideo = file.type.startsWith("video/");
      const isAudio = file.type.startsWith("audio/");
      const kind = isVideo ? "video" : isAudio ? "audio" : "image";

      // Create playable HTML element immediately
      let el;
      let dur = 5;
      let w = 1280;
      let h = 720;

      if (isVideo || isAudio) {
        el = document.createElement(isVideo ? "video" : "audio");
        el.src = localUrl;
        el.preload = "auto";
        el.crossOrigin = "anonymous";
        if (isVideo) el.playsInline = true;
        await new Promise((resolve) => {
          el.onloadedmetadata = () => {
            dur = Number((el.duration || 8).toFixed(2));
            if (isVideo) {
              w = el.videoWidth || 1280;
              h = el.videoHeight || 720;
            }
            resolve();
          };
          el.onerror = resolve;
        });
      } else {
        el = new Image();
        el.src = localUrl;
        await new Promise((resolve) => {
          el.onload = () => {
            w = el.naturalWidth || 1280;
            h = el.naturalHeight || 720;
            resolve();
          };
          el.onerror = resolve;
        });
      }

      mediaElementsRef.current.set(id, el);

      // Upload to local FFmpeg backend in background for LosslessCut, Waveform Peaks & 720p Proxy
      let serverMediaId = "";
      try {
        const form = new FormData();
        form.append("file", file);
        const up = await fetch("/api/media/upload", { method: "POST", body: form });
        if (up.ok) {
          const data = await up.json();
          serverMediaId = data.media_id || "";
          if (serverMediaId && (isVideo || isAudio)) {
            fetch(`/api/media/waveform/${encodeURIComponent(serverMediaId)}?bars=96`)
              .then((r) => (r.ok ? r.json() : null))
              .then((wf) => {
                if (wf?.peaks?.length) {
                  setWaveformsMap((prev) => ({ ...prev, [serverMediaId]: wf.peaks }));
                }
              })
              .catch(() => {});
          }
        }
      } catch {}

      const item = { id, serverMediaId, name: file.name, kind, url: localUrl, duration: dur, width: w, height: h, file };
      setMediaBin((prev) => [item, ...prev]);

      // Auto-add first uploaded video onto Track 1 right after existing clips
      const targetTrack = isAudio ? "audio" : "video";
      const endOfTrack = clipsRef.current
        .filter((c) => c.track === targetTrack)
        .reduce((acc, c) => Math.max(acc, c.start + c.duration), 0);

      const clip = {
        id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        track: targetTrack,
        kind,
        mediaId: id,
        serverMediaId,
        name: file.name,
        start: Number(endOfTrack.toFixed(2)),
        duration: dur,
        mediaOffset: 0,
        scale: 1,
        opacity: 1,
        x: 0.5,
        y: 0.5,
        fit: "contain",
        volume: 1,
        transition: "fade",
      };
      commitClips((prev) => [...prev, clip]);
      setSelectedClipId(clip.id);
      setStatusText(`✅ Đã thêm ${file.name} vào Timeline (${targetTrack.toUpperCase()}).`);
    }
    e.target.value = "";
  };

  const addMediaToTrack = (item, track) => {
    const endOfTrack = clipsRef.current
      .filter((c) => c.track === track)
      .reduce((acc, c) => Math.max(acc, c.start + c.duration), 0);

    const clip = {
      id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      track,
      kind: item.kind,
      mediaId: item.id,
      serverMediaId: item.serverMediaId,
      name: item.name,
      start: Number((track === "overlay" ? playheadRef.current : endOfTrack).toFixed(2)),
      duration: item.duration || 5,
      mediaOffset: 0,
      scale: track === "overlay" ? 0.85 : 1,
      opacity: 1,
      x: track === "overlay" ? 0.82 : 0.5,
      y: track === "overlay" ? 0.72 : 0.5,
      fit: "contain",
      volume: 1,
      transition: "fade",
      chromaKey: track === "overlay" ? { enabled: false, keyColor: "#00b140", similarity: 0.36, smoothness: 0.14 } : undefined,
    };
    commitClips((prev) => [...prev, clip]);
    setSelectedClipId(clip.id);
    setStatusText(`Đã chèn ${item.name} vào ${track.toUpperCase()}.`);
  };

  // Filmora 14 Built-in Screen Recorder (captures PC screen directly into Media Bin & Track 1!)
  const handleToggleScreenRecord = async () => {
    if (isScreenRec && screenRecRef.current) {
      screenRecRef.current.stop();
      setIsScreenRec(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true });
      const chunks = [];
      const rec = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus") ? "video/webm;codecs=vp9,opus" : "video/webm",
      });
      rec.ondataavailable = (ev) => {
        if (ev.data?.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: "video/webm" });
        const file = new File([blob], `ScreenRec_${Date.now()}.webm`, { type: "video/webm" });
        handleUploadMedia({ target: { files: [file], value: "" } });
        setIsScreenRec(false);
        setStatusText("✅ Đã lưu bản quay màn hình vào Kho Media & Track 1!");
      };
      screenRecRef.current = rec;
      rec.start(250);
      setIsScreenRec(true);
      setStatusText("🔴 Đang quay màn hình PC... Nhấn Dừng quay khi hoàn tất.");
    } catch {
      setStatusText("Đã hủy quay màn hình.");
    }
  };

  // Insert built-in Royalty-Free SFX onto Track 5 at Playhead
  const handleAddBuiltinSfx = (sfxId) => {
    const { blob, meta } = synthesizeSfxBlob(sfxId);
    const url = URL.createObjectURL(blob);
    const id = `sfx-${Date.now()}`;
    const audioEl = new Audio(url);
    audioEl.preload = "auto";
    mediaElementsRef.current.set(id, audioEl);
    const clip = {
      id: `aud-${Date.now()}`,
      track: "audio",
      kind: "audio",
      mediaId: id,
      name: `🔊 ${meta.name}`,
      start: Number(playheadRef.current.toFixed(2)),
      duration: meta.duration,
      mediaOffset: 0,
      volume: 0.85,
    };
    commitClips((prev) => [...prev, clip]);
    setSelectedClipId(clip.id);
    audioEl.play().catch(() => {});
    setStatusText(`✅ Đã chèn hiệu ứng âm thanh "${meta.name}" vào Track 5.`);
  };

  // Filmora 14 Camera Snapshot (saves crisp PNG of current Preview frame)
  const handleSnapshotPng = () => {
    const c = canvasRef.current;
    if (!c) return;
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `ICTC_Snapshot_${Date.now()}.png`;
    a.click();
    setStatusText("📷 Đã chụp ảnh khung hình PNG thành công!");
  };

  const handleToggleTrackState = (trackId, prop) => {
    setTrackStates((prev) => ({
      ...prev,
      [trackId]: { ...(prev[trackId] || {}), [prop]: !prev[trackId]?.[prop] },
    }));
  };

  // Add Filmora Sticker / Badge to Track 3
  const handleAddSticker = (label, bgCol) => {
    const clip = {
      id: `stk-${Date.now()}`,
      track: "text",
      kind: "text",
      style: "sticker",
      name: `Sticker: ${label}`,
      text: label,
      color: "#ffffff",
      accentColor: bgCol,
      start: Number(playheadRef.current.toFixed(2)),
      duration: 3.5,
      x: 0.84,
      y: 0.14,
      scale: 1,
      opacity: 1,
      motion: "pulse",
      transition: "zoom",
    };
    commitClips((prev) => [...prev, clip]);
    setSelectedClipId(clip.id);
    setStatusText(`Đã thêm Sticker "${label}" vào Timeline.`);
  };

  // Save / Load Project (.ictcproj JSON)
  const handleSaveProject = () => {
    const payload = {
      app: "ICTC ProClip Studio",
      version: appInfo.version,
      aspectRatio,
      stageFX,
      clips,
      subtitleCues,
      subStyle,
      subPosition,
      subFontScale,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `ICTC_Project_${Date.now()}.ictcproj`;
    a.click();
    setStatusText("✅ Đã lưu file dự án (.ictcproj).");
  };

  const handleLoadProject = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.aspectRatio) setAspectRatio(data.aspectRatio);
      if (data.stageFX) setStageFX(data.stageFX);
      if (Array.isArray(data.clips)) commitClips(data.clips);
      if (Array.isArray(data.subtitleCues)) setSubtitleCues(data.subtitleCues);
      if (data.subStyle) setSubStyle(data.subStyle);
      setStatusText(`✅ Đã mở dự án: ${f.name}`);
    } catch {
      setErrorMsg("File dự án .ictcproj không hợp lệ.");
    }
    e.target.value = "";
  };

  // Filmora-style Keyboard Shortcuts (Space Play/Pause, S Split, Delete, Ctrl+Z/Y, Arrows)
  useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.code === "Space" || e.key === "k" || e.key === "K") {
        e.preventDefault();
        setShuttleSpeed(1);
        togglePlay();
      } else if ((e.key === "l" || e.key === "L") && !e.ctrlKey) {
        e.preventDefault();
        const nextSpd = !isPlayingRef.current ? 1 : shuttleSpeedRef.current >= 4 ? 4 : shuttleSpeedRef.current * 2;
        setShuttleSpeed(nextSpd);
        isPlayingRef.current = true;
        setIsPlaying(true);
        setStatusText(`⏩ Shuttle Phát nhanh ${nextSpd}x (L)`);
      } else if ((e.key === "j" || e.key === "J") && !e.ctrlKey) {
        e.preventDefault();
        const nextSpd = shuttleSpeedRef.current <= -2 ? -4 : -2;
        setShuttleSpeed(nextSpd);
        isPlayingRef.current = true;
        setIsPlaying(true);
        setStatusText(`⏪ Shuttle Tua ngược ${Math.abs(nextSpd)}x (J)`);
      } else if ((e.key === "v" || e.key === "V") && !e.ctrlKey) {
        setToolMode("select");
      } else if ((e.key === "c" || e.key === "C") && !e.ctrlKey) {
        setToolMode("razor");
        setStatusText("✂️ Chế độ Dao lam (Razor C): bấm trực tiếp vào bất kỳ vị trí nào trên clip để cắt!");
      } else if ((e.key === "i" || e.key === "I") && !e.ctrlKey) {
        setInPoint(Number(playheadRef.current.toFixed(2)));
        setStatusText(`Đặt điểm In [ tại ${playheadRef.current.toFixed(1)}s`);
      } else if ((e.key === "o" || e.key === "O") && !e.ctrlKey) {
        setOutPoint(Number(playheadRef.current.toFixed(2)));
        setStatusText(`Đặt điểm Out ] tại ${playheadRef.current.toFixed(1)}s`);
      } else if (e.key === "[") {
        handleSelectSideClips("left");
      } else if (e.key === "]") {
        handleSelectSideClips("right");
      } else if ((e.key === "m" || e.key === "M") && !e.ctrlKey) {
        e.preventDefault();
        handleAddMarker();
      } else if ((e.key === "s" || e.key === "S") && !e.ctrlKey) {
        e.preventDefault();
        handleSplitSelected();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        handleDeleteSelected();
      } else if (e.ctrlKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        handleUndo();
      } else if (e.ctrlKey && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleSeek(playheadRef.current - 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleSeek(playheadRef.current + 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Add CapCut Beat Marker at current playhead (M)
  const handleAddMarker = () => {
    const t = Number(playheadRef.current.toFixed(2));
    setBeatMarkers((prev) => (prev.includes(t) ? prev : [...prev, t].sort((a, b) => a - b)));
    setStatusText(`🚩 Đã đánh dấu nhịp Beat tại ${t.toFixed(1)}s.`);
  };

  // CapCut Freeze Frame: snapshot current video frame at playhead into a 3s still image clip
  const handleFreezeSelected = () => {
    const target = clips.find((c) => c.id === selectedClipId);
    if (!target?.mediaId || target.kind !== "video") return;
    const vid = mediaElementsRef.current.get(target.mediaId);
    if (!vid || !(vid instanceof HTMLVideoElement) || vid.readyState < 2) return;

    const snap = document.createElement("canvas");
    snap.width = vid.videoWidth || 1280;
    snap.height = vid.videoHeight || 720;
    snap.getContext("2d").drawImage(vid, 0, 0, snap.width, snap.height);
    const dataUrl = snap.toDataURL("image/jpeg", 0.92);
    const img = new Image();
    img.src = dataUrl;
    const freezeMediaId = `freeze-${Date.now()}`;
    mediaElementsRef.current.set(freezeMediaId, img);

    const t = Number(playheadRef.current.toFixed(2));
    const freezeClip = {
      id: `clip-freeze-${Date.now()}`,
      track: target.track,
      kind: "image",
      mediaId: freezeMediaId,
      name: `❄️ Đóng băng (${t.toFixed(1)}s)`,
      start: t,
      duration: 3.0,
      scale: target.scale ?? 1,
      opacity: target.opacity ?? 1,
      x: target.x ?? 0.5,
      y: target.y ?? 0.5,
      fit: target.fit || "contain",
      motion: "ken-burns-in",
      transition: "none",
    };
    commitClips((prev) => [...prev, freezeClip]);
    setSelectedClipId(freezeClip.id);
    setStatusText(`❄️ Đã đóng băng khung hình 3.0s tại ${t.toFixed(1)}s!`);
  };

  // Add Text / Lower-Third / CapCut Viral Hook to Track 3
  const handleAddTextClip = (style) => {
    const presets = {
      title: { name: "Tiêu đề lớn", text: "TIÊU ĐỀ NỔI BẬT", subtext: "", color: "#ffffff", accentColor: "#22d3ee", y: 0.18 },
      "lower-third": {
        name: "Lower-Third HUD",
        text: "ICTC PROCLIP STUDIO",
        subtext: "Dựng phim chuyên nghiệp • 60FPS",
        color: "#ffffff",
        accentColor: "#22d3ee",
        y: 0.78,
      },
      "capcut-hook": {
        name: "CapCut Hook Vàng",
        text: "BÍ QUYẾT DỰNG VIDEO TRIỆU VIEW!",
        subtext: "",
        color: "#020617",
        accentColor: "#fbbf24",
        y: 0.22,
      },
      "capcut-neon": {
        name: "CapCut Neon Glow",
        text: "CHUYÊN NGHIỆP TỪNG GIÂY",
        subtext: "",
        color: "#ffffff",
        accentColor: "#22d3ee",
        y: 0.24,
      },
      "callout-box": {
        name: "Khung khoanh vùng Đỏ",
        text: "",
        subtext: "",
        color: "#ffffff",
        accentColor: "#ef4444",
        y: 0.5,
      },
      "callout-arrow": {
        name: "Mũi tên chỉ dẫn Vàng",
        text: "",
        subtext: "",
        color: "#ffffff",
        accentColor: "#fbbf24",
        y: 0.5,
      },
    };
    const p = presets[style] || presets.title;
    const clip = {
      id: `txt-${Date.now()}`,
      track: "text",
      kind: "text",
      style,
      ...p,
      start: Number(playheadRef.current.toFixed(2)),
      duration: 4,
      x: 0.5,
      scale: 1,
      opacity: 1,
      motion: style === "capcut-hook" ? "pulse" : "none",
      transition: "zoom",
    };
    commitClips((prev) => [...prev, clip]);
    setSelectedClipId(clip.id);
  };

  // Generate Vietnamese Voiceover via Edge-TTS -> Track 5 + Word-Synced Subtitles -> Track 4
  const handleGenerateTTS = async () => {
    if (!ttsScript.trim()) return;
    setErrorMsg("");
    setIsBusyAI(true);
    setStatusText("🎙️ Đang tạo giọng đọc tiếng Việt Edge-TTS + phụ đề từng từ...");
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: ttsScript, voice: ttsVoice, rate: ttsRate, scene_id: "nle-voice" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Lỗi tạo giọng đọc Edge-TTS.");

      const blob = base64ToBlob(data.audio_base64, data.mime_type || "audio/mpeg");
      const url = URL.createObjectURL(blob);
      const id = `tts-${Date.now()}`;
      const audioEl = new Audio(url);
      audioEl.preload = "auto";
      await new Promise((r) => {
        audioEl.onloadedmetadata = r;
        audioEl.onerror = r;
      });
      const dur = Number((audioEl.duration || data.duration_ms / 1000 || 5).toFixed(2));
      mediaElementsRef.current.set(id, audioEl);

      const startAt = Number(playheadRef.current.toFixed(2));
      const clip = {
        id: `aud-${Date.now()}`,
        track: "audio",
        kind: "audio",
        mediaId: id,
        name: `Giọng AI (${ttsVoice.includes("HoaiMy") ? "Hoài My" : "Nam Minh"})`,
        start: startAt,
        duration: dur,
        mediaOffset: 0,
        volume: 1,
      };
      commitClips((prev) => [...prev, clip]);

      // Shift word timestamps by startAt so subtitles sync cleanly with the timeline position!
      const shiftedWords = (data.words || []).map((w) => ({
        ...w,
        start_ms: w.start_ms + startAt * 1000,
        end_ms: w.end_ms + startAt * 1000,
      }));
      const newCues = buildCuesFromWords(shiftedWords, aspectRatio === "9:16" ? 7 : 10);
      setSubtitleCues((prev) => [...prev, ...newCues].sort((a, b) => a.start_ms - b.start_ms));
      setStatusText(`✅ Đã thêm giọng đọc AI (${dur}s) & ${newCues.length} câu phụ đề khớp từng từ!`);
    } catch (e) {
      setErrorMsg(e.message);
    } finally {
      setIsBusyAI(false);
    }
  };

  // Upgraded SYSTRAN/faster-whisper Transcription (BatchedInferencePipeline + Silero VAD + Zero-Reupload)
  const handleTranscribeMedia = async (item, cfgOverride = null) => {
    if (!item?.file && !item?.serverMediaId) return;
    const cfg = cfgOverride || whisperConfig;
    setErrorMsg("");
    setIsBusyAI(true);
    setStatusText(
      `🎙️ SYSTRAN/faster-whisper (${cfg.model}${cfg.useBatched ? " • Batched 4x" : ""}) đang tách phụ đề từ ${item.name}...`
    );
    try {
      const form = new FormData();
      form.append("language", cfg.language || "vi");
      form.append("model_size", cfg.model || "base");
      form.append("task", cfg.task || "transcribe");
      form.append("use_batched", String(cfg.useBatched !== false));
      form.append("max_words_per_cue", String(cfg.maxWords || (aspectRatio === "9:16" ? 5 : 8)));
      form.append("hotwords", cfg.hotwords || "");

      let endpoint = "/api/transcribe";
      if (item.serverMediaId) {
        endpoint = `/api/transcribe/media/${encodeURIComponent(item.serverMediaId)}`;
      } else {
        form.append("file", item.file);
      }

      const res = await fetch(endpoint, { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Không thể nhận diện giọng nói.");

      // Align timestamps to where this media sits on Track 1 (if placed)
      const placed = clipsRef.current.find((c) => c.mediaId === item.id);
      const offsetMs = placed ? placed.start * 1000 : 0;
      const shiftedWords = (data.words || []).map((w) => ({
        ...w,
        start_ms: w.start_ms + offsetMs,
        end_ms: w.end_ms + offsetMs,
      }));
      const maxW = cfg.maxWords || (aspectRatio === "9:16" ? 5 : 8);
      const built = shiftedWords.length
        ? buildCuesFromWords(shiftedWords, maxW)
        : (data.cues || []).map((c) => ({
            ...c,
            start_ms: c.start_ms + offsetMs,
            end_ms: c.end_ms + offsetMs,
          }));

      setSubtitleCues(built);
      setLastWhisperInfo({
        model: data.model || cfg.model,
        language: data.language || cfg.language,
        batched: data.batched,
        device: data.device,
      });
      setLeftTab("fx");
      setStatusText(
        `✅ Faster-Whisper (${data.model || cfg.model}, ${data.device || "cpu"}) đã tạo ${built.length} câu phụ đề khớp từng từ từ ${item.name}!`
      );
    } catch (e) {
      setErrorMsg(e.message);
    } finally {
      setIsBusyAI(false);
    }
  };

  // Direct FFmpeg ASS Hardsub Burn-in (exports original HD/4K clip with styled Karaoke/TikTok subtitles)
  const handleBurnSubtitlesToClip = async (item) => {
    if (!item?.serverMediaId || !subtitleCues.length) return;
    setErrorMsg("");
    setIsBurningSubs(true);
    setStatusText(`🎬 FFmpeg đang chèn cứng ${subtitleCues.length} câu phụ đề (.ASS) vào ${item.name}...`);
    try {
      const placed = clipsRef.current.find((c) => c.mediaId === item.id);
      const clipOffsetMs = placed ? placed.start * 1000 : 0;
      // Convert timeline cues back to clip-relative timestamps
      const relativeCues = subtitleCues
        .map((c) => ({
          ...c,
          start_ms: Math.max(0, c.start_ms - clipOffsetMs),
          end_ms: Math.max(200, c.end_ms - clipOffsetMs),
          words: (c.words || []).map((w) => ({
            ...w,
            start_ms: Math.max(0, w.start_ms - clipOffsetMs),
            end_ms: Math.max(50, w.end_ms - clipOffsetMs),
          })),
        }))
        .filter((c) => c.end_ms > c.start_ms);

      const res = await fetch("/api/export/burn-subtitles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          media_id: item.serverMediaId,
          cues: relativeCues,
          style: subStyle,
          position: subPosition,
          font_scale: subFontScale,
          offset_ms: subOffsetMs,
          dual_language: dualLanguageSubs,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "FFmpeg chèn phụ đề cứng thất bại.");
      }
      const enc = res.headers.get("X-FFmpeg-Encoder") || "h264";
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const fname = `ICTC_Subtitled_${Date.now()}.mp4`;
      setLastExportUrl(url);
      setLastExportName(fname);
      const a = document.createElement("a");
      a.href = url;
      a.download = fname;
      a.click();
      setStatusText(`✅ Đã xuất clip kèm phụ đề cứng ASS (${enc}) giữ nguyên độ phân giải gốc!`);
    } catch (e) {
      setErrorMsg(e.message);
    } finally {
      setIsBurningSubs(false);
    }
  };

  // Descript / Premiere Style Text-Based Video Editing: delete a subtitle cue -> auto-cut & ripple Timeline!
  const handleTextCutCue = (cue) => {
    if (!cue) return;
    const cutStart = Math.max(0, cue.start_ms / 1000);
    const cutEnd = Math.max(cutStart + 0.15, cue.end_ms / 1000);
    const gap = Number((cutEnd - cutStart).toFixed(2));

    commitClips((prev) => {
      const next = [];
      for (const c of prev) {
        const cEnd = c.start + c.duration;
        if (cEnd <= cutStart + 0.02) {
          next.push(c);
        } else if (c.start >= cutEnd - 0.02) {
          next.push({ ...c, start: Number(Math.max(0, c.start - gap).toFixed(2)) });
        } else {
          // Clip overlaps the deleted text span -> keep left & right halves, ripple right half left
          if (cutStart - c.start >= 0.15) {
            next.push({ ...c, duration: Number((cutStart - c.start).toFixed(2)) });
          }
          if (cEnd - cutEnd >= 0.15) {
            const rightOffset = Number(((c.mediaOffset || 0) + (cutEnd - c.start)).toFixed(2));
            next.push({
              ...c,
              id: `${c.id}-r-${Date.now().toString().slice(-4)}`,
              start: Number(cutStart.toFixed(2)),
              duration: Number((cEnd - cutEnd).toFixed(2)),
              mediaOffset: rightOffset,
            });
          }
        }
      }
      return next;
    });

    // Remove the deleted cue and ripple subsequent subtitle timestamps left
    const gapMs = Math.round(gap * 1000);
    setSubtitleCues((prev) =>
      prev
        .filter((s) => s.id !== cue.id)
        .map((s) => {
          if (s.start_ms >= cue.end_ms - 30) {
            return {
              ...s,
              start_ms: Math.max(0, s.start_ms - gapMs),
              end_ms: Math.max(200, s.end_ms - gapMs),
              words: (s.words || []).map((w) => ({
                ...w,
                start_ms: Math.max(0, w.start_ms - gapMs),
                end_ms: Math.max(50, w.end_ms - gapMs),
              })),
            };
          }
          return s;
        })
    );
    setStatusText(`✂️ Dựng bằng văn bản: đã xóa câu "${cue.text.slice(0, 28)}..." và cắt dồn ${gap}s trên Timeline!`);
  };

  // Dual-Language Subtitle Auto-Translation
  const handleTranslateSubtitles = async (targetLang = "en") => {
    if (!subtitleCues.length) return;
    setErrorMsg("");
    setIsTranslatingSubs(true);
    setStatusText(`🌐 Đang dịch ${subtitleCues.length} câu phụ đề sang ngôn ngữ song ngữ (${targetLang.toUpperCase()})...`);
    try {
      const res = await fetch("/api/subtitles/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cues: subtitleCues, source_lang: "auto", target_lang: targetLang }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Không thể dịch phụ đề.");
      setSubtitleCues(data.cues || subtitleCues);
      setDualLanguageSubs(true);
      setStatusText(`✅ Đã dịch & bật phụ đề song ngữ (${targetLang.toUpperCase()}) thành công!`);
    } catch (e) {
      setErrorMsg(e.message);
    } finally {
      setIsTranslatingSubs(false);
    }
  };

  // AI Vocal / Instrumental (BGM) Stem Separation via FFmpeg
  const handleSeparateStem = async (clip, mode = "vocals") => {
    if (!clip?.serverMediaId) return;
    setErrorMsg("");
    setIsBusyAI(true);
    setStatusText(`🎧 FFmpeg đang tách riêng ${mode === "vocals" ? "Giọng nói (Vocals)" : "Nhạc nền (Instrumental)"}...`);
    try {
      const res = await fetch(`/api/audio/separate/${encodeURIComponent(clip.serverMediaId)}?mode=${mode}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Tách âm thanh thất bại.");
      const id = `stem-${mode}-${Date.now()}`;
      const audioEl = new Audio(data.url);
      audioEl.preload = "auto";
      mediaElementsRef.current.set(id, audioEl);
      commitClips((prev) => [
        ...prev.map((c) => (c.id === clip.id ? { ...c, volume: 0 } : c)),
        {
          id: `aud-stem-${Date.now()}`,
          track: "audio",
          kind: "audio",
          mediaId: id,
          serverMediaId: data.media_id,
          name: `${mode === "vocals" ? "🎤 Giọng nói" : "🎵 Nhạc nền"} (${clip.name})`,
          start: clip.start,
          duration: clip.duration,
          mediaOffset: clip.mediaOffset || 0,
          volume: 1,
        },
      ]);
      setStatusText(`✅ Đã tách ${mode === "vocals" ? "Giọng nói" : "Nhạc nền"} xuống Track 5!`);
    } catch (e) {
      setErrorMsg(e.message);
    } finally {
      setIsBusyAI(false);
    }
  };

  // Auto Beat-Sync Detector -> populates Timeline Beat Markers
  const handleDetectBeats = async (clip) => {
    if (!clip?.serverMediaId) return;
    setErrorMsg("");
    setIsBusyAI(true);
    setStatusText("🥁 Đang phân tích nhịp trống (Auto Beat-Sync)...");
    try {
      const res = await fetch(`/api/audio/detect-beats/${encodeURIComponent(clip.serverMediaId)}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Không thể bắt nhịp Beat.");
      const shifted = (data.beats || []).map((b) => Number((b + clip.start).toFixed(2)));
      setBeatMarkers((prev) => Array.from(new Set([...prev, ...shifted])).sort((a, b) => a - b));
      setStatusText(`✅ Đã tự động bắt ${shifted.length} nhịp Beat (~${data.bpm || 120} BPM) lên Timeline!`);
    } catch (e) {
      setErrorMsg(e.message);
    } finally {
      setIsBusyAI(false);
    }
  };

  // Add Privacy Blur / Mosaic Motion-Tracked Box to Track 3
  const handleAddBlurClip = (blurMode = "gaussian") => {
    const clip = {
      id: `blur-${Date.now()}`,
      track: "text",
      kind: "blur",
      blurMode,
      blurShape: "rect",
      blurStrength: 18,
      name: blurMode === "mosaic" ? "🔲 Che Mosaic" : "🌫️ Làm mờ Che mặt",
      start: Number(playheadRef.current.toFixed(2)),
      duration: 4,
      x: 0.5,
      y: 0.45,
      scale: 1,
      opacity: 1,
      keyframes: [],
      keyframeEasing: "ease-in-out",
    };
    commitClips((prev) => [...prev, clip]);
    setSelectedClipId(clip.id);
    setStatusText(`✅ Đã thêm ${clip.name} — kéo thả trên Preview & bấm "+ ◆ Mốc" để bám chuyển động!`);
  };

  // Dynamic Multi-Track & Compound Clip Grouping
  const handleAddExtraTrack = (type = "video") => {
    const idx = extraTracks.filter((t) => t.type === type).length + 2;
    const id = `${type}_${idx}`;
    const label = type === "audio" ? `A${idx} • Âm thanh phụ` : `V${idx} • Video phụ`;
    setExtraTracks((prev) => [...prev, { id, type, label }]);
    setStatusText(`✅ Đã thêm Track mới: ${label}`);
  };

  const handleCompoundSelected = () => {
    const sel = clips.find((c) => c.id === selectedClipId);
    if (!sel) return;
    const groupId = `grp-${Date.now().toString().slice(-4)}`;
    const s = sel.start;
    const e = sel.start + sel.duration;
    let count = 0;
    commitClips((prev) =>
      prev.map((c) => {
        if (c.start < e && c.start + c.duration > s) {
          count++;
          return { ...c, groupId, name: c.name.startsWith("📦 ") ? c.name : `📦 ${c.name}` };
        }
        return c;
      })
    );
      setStatusText(`📦 Đã gộp ${count} clip thành Compound Group (${groupId})!`);
    };

  // ==================== VOICE STUDIO PRO (CIT VOICE STUDIO) + CATCUT PRO HANDLERS ====================
  const handleGenerateProVoice = async ({ text, voice, rate, useDict }) => {
    if (!text?.trim()) return;
    setErrorMsg("");
    setIsBusyAI(true);
    setStatusText("🎙️ Voice Studio Pro đang tạo giọng đọc (Thẻ nghỉ + Từ điển phát âm)...");
    try {
      const res = await fetch("/api/voice/synthesize-pro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice, rate, use_dict: useDict }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Tạo giọng đọc Pro thất bại.");
      const id = `vpro-${Date.now()}`;
      const audioEl = new Audio(data.url);
      audioEl.preload = "auto";
      mediaElementsRef.current.set(id, audioEl);
      const startAt = Number(playheadRef.current.toFixed(2));
      const clip = {
        id: `aud-vpro-${Date.now()}`,
        track: "audio",
        kind: "audio",
        mediaId: id,
        serverMediaId: data.media_id,
        name: `🎙️ Giọng AI Pro (${data.duration_sec}s)`,
        start: startAt,
        duration: data.duration_sec || 4,
        mediaOffset: 0,
        volume: 1,
      };
      commitClips((prev) => [...prev, clip]);
      const shiftedWords = (data.words || []).map((w) => ({
        ...w,
        start_ms: w.start_ms + startAt * 1000,
        end_ms: w.end_ms + startAt * 1000,
      }));
      const newCues = buildCuesFromWords(shiftedWords, aspectRatio === "9:16" ? 6 : 9);
      if (newCues.length) setSubtitleCues((prev) => [...prev, ...newCues].sort((a, b) => a.start_ms - b.start_ms));
      setStatusText(`✅ Đã tạo giọng đọc Pro (${data.duration_sec}s) & ${newCues.length} câu phụ đề khớp từng từ!`);
    } catch (e) {
      setErrorMsg(e.message);
    } finally {
      setIsBusyAI(false);
    }
  };

  const handleGenerateConversation = async ({ turns, useDict }) => {
    setErrorMsg("");
    setIsBusyAI(true);
    setStatusText("🎭 Đang tổng hợp Hội thoại Nhiều nhân vật (Podcast)...");
    try {
      const res = await fetch("/api/voice/conversation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ turns, gap_sec: 0.35, use_dict: useDict }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Tạo hội thoại thất bại.");
      const id = `pod-${Date.now()}`;
      const audioEl = new Audio(data.url);
      audioEl.preload = "auto";
      mediaElementsRef.current.set(id, audioEl);
      const startAt = Number(playheadRef.current.toFixed(2));
      commitClips((prev) => [
        ...prev,
        {
          id: `aud-pod-${Date.now()}`,
          track: "audio",
          kind: "audio",
          mediaId: id,
          serverMediaId: data.media_id,
          name: `🎭 Podcast Hội thoại (${data.duration_sec}s)`,
          start: startAt,
          duration: data.duration_sec || 5,
          mediaOffset: 0,
          volume: 1,
        },
      ]);
      const shiftedCues = (data.cues || []).map((c) => ({
        ...c,
        start_ms: c.start_ms + startAt * 1000,
        end_ms: c.end_ms + startAt * 1000,
        words: (c.words || []).map((w) => ({ ...w, start_ms: w.start_ms + startAt * 1000, end_ms: w.end_ms + startAt * 1000 })),
      }));
      setSubtitleCues((prev) => [...prev, ...shiftedCues].sort((a, b) => a.start_ms - b.start_ms));
      setStatusText(`✅ Đã tạo Hội thoại (${data.duration_sec}s) kèm ${shiftedCues.length} câu phụ đề phân vai!`);
    } catch (e) {
      setErrorMsg(e.message);
    } finally {
      setIsBusyAI(false);
    }
  };

  const handleDubFromSrt = async ({ cues, voice, useSecondary, muteOriginal, useDict }) => {
    if (!cues?.length) return;
    setErrorMsg("");
    setIsBusyAI(true);
    setStatusText(`🎬 AI đang lồng tiếng ${cues.length} câu phụ đề khớp mốc thời gian (atempo)...`);
    try {
      const res = await fetch("/api/voice/dub-srt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cues, voice, use_secondary: useSecondary, use_dict: useDict }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Lồng tiếng SRT thất bại.");
      const id = `dub-${Date.now()}`;
      const audioEl = new Audio(data.url);
      audioEl.preload = "auto";
      mediaElementsRef.current.set(id, audioEl);
      commitClips((prev) => [
        ...(muteOriginal ? prev.map((c) => (c.track === "video" ? { ...c, volume: 0 } : c)) : prev),
        {
          id: `aud-dub-${Date.now()}`,
          track: "audio",
          kind: "audio",
          mediaId: id,
          serverMediaId: data.media_id,
          name: `🎬 Lồng tiếng AI (${data.dubbed_cues} câu)`,
          start: 0,
          duration: data.duration_sec || totalDurationRef.current,
          mediaOffset: 0,
          volume: 1,
        },
      ]);
      setStatusText(`✅ Đã lồng tiếng AI khớp thời gian cho ${data.dubbed_cues} câu vào Track 5!`);
    } catch (e) {
      setErrorMsg(e.message);
    } finally {
      setIsBusyAI(false);
    }
  };

  const handleDirectMicRecorded = async (file) => {
    await handleUploadMedia({ target: { files: [file], value: "" } });
    setStatusText("🎤 Đã lưu bản thu âm trực tiếp từ Micro xuống Track 5!");
  };

  const handleAutoBuildVideoFromScript = async ({ text, voice, rate, useDict }) => {
    setErrorMsg("");
    setIsBusyAI(true);
    setStatusText("⚡ Đang tự động dựng chuỗi cảnh Video từ Kịch bản + Kho ảnh...");
    try {
      const res = await fetch("/api/voice/synthesize-pro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice, rate, use_dict: useDict }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Không tạo được giọng đọc.");
      const audioId = `auto-aud-${Date.now()}`;
      const audioEl = new Audio(data.url);
      audioEl.preload = "auto";
      mediaElementsRef.current.set(audioId, audioEl);

      const dur = Math.max(3, data.duration_sec || 6);
      const imgs = mediaBin.filter((m) => m.kind === "image");
      const newVideoClips = [];
      if (imgs.length > 0) {
        const perImg = Number((dur / imgs.length).toFixed(2));
        imgs.forEach((img, i) => {
          newVideoClips.push({
            id: `auto-img-${Date.now()}-${i}`,
            track: "video",
            kind: "image",
            mediaId: img.id,
            serverMediaId: img.serverMediaId,
            name: `Cảnh ${i + 1}: ${img.name}`,
            start: Number((i * perImg).toFixed(2)),
            duration: perImg,
            scale: 1,
            opacity: 1,
            x: 0.5,
            y: 0.5,
            fit: "cover",
            motion: i % 2 === 0 ? "ken-burns-in" : "ken-burns-out",
            transition: i % 2 === 0 ? "fade" : "zoom",
          });
        });
      }
      const voiceClip = {
        id: `aud-auto-${Date.now()}`,
        track: "audio",
        kind: "audio",
        mediaId: audioId,
        serverMediaId: data.media_id,
        name: `🎙️ Giọng đọc Tự động (${dur}s)`,
        start: 0,
        duration: dur,
        mediaOffset: 0,
        volume: 1,
      };
      commitClips((prev) => [...(newVideoClips.length ? newVideoClips : prev), voiceClip]);
      const cues = buildCuesFromWords(data.words || [], aspectRatio === "9:16" ? 5 : 8);
      setSubtitleCues(cues);
      handleSeek(0);
      setStatusText(`✅ Đã tự động dựng ${newVideoClips.length || 1} cảnh + Giọng đọc (${dur}s) + ${cues.length} câu phụ đề!`);
    } catch (e) {
      setErrorMsg(e.message);
    } finally {
      setIsBusyAI(false);
    }
  };

  const handleReverseClip = async (clip) => {
    if (!clip?.serverMediaId) return;
    setErrorMsg("");
    setIsBusyAI(true);
    setStatusText("⏪ FFmpeg đang tạo bản Phát ngược (Reverse)...");
    try {
      const res = await fetch(`/api/media/reverse/${encodeURIComponent(clip.serverMediaId)}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Phát ngược thất bại.");
      const id = `rev-${Date.now()}`;
      const vid = document.createElement("video");
      vid.src = data.url;
      vid.preload = "auto";
      vid.playsInline = true;
      vid.crossOrigin = "anonymous";
      mediaElementsRef.current.set(id, vid);
      handleUpdateClip(clip.id, {
        mediaId: id,
        serverMediaId: data.media_id,
        name: `⏪ ${clip.name}`,
      });
      setStatusText("✅ Đã đảo ngược video + âm thanh thành công!");
    } catch (e) {
      setErrorMsg(e.message);
    } finally {
      setIsBusyAI(false);
    }
  };

  const handleDuplicateClipTo = (clip, newStart) => {
    const dup = { ...clip, id: `${clip.kind}-dup-${Date.now()}`, start: newStart, name: `${clip.name} (Copy)` };
    commitClips((prev) => [...prev, dup]);
    setSelectedClipId(dup.id);
    setStatusText(`📋 Ctrl+Kéo: đã nhân bản "${clip.name}" tới ${newStart.toFixed(1)}s!`);
  };

  const handleSelectSideClips = (side) => {
    const t = playheadRef.current;
    const found = clips.find((c) => (side === "left" ? c.start + c.duration <= t + 0.1 : c.start >= t - 0.1));
    if (found) {
      setSelectedClipId(found.id);
      setStatusText(`Đã chọn clip phía ${side === "left" ? "trái" : "phải"} Playhead: ${found.name}`);
    }
  };

  const handleSwitchTimeline = (targetId) => {
    if (targetId === activeTimelineId) return;
    timelineStoreRef.current[activeTimelineId] = { clips, subtitleCues };
    const loaded = timelineStoreRef.current[targetId] || { clips: [], subtitleCues: [] };
    setClips(loaded.clips);
    setSubtitleCues(loaded.subtitleCues);
    setActiveTimelineId(targetId);
    setSelectedClipId(loaded.clips[0]?.id || null);
    handleSeek(0);
  };

  const handleAddTimelineTab = () => {
    const nextIdx = timelineTabs.length + 1;
    const id = `tl-${Date.now()}`;
    setTimelineTabs((prev) => [...prev, { id, name: `Timeline ${nextIdx}` }]);
    timelineStoreRef.current[activeTimelineId] = { clips, subtitleCues };
    timelineStoreRef.current[id] = { clips: [], subtitleCues: [] };
    setClips([]);
    setSubtitleCues([]);
    setActiveTimelineId(id);
    setSelectedClipId(null);
    setStatusText(`✅ Đã tạo Tab Timeline ${nextIdx} mới trong cùng dự án.`);
  };

  const handleCacheCleanup = async () => {
    try {
      const r = await fetch("/api/system/cache-cleanup?max_age_days=1", { method: "POST" }).then((x) => x.json());
      setStatusText(`🧹 Đã dọn ${r.removed_files || 0} file đệm cũ (giải phóng ${r.freed_mb || 0} MB)!`);
    } catch {}
  };

  // Offline Fast FFmpeg Multi-Track Render (720p / 1080p / 4K — 3-10x faster than realtime!)
  const handleFastFFmpegRender = async (resolution = "1080p", fps = 60, customName = "ICTC_Film") => {
    if (!license?.can_export_hd) {
      setShowLicenseModal(true);
      return;
    }
    setErrorMsg("");
    setIsExporting(true);
    setExportStatus(`⚡ FFmpeg Fast Render ${resolution.toUpperCase()} ${fps}fps (không cần chờ thời gian thực)...`);
    try {
      const res = await fetch("/api/export/render-timeline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clips: clipsRef.current,
          aspect_ratio: aspectRatio,
          resolution,
          fps,
          subtitle_cues: subtitleCuesRef.current,
          sub_config: {
            style: subStyle,
            position: subPosition,
            fontScale: subFontScale,
            offsetMs: subOffsetMs,
            dualLanguage: dualLanguageSubs,
          },
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "FFmpeg Fast Render thất bại.");
      }
      const enc = res.headers.get("X-FFmpeg-Encoder") || "h264";
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const fname = `${customName || "ICTC_Film"}_${resolution}_${Date.now()}.mp4`;
      setLastExportUrl(url);
      setLastExportName(fname);
      const a = document.createElement("a");
      a.href = url;
      a.download = fname;
      a.click();
      setStatusText(`✅ FFmpeg Fast Render ${resolution.toUpperCase()} (${enc}) hoàn tất siêu tốc!`);
    } catch (e) {
      setErrorMsg(e.message);
    } finally {
      setIsExporting(false);
      setExportStatus("");
    }
  };

  // Cliprithm / Filmora Smart Cut: automatically detect & remove silent pauses on selected clip
  const handleAutoCutSilenceSelected = async () => {
    const target = clips.find((c) => c.id === selectedClipId);
    if (!target?.serverMediaId) return;
    setErrorMsg("");
    setIsBusyAI(true);
    setStatusText("✨ FFmpeg đang phân tích & tự động cắt bỏ các khoảng im lặng...");
    try {
      const res = await fetch(`/api/audio/detect-silence/${encodeURIComponent(target.serverMediaId)}`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Không thể phát hiện khoảng lặng.");
      const segs = data.segments || [];
      if (segs.length <= 1) {
        setStatusText("Không phát hiện khoảng lặng đáng kể nào để cắt.");
        return;
      }

      let cursor = target.start;
      const newClips = segs.map((seg, i) => {
        const dur = Number(Math.max(0.25, seg.end - seg.start).toFixed(2));
        const piece = {
          ...target,
          id: `${target.kind}-cut-${Date.now()}-${i}`,
          name: `${target.name} #${i + 1}`,
          start: Number(cursor.toFixed(2)),
          duration: dur,
          mediaOffset: Number(seg.start.toFixed(2)),
        };
        cursor += dur;
        return piece;
      });

      commitClips((prev) => prev.flatMap((c) => (c.id === target.id ? newClips : [c])));
      setSelectedClipId(newClips[0].id);
      setStatusText(`✅ Đã cắt bỏ ${data.silences_removed} khoảng lặng (tiết kiệm ${data.saved_sec}s) thành ${newClips.length} đoạn mượt!`);
    } catch (e) {
      setErrorMsg(e.message);
    } finally {
      setIsBusyAI(false);
    }
  };

  // Ripple Delete: delete selected clip & shift subsequent clips on the same track left to close the gap
  const handleRippleDeleteSelected = () => {
    const target = clips.find((c) => c.id === selectedClipId);
    if (!target) return;
    const gap = target.duration;
    commitClips((prev) =>
      prev
        .filter((c) => c.id !== target.id)
        .map((c) =>
          c.track === target.track && c.start >= target.start + target.duration - 0.05
            ? { ...c, start: Number(Math.max(0, c.start - gap).toFixed(2)) }
            : c
        )
    );
    setSelectedClipId(null);
    setStatusText("⇤ Đã Xóa Dồn (Ripple Delete) và tự đóng khoảng trống Timeline.");
  };

  // Generate 720p Preview Proxy for heavy 4K footage (keeps browser preview silky 60fps!)
  const handleCreateProxy = async (item) => {
    if (!item?.serverMediaId) return;
    setErrorMsg("");
    setIsBusyAI(true);
    setStatusText(`⚡ FFmpeg đang tạo bản Proxy 720p mượt 60fps cho ${item.name}...`);
    try {
      const res = await fetch(`/api/media/proxy/${encodeURIComponent(item.serverMediaId)}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Không thể tạo Proxy 720p.");
      const vid = document.createElement("video");
      vid.src = data.url;
      vid.preload = "auto";
      vid.playsInline = true;
      vid.crossOrigin = "anonymous";
      mediaElementsRef.current.set(item.id, vid);
      setMediaBin((prev) => prev.map((m) => (m.id === item.id ? { ...m, hasProxy: true } : m)));
      setStatusText(`✅ Đã bật Proxy 720p cho ${item.name} — Preview mượt 60 FPS!`);
    } catch (e) {
      setErrorMsg(e.message);
    } finally {
      setIsBusyAI(false);
    }
  };

  // FFmpeg AI FFT Audio Denoise + Loudnorm for selected clip
  const handleDenoiseClip = async (clip) => {
    if (!clip?.serverMediaId) return;
    setErrorMsg("");
    setIsBusyAI(true);
    setStatusText("✨ FFmpeg AI đang lọc tạp âm & chuẩn hóa giọng nói...");
    try {
      const res = await fetch(`/api/audio/denoise/${encodeURIComponent(clip.serverMediaId)}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Không thể khử ồn âm thanh.");
      const id = `clean-${Date.now()}`;
      const audioEl = new Audio(data.url);
      audioEl.preload = "auto";
      mediaElementsRef.current.set(id, audioEl);
      // Mute original clip & place cleaned audio right below on Track 5!
      commitClips((prev) => [
        ...prev.map((c) => (c.id === clip.id ? { ...c, volume: 0 } : c)),
        {
          id: `aud-clean-${Date.now()}`,
          track: "audio",
          kind: "audio",
          mediaId: id,
          serverMediaId: data.media_id,
          name: `✨ Đã khử ồn (${clip.name})`,
          start: clip.start,
          duration: clip.duration,
          mediaOffset: clip.mediaOffset || 0,
          volume: 1,
        },
      ]);
      setStatusText("✅ Đã khử ồn & chèn bản âm thanh sạch xuống Track 5!");
    } catch (e) {
      setErrorMsg(e.message);
    } finally {
      setIsBusyAI(false);
    }
  };

  // Timeline Clip Operations: Move, Trim, Split, Duplicate, Delete, LosslessCut
  const handleUpdateClip = useCallback((id, patch) => {
    setClips((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);

  const handleMoveClip = useCallback((id, newStart) => {
    setClips((prev) => prev.map((c) => (c.id === id ? { ...c, start: newStart } : c)));
  }, []);

  const handleTrimClip = useCallback((id, newStart, newDuration, newOffset) => {
    setClips((prev) =>
      prev.map((c) => (c.id === id ? { ...c, start: newStart, duration: newDuration, mediaOffset: newOffset } : c))
    );
  }, []);

  const handleSplitClipAt = (clipId, t) => {
    const target = clips.find((c) => c.id === clipId);
    if (!target) return;
    if (t <= target.start + 0.2 || t >= target.start + target.duration - 0.2) {
      setStatusText("Di chuyển vị trí cắt vào bên trong clip.");
      return;
    }
    const leftDur = Number((t - target.start).toFixed(2));
    const rightDur = Number((target.duration - leftDur).toFixed(2));
    const rightClip = {
      ...target,
      id: `${target.kind}-${Date.now()}`,
      start: Number(t.toFixed(2)),
      duration: rightDur,
      mediaOffset: Number(((target.mediaOffset || 0) + leftDur).toFixed(2)),
      name: `${target.name} (2)`,
    };
    commitClips((prev) => prev.flatMap((c) => (c.id === target.id ? [{ ...c, duration: leftDur }, rightClip] : [c])));
    setSelectedClipId(rightClip.id);
    setStatusText(`✂️ Đã cắt đôi clip tại ${t.toFixed(1)}s.`);
  };

  const handleSplitSelected = () => {
    if (!selectedClipId) return;
    handleSplitClipAt(selectedClipId, playheadRef.current);
  };

  const handleDuplicateSelected = () => {
    const target = clips.find((c) => c.id === selectedClipId);
    if (!target) return;
    const dup = {
      ...target,
      id: `${target.kind}-${Date.now()}`,
      start: Number((target.start + target.duration).toFixed(2)),
      name: `${target.name} (Copy)`,
    };
    commitClips((prev) => [...prev, dup]);
    setSelectedClipId(dup.id);
  };

  const handleDeleteSelected = () => {
    if (!selectedClipId) return;
    commitClips((prev) => prev.filter((c) => c.id !== selectedClipId));
    setSelectedClipId(null);
  };

  // LosslessCut FFmpeg instant export (-c copy, zero quality loss)
  const handleLosslessCutSelected = async () => {
    const target = clips.find((c) => c.id === selectedClipId);
    if (!target?.serverMediaId) return;
    setErrorMsg("");
    setIsExporting(true);
    setExportStatus("⚡ FFmpeg LosslessCut đang cắt trực tiếp (không render lại)...");
    try {
      const startSec = target.mediaOffset || 0;
      const endSec = startSec + target.duration;
      const res = await fetch("/api/export/lossless-cut", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ media_id: target.serverMediaId, start_sec: startSec, end_sec: endSec }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "LosslessCut thất bại.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const fname = `ICTC_LosslessCut_${Date.now()}.mp4`;
      setLastExportUrl(url);
      setLastExportName(fname);
      const a = document.createElement("a");
      a.href = url;
      a.download = fname;
      a.click();
      setStatusText(`✅ Đã cắt nhanh LosslessCut (${target.duration.toFixed(1)}s) giữ 100% chất lượng gốc!`);
    } catch (e) {
      setErrorMsg(e.message);
    } finally {
      setIsExporting(false);
      setExportStatus("");
    }
  };

  // Full Project Export (Canvas 60fps + Audio Mix -> Optional FFmpeg Hardware MP4 H.264 transcode)
  const handleExportProject = async (toMp4ViaFFmpeg = true) => {
    if (!license?.can_export_hd) {
      setShowLicenseModal(true);
      return;
    }
    setErrorMsg("");
    setLastExportUrl("");
    setIsExporting(true);
    setExportStatus("🔴 Đang ghi hình Timeline 60fps...");

    try {
      if (!audioCtxRef.current) {
        const AC = window.AudioContext || window.webkitAudioContext;
        const ctx = new AC();
        const dest = ctx.createMediaStreamDestination();
        audioCtxRef.current = ctx;
        mediaDestRef.current = dest;
      }
      if (audioCtxRef.current.state === "suspended") await audioCtxRef.current.resume();

      // Tap all HTMLMediaElements into Web Audio destination
      for (const el of mediaElementsRef.current.values()) {
        if (el instanceof HTMLMediaElement && !connectedMediaAudioRef.current.has(el)) {
          try {
            const src = audioCtxRef.current.createMediaElementSource(el);
            src.connect(audioCtxRef.current.destination);
            src.connect(mediaDestRef.current);
            connectedMediaAudioRef.current.add(el);
          } catch {}
        }
      }

      const canvasStream = canvasRef.current.captureStream(60);
      const audioTracks = mediaDestRef.current.stream.getAudioTracks();
      const stream = new MediaStream([...canvasStream.getVideoTracks(), ...audioTracks]);
      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
        ? "video/webm;codecs=vp9,opus"
        : "video/webm";

      const chunks = [];
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 12_000_000, audioBitsPerSecond: 192_000 });
      rec.ondataavailable = (ev) => {
        if (ev.data?.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise((resolve) => {
        rec.onstop = () => resolve(new Blob(chunks, { type: mime }));
      });

      // Respect FilmCraft In -> Out export range when set
      const rangeStart = inPoint !== null ? Math.max(0, inPoint) : 0;
      const rangeEnd = outPoint !== null && outPoint > rangeStart + 0.2 ? Math.min(totalDurationRef.current, outPoint) : totalDurationRef.current;

      setShuttleSpeed(1);
      playheadRef.current = rangeStart;
      setPlayheadSec(rangeStart);
      isPlayingRef.current = true;
      setIsPlaying(true);
      syncMediaToPlayhead(rangeStart, true, true);
      rec.start(250);

      await new Promise((resolve) => {
        const check = setInterval(() => {
          if (!isPlayingRef.current || playheadRef.current >= rangeEnd - 0.05) {
            clearInterval(check);
            isPlayingRef.current = false;
            setIsPlaying(false);
            resolve();
          }
        }, 100);
      });

      rec.stop();
      const rawBlob = await donePromise;

      if (toMp4ViaFFmpeg) {
        setExportStatus("⚙️ FFmpeg đang đóng gói MP4 H.264 (h264_amf / libx264)...");
        const form = new FormData();
        form.append("file", rawBlob, "timeline_capture.webm");
        form.append("fps", "60");
        const res = await fetch("/api/export/mp4", { method: "POST", body: form });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || "FFmpeg xuất MP4 thất bại.");
        }
        const enc = res.headers.get("X-FFmpeg-Encoder") || "h264";
        const mp4Blob = await res.blob();
        const url = URL.createObjectURL(mp4Blob);
        const fname = `ICTC_ProClip_${aspectRatio.replace(":", "x")}_${Date.now()}.mp4`;
        setLastExportUrl(url);
        setLastExportName(fname);
        const a = document.createElement("a");
        a.href = url;
        a.download = fname;
        a.click();
        setStatusText(`✅ Đã xuất MP4 H.264 (${enc}) thành công — không Watermark!`);
      } else {
        const url = URL.createObjectURL(rawBlob);
        const fname = `ICTC_ProClip_${aspectRatio.replace(":", "x")}_${Date.now()}.webm`;
        setLastExportUrl(url);
        setLastExportName(fname);
        const a = document.createElement("a");
        a.href = url;
        a.download = fname;
        a.click();
        setStatusText("✅ Đã xuất WebM 60fps thành công!");
      }
    } catch (e) {
      setErrorMsg(e.message || "Lỗi xuất video.");
    } finally {
      isPlayingRef.current = false;
      setIsPlaying(false);
      setIsExporting(false);
      setExportStatus("");
    }
  };

  // Direct pointer drag-to-move on Preview Canvas for selected clip or subtitle
  const handleCanvasPointerDown = (e) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;

    // Hit-test topmost active layer
    const entries = Object.entries(hitBoxesRef.current).reverse();
    const hit = entries.find(([, b]) => nx >= b.x && nx <= b.x + b.w && ny >= b.y && ny <= b.y + b.h);
    if (!hit) return;
    const [hitId] = hit;
    if (hitId === "__subtitle__") {
      dragCanvasRef.current = { id: "__subtitle__", sx: e.clientX, sy: e.clientY, ox: subPosXY.x, oy: subPosXY.y };
      return;
    }
    const target = clipsRef.current.find((c) => c.id === hitId);
    if (!target) return;
    setSelectedClipId(hitId);
    if (target.kind === "intro") return;
    dragCanvasRef.current = { id: hitId, sx: e.clientX, sy: e.clientY, ox: target.x ?? 0.5, oy: target.y ?? 0.5 };
  };

  useEffect(() => {
    const onMove = (e) => {
      const d = dragCanvasRef.current;
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!d || !rect) return;
      const dx = (e.clientX - d.sx) / rect.width;
      const dy = (e.clientY - d.sy) / rect.height;
      const nx = Math.max(0.05, Math.min(0.95, d.ox + dx));
      const ny = Math.max(0.05, Math.min(0.95, d.oy + dy));
      if (d.id === "__subtitle__") {
        setSubPosXY({ x: nx, y: ny });
      } else {
        handleUpdateClip(d.id, { x: nx, y: ny });
      }
    };
    const onUp = () => {
      dragCanvasRef.current = null;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [handleUpdateClip]);

  const selectedClip = clips.find((c) => c.id === selectedClipId) || null;
  const canLosslessCut = Boolean(selectedClip?.serverMediaId && selectedClip?.kind === "video");

  return (
    <div
      className="h-screen w-screen bg-[#050914] text-slate-100 flex flex-col overflow-hidden"
      style={{
        backgroundImage:
          "radial-gradient(1200px 600px at 85% -10%, rgba(34,211,238,0.09), transparent 60%), radial-gradient(900px 500px at -10% 110%, rgba(251,191,36,0.06), transparent 60%)",
      }}
    >
      <LicenseUpdateModal
        open={showLicenseModal}
        onClose={() => setShowLicenseModal(false)}
        appInfo={appInfo}
        license={license}
        onLicenseChanged={setLicense}
        updateInfo={updateInfo}
        onCheckUpdate={checkUpdates}
        isCheckingUpdate={isCheckingUpdate}
      />

      <ExportModal
        open={showExportModal}
        onClose={() => setShowExportModal(false)}
        aspectRatio={aspectRatio}
        totalDuration={totalDuration}
        isExporting={isExporting}
        exportStatus={exportStatus}
        onExportFastFFmpeg={async (res, fps, name) => {
          await handleFastFFmpegRender(res, fps, name);
          setShowExportModal(false);
        }}
        onExportMp4={async () => {
          await handleExportProject(true);
          setShowExportModal(false);
        }}
        onExportWebm={async () => {
          await handleExportProject(false);
          setShowExportModal(false);
        }}
        onExportSrt={() => {
          const blob = new Blob([exportCuesToSrt(subtitleCues)], { type: "text/plain;charset=utf-8" });
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = `ICTC_Subtitles_${Date.now()}.srt`;
          a.click();
        }}
        hasSubtitles={subtitleCues.length > 0}
      />

      {/* TOP FILMORA 14 PRO HEADER */}
      <header className="h-12 shrink-0 border-b border-[#272b33] bg-[#14171c] px-4 flex items-center justify-between gap-3 z-40">
        <div className="flex items-center gap-2.5">
          <img
            src="/icons/ictc-film-64.png"
            alt="ICTC Film"
            className="w-8 h-8 rounded-lg shadow-md shadow-[#00d2b8]/30 shrink-0"
          />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-black tracking-wide text-white">{appInfo.app_name}</h1>
              <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/40 text-[10px] font-bold text-cyan-300">
                v{appInfo.version}
              </span>
            </div>
            <p className="text-[10px] text-slate-400">
              Multi-Track NLE • Thư viện Intro • FFmpeg MP4 / LosslessCut • Whisper AI
            </p>
          </div>
        </div>

        {/* Center Quick Aspect & Undo/Redo */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 glass-bar p-0.5 rounded-lg text-[11px]">
            <button
              type="button"
              onClick={() => setAspectRatio("16:9")}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold ${
                aspectRatio === "16:9" ? "bg-cyan-500 text-slate-950" : "text-slate-400 hover:text-white"
              }`}
            >
              <Monitor className="w-3.5 h-3.5" /> 16:9
            </button>
            <button
              type="button"
              onClick={() => setAspectRatio("9:16")}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold ${
                aspectRatio === "9:16" ? "bg-[#00d2b8] text-slate-950" : "text-slate-400 hover:text-white"
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" /> 9:16
            </button>
            <button
              type="button"
              onClick={() => setAspectRatio("1:1")}
              className={`px-2 py-1 rounded-md font-semibold ${
                aspectRatio === "1:1" ? "bg-[#00d2b8] text-slate-950" : "text-slate-400 hover:text-white"
              }`}
            >
              1:1
            </button>
          </div>

          <button
            type="button"
            disabled={!historyPast.length}
            onClick={handleUndo}
            title="Hoàn tác (Undo)"
            className="p-1.5 rounded-lg glass-bar text-slate-300 hover:text-white disabled:opacity-35"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!historyFuture.length}
            onClick={handleRedo}
            title="Làm lại (Redo)"
            className="p-1.5 rounded-lg glass-bar text-slate-300 hover:text-white disabled:opacity-35"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleSaveProject}
            title="Lưu dự án (.ictcproj)"
            className="p-1.5 rounded-lg glass-bar text-slate-300 hover:text-cyan-300"
          >
            <Save className="w-3.5 h-3.5" />
          </button>
          <label
            title="Mở dự án (.ictcproj)"
            className="p-1.5 rounded-lg glass-bar text-slate-300 hover:text-amber-300 cursor-pointer"
          >
            <FolderInput className="w-3.5 h-3.5" />
            <input type="file" accept=".ictcproj,.json" onChange={handleLoadProject} className="hidden" />
          </label>
          <button
            type="button"
            onClick={() => {
              setLayoutSizes({ leftPct: 26, rightPct: 25, timelineH: 252 });
              setStatusText("Đã đặt lại bố cục 4 khung mặc định.");
            }}
            title="Đặt lại bố cục kéo thả về mặc định"
            className="px-2 py-1 rounded-lg glass-bar text-[10px] text-slate-300 hover:text-cyan-300"
          >
            Bố cục
          </button>
          <button
            type="button"
            onClick={handleCacheCleanup}
            title="Dọn bộ nhớ đệm tạm (Smart Cache Cleanup)"
            className="px-2 py-1 rounded-lg glass-bar text-[10px] text-slate-300 hover:text-amber-300"
          >
            🧹 Cache
          </button>
        </div>

        {/* Right: License/Update + Export MP4 + Status */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLicenseModal(true)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition ${
              updateInfo?.has_update
                ? "bg-emerald-500/20 border-emerald-400 text-emerald-200 animate-pulse"
                : license?.status === "licensed"
                  ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-300"
                  : "bg-amber-500/15 border-amber-400/50 text-amber-200"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {updateInfo?.has_update
              ? `Có bản v${updateInfo.latest_version}!`
              : license?.status === "licensed"
                ? "ICTC PRO"
                : `Dùng thử (${license?.trial_days_left ?? 7} ngày)`}
          </button>

          <button
            type="button"
            disabled={isExporting}
            onClick={() => setShowExportModal(true)}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg f14-teal-btn text-xs font-black disabled:opacity-50"
          >
            {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Video className="w-3.5 h-3.5" />}
            Xuất Video
          </button>

          <TopStatusBar
            fpsRef={fpsRef}
            notifications={notifications}
            settings={{
              showFloor: true,
              setShowFloor: () => {},
              showHud: true,
              setShowHud: () => {},
              showSubs: true,
              setShowSubs: () => {},
            }}
          />
        </div>
      </header>

      {/* MIDDLE 3-ZONE DRAG-RESIZABLE WORKSPACE */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT PANEL: Filmora 14 6-Category Resource Library */}
        <aside
          style={{ width: `${layoutSizes.leftPct}%` }}
          className="shrink-0 border-r border-[#272b33] bg-[#181b20] flex flex-col min-h-0"
        >
          <div className="grid grid-cols-6 border-b border-[#272b33] bg-[#14171c] text-[9px] font-bold">
            {[
              { id: "intro", label: "Intro", icon: Sparkles },
              { id: "media", label: "Media", icon: FolderOpen },
              { id: "audio", label: "Âm thanh", icon: Music },
              { id: "text", label: "Tiêu đề", icon: Type },
              { id: "transitions", label: "Chuyển", icon: Shuffle },
              { id: "fx", label: "FX / Sub", icon: SlidersHorizontal },
            ].map((t) => {
              const Icon = t.icon;
              const act = leftTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setLeftTab(t.id)}
                  className={`py-2 flex flex-col items-center gap-0.5 border-b-2 transition ${
                    act ? "border-[#00d2b8] text-[#00d2b8] bg-[#1d232b]" : "border-transparent text-slate-400 hover:text-white"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {leftTab === "intro" && <IntroLibraryPanel onInsertIntro={handleInsertIntro} />}

            {leftTab === "media" && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="flex flex-col items-center justify-center gap-1 border border-dashed border-[#00d2b8]/50 rounded-xl p-2.5 bg-[#121418] hover:border-[#00d2b8] cursor-pointer text-center">
                    <Upload className="w-4 h-4 text-[#00d2b8]" />
                    <span className="text-[11px] font-bold text-white">Nhập Media</span>
                    <span className="text-[9px] text-slate-400">Video • Ảnh • MC • MP3</span>
                    <input
                      type="file"
                      multiple
                      accept="video/*,image/*,audio/*"
                      onChange={handleUploadMedia}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleToggleScreenRecord}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl p-2.5 border text-center transition ${
                      isScreenRec
                        ? "bg-rose-600/25 border-rose-400 text-rose-200 animate-pulse"
                        : "bg-[#121418] border-[#2d323c] hover:border-rose-400/60 text-slate-200"
                    }`}
                  >
                    <Circle className={`w-4 h-4 ${isScreenRec ? "fill-rose-500 text-rose-500" : "text-rose-400"}`} />
                    <span className="text-[11px] font-bold">{isScreenRec ? "Dừng Quay" : "Quay Màn Hình"}</span>
                    <span className="text-[9px] text-slate-400">Ghi thẳng vào Timeline</span>
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Kho Media ({mediaBin.length})</span>
                  <select
                    value={whisperConfig.model}
                    onChange={(e) => setWhisperConfig((prev) => ({ ...prev, model: e.target.value }))}
                    className="rounded bg-slate-950 border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-200"
                    title="Độ chính xác SYSTRAN/faster-whisper"
                  >
                    <option value="tiny">Whisper Tiny (Nhanh)</option>
                    <option value="base">Whisper Base (Chuẩn)</option>
                    <option value="small">Whisper Small (Chính xác)</option>
                    <option value="medium">Whisper Medium (Cao)</option>
                    <option value="turbo">Whisper Large-v3-Turbo</option>
                  </select>
                </div>

                <div className="space-y-2">
                  {mediaBin.map((item) => (
                    <div key={item.id} className="rounded-lg bg-slate-950/80 border border-slate-800 p-2 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white truncate">{item.name}</span>
                        <span className="text-[10px] text-slate-400 shrink-0">{item.duration}s</span>
                      </div>
                      <div className="flex flex-wrap gap-1 text-[10px]">
                        <button
                          type="button"
                          onClick={() => addMediaToTrack(item, item.kind === "audio" ? "audio" : "video")}
                          className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/25 font-semibold"
                        >
                          + {item.kind === "audio" ? "Track 5 Audio" : "Track 1 Video"}
                        </button>
                        {item.kind !== "audio" && (
                          <button
                            type="button"
                            onClick={() => addMediaToTrack(item, "overlay")}
                            className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 font-semibold"
                          >
                            + Track 2 MC/Overlay
                          </button>
                        )}
                        {(item.kind === "video" || item.kind === "audio") && (
                          <button
                            type="button"
                            disabled={isBusyAI}
                            onClick={() => handleTranscribeMedia(item)}
                            className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-200 border border-amber-400/35 hover:bg-amber-500/25 font-semibold flex items-center gap-1"
                          >
                            <Wand2 className="w-3 h-3" /> Tách phụ đề Whisper
                          </button>
                        )}
                        {item.kind === "video" && item.serverMediaId && item.width > 1280 && !item.hasProxy && (
                          <button
                            type="button"
                            disabled={isBusyAI}
                            onClick={() => handleCreateProxy(item)}
                            className="px-2 py-0.5 rounded bg-[#00d2b8]/15 text-[#00d2b8] border border-[#00d2b8]/40 hover:bg-[#00d2b8]/25 font-semibold"
                          >
                            ⚡ Proxy 720p (60fps)
                          </button>
                        )}
                        {item.hasProxy && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                            Proxy 720p OK
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {leftTab === "audio" && (
              <div className="space-y-3">
                <VoiceStudioPanel
                  ttsScript={ttsScript}
                  onScriptChange={setTtsScript}
                  ttsVoice={ttsVoice}
                  onVoiceChange={setTtsVoice}
                  ttsRate={ttsRate}
                  onRateChange={setTtsRate}
                  subtitleCues={subtitleCues}
                  mediaBin={mediaBin}
                  isBusy={isBusyAI}
                  onGenerateProVoice={handleGenerateProVoice}
                  onGenerateConversation={handleGenerateConversation}
                  onDubFromSrt={handleDubFromSrt}
                  onDirectMicRecorded={handleDirectMicRecorded}
                  onAutoBuildVideoFromScript={handleAutoBuildVideoFromScript}
                />

                {/* Built-in Royalty-Free SFX & BGM Library */}
                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase text-amber-300">Thư viện Hiệu ứng Âm thanh (SFX Miễn phí)</p>
                  {BUILTIN_SFX.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-lg bg-[#121418] border border-[#272b33] px-2.5 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{s.name}</p>
                        <p className="text-[10px] text-slate-400">
                          {s.category} • {s.duration}s
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddBuiltinSfx(s.id)}
                        className="shrink-0 px-2 py-1 rounded bg-[#00d2b8]/15 border border-[#00d2b8]/45 text-[#00d2b8] hover:bg-[#00d2b8]/25 text-[10px] font-bold"
                      >
                        + Track 5
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {leftTab === "transitions" && (
              <div className="space-y-2.5 text-[11px]">
                <p className="text-slate-400">
                  Chọn 1 clip trên Timeline rồi bấm vào hiệu ứng chuyển cảnh bên dưới để áp dụng ngay:
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {FILMORA_TRANSITIONS.map((tr) => {
                    const active = selectedClip?.transition === tr.id;
                    return (
                      <button
                        key={tr.id}
                        type="button"
                        disabled={!selectedClip}
                        onClick={() => {
                          if (!selectedClip) return;
                          handleUpdateClip(selectedClip.id, { transition: tr.id });
                          setStatusText(`✅ Đã áp dụng chuyển cảnh "${tr.name}".`);
                        }}
                        className={`p-2.5 rounded-lg border text-left transition disabled:opacity-40 ${
                          active
                            ? "border-[#00d2b8] bg-[#00d2b8]/15 text-white"
                            : "border-[#2b303b] bg-[#121418] hover:border-[#00d2b8]/50 text-slate-200"
                        }`}
                      >
                        <p className="text-[11px] font-bold truncate">{tr.name}</p>
                        <p className="text-[9px] text-slate-400 mt-0.5">{tr.category}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {leftTab === "text" && (
              <div className="space-y-2.5">
                <p className="text-[11px] text-slate-400">Chèn tiêu đề động hoặc bảng tên Lower-Third vào vị trí Playhead trên Track 3:</p>
                <button
                  type="button"
                  onClick={() => handleAddTextClip("title")}
                  className="w-full p-3 rounded-xl glass-card border text-left space-y-1"
                >
                  <p className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-cyan-400" /> Tiêu đề lớn (Kinetic Title)
                  </p>
                  <p className="text-[10px] text-slate-400">Chữ đậm phát sáng, kéo thả tự do trên màn hình Preview</p>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddTextClip("lower-third")}
                  className="w-full p-3 rounded-xl glass-card border text-left space-y-1"
                >
                  <p className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-amber-400" /> Bảng tên / Lower-Third HUD
                  </p>
                  <p className="text-[10px] text-slate-400">Khung kính mờ kèm thanh nhấn cyan/vàng chuyên nghiệp</p>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddTextClip("capcut-hook")}
                  className="w-full p-3 rounded-xl glass-card border text-left space-y-1"
                >
                  <p className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-amber-400" /> CapCut Viral Hook (Nền vàng chữ đen)
                  </p>
                  <p className="text-[10px] text-slate-400">Mẫu tiêu đề câu mở đầu cực nổi cho TikTok / Reels / Shorts</p>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddTextClip("capcut-neon")}
                  className="w-full p-3 rounded-xl glass-card border text-left space-y-1"
                >
                  <p className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-cyan-400" /> CapCut Neon Cyber Glow
                  </p>
                  <p className="text-[10px] text-slate-400">Viền phát sáng hiện đại cho video công nghệ &amp; review</p>
                </button>
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => handleAddTextClip("callout-box")}
                    className="p-2.5 rounded-xl glass-card border text-left"
                  >
                    <p className="text-[11px] font-bold text-rose-400">⬜ Khung khoanh vùng</p>
                    <p className="text-[9px] text-slate-400 mt-0.5">Nhấn mạnh nút bấm trên clip</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddTextClip("callout-arrow")}
                    className="p-2.5 rounded-xl glass-card border text-left"
                  >
                    <p className="text-[11px] font-bold text-amber-300">➔ Mũi tên chỉ dẫn</p>
                    <p className="text-[9px] text-slate-400 mt-0.5">Xoay &amp; kéo thả tự do</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddBlurClip("gaussian")}
                    className="p-2.5 rounded-xl glass-card border text-left"
                  >
                    <p className="text-[11px] font-bold text-cyan-300">🌫️ Làm mờ Che mặt</p>
                    <p className="text-[9px] text-slate-400 mt-0.5">Gaussian Blur + Tracking</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddBlurClip("mosaic")}
                    className="p-2.5 rounded-xl glass-card border text-left"
                  >
                    <p className="text-[11px] font-bold text-purple-300">🔲 Che Mosaic</p>
                    <p className="text-[9px] text-slate-400 mt-0.5">Che thông tin nhạy cảm</p>
                  </button>
                </div>
              </div>
            )}

            {leftTab === "fx" && (
              <div className="space-y-3 text-[11px]">
                <div className="rounded-xl bg-slate-950/75 border border-cyan-500/20 p-2.5 space-y-2">
                  <p className="font-bold text-cyan-300 uppercase text-[10px]">Hiệu ứng Điện ảnh Toàn khung (Filmora FX)</p>
                  {[
                    { k: "progressBar", label: "Thanh tiến trình (Progress Bar trên cùng)" },
                    { k: "safeZone", label: "Khung vùng an toàn TikTok / Reels (9:16)" },
                    { k: "vignette", label: "Viền tối điện ảnh (Cinematic Vignette)" },
                    { k: "lightLeak", label: "Ánh sáng vàng chuyển động (Light Leak)" },
                    { k: "scanlines", label: "Lưới phát sóng (Broadcast Scanlines)" },
                  ].map((fx) => (
                    <label key={fx.k} className="flex items-center justify-between cursor-pointer py-0.5 text-slate-200">
                      <span>{fx.label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(stageFX[fx.k])}
                        onChange={(e) => setStageFX((prev) => ({ ...prev, [fx.k]: e.target.checked }))}
                        className="accent-cyan-400"
                      />
                    </label>
                  ))}
                  <label className="flex items-center justify-between cursor-pointer pt-1.5 border-t border-slate-800 text-amber-200">
                    <span>Tự hạ nhạc nền khi có giọng nói (Audio Ducking)</span>
                    <input
                      type="checkbox"
                      checked={audioDucking}
                      onChange={(e) => setAudioDucking(e.target.checked)}
                      className="accent-amber-400"
                    />
                  </label>
                </div>

                <div className="space-y-1.5">
                  <p className="font-bold text-amber-300 uppercase text-[10px]">Stickers &amp; Nhãn nổi (Chèn vào Track 3)</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { label: "● LIVE", col: "#ef4444" },
                      { label: "★ ICTC OFFICIAL", col: "#0284c7" },
                      { label: "🔥 HOT 2026", col: "#f97316" },
                      { label: "▶ SUBSCRIBE", col: "#dc2626" },
                      { label: "✦ HƯỚNG DẪN", col: "#10b981" },
                      { label: "⚡ 4K ULTRA HD", col: "#eab308" },
                    ].map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => handleAddSticker(s.label, s.col)}
                        className="py-1.5 px-2 rounded-lg font-black text-[10px] text-white border border-white/15 hover:brightness-110 transition truncate"
                        style={{ backgroundColor: s.col }}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <SubtitleEditorPanel
                  subtitleSource="custom"
                  onSourceChange={() => {}}
                  cues={subtitleCues}
                  onTextCutCue={handleTextCutCue}
                  onSeekToSec={(sec) => handleSeek(sec)}
                  dualLanguage={dualLanguageSubs}
                  onDualLanguageChange={setDualLanguageSubs}
                  onTranslateSubtitles={handleTranslateSubtitles}
                  isTranslating={isTranslatingSubs}
                  mediaBin={mediaBin}
                  whisperConfig={whisperConfig}
                  onWhisperConfigChange={setWhisperConfig}
                  onTranscribeMedia={handleTranscribeMedia}
                  onBurnSubtitles={handleBurnSubtitlesToClip}
                  isBusyAI={isBusyAI}
                  isBurning={isBurningSubs}
                  lastWhisperInfo={lastWhisperInfo}
                  onUpdateCue={(id, patch) =>
                    setSubtitleCues((prev) =>
                      prev.map((c) => {
                        if (c.id !== id) return c;
                        const next = { ...c, ...patch };
                        next.words = estimateCueWords(next.text, next.start_ms, next.end_ms);
                        return next;
                      })
                    )
                  }
                  onAddCue={() =>
                    setSubtitleCues((prev) => {
                      const s = prev.length ? prev[prev.length - 1].end_ms + 200 : Math.round(playheadRef.current * 1000);
                      const e = s + 2800;
                      const text = "Phụ đề mới...";
                      return [...prev, { id: `cue-${Date.now()}`, start_ms: s, end_ms: e, text, words: estimateCueWords(text, s, e) }];
                    })
                  }
                  onRemoveCue={(id) => setSubtitleCues((prev) => prev.filter((c) => c.id !== id))}
                  onAutoAlignFromScript={() => setSubtitleCues(autoAlignScriptToDuration(ttsScript, totalDuration))}
                  onImportSrt={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setSubtitleCues(parseSrt(await f.text()));
                  }}
                  onExportSrt={() => {
                    const blob = new Blob([exportCuesToSrt(subtitleCues)], { type: "text/plain;charset=utf-8" });
                    const a = document.createElement("a");
                    a.href = URL.createObjectURL(blob);
                    a.download = `ICTC_Subtitles_${Date.now()}.srt`;
                    a.click();
                  }}
                  subStyle={subStyle}
                  onSubStyleChange={setSubStyle}
                  subPosition={subPosition}
                  onSubPositionChange={setSubPosition}
                  subFontScale={subFontScale}
                  onSubFontScaleChange={setSubFontScale}
                  subOffsetMs={subOffsetMs}
                  onSubOffsetChange={setSubOffsetMs}
                  hasClip={mediaBin.length > 0}
                />
              </div>
            )}

            {errorMsg && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-[11px] text-rose-300">
                ⚠️ {errorMsg}
              </div>
            )}
          </div>
        </aside>

        {/* Resizable Divider: Left <-> Center */}
        <div
          onPointerDown={(e) => startResizeLayout("left", e)}
          title="Kéo để chỉnh độ rộng Thư viện"
          className="w-1 shrink-0 cursor-col-resize bg-transparent hover:bg-[#00d2b8]/60 transition"
        />

        {/* CENTER PANEL: Interactive 60fps Canvas Preview */}
        <main className="flex-1 min-w-0 bg-[#030712] flex flex-col min-h-0 p-3 gap-2">
          <div
            ref={stageRef}
            className="flex-1 min-h-0 rounded-xl border border-cyan-500/20 bg-slate-950/90 flex items-center justify-center p-2 relative overflow-hidden"
          >
            {isExporting && (
              <div className="absolute inset-0 z-30 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-9 h-9 text-amber-400 animate-spin" />
                <p className="text-xs font-bold text-amber-200">{exportStatus}</p>
              </div>
            )}
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              className="max-w-full max-h-full rounded-lg shadow-2xl border border-[#2b303b] cursor-grab active:cursor-grabbing"
              style={{ aspectRatio: aspectRatio === "9:16" ? "9 / 16" : aspectRatio === "1:1" ? "1 / 1" : "16 / 9" }}
            />
          </div>

          {/* Filmora 14 Player Transport Bar (Frame Step, Timecode HH:MM:SS:FF, Snapshot PNG, Fullscreen) */}
          <div className="shrink-0 glass-bar rounded-xl px-3 py-1.5 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleSeek(playheadRef.current - 1 / 30)}
                title="Lùi 1 khung hình (-1f)"
                className="p-1.5 rounded bg-[#14171c] hover:bg-slate-800 text-slate-300"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                className="w-8 h-8 rounded-full f14-teal-btn flex items-center justify-center shadow"
              >
                {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={() => handleSeek(playheadRef.current + 1 / 30)}
                title="Tiến 1 khung hình (+1f)"
                className="p-1.5 rounded bg-[#14171c] hover:bg-slate-800 text-slate-300"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleSeek(0)}
                title="Về đầu Timeline"
                className="p-1.5 rounded bg-[#14171c] hover:bg-slate-800 text-slate-300"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <span className="ml-1 font-mono text-[11px] font-bold text-[#00d2b8] tabular-nums">
                {String(Math.floor(playheadSec / 60)).padStart(2, "0")}:
                {String(Math.floor(playheadSec % 60)).padStart(2, "0")}:
                {String(Math.floor((playheadSec % 1) * 30)).padStart(2, "0")}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSnapshotPng}
                title="Chụp ảnh khung hình PNG (Filmora Snapshot)"
                className="p-1.5 rounded-lg bg-[#14171c] hover:bg-slate-800 text-slate-200 hover:text-[#00d2b8]"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => setMuted((m) => !m)} className="text-slate-300 hover:text-[#00d2b8]">
                {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={muted ? 0 : volume}
                onChange={(e) => setVolume(parseFloat(e.target.value))}
                className="w-16 accent-[#00d2b8] h-1"
              />
              <button
                type="button"
                onClick={() => stageRef.current?.requestFullscreen?.().catch(() => {})}
                className="p-1.5 rounded-lg bg-[#14171c] hover:bg-slate-800 text-slate-300"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {lastExportUrl && (
            <div className="shrink-0 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 flex items-center justify-between text-[11px]">
              <span className="text-emerald-300 font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Đã xuất thành công: {lastExportName}
              </span>
              <a
                href={lastExportUrl}
                download={lastExportName}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-500 text-slate-950 font-bold"
              >
                <Download className="w-3 h-3" /> Tải lại
              </a>
            </div>
          )}
        </main>

        {/* Resizable Divider: Center <-> Right */}
        <div
          onPointerDown={(e) => startResizeLayout("right", e)}
          title="Kéo để chỉnh độ rộng Bảng thuộc tính"
          className="w-1 shrink-0 cursor-col-resize bg-transparent hover:bg-[#00d2b8]/60 transition"
        />

        {/* RIGHT PANEL: Inspector (Color Curves/Wheels/HSL + Scopes, Transitions, Skin Smooth, Chroma-Key, Keyframes, Reverse) */}
        <aside
          style={{ width: `${layoutSizes.rightPct}%` }}
          className="shrink-0 border-l border-[#272b33] bg-[#181b20] min-h-0 overflow-hidden"
        >
          <InspectorPanel
            clip={selectedClip}
            playheadSec={playheadSec}
            sourceCanvasRef={canvasRef}
            systemFonts={systemFonts}
            onUpdate={handleUpdateClip}
            onDenoiseClip={handleDenoiseClip}
            onSeparateStem={handleSeparateStem}
            onDetectBeats={handleDetectBeats}
            onReverseClip={handleReverseClip}
            isDenoising={isBusyAI}
          />
        </aside>
      </div>

      {/* Resizable Divider: Top Workspace <-> Timeline */}
      <div
        onPointerDown={(e) => startResizeLayout("timeline", e)}
        title="Kéo để chỉnh chiều cao Timeline"
        className="h-1 shrink-0 cursor-row-resize bg-transparent hover:bg-[#00d2b8]/60 transition"
      />

      {/* BOTTOM: 5-TRACK PRO NLE TIMELINE */}
      <MultiTrackTimeline
        clips={clips}
        subtitleCues={subtitleCues}
        playheadSec={playheadSec}
        totalDuration={totalDuration}
        selectedClipId={selectedClipId}
        pxPerSec={pxPerSec}
        onZoomChange={setPxPerSec}
        onSeek={handleSeek}
        onSelectClip={setSelectedClipId}
        onMoveClip={handleMoveClip}
        onTrimClip={handleTrimClip}
        onSplitSelected={handleSplitSelected}
        onSplitClipAt={handleSplitClipAt}
        toolMode={toolMode}
        onToolModeChange={setToolMode}
        inPoint={inPoint}
        outPoint={outPoint}
        onSetInPoint={() => setInPoint(Number(playheadRef.current.toFixed(2)))}
        onSetOutPoint={() => setOutPoint(Number(playheadRef.current.toFixed(2)))}
        onClearInOut={() => {
          setInPoint(null);
          setOutPoint(null);
        }}
        onAutoCutSilenceSelected={handleAutoCutSilenceSelected}
        onRippleDeleteSelected={handleRippleDeleteSelected}
        onFreezeSelected={handleFreezeSelected}
        onAddMarker={handleAddMarker}
        markers={beatMarkers}
        waveformsMap={waveformsMap}
        onDuplicateSelected={handleDuplicateSelected}
        onDeleteSelected={handleDeleteSelected}
        onLosslessCutSelected={handleLosslessCutSelected}
        canLosslessCut={canLosslessCut}
        canFreeze={Boolean(selectedClip?.kind === "video" && selectedClip?.mediaId)}
        canAutoCutSilence={Boolean(selectedClip?.serverMediaId && (selectedClip?.kind === "video" || selectedClip?.kind === "audio"))}
        isAutoCutting={isBusyAI}
        trackStates={trackStates}
        onToggleTrackState={handleToggleTrackState}
        magneticSnap={magneticSnap}
        onToggleMagneticSnap={() => setMagneticSnap((v) => !v)}
        extraTracks={extraTracks}
        onAddExtraTrack={handleAddExtraTrack}
        onCompoundSelected={handleCompoundSelected}
        onDuplicateClipTo={handleDuplicateClipTo}
        onSelectSideClips={handleSelectSideClips}
        hoverScrub={hoverScrub}
        onToggleHoverScrub={() => setHoverScrub((v) => !v)}
        timelineTabs={timelineTabs}
        activeTimelineId={activeTimelineId}
        onSwitchTimeline={handleSwitchTimeline}
        onAddTimelineTab={handleAddTimelineTab}
        heightPx={layoutSizes.timelineH}
      />
    </div>
  );
}
