import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AudioLines,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Diamond,
  Download,
  Frame,
  ImagePlus,
  Layers,
  Maximize2,
  Mic,
  Minimize2,
  Music,
  Palette,
  Pause,
  Pencil,
  Play,
  Plus,
  Redo2,
  Scissors,
  Search,
  Shapes,
  Sparkles,
  Subtitles,
  SunMedium,
  Type,
  Undo2,
  Upload,
  UserCheck,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import {apiFetch} from '../lib/api';
import {
  type AspectRatio,
  type BeatAutoCutPreset,
  type CanvasFrameSettings,
  type CaptionPreset,
  type CaptionWordTiming,
  type ClipAdjustments,
  type ClipCrop,
  type ClipEffectPreset,
  type ClipFilterState,
  type ClipTransition,
  type CreatorProfile,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_CANVAS_FRAME,
  DEFAULT_CHROMA_KEY,
  DEFAULT_TEXT_STYLE,
  DEFAULT_TRACK_AUDIO,
  DEFAULT_TRANSFORM,
  type DoodleStroke,
  type ExportFormat,
  type ExportFps,
  type ExportResolution,
  type KeyframeChannel,
  type MediaAsset,
  type MediaKind,
  type PublishedTemplate,
  type ShapeKind,
  type SmartCutMarker,
  type TimelineClip,
  type TrackAudioSettings,
  type TrackId,
  type VoomcutProject,
  type VoomcutTask,
} from '../types/editor';
import {runAiCutoutOnSource} from '../utils/aiCutout';
import {
  decodeAudioWaveform,
  extractAudioToWav,
  generateSfxWavBlob,
  proAudioEngine,
  type SfxPresetId,
} from '../utils/audioEngine';
import {transcribeAudioForCaptions} from '../utils/autoCaptionsClient';
import {
  computeAutoEnhanceAdjustments,
  type LoadedMediaEntry,
  renderFrameToCanvas,
} from '../utils/canvasRenderer';
import {
  getMediaBlob,
  getProxyBlob,
  saveMediaBlob,
  saveProxyBlob,
} from '../utils/db';
import {FILTER_PRESETS} from '../utils/filters';
import {pickGalleryMedia} from '../utils/galleryPicker';
import {triggerSnapHaptic} from '../utils/haptics';
import {
  type CommandCategory,
  computeAffectedTracks,
  type HistoryStatus,
  ProjectCommandHistory,
  SnapshotProjectCommand,
} from '../utils/historyManager';
import {
  hasAnyChannelKeyframe,
  retimeClipKeyframe,
  toggleChannelKeyframe,
  TRANSFORM_KEYFRAME_CHANNELS,
  upsertChannelKeyframeValues,
} from '../utils/keyframes';
import {trackMotionAcrossClip} from '../utils/motionTracker';
import {EFFECT_PRESETS} from '../utils/presetsCatalog';
import {
  createImageProxyBlob,
  createVideoProxyBlob,
  preloadUpcomingTimelineClips,
  shouldGenerateImageProxy,
  shouldGenerateVideoProxy,
} from '../utils/proxyEngine';
import {
  evaluateSpeedRampRate,
  formatShortTimecode,
  formatTimecode,
  generateId,
  getCanvasDimensions,
  getProjectDuration,
  getSpeedRampedSourceOffset,
} from '../utils/timecode';
import {findClipTransitionSeam} from '../utils/transitions';
import {hasEndingOutro, VOOMCUT_OUTRO_DURATION} from '../utils/watermark';
import {AnimationsDrawer, EffectsDrawer} from './AnimationsEffectsDrawers';
import {AssetDrawer, type AssetDrawerTab} from './AssetDrawer';
import {AutoCaptionsModal} from './AutoCaptionsModal';
import {type BrushToolSettings, CanvasPreview} from './CanvasPreview';
import {
  AiAvatarPanel,
  AspectRatioPanel,
  CoverPickerModal,
  EDITOR_DOCK_TOOLS,
  type EditorDockTool,
  EditQuickPanel,
  OverlayPipPanel,
  ResizeCropSheet,
  ToolClipSearchModal,
  TransitionsDrawerPanel,
} from './EditorToolSheets';
import {ExportModal} from './ExportModal';
import {InlineTextQuickEditor} from './InlineTextQuickEditor';
import {InspectorPanel, type InspectorTab} from './InspectorPanel';
import {
  MediaPickerSheet,
  type TrimmedPickerSelection,
} from './MediaPickerSheet';
import {CoverPickerScreen} from './CoverPickerScreen';
import {DraggableAiOrb} from './DraggableAiOrb';
import {
  PostTemplateModal,
  type PublishTemplateMetaPayload,
} from './PostTemplateModal';
import {PostPublishStudioScreen} from './PostPublishStudioScreen';
import {ResolutionSettingsSheet} from './ResolutionSettingsSheet';
import {TextComposerDrawer} from './TextComposerDrawer';
import {Timeline} from './Timeline';
import {TransitionPicker} from './TransitionPicker';
import {getStockFileDuration} from '../utils/stockMediaLibrary';
import {UnifiedMediaPicker} from './UnifiedMediaPicker';

interface EditorWorkspaceProps {
  initialProject: VoomcutProject;
  initialDrawerTab?: AssetDrawerTab;
  aiToolsEnabled?: boolean;
  creatorProfile?: CreatorProfile;
  tasks?: VoomcutTask[];
  onPublishTemplate?: (
    project: VoomcutProject,
    meta: PublishTemplateMetaPayload
  ) => Promise<PublishedTemplate | void>;
  onTemplatePublishedNavigate?: () => void;
  onExportComplete?: (project: VoomcutProject, format: ExportFormat | 'png') => void;
  onOpenCreatorApply?: () => void;
  onOpenManageAccounts?: () => void;
  onSaveProject: (project: VoomcutProject) => void;
  onBackToHub: (latestProject: VoomcutProject) => void;
}

export function EditorWorkspace({
  initialProject,
  initialDrawerTab,
  aiToolsEnabled = true,
  creatorProfile,
  tasks = [],
  onPublishTemplate,
  onTemplatePublishedNavigate,
  onExportComplete,
  onOpenCreatorApply,
  onOpenManageAccounts,
  onSaveProject,
  onBackToHub,
}: EditorWorkspaceProps) {
  const [project, setProject] = useState<VoomcutProject>(initialProject);
  const historyRef = useRef<ProjectCommandHistory | null>(null);
  if (!historyRef.current) {
    historyRef.current = new ProjectCommandHistory(60);
  }
  const [historyStatus, setHistoryStatus] = useState<HistoryStatus>(() =>
    historyRef.current!.getStatus()
  );

  const [playhead, setPlayhead] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [timelineSelectionKind, setTimelineSelectionKind] = useState<
    'clip' | 'effect' | 'ending'
  >('clip');
  const selectedClipIdRef = useRef<string | null>(selectedClipId);
  selectedClipIdRef.current = selectedClipId;
  const [zoom, setZoom] = useState(68);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [magneticMainTrack, setMagneticMainTrack] = useState(true);
  const magneticMainTrackRef = useRef(magneticMainTrack);
  magneticMainTrackRef.current = magneticMainTrack;
  const [showSafeZones, setShowSafeZones] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [cropModeClipId, setCropModeClipId] = useState<string | null>(null);
  const [drawMode, setDrawMode] = useState(false);
  const [eyedropperMode, setEyedropperMode] = useState(false);
  const [transitionTarget, setTransitionTarget] = useState<{
    fromId: string;
    toId: string;
  } | null>(null);
  const [brushSettings, setBrushSettings] = useState<BrushToolSettings>({
    color: '#FF2E93',
    size: 14,
    opacity: 1,
    neon: true,
    eraser: false,
  });
  const [showCoverModal, setShowCoverModal] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showAutoCaptionsModal, setShowAutoCaptionsModal] = useState(false);
  const [isFullscreenPreview, setIsFullscreenPreview] = useState(false);
  const [showResolutionSheet, setShowResolutionSheet] = useState(false);
  const [showExportChoice, setShowExportChoice] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showPostTemplateModal, setShowPostTemplateModal] = useState(false);
  const [publishedStudioTemplate, setPublishedStudioTemplate] =
    useState<PublishedTemplate | null>(null);
  const [mediaPickerTarget, setMediaPickerTarget] = useState<{
    track?: TrackId;
    mode?: 'media' | 'extract-audio';
  } | null>(null);
  const [unifiedPickerState, setUnifiedPickerState] = useState<{
    purpose: 'import' | 'replace';
    track?: TrackId;
    replaceClipId?: string;
  } | null>(null);
  const [inlineTextEditClipId, setInlineTextEditClipId] = useState<string | null>(
    null
  );

  const [activeDockTool, setActiveDockTool] = useState<EditorDockTool>(() => {
    if (initialDrawerTab === 'ai') return 'captions';
    if (initialDrawerTab === 'filters') return 'filters';
    if (initialDrawerTab === 'audio') return 'audio';
    if (initialDrawerTab === 'text') return 'text';
    if (initialDrawerTab === 'shapes') return 'stickers';
    return 'edit';
  });
  const [toolPanelOpen, setToolPanelOpen] = useState<boolean>(() =>
    Boolean(initialDrawerTab && initialDrawerTab !== 'media')
  );
  const [editStripCollapsed, setEditStripCollapsed] = useState(false);
  const [aiFocusSection, setAiFocusSection] = useState<
    'all' | 'captions' | 'generate' | 'clipper'
  >(() => (initialDrawerTab === 'ai' ? 'all' : 'all'));
  const [audioSubTab, setAudioSubTab] = useState<'studio' | 'clip'>('studio');
  const [audioDrawerOpen, setAudioDrawerOpen] = useState(false);
  const [preferredAudioTab, setPreferredAudioTab] = useState<
    'mic' | 'tts' | 'library' | 'sfx' | 'brand' | undefined
  >(undefined);
  const [textSubTab, setTextSubTab] = useState<'presets' | 'style'>('presets');
  const [textDrawerOpen, setTextDrawerOpen] = useState(false);
  const [textComposerOpen, setTextComposerOpen] = useState(false);
  const [filtersSubTab, setFiltersSubTab] = useState<
    'presets' | 'filters' | 'adjust' | 'quality'
  >('filters');
  const [filtersScope, setFiltersScope] = useState<'clip' | 'track'>('clip');
  const [effectsSubTab, setEffectsSubTab] = useState<
    'fx' | 'animations' | 'transitions'
  >('fx');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>(
    initialProject.mode === 'photo' ? 'adjust' : 'transform'
  );
  const [canvasKeyframeHud, setCanvasKeyframeHud] = useState(false);
  const [graphEditorOpen, setGraphEditorOpen] = useState(false);

  const [preferProxy, setPreferProxy] = useState(true);
  const preferProxyRef = useRef(true);
  preferProxyRef.current = preferProxy;

  const mediaCacheRef = useRef<Map<string, LoadedMediaEntry>>(new Map());
  const clipAudioPoolRef = useRef<
    Map<string, {mediaId: string; url: string; audio: HTMLAudioElement}>
  >(new Map());
  const isMountedRef = useRef(true);
  const [mediaVersion, setMediaVersion] = useState(0);
  const [importErrorToast, setImportErrorToast] = useState<string | null>(null);
  const [crossFadeToast, setCrossFadeToast] = useState<string | null>(null);
  const crossFadeToastTimerRef = useRef<number | null>(null);
  const [isFileDragOver, setIsFileDragOver] = useState(false);
  const previewWrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const quickImportRef = useRef<HTMLInputElement>(null);
  const lastCommittedRef = useRef<VoomcutProject>(initialProject);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const projectRef = useRef(project);
  projectRef.current = project;
  const lastSavedProjectRef = useRef<VoomcutProject>(initialProject);
  const hasUnsavedChangesRef = useRef(false);
  const saveProjectRef = useRef(onSaveProject);
  saveProjectRef.current = onSaveProject;

  const totalDuration = useMemo(
    () => Math.max(0, getProjectDuration(project.clips)),
    [project.clips]
  );

  // Fast debounced autosave with visibility/unload flush so edits never get lost
  useEffect(() => {
    if (project === lastSavedProjectRef.current) return;
    hasUnsavedChangesRef.current = true;
    const timer = window.setTimeout(() => {
      hasUnsavedChangesRef.current = false;
      lastSavedProjectRef.current = project;
      void saveProjectRef.current(project);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [project]);

  useEffect(() => {
    const flushPendingSave = () => {
      if (!hasUnsavedChangesRef.current) return;
      hasUnsavedChangesRef.current = false;
      lastSavedProjectRef.current = projectRef.current;
      void saveProjectRef.current(projectRef.current);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingSave();
      }
    };

    window.addEventListener('pagehide', flushPendingSave);
    window.addEventListener('beforeunload', flushPendingSave);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushPendingSave);
      window.removeEventListener('beforeunload', flushPendingSave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flushPendingSave();
    };
  }, []);

  // Load media assets into cache
  useEffect(() => {
    let cancelled = false;
    const cache = mediaCacheRef.current;

    const loadAsset = async (asset: MediaAsset) => {
      if (cache.has(asset.id)) return;

      let url = asset.presetUrl ?? '';
      let isObjectUrl = false;

      if (!url) {
        const blob = await getMediaBlob(asset.id);
        if (!blob || cancelled) return;
        url = URL.createObjectURL(blob);
        isObjectUrl = true;
      }

      const entry: LoadedMediaEntry = {asset, url, isObjectUrl};
      cache.set(asset.id, entry);

      if (asset.kind === 'image') {
        const cachedProxy = await getProxyBlob(asset.id);
        if (cachedProxy && !cancelled) {
          const pUrl = URL.createObjectURL(cachedProxy);
          entry.proxyUrl = pUrl;
          entry.proxyIsObjectUrl = true;
          entry.usingProxy = true;
          const pImg = new Image();
          pImg.onload = () => {
            entry.proxyImage = pImg;
            if (!cancelled) setMediaVersion((v) => v + 1);
          };
          pImg.src = pUrl;
        }

        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          entry.image = img;
          if (!cancelled) setMediaVersion((v) => v + 1);
          if (
            !entry.proxyImage &&
            shouldGenerateImageProxy(img.naturalWidth, img.naturalHeight, asset.fileSizeBytes)
          ) {
            void createImageProxyBlob(img).then(async (pBlob) => {
              if (!pBlob || cancelled) return;
              await saveProxyBlob(asset.id, pBlob);
              const pUrl = URL.createObjectURL(pBlob);
              entry.proxyUrl = pUrl;
              entry.proxyIsObjectUrl = true;
              entry.usingProxy = true;
              const pImg = new Image();
              pImg.onload = () => {
                entry.proxyImage = pImg;
                if (!cancelled) {
                  setProject((prev) => ({
                    ...prev,
                    mediaLibrary: prev.mediaLibrary.map((m) =>
                      m.id === asset.id ? {...m, proxyReady: true} : m
                    ),
                  }));
                  setMediaVersion((v) => v + 1);
                }
              };
              pImg.src = pUrl;
            });
          }
        };
        img.src = url;
      } else if (asset.kind === 'video') {
        const cachedProxy = await getProxyBlob(asset.id);
        if (cachedProxy && !cancelled) {
          const pUrl = URL.createObjectURL(cachedProxy);
          entry.proxyUrl = pUrl;
          entry.proxyIsObjectUrl = true;
          entry.usingProxy = true;
          const pVid = document.createElement('video');
          pVid.src = pUrl;
          pVid.preload = 'auto';
          pVid.playsInline = true;
          pVid.muted = true;
          pVid.onloadeddata = () => {
            entry.proxyVideo = pVid;
            if (!cancelled) setMediaVersion((v) => v + 1);
          };
          pVid.onseeked = () => {
            if (!cancelled) setMediaVersion((v) => v + 1);
          };
          const bgAudio = new Audio(url);
          bgAudio.preload = 'auto';
          entry.audio = bgAudio;
        }

        const video = document.createElement('video');
        video.crossOrigin = 'anonymous';
        video.preload = 'auto';
        video.playsInline = true;
        video.muted = false;
        video.src = url;
        video.onloadeddata = () => {
          entry.video = video;
          if (!cancelled) setMediaVersion((v) => v + 1);
          if (
            !entry.proxyVideo &&
            shouldGenerateVideoProxy(
              video.videoWidth,
              video.videoHeight,
              asset.fileSizeBytes,
              asset.duration
            )
          ) {
            void createVideoProxyBlob(
              url,
              video.videoWidth,
              video.videoHeight,
              asset.duration
            ).then(async (pBlob) => {
              if (!pBlob || cancelled) return;
              await saveProxyBlob(asset.id, pBlob);
              const pUrl = URL.createObjectURL(pBlob);
              entry.proxyUrl = pUrl;
              entry.proxyIsObjectUrl = true;
              entry.usingProxy = true;
              const pVid = document.createElement('video');
              pVid.src = pUrl;
              pVid.preload = 'auto';
              pVid.playsInline = true;
              pVid.muted = true;
              pVid.onloadeddata = () => {
                entry.proxyVideo = pVid;
                if (!entry.audio) {
                  const bgAudio = new Audio(url);
                  bgAudio.preload = 'auto';
                  entry.audio = bgAudio;
                }
                if (!cancelled) {
                  setProject((prev) => ({
                    ...prev,
                    mediaLibrary: prev.mediaLibrary.map((m) =>
                      m.id === asset.id ? {...m, proxyReady: true} : m
                    ),
                  }));
                  setMediaVersion((v) => v + 1);
                }
              };
              pVid.onseeked = () => {
                if (!cancelled) setMediaVersion((v) => v + 1);
              };
            });
          }
        };
        video.onseeked = () => {
          if (!cancelled) setMediaVersion((v) => v + 1);
        };
        if (!asset.waveformPeaks || !asset.beatTimes) {
          void decodeAudioWaveform(url).then(({peaks, silentGaps, beatTimes}) => {
            if (cancelled || peaks.length === 0) return;
            setProject((prev) => ({
              ...prev,
              mediaLibrary: prev.mediaLibrary.map((m) =>
                m.id === asset.id
                  ? {...m, waveformPeaks: peaks, silentGaps, beatTimes}
                  : m
              ),
            }));
          });
        }
      } else if (asset.kind === 'audio') {
        const audio = new Audio(url);
        audio.preload = 'auto';
        audio.onloadeddata = () => {
          entry.audio = audio;
          if (!cancelled) setMediaVersion((v) => v + 1);
        };
        if (!asset.waveformPeaks || !asset.beatTimes) {
          void decodeAudioWaveform(url).then(({peaks, silentGaps, beatTimes}) => {
            if (cancelled || peaks.length === 0) return;
            setProject((prev) => ({
              ...prev,
              mediaLibrary: prev.mediaLibrary.map((m) =>
                m.id === asset.id
                  ? {...m, waveformPeaks: peaks, silentGaps, beatTimes}
                  : m
              ),
            }));
          });
        }
      }
    };

    project.mediaLibrary.forEach((asset) => {
      void loadAsset(asset);
    });

    return () => {
      cancelled = true;
    };
  }, [project.mediaLibrary]);

  useEffect(() => {
    const cache = mediaCacheRef.current;
    const pool = clipAudioPoolRef.current;
    return () => {
      cache.forEach((entry) => {
        entry.video?.pause();
        entry.proxyVideo?.pause();
        entry.audio?.pause();
        if (entry.isObjectUrl) {
          URL.revokeObjectURL(entry.url);
        }
        if (entry.proxyIsObjectUrl && entry.proxyUrl) {
          URL.revokeObjectURL(entry.proxyUrl);
        }
      });
      cache.clear();
      pool.forEach((item) => {
        item.audio.pause();
      });
      pool.clear();
    };
  }, []);

  const applyProjectChange = useCallback(
    (
      updater: (prev: VoomcutProject) => VoomcutProject,
      commit = true,
      meta?: {
        label?: string;
        category?: CommandCategory;
        selectedBefore?: string | null;
        selectedAfter?: string | null;
      }
    ) => {
      const current = projectRef.current;
      const next = updater(current);
      const pendingCommit = commit && lastCommittedRef.current !== next;
      if (next === current && !pendingCommit) return;

      if (next !== current) {
        projectRef.current = next;
        setProject(next);
      }

      if (commit && historyRef.current) {
        const before = lastCommittedRef.current;
        const affectedTracks = computeAffectedTracks(before, next);
        const trackLabels: Record<TrackId, string> = {
          main: 'Main',
          overlay: 'PIP',
          text: 'Text',
          audio: 'Audio',
          fx: 'FX & Filter',
        };
        let resolvedLabel = meta?.label ?? 'Edit project';
        if (
          (resolvedLabel === 'Edit project' || resolvedLabel === 'Update clip') &&
          affectedTracks.length > 0
        ) {
          resolvedLabel = `${affectedTracks.map((t) => trackLabels[t]).join('+')} edit`;
        }
        const selectedBefore =
          meta?.selectedBefore !== undefined
            ? meta.selectedBefore
            : selectedClipIdRef.current;
        const selectedAfter =
          meta?.selectedAfter !== undefined
            ? meta.selectedAfter
            : selectedClipIdRef.current;
        const cmd = new SnapshotProjectCommand({
          label: resolvedLabel,
          category:
            meta?.category ??
            (affectedTracks.length > 0 ? 'track' : 'param'),
          before,
          after: next,
          selectedClipIdBefore: selectedBefore,
          selectedClipIdAfter: selectedAfter,
          affectedTracks,
        });
        historyRef.current.pushExecuted(cmd);
        lastCommittedRef.current = cmd.afterSnapshot;
        setHistoryStatus(historyRef.current.getStatus());
      }
    },
    []
  );

  const handleUndo = useCallback(() => {
    if (projectRef.current !== lastCommittedRef.current) {
      const committed = lastCommittedRef.current;
      projectRef.current = committed;
      setProject(committed);
      const maxDur = Math.max(0, getProjectDuration(committed.clips));
      const clampedTime = Math.min(playheadRef.current, maxDur);
      if (clampedTime !== playheadRef.current) {
        playheadRef.current = clampedTime;
        setPlayhead(clampedTime);
      }
      syncAvElements(playheadRef.current, isPlayingRef.current);
      return;
    }
    const res = historyRef.current?.undo();
    if (!res) return;
    projectRef.current = res.project;
    lastCommittedRef.current = res.project;
    setProject(res.project);
    const maxDur = Math.max(0, getProjectDuration(res.project.clips));
    const clampedTime = Math.min(playheadRef.current, maxDur);
    if (clampedTime !== playheadRef.current) {
      playheadRef.current = clampedTime;
      setPlayhead(clampedTime);
    }
    const restoredSelection =
      res.selectedClipId &&
      res.project.clips.some((c) => c.id === res.selectedClipId)
        ? res.selectedClipId
        : null;
    selectedClipIdRef.current = restoredSelection;
    setSelectedClipId(restoredSelection);
    setHistoryStatus(historyRef.current!.getStatus());
    syncAvElements(playheadRef.current, isPlayingRef.current);
  }, []);

  const handleRedo = useCallback(() => {
    const res = historyRef.current?.redo();
    if (!res) return;
    projectRef.current = res.project;
    lastCommittedRef.current = res.project;
    setProject(res.project);
    const maxDur = Math.max(0, getProjectDuration(res.project.clips));
    const clampedTime = Math.min(playheadRef.current, maxDur);
    if (clampedTime !== playheadRef.current) {
      playheadRef.current = clampedTime;
      setPlayhead(clampedTime);
    }
    const restoredSelection =
      res.selectedClipId &&
      res.project.clips.some((c) => c.id === res.selectedClipId)
        ? res.selectedClipId
        : null;
    selectedClipIdRef.current = restoredSelection;
    setSelectedClipId(restoredSelection);
    setHistoryStatus(historyRef.current!.getStatus());
    syncAvElements(playheadRef.current, isPlayingRef.current);
  }, []);

  const syncAvElements = useCallback((time: number, playing: boolean) => {
    const cache = mediaCacheRef.current;
    const pool = clipAudioPoolRef.current;
    const activeMediaIds = new Set<string>();
    const activePooledClipIds = new Set<string>();
    const usedPrimaryAudioIds = new Set<string>();
    const usedVisualVideoIds = new Set<string>();
    const trackSettings = projectRef.current.trackSettings;
    const anySoloActive =
      projectRef.current.clips.some((c) => Boolean(c.solo)) ||
      Object.values(trackSettings ?? {}).some((ts) => Boolean(ts?.solo));

    if (playing) {
      proAudioEngine.resume();
    }

    for (const clip of projectRef.current.clips) {
      if (!clip.mediaId || (clip.type !== 'video' && clip.type !== 'audio')) {
        continue;
      }
      const entry = cache.get(clip.mediaId);
      if (!entry) continue;

      const isActive =
        time >= clip.startTime && time < clip.startTime + clip.duration;
      if (!isActive) continue;

      activeMediaIds.add(clip.mediaId);

      const useVideoProxy =
        clip.type === 'video' &&
        preferProxyRef.current &&
        Boolean(entry.proxyVideo && entry.proxyVideo.readyState >= 2);

      const primaryVisualVideo =
        clip.type === 'video' && !usedVisualVideoIds.has(clip.mediaId)
          ? useVideoProxy
            ? entry.proxyVideo
            : entry.video
          : undefined;
      if (primaryVisualVideo) {
        usedVisualVideoIds.add(clip.mediaId);
      }

      const candidatePrimaryAudio: HTMLMediaElement | undefined =
        clip.type === 'audio'
          ? entry.audio
          : useVideoProxy
            ? entry.audio ?? entry.video
            : entry.video;

      let audioCarrier: HTMLMediaElement | undefined;
      if (candidatePrimaryAudio && !usedPrimaryAudioIds.has(clip.mediaId)) {
        usedPrimaryAudioIds.add(clip.mediaId);
        audioCarrier = candidatePrimaryAudio;
      } else if (entry.url) {
        const existingPool = pool.get(clip.id);
        let poolEl: HTMLAudioElement;
        if (
          existingPool &&
          existingPool.mediaId === clip.mediaId &&
          existingPool.url === entry.url
        ) {
          poolEl = existingPool.audio;
        } else {
          if (existingPool) existingPool.audio.pause();
          poolEl = new Audio(entry.url);
          poolEl.crossOrigin = 'anonymous';
          poolEl.preload = 'auto';
          pool.set(clip.id, {
            mediaId: clip.mediaId,
            url: entry.url,
            audio: poolEl,
          });
        }
        activePooledClipIds.add(clip.id);
        audioCarrier = poolEl;
      }

      if (useVideoProxy && entry.video && !entry.video.paused && entry.audio) {
        entry.video.pause();
      } else if (!useVideoProxy && entry.proxyVideo && !entry.proxyVideo.paused) {
        entry.proxyVideo.pause();
      }

      if (!audioCarrier && !primaryVisualVideo) continue;

      const rateCarrier = audioCarrier ?? primaryVisualVideo!;
      const rateFactor = audioCarrier
        ? proAudioEngine.syncElementChain(
            audioCarrier,
            clip,
            time,
            trackSettings,
            anySoloActive,
            projectRef.current.clips,
            projectRef.current.mediaLibrary
          )
        : 1;

      const localTimelineTime = Math.max(0, time - clip.startTime);
      const elapsedInClip = getSpeedRampedSourceOffset(clip, localTimelineTime);
      const totalSpanInClip = getSpeedRampedSourceOffset(clip, clip.duration);
      const rawSrcTime = clip.reversed
        ? clip.sourceStart + totalSpanInClip - elapsedInClip
        : clip.sourceStart + elapsedInClip;
      const targetSrcTime = Math.max(
        0,
        Math.min(rateCarrier.duration || clip.sourceDuration, rawSrcTime)
      );
      const instantSpeed = evaluateSpeedRampRate(clip, localTimelineTime);
      const pitchLocked = clip.pitchLocked ?? true;
      const effRate = Math.max(0.25, Math.min(4, instantSpeed * rateFactor));

      const syncTarget = (el: HTMLMediaElement, muteVisualOnly = false) => {
        if (muteVisualOnly) {
          el.muted = true;
        } else {
          el.preservesPitch = pitchLocked;
          (el as unknown as {webkitPreservesPitch?: boolean}).webkitPreservesPitch =
            pitchLocked;
        }
        el.playbackRate = effRate;
        if (clip.reversed) {
          if (!el.paused) el.pause();
          if (Math.abs(el.currentTime - targetSrcTime) > 0.03) {
            el.currentTime = targetSrcTime;
          }
        } else {
          if (Math.abs(el.currentTime - targetSrcTime) > (playing ? 0.22 : 0.04)) {
            el.currentTime = targetSrcTime;
          }
          if (playing && el.paused) {
            el.play().catch(() => {});
          } else if (!playing && !el.paused) {
            el.pause();
          }
        }
      };

      if (primaryVisualVideo && audioCarrier && audioCarrier !== primaryVisualVideo) {
        syncTarget(primaryVisualVideo, true);
        syncTarget(audioCarrier, false);
      } else if (audioCarrier) {
        syncTarget(audioCarrier, false);
      } else if (primaryVisualVideo) {
        syncTarget(primaryVisualVideo, true);
      }
    }

    cache.forEach((entry, id) => {
      if (!activeMediaIds.has(id)) {
        if (entry.video && !entry.video.paused) entry.video.pause();
        if (entry.proxyVideo && !entry.proxyVideo.paused) entry.proxyVideo.pause();
        if (entry.audio && !entry.audio.paused) entry.audio.pause();
      } else if (!usedPrimaryAudioIds.has(id) && entry.audio && !entry.audio.paused) {
        entry.audio.pause();
      }
    });

    const liveClipIds = new Set(projectRef.current.clips.map((c) => c.id));
    pool.forEach((item, clipId) => {
      if (!activePooledClipIds.has(clipId) && !item.audio.paused) {
        item.audio.pause();
      }
      if (!liveClipIds.has(clipId)) {
        item.audio.pause();
        pool.delete(clipId);
      }
    });
    const nowPreload = performance.now();
    if (nowPreload - lastLookaheadPreloadMsRef.current >= 500) {
      lastLookaheadPreloadMsRef.current = nowPreload;
      preloadUpcomingTimelineClips(projectRef.current.clips, time, cache, 4);
    }
  }, []);

  const lastLookaheadPreloadMsRef = useRef(0);
  const playheadRef = useRef(playhead);
  playheadRef.current = playhead;

  useEffect(() => {
    if (!isPlaying) {
      syncAvElements(playheadRef.current, false);
      return;
    }

    let rafId = 0;
    const effectiveWm =
      projectRef.current.watermarkMode ??
      (projectRef.current.mode === 'photo' ? 'voomcut' : 'outro');
    const outroExtraSec =
      hasEndingOutro(effectiveWm) &&
      projectRef.current.clips.length > 0
        ? VOOMCUT_OUTRO_DURATION
        : 0;
    const stopLimit = Math.max(0.5, totalDuration + outroExtraSec);
    const startTimeSec =
      playheadRef.current >= stopLimit - 0.02 ? 0 : playheadRef.current;
    const originPerfMs = performance.now() - startTimeSec * 1000;
    let lastAvSyncMs = 0;

    syncAvElements(startTimeSec, true);

    const tick = (now: number) => {
      const next = Math.max(0, (now - originPerfMs) / 1000);

      if (next >= stopLimit) {
        playheadRef.current = 0;
        setPlayhead(0);
        setIsPlaying(false);
        syncAvElements(0, false);
        return;
      }

      playheadRef.current = next;
      setPlayhead(next);

      const hasActiveReverse = projectRef.current.clips.some(
        (c) =>
          c.reversed &&
          c.type === 'video' &&
          next >= c.startTime &&
          next <= c.startTime + c.duration
      );

      if (hasActiveReverse || now - lastAvSyncMs >= 66) {
        lastAvSyncMs = now;
        syncAvElements(next, true);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, totalDuration, syncAvElements]);

  const seamPreviewTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (seamPreviewTimerRef.current !== null) {
        window.clearTimeout(seamPreviewTimerRef.current);
      }
    };
  }, []);

  const handleScrub = useCallback(
    (time: number) => {
      if (seamPreviewTimerRef.current !== null) {
        window.clearTimeout(seamPreviewTimerRef.current);
        seamPreviewTimerRef.current = null;
      }
      setIsPlaying(false);
      playheadRef.current = time;
      setPlayhead(time);
      syncAvElements(time, false);
    },
    [syncAvElements]
  );

  const handlePreviewTransitionSeam = useCallback(
    (seamTime: number, duration = 0.6) => {
      if (seamPreviewTimerRef.current !== null) {
        window.clearTimeout(seamPreviewTimerRef.current);
        seamPreviewTimerRef.current = null;
      }
      const lead = Math.max(0.25, Math.min(0.75, duration * 0.65));
      const startAt = Math.max(0, seamTime - lead);
      playheadRef.current = startAt;
      setPlayhead(startAt);
      syncAvElements(startAt, true);
      setIsPlaying(true);

      const playWindowMs = Math.max(600, Math.min(2400, (duration + 0.4) * 1000));
      seamPreviewTimerRef.current = window.setTimeout(() => {
        seamPreviewTimerRef.current = null;
        setIsPlaying(false);
      }, playWindowMs);
    },
    [syncAvElements]
  );

  const handleImportFiles = async (
    files: FileList | File[],
    forcedTrack?: TrackId
  ) => {
    const importedAssets: MediaAsset[] = [];
    const newClips: TimelineClip[] = [];

    for (const file of Array.from(files)) {
      const id = generateId('media');
      await saveMediaBlob(id, file);
      const objUrl = URL.createObjectURL(file);

      let kind: MediaKind = 'image';
      const lowerName = file.name.toLowerCase();
      if (
        file.type.startsWith('video/') ||
        /\.(mp4|mov|m4v|webm|mkv|avi|3gp|ogv)$/.test(lowerName)
      ) {
        kind = 'video';
      } else if (
        file.type.startsWith('audio/') ||
        /\.(mp3|wav|m4a|aac|ogg|flac|opus)$/.test(lowerName)
      ) {
        kind = 'audio';
      }

      let duration = getStockFileDuration(file) ?? 5;
      let thumbnailUrl: string | undefined;

      if (kind === 'image') {
        const img = new Image();
        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            img.onload = null;
            img.onerror = null;
            resolve();
          };
          const timer = window.setTimeout(finish, 4500);
          img.onload = () => {
            try {
              const c = document.createElement('canvas');
              c.width = 160;
              c.height = 90;
              const ctx = c.getContext('2d');
              ctx?.drawImage(img, 0, 0, 160, 90);
              thumbnailUrl = c.toDataURL('image/jpeg', 0.72);
            } catch {
              // Ignore thumbnail errors
            }
            const entry: LoadedMediaEntry = {
              asset: {id, name: file.name, kind, duration, thumbnailUrl},
              url: objUrl,
              isObjectUrl: true,
              image: img,
            };
            mediaCacheRef.current.set(id, entry);
            if (shouldGenerateImageProxy(img.naturalWidth, img.naturalHeight, file.size)) {
              void createImageProxyBlob(img).then(async (pBlob) => {
                if (!pBlob || !isMountedRef.current) return;
                await saveProxyBlob(id, pBlob);
                const pUrl = URL.createObjectURL(pBlob);
                entry.proxyUrl = pUrl;
                entry.proxyIsObjectUrl = true;
                entry.usingProxy = true;
                const pImg = new Image();
                pImg.onload = () => {
                  entry.proxyImage = pImg;
                  if (isMountedRef.current) {
                    setMediaVersion((v) => v + 1);
                  }
                };
                pImg.src = pUrl;
              });
            }
            finish();
          };
          img.onerror = finish;
          img.src = objUrl;
        });
      } else if (kind === 'video') {
        const video = document.createElement('video');
        video.preload = 'auto';
        video.playsInline = true;
        video.muted = true;
        await new Promise<void>((resolve) => {
          let settled = false;
          let seekRequested = false;
          const finishProbe = (thumbLoaded: boolean) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            video.onloadedmetadata = null;
            video.onloadeddata = null;
            video.onerror = null;
            video.onseeked = () => {
              if (isMountedRef.current) setMediaVersion((v) => v + 1);
            };
            video.muted = false;
            const entry: LoadedMediaEntry = {
              asset: {id, name: file.name, kind, duration, thumbnailUrl},
              url: objUrl,
              isObjectUrl: true,
              video,
            };
            if (thumbLoaded || video.readyState >= 1) {
              mediaCacheRef.current.set(id, entry);
              if (
                shouldGenerateVideoProxy(
                  video.videoWidth,
                  video.videoHeight,
                  file.size,
                  duration
                )
              ) {
                void createVideoProxyBlob(
                  objUrl,
                  video.videoWidth,
                  video.videoHeight,
                  duration
                ).then(async (pBlob) => {
                  if (!pBlob || !isMountedRef.current) return;
                  await saveProxyBlob(id, pBlob);
                  const pUrl = URL.createObjectURL(pBlob);
                  entry.proxyUrl = pUrl;
                  entry.proxyIsObjectUrl = true;
                  entry.usingProxy = true;
                  const pVid = document.createElement('video');
                  pVid.src = pUrl;
                  pVid.preload = 'auto';
                  pVid.playsInline = true;
                  pVid.muted = true;
                  pVid.onloadeddata = () => {
                    entry.proxyVideo = pVid;
                    if (!entry.audio) {
                      const bgAudio = new Audio(objUrl);
                      bgAudio.preload = 'auto';
                      entry.audio = bgAudio;
                    }
                    if (isMountedRef.current) {
                      setMediaVersion((v) => v + 1);
                    }
                  };
                  pVid.onseeked = () => {
                    if (isMountedRef.current) setMediaVersion((v) => v + 1);
                  };
                });
              }
            }
            resolve();
          };
          const captureThumb = () => {
            try {
              if (video.videoWidth > 0 && video.videoHeight > 0) {
                const c = document.createElement('canvas');
                c.width = 160;
                c.height = 90;
                const ctx = c.getContext('2d');
                ctx?.drawImage(video, 0, 0, 160, 90);
                thumbnailUrl = c.toDataURL('image/jpeg', 0.72);
              }
            } catch {
              // Ignore thumbnail errors
            }
          };
          const timer = window.setTimeout(() => finishProbe(false), 5000);
          video.onloadedmetadata = () => {
            if (Number.isFinite(video.duration) && video.duration > 0) {
              duration = Math.max(0.5, video.duration);
            }
          };
          video.onloadeddata = () => {
            duration = Math.max(
              0.5,
              Number.isFinite(video.duration) ? video.duration : duration
            );
            const target = Math.min(0.1, duration * 0.25);
            if (!seekRequested && target > 0.01) {
              seekRequested = true;
              video.currentTime = target;
            } else {
              captureThumb();
              finishProbe(true);
            }
          };
          video.onseeked = () => {
            captureThumb();
            finishProbe(true);
          };
          video.onerror = () => finishProbe(false);
          video.src = objUrl;
        });
      } else {
        const audio = new Audio();
        audio.preload = 'auto';
        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            audio.onloadedmetadata = null;
            audio.onerror = null;
            resolve();
          };
          const timer = window.setTimeout(finish, 4000);
          audio.onloadedmetadata = () => {
            duration = Math.max(0.5, Number.isFinite(audio.duration) ? audio.duration : 8);
            mediaCacheRef.current.set(id, {
              asset: {id, name: file.name, kind, duration},
              url: objUrl,
              isObjectUrl: true,
              audio,
            });
            finish();
          };
          audio.onerror = finish;
          audio.src = objUrl;
        });
      }

      let waveformPeaks: number[] | undefined;
      let silentGaps: {start: number; end: number}[] | undefined;
      let beatTimes: number[] | undefined;
      if (kind === 'video' || kind === 'audio') {
        const decoded = await decodeAudioWaveform(objUrl);
        if (decoded.peaks.length > 0) {
          waveformPeaks = decoded.peaks;
          silentGaps = decoded.silentGaps;
          beatTimes = decoded.beatTimes;
        }
      }

      const cachedEntry = mediaCacheRef.current.get(id);
      const mediaW =
        cachedEntry?.image?.naturalWidth || cachedEntry?.video?.videoWidth || undefined;
      const mediaH =
        cachedEntry?.image?.naturalHeight || cachedEntry?.video?.videoHeight || undefined;

      const asset: MediaAsset = {
        id,
        name: file.name,
        kind,
        duration: Math.round(duration * 100) / 100,
        width: mediaW,
        height: mediaH,
        fileSizeBytes: file.size,
        mimeType: file.type,
        thumbnailUrl,
        waveformPeaks,
        silentGaps,
        beatTimes,
      };
      importedAssets.push(asset);

      const targetTrack: TrackId =
        forcedTrack ?? (kind === 'audio' ? 'audio' : 'main');
      const existingTrackClips = [
        ...projectRef.current.clips,
        ...newClips,
      ].filter((c) => c.track === targetTrack);
      const trackEnd = existingTrackClips.reduce(
        (m, c) => Math.max(m, c.startTime + c.duration),
        0
      );

      newClips.push({
        id: generateId('clip'),
        track: targetTrack,
        type: kind,
        name: file.name,
        mediaId: id,
        startTime: Math.round(trackEnd * 100) / 100,
        duration: asset.duration,
        sourceStart: 0,
        sourceDuration: asset.duration,
        speed: 1,
        volume: 1,
        muted: false,
        transform:
          targetTrack === 'overlay'
            ? {...DEFAULT_TRANSFORM, scale: 0.75, x: 18, y: -18}
            : {...DEFAULT_TRANSFORM},
        adjustments: {...DEFAULT_ADJUSTMENTS},
        keyframes: [],
      });
    }

    if (importedAssets.length > 0 && isMountedRef.current) {
      applyProjectChange((prev) => ({
        ...prev,
        thumbnailUrl:
          prev.thumbnailUrl || importedAssets.find((a) => a.thumbnailUrl)?.thumbnailUrl,
        mediaLibrary: [...importedAssets, ...prev.mediaLibrary],
        clips: [...prev.clips, ...newClips],
      }));
      setSelectedClipId(newClips[0].id);
      setTimelineSelectionKind('clip');
      setActiveDockTool('edit');
      setToolPanelOpen(true);
      setMediaVersion((v) => v + 1);
    }
  };

  const handleOpenGalleryAppend = (forcedTrack?: TrackId) => {
    setIsPlaying(false);
    setMediaPickerTarget(null);
    setUnifiedPickerState({
      purpose: 'import',
      track: forcedTrack,
    });
  };

  const handleAddMediaToTimeline = (asset: MediaAsset, targetTrack?: TrackId) => {
    const track: TrackId =
      targetTrack ?? (asset.kind === 'audio' ? 'audio' : 'main');
    const trackClips = project.clips.filter((c) => c.track === track);
    const startAt = trackClips.reduce(
      (m, c) => Math.max(m, c.startTime + c.duration),
      0
    );

    const newClip: TimelineClip = {
      id: generateId('clip'),
      track,
      type: asset.kind,
      name: asset.name,
      mediaId: asset.id,
      startTime: Math.round(startAt * 100) / 100,
      duration: asset.duration,
      sourceStart: 0,
      sourceDuration: asset.duration,
      speed: 1,
      volume: 1,
      muted: false,
      transform:
        track === 'overlay'
          ? {...DEFAULT_TRANSFORM, scale: 0.75, x: 18, y: -18}
          : {...DEFAULT_TRANSFORM},
      adjustments: {...DEFAULT_ADJUSTMENTS},
      keyframes: [],
    };

    applyProjectChange((prev) => ({
      ...prev,
      thumbnailUrl: prev.thumbnailUrl || asset.thumbnailUrl || asset.presetUrl,
      clips: [...prev.clips, newClip],
    }));
    setSelectedClipId(newClip.id);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setToolPanelOpen(false);
    }
  };

  const handleAddTrimmedSelection = async (
    items: TrimmedPickerSelection[],
    forcedTrack?: TrackId
  ) => {
    const newAssets: MediaAsset[] = [];
    const newClips: TimelineClip[] = [];

    for (const item of items) {
      let asset = item.asset;
      if (!asset && item.file) {
        const file = item.file;
        const id = generateId('media');
        await saveMediaBlob(id, file);
        const objUrl = URL.createObjectURL(file);
        const lowerName = file.name.toLowerCase();
        let kind: MediaKind = 'image';
        if (
          file.type.startsWith('video/') ||
          /\.(mp4|mov|m4v|webm|mkv|avi|3gp|ogv)$/.test(lowerName)
        ) {
          kind = 'video';
        } else if (
          file.type.startsWith('audio/') ||
          /\.(mp3|wav|m4a|aac|ogg|flac|opus)$/.test(lowerName)
        ) {
          kind = 'audio';
        }

        let duration = Math.max(1, item.trimEnd || 5);
        let thumbnailUrl: string | undefined;

        if (kind === 'image') {
          const img = new Image();
          await new Promise<void>((resolve) => {
            const finish = () => resolve();
            const timer = window.setTimeout(finish, 4000);
            img.onload = () => {
              window.clearTimeout(timer);
              try {
                const c = document.createElement('canvas');
                c.width = 160;
                c.height = 90;
                c.getContext('2d')?.drawImage(img, 0, 0, 160, 90);
                thumbnailUrl = c.toDataURL('image/jpeg', 0.72);
              } catch {
                // ignore
              }
              mediaCacheRef.current.set(id, {
                asset: {id, name: file.name, kind, duration, thumbnailUrl},
                url: objUrl,
                isObjectUrl: true,
                image: img,
              });
              finish();
            };
            img.onerror = () => {
              window.clearTimeout(timer);
              finish();
            };
            img.src = objUrl;
          });
        } else if (kind === 'video') {
          const video = document.createElement('video');
          video.preload = 'auto';
          video.playsInline = true;
          video.muted = true;
          await new Promise<void>((resolve) => {
            let settled = false;
            const finish = () => {
              if (settled) return;
              settled = true;
              window.clearTimeout(timer);
              video.muted = false;
              mediaCacheRef.current.set(id, {
                asset: {id, name: file.name, kind, duration, thumbnailUrl},
                url: objUrl,
                isObjectUrl: true,
                video,
              });
              resolve();
            };
            const timer = window.setTimeout(finish, 4500);
            video.onloadeddata = () => {
              if (Number.isFinite(video.duration) && video.duration > 0) {
                duration = Math.max(0.5, video.duration);
              }
              try {
                if (video.videoWidth > 0) {
                  const c = document.createElement('canvas');
                  c.width = 160;
                  c.height = 90;
                  c.getContext('2d')?.drawImage(video, 0, 0, 160, 90);
                  thumbnailUrl = c.toDataURL('image/jpeg', 0.72);
                }
              } catch {
                // ignore
              }
              finish();
            };
            video.onerror = finish;
            video.src = objUrl;
          });
        } else {
          const audio = new Audio();
          audio.preload = 'auto';
          await new Promise<void>((resolve) => {
            const timer = window.setTimeout(resolve, 3500);
            audio.onloadedmetadata = () => {
              window.clearTimeout(timer);
              if (Number.isFinite(audio.duration) && audio.duration > 0) {
                duration = Math.max(0.5, audio.duration);
              }
              mediaCacheRef.current.set(id, {
                asset: {id, name: file.name, kind, duration},
                url: objUrl,
                isObjectUrl: true,
                audio,
              });
              resolve();
            };
            audio.onerror = () => {
              window.clearTimeout(timer);
              resolve();
            };
            audio.src = objUrl;
          });
        }

        const decoded =
          kind === 'video' || kind === 'audio'
            ? await decodeAudioWaveform(objUrl)
            : null;
        const cached = mediaCacheRef.current.get(id);
        asset = {
          id,
          name: file.name,
          kind,
          duration: Math.round(duration * 100) / 100,
          width: cached?.image?.naturalWidth || cached?.video?.videoWidth || undefined,
          height: cached?.image?.naturalHeight || cached?.video?.videoHeight || undefined,
          fileSizeBytes: file.size,
          mimeType: file.type,
          thumbnailUrl,
          waveformPeaks: decoded?.peaks,
          silentGaps: decoded?.silentGaps,
          beatTimes: decoded?.beatTimes,
        };
        newAssets.push(asset);
      }

      if (!asset) continue;
      const track: TrackId =
        forcedTrack ?? (asset.kind === 'audio' ? 'audio' : 'main');
      const existingTrackClips = [
        ...projectRef.current.clips,
        ...newClips,
      ].filter((c) => c.track === track);
      const startAt =
        track === 'overlay' || track === 'audio'
          ? playhead
          : existingTrackClips.reduce(
              (m, c) => Math.max(m, c.startTime + c.duration),
              0
            );

      const safeSourceStart =
        asset.kind === 'image'
          ? 0
          : Math.max(0, Math.min(asset.duration - 0.4, item.trimStart));
      const clipDuration =
        asset.kind === 'image'
          ? Math.max(0.8, Math.round((item.trimEnd - item.trimStart) * 100) / 100 || 5)
          : Math.max(
              0.5,
              Math.min(
                asset.duration - safeSourceStart,
                Math.round((item.trimEnd - safeSourceStart) * 100) / 100
              )
            );

      newClips.push({
        id: generateId('clip'),
        track,
        type: asset.kind,
        name: asset.name,
        mediaId: asset.id,
        startTime: Math.round(startAt * 100) / 100,
        duration: clipDuration,
        sourceStart: Math.round(safeSourceStart * 100) / 100,
        sourceDuration: asset.kind === 'image' ? clipDuration : asset.duration,
        speed: 1,
        volume: 1,
        muted: false,
        transform:
          track === 'overlay'
            ? {...DEFAULT_TRANSFORM, scale: 0.75, x: 18, y: -18}
            : {...DEFAULT_TRANSFORM},
        adjustments: {...DEFAULT_ADJUSTMENTS},
        keyframes: [],
      });
    }

    if (newClips.length > 0 && isMountedRef.current) {
      applyProjectChange(
        (prev) => ({
          ...prev,
          thumbnailUrl:
            prev.thumbnailUrl ||
            newAssets.find((a) => a.thumbnailUrl)?.thumbnailUrl ||
            items.find((i) => i.asset?.thumbnailUrl)?.asset?.thumbnailUrl,
          mediaLibrary: [...newAssets, ...prev.mediaLibrary],
          clips: [...prev.clips, ...newClips],
        }),
        true,
        {
          label: `Add ${newClips.length} clip${newClips.length > 1 ? 's' : ''}`,
          category: 'clip',
        }
      );
      setSelectedClipId(newClips[0].id);
      setMediaVersion((v) => v + 1);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setToolPanelOpen(false);
      }
    }
  };

  const handleAddTextClip = (preset?: {
    text: string;
    fontFamily: string;
    color: string;
    fontSize: number;
    captionPreset?: CaptionPreset;
    highlightColor?: string;
  }) => {
    const newClip: TimelineClip = {
      id: generateId('clip'),
      track: 'text',
      type: 'text',
      name: preset?.text || 'Text Layer',
      startTime: Math.round(playhead * 100) / 100,
      duration: 4,
      sourceStart: 0,
      sourceDuration: 4,
      speed: 1,
      volume: 1,
      muted: false,
      transform: {...DEFAULT_TRANSFORM},
      adjustments: {...DEFAULT_ADJUSTMENTS},
      keyframes: [],
      textStyle: preset
        ? {
            ...DEFAULT_TEXT_STYLE,
            text: preset.text,
            fontFamily: preset.fontFamily,
            color: preset.color,
            fontSize: preset.fontSize,
            captionPreset: preset.captionPreset ?? 'none',
            highlightColor: preset.highlightColor ?? '#FF2E93',
          }
        : {...DEFAULT_TEXT_STYLE},
    };

    applyProjectChange((prev) => ({
      ...prev,
      clips: [...prev.clips, newClip],
    }));
    setSelectedClipId(newClip.id);
    setInspectorTab('text');
  };

  const handleAddShapeClip = (kind: ShapeKind, label?: string) => {
    const newClip: TimelineClip = {
      id: generateId('clip'),
      track: 'overlay',
      type: 'shape',
      name: label || kind.charAt(0).toUpperCase() + kind.slice(1),
      startTime: Math.round(playhead * 100) / 100,
      duration: Math.max(4, totalDuration > 0 ? Math.min(6, totalDuration) : 5),
      sourceStart: 0,
      sourceDuration: 6,
      speed: 1,
      volume: 1,
      muted: false,
      transform: {...DEFAULT_TRANSFORM},
      adjustments: {...DEFAULT_ADJUSTMENTS},
      keyframes: [],
      shapeStyle: {
        kind,
        fillColor: kind === 'frame-corners' ? '#FF1E8A' : '#FF2E93',
        strokeColor: '#FFFFFF',
        strokeWidth: kind === 'frame-corners' ? 10 : 4,
        cornerRadius: 20,
        size: 220,
        label,
      },
    };

    applyProjectChange((prev) => ({
      ...prev,
      clips: [...prev.clips, newClip],
    }));
    setSelectedClipId(newClip.id);
    setInspectorTab('shape');
  };

  // Freehand Draw / Neon Brush stroke capture
  const handleDrawStroke = (
    stroke: DoodleStroke,
    isStart: boolean,
    commit: boolean
  ) => {
    const existingDoodle =
      projectRef.current.clips.find(
        (c) =>
          c.type === 'doodle' &&
          !c.locked &&
          playhead >= c.startTime - 0.05 &&
          playhead <= c.startTime + c.duration + 0.05
      ) ?? null;

    if (!existingDoodle) {
      const doodleClip: TimelineClip = {
        id: generateId('clip'),
        track: 'overlay',
        type: 'doodle',
        name: 'Doodle Ink',
        startTime: 0,
        duration: Math.max(5, totalDuration || 6),
        sourceStart: 0,
        sourceDuration: Math.max(5, totalDuration || 6),
        speed: 1,
        volume: 1,
        muted: false,
        transform: {...DEFAULT_TRANSFORM},
        adjustments: {...DEFAULT_ADJUSTMENTS},
        keyframes: [],
        doodleStrokes: [stroke],
        zIndex: 250,
      };
      applyProjectChange(
        (prev) => ({...prev, clips: [...prev.clips, doodleClip]}),
        commit
      );
      setSelectedClipId(doodleClip.id);
      return;
    }

    applyProjectChange((prev) => {
      return {
        ...prev,
        clips: prev.clips.map((c) => {
          if (c.id !== existingDoodle.id) return c;
          const prevStrokes = c.doodleStrokes ?? [];
          const nextStrokes = isStart
            ? [...prevStrokes, stroke]
            : prevStrokes.some((s) => s.id === stroke.id)
              ? prevStrokes.map((s) => (s.id === stroke.id ? stroke : s))
              : [...prevStrokes, stroke];
          return {...c, doodleStrokes: nextStrokes};
        }),
      };
    }, commit);
  };

  const handleUndoStroke = () => {
    const doodle = project.clips.find(
      (c) =>
        c.type === 'doodle' &&
        playhead >= c.startTime - 0.05 &&
        playhead <= c.startTime + c.duration + 0.05
    );
    if (!doodle || !doodle.doodleStrokes?.length) return;
    applyProjectChange(
      (prev) => ({
        ...prev,
        clips: prev.clips.map((c) =>
          c.id === doodle.id
            ? {...c, doodleStrokes: c.doodleStrokes?.slice(0, -1) ?? []}
            : c
        ),
      }),
      true
    );
  };

  const handleClearStrokes = () => {
    const doodle = project.clips.find(
      (c) =>
        c.type === 'doodle' &&
        playhead >= c.startTime - 0.05 &&
        playhead <= c.startTime + c.duration + 0.05
    );
    if (!doodle) return;
    applyProjectChange(
      (prev) => ({
        ...prev,
        clips: prev.clips.map((c) =>
          c.id === doodle.id ? {...c, doodleStrokes: []} : c
        ),
      }),
      true
    );
  };

  const handleSplitAtPlayhead = useCallback(() => {
    const selectedTarget = selectedClipId
      ? projectRef.current.clips.find((c) => c.id === selectedClipId)
      : undefined;

    const isInside = (c: TimelineClip) =>
      !c.locked &&
      playhead > c.startTime + 0.1 &&
      playhead < c.startTime + c.duration - 0.1;

    if (selectedTarget?.locked && playhead > selectedTarget.startTime + 0.1 && playhead < selectedTarget.startTime + selectedTarget.duration - 0.1) {
      setImportErrorToast('Unlock this clip first before splitting.');
      window.setTimeout(() => setImportErrorToast(null), 2000);
      return;
    }

    const mainClipAtPlayhead = projectRef.current.clips.find(
      (c) => c.track === 'main' && isInside(c)
    );
    const anyClipAtPlayhead = projectRef.current.clips.find((c) => isInside(c));

    const targetClip =
      (selectedTarget && isInside(selectedTarget) ? selectedTarget : undefined) ||
      mainClipAtPlayhead ||
      anyClipAtPlayhead;

    if (!targetClip) {
      setImportErrorToast(
        'Scroll the timeline so the white line sits inside a clip to split.'
      );
      window.setTimeout(() => setImportErrorToast(null), 2200);
      return;
    }

    const splitOffset = Math.round((playhead - targetClip.startTime) * 100) / 100;
    const firstDur = splitOffset;
    const secondDur = Math.round((targetClip.duration - splitOffset) * 100) / 100;
    if (firstDur < 0.1 || secondDur < 0.1) return;

    const firstHalf: TimelineClip = {
      ...targetClip,
      duration: firstDur,
    };
    const secondHalf: TimelineClip = {
      ...structuredClone(targetClip),
      id: generateId('clip'),
      startTime: Math.round(playhead * 100) / 100,
      duration: secondDur,
      sourceStart:
        targetClip.type === 'video' || targetClip.type === 'audio'
          ? Math.round((targetClip.sourceStart + splitOffset * targetClip.speed) * 100) /
            100
          : targetClip.sourceStart,
      keyframes: [],
    };

    applyProjectChange(
      (prev) => ({
        ...prev,
        clips: prev.clips.flatMap((c) =>
          c.id === targetClip.id ? [firstHalf, secondHalf] : [c]
        ),
      }),
      true,
      {
        label: 'Split clip',
        category: 'split',
        selectedBefore: targetClip.id,
        selectedAfter: secondHalf.id,
      }
    );
    setSelectedClipId(secondHalf.id);
  }, [applyProjectChange, playhead, selectedClipId]);

  const handleDuplicateSelected = useCallback(() => {
    if (!selectedClipId) return;
    const src = projectRef.current.clips.find((c) => c.id === selectedClipId);
    if (!src) return;
    const insertTime = Math.round((src.startTime + src.duration) * 100) / 100;
    const copy: TimelineClip = {
      ...structuredClone(src),
      id: generateId('clip'),
      startTime: insertTime,
    };
    applyProjectChange(
      (prev) => {
        if (src.track === 'main') {
          const shifted = prev.clips.map((c) =>
            c.track === 'main' && c.startTime >= insertTime - 0.01
              ? {...c, startTime: Math.round((c.startTime + src.duration) * 100) / 100}
              : c
          );
          return {...prev, clips: [...shifted, copy]};
        }
        return {
          ...prev,
          clips: [...prev.clips, copy],
        };
      },
      true,
      {
        label: 'Duplicate clip',
        category: 'clip',
        selectedBefore: src.id,
        selectedAfter: copy.id,
      }
    );
    setSelectedClipId(copy.id);
  }, [applyProjectChange, selectedClipId]);

  const packMainTrackMagnetic = useCallback((clips: TimelineClip[]): TimelineClip[] => {
    const mainOrdered = clips
      .filter((c) => c.track === 'main')
      .sort((a, b) => a.startTime - b.startTime);
    let cursor = 0;
    const startMap = new Map<string, number>();
    mainOrdered.forEach((c) => {
      startMap.set(c.id, Math.round(cursor * 100) / 100);
      cursor += c.duration;
    });
    return clips.map((c) =>
      c.track === 'main' && startMap.has(c.id)
        ? {...c, startTime: startMap.get(c.id)!}
        : c
    );
  }, []);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedClipId) return;
    const target = projectRef.current.clips.find((c) => c.id === selectedClipId);
    if (target?.locked) return;
    applyProjectChange(
      (prev) => {
        const remaining = prev.clips.filter((c) => c.id !== selectedClipId);
        return {
          ...prev,
          clips:
            magneticMainTrackRef.current && target?.track === 'main'
              ? packMainTrackMagnetic(remaining)
              : remaining,
        };
      },
      true,
      {
        label: 'Delete clip',
        category: 'clip',
        selectedBefore: selectedClipId,
        selectedAfter: null,
      }
    );
    setSelectedClipId(null);
    setTimelineSelectionKind('clip');
  }, [applyProjectChange, packMainTrackMagnetic, selectedClipId]);

  const handleDeleteSelectedEffect = useCallback(() => {
    if (!selectedClipId) return;
    const target = projectRef.current.clips.find((c) => c.id === selectedClipId);
    if (!target || target.locked) return;
    applyProjectChange(
      (prev) => ({
        ...prev,
        clips: prev.clips.map((c) =>
          c.id === selectedClipId ? {...c, effectPreset: undefined} : c
        ),
      }),
      true,
      {label: 'Remove effect', category: 'clip'}
    );
    setTimelineSelectionKind('clip');
  }, [applyProjectChange, selectedClipId]);

  const handleCopyEffectToAll = useCallback(() => {
    if (!selectedClipId) return;
    const src = projectRef.current.clips.find((c) => c.id === selectedClipId);
    if (!src?.effectPreset) return;
    const fx = structuredClone(src.effectPreset);
    applyProjectChange(
      (prev) => ({
        ...prev,
        clips: prev.clips.map((c) =>
          c.type !== 'audio' && !c.locked ? {...c, effectPreset: structuredClone(fx)} : c
        ),
      }),
      true,
      {label: 'Copy effect to all clips', category: 'clip'}
    );
  }, [applyProjectChange, selectedClipId]);

  const handleUpdateClip = useCallback(
    (
      clipId: string,
      updater: (clip: TimelineClip) => TimelineClip,
      commit = false,
      label = 'Update clip'
    ) => {
      applyProjectChange(
        (prev) => {
          const prevClip = prev.clips.find((c) => c.id === clipId);
          if (!prevClip) return prev;
          const nextClip = updater(prevClip);
          let nextClips = prev.clips.map((c) =>
            c.id === clipId ? nextClip : c
          );
          if (
            magneticMainTrackRef.current &&
            nextClip.track === 'main' &&
            label !== 'Move clip' &&
            Math.abs(nextClip.duration - prevClip.duration) > 0.001
          ) {
            const mainOrder = prev.clips
              .filter((c) => c.track === 'main')
              .sort((a, b) => a.startTime - b.startTime)
              .map((c) => c.id);
            let cursor = 0;
            const startMap = new Map<string, number>();
            for (const id of mainOrder) {
              const item = nextClips.find((c) => c.id === id);
              if (!item) continue;
              startMap.set(id, Math.round(cursor * 100) / 100);
              cursor += item.duration;
            }
            nextClips = nextClips.map((c) =>
              startMap.has(c.id) ? {...c, startTime: startMap.get(c.id)!} : c
            );
          }
          return {
            ...prev,
            clips: nextClips,
          };
        },
        commit,
        {label, category: 'param'}
      );
    },
    [applyProjectChange]
  );

  const handleFreezeFrame = useCallback(async () => {
    const targetClip =
      projectRef.current.clips.find(
        (c) =>
          c.id === selectedClipId &&
          (c.type === 'video' || c.type === 'image') &&
          playhead >= c.startTime - 0.02 &&
          playhead <= c.startTime + c.duration + 0.02
      ) ||
      projectRef.current.clips.find(
        (c) =>
          c.track === 'main' &&
          (c.type === 'video' || c.type === 'image') &&
          playhead >= c.startTime - 0.02 &&
          playhead <= c.startTime + c.duration + 0.02
      );
    if (!targetClip) return;

    const dims = getCanvasDimensions(projectRef.current.aspectRatio, '1080p');
    const offscreen = document.createElement('canvas');
    offscreen.width = dims.width;
    offscreen.height = dims.height;
    const offCtx = offscreen.getContext('2d');
    if (!offCtx) return;

    renderFrameToCanvas(
      offCtx,
      dims.width,
      dims.height,
      [
        {
          ...targetClip,
          track: 'main',
          transform: {...DEFAULT_TRANSFORM},
        },
      ],
      playhead,
      mediaCacheRef.current,
      {
        showSafeZones: false,
        aspectRatio: projectRef.current.aspectRatio,
        selectedClipId: null,
        canvasFrame: projectRef.current.canvasFrame,
      }
    );

    const blob = await new Promise<Blob | null>((resolve) =>
      offscreen.toBlob((b) => resolve(b), 'image/png')
    );
    if (!blob) return;

    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = 160;
    thumbCanvas.height = 90;
    const thumbCtx = thumbCanvas.getContext('2d');
    thumbCtx?.drawImage(offscreen, 0, 0, 160, 90);
    const thumbnailUrl = thumbCanvas.toDataURL('image/jpeg', 0.72);

    const mediaId = generateId('freeze');
    await saveMediaBlob(mediaId, blob);

    const freezeDur = 3.0;
    const freezeAsset: MediaAsset = {
      id: mediaId,
      name: `${targetClip.name} (Freeze)`,
      kind: 'image',
      duration: freezeDur,
      width: dims.width,
      height: dims.height,
      mimeType: 'image/png',
      thumbnailUrl,
    };

    const insertAt = Math.round(playhead * 100) / 100;
    const freezeClip: TimelineClip = {
      id: generateId('clip'),
      track: targetClip.track,
      type: 'image',
      name: 'Freeze Frame',
      mediaId,
      startTime: insertAt,
      duration: freezeDur,
      sourceStart: 0,
      sourceDuration: freezeDur,
      speed: 1,
      volume: 1,
      muted: true,
      transform: {...DEFAULT_TRANSFORM},
      adjustments: {...DEFAULT_ADJUSTMENTS},
      keyframes: [],
    };

    applyProjectChange(
      (prev) => {
        const nextClips: TimelineClip[] = [];
        for (const c of prev.clips) {
          if (c.id === targetClip.id) {
            const splitOffset = Math.round((insertAt - c.startTime) * 100) / 100;
            if (splitOffset > 0.12 && c.duration - splitOffset > 0.12) {
              nextClips.push({...c, duration: splitOffset});
              nextClips.push(freezeClip);
              nextClips.push({
                ...structuredClone(c),
                id: generateId('clip'),
                startTime: Math.round((insertAt + freezeDur) * 100) / 100,
                duration: Math.round((c.duration - splitOffset) * 100) / 100,
                sourceStart:
                  c.type === 'video'
                    ? Math.round((c.sourceStart + splitOffset * c.speed) * 100) / 100
                    : c.sourceStart,
                keyframes: [],
              });
            } else {
              nextClips.push(c);
              const afterEnd = Math.round((c.startTime + c.duration) * 100) / 100;
              nextClips.push({...freezeClip, startTime: afterEnd});
            }
          } else if (c.track === targetClip.track && c.startTime >= insertAt - 0.02) {
            nextClips.push({
              ...c,
              startTime: Math.round((c.startTime + freezeDur) * 100) / 100,
            });
          } else {
            nextClips.push(c);
          }
        }
        return {
          ...prev,
          mediaLibrary: [freezeAsset, ...prev.mediaLibrary],
          clips: nextClips,
        };
      },
      true,
      {
        label: 'Freeze frame',
        category: 'clip',
        selectedBefore: targetClip.id,
        selectedAfter: freezeClip.id,
      }
    );

    setSelectedClipId(freezeClip.id);
    setMediaVersion((v) => v + 1);
  }, [applyProjectChange, playhead, selectedClipId]);

  const handleAddTrackEffectBar = useCallback(
    (preset: ClipEffectPreset) => {
      const fxDef = EFFECT_PRESETS.find((e) => e.id === preset.id);
      const existingEffects = projectRef.current.clips.filter(
        (c) => c.type === 'effect' || (c.track === 'fx' && c.type !== 'filter')
      );
      const startAt =
        existingEffects.length === 0
          ? 0
          : Math.round(
              existingEffects.reduce(
                (m, c) => Math.max(m, c.startTime + c.duration),
                0
              ) * 100
            ) / 100;
      const span = Math.max(
        1.5,
        Math.min(4.0, (totalDuration - startAt) || 3.0)
      );
      const newFxClip: TimelineClip = {
        id: generateId('clip'),
        track: 'fx',
        type: 'effect',
        name: fxDef?.label ?? 'Effect',
        startTime: startAt,
        duration: Math.round(span * 100) / 100,
        sourceStart: 0,
        sourceDuration: Math.round(span * 100) / 100,
        speed: 1,
        volume: 0,
        muted: true,
        transform: {...DEFAULT_TRANSFORM},
        adjustments: {...DEFAULT_ADJUSTMENTS},
        keyframes: [],
        effectPreset: {...preset},
      };
      applyProjectChange(
        (prev) => ({
          ...prev,
          clips: [...prev.clips, newFxClip],
        }),
        true,
        {
          label: `Add ${newFxClip.name} effect bar`,
          category: 'track',
          selectedAfter: newFxClip.id,
        }
      );
      setSelectedClipId(newFxClip.id);
      setTimelineSelectionKind('clip');
    },
    [applyProjectChange, totalDuration]
  );

  const handleAddTrackFilterBar = useCallback(
    (opts?: {
      filterPreset?: ClipFilterState;
      adjustments?: ClipAdjustments;
      name?: string;
    }) => {
      const filterId = opts?.filterPreset?.id;
      const filterDef =
        filterId && filterId !== 'none'
          ? FILTER_PRESETS.find((f) => f.id === filterId)
          : undefined;
      const existingFilters = projectRef.current.clips.filter(
        (c) => c.type === 'filter'
      );
      const startAt =
        existingFilters.length === 0
          ? 0
          : Math.round(
              existingFilters.reduce(
                (m, c) => Math.max(m, c.startTime + c.duration),
                0
              ) * 100
            ) / 100;
      const span = Math.max(
        1.5,
        Math.min(6.0, (totalDuration - startAt) || 3.0)
      );
      const newFilterClip: TimelineClip = {
        id: generateId('clip'),
        track: 'fx',
        type: 'filter',
        name: opts?.name ?? filterDef?.name ?? 'Color Adjust',
        startTime: startAt,
        duration: Math.round(span * 100) / 100,
        sourceStart: 0,
        sourceDuration: Math.round(span * 100) / 100,
        speed: 1,
        volume: 0,
        muted: true,
        transform: {...DEFAULT_TRANSFORM},
        adjustments: opts?.adjustments
          ? structuredClone(opts.adjustments)
          : {...DEFAULT_ADJUSTMENTS},
        filterPreset: opts?.filterPreset
          ? {...opts.filterPreset}
          : {id: 'none', intensity: 100},
        keyframes: [],
      };
      applyProjectChange(
        (prev) => ({
          ...prev,
          clips: [...prev.clips, newFilterClip],
        }),
        true,
        {
          label: `Add ${newFilterClip.name} filter bar`,
          category: 'track',
          selectedAfter: newFilterClip.id,
        }
      );
      setSelectedClipId(newFilterClip.id);
      setTimelineSelectionKind('clip');
      setFiltersScope('track');
    },
    [applyProjectChange, totalDuration]
  );

  const handleApplyFilterToAllClips = useCallback(
    (filter: ClipFilterState) => {
      applyProjectChange(
        (prev) => ({
          ...prev,
          clips: prev.clips.map((c) =>
            c.type !== 'audio' &&
            c.type !== 'effect' &&
            c.type !== 'filter' &&
            !c.locked
              ? {...c, filterPreset: {...filter}}
              : c
          ),
        }),
        true,
        {label: 'Apply filter to all clips', category: 'param'}
      );
      setCrossFadeToast(
        filter.id === 'none'
          ? 'Cleared filter on all clips'
          : 'Applied filter to all filmstrip clips'
      );
      window.setTimeout(() => setCrossFadeToast(null), 2200);
    },
    [applyProjectChange]
  );

  const handleApplyAdjustToAllClips = useCallback(
    (adjustments: ClipAdjustments, filterPreset?: ClipFilterState) => {
      applyProjectChange(
        (prev) => ({
          ...prev,
          clips: prev.clips.map((c) =>
            c.type !== 'audio' &&
            c.type !== 'effect' &&
            c.type !== 'filter' &&
            !c.locked
              ? {
                  ...c,
                  adjustments: structuredClone(adjustments),
                  ...(filterPreset ? {filterPreset: {...filterPreset}} : {}),
                }
              : c
          ),
        }),
        true,
        {label: 'Apply color adjustments to all clips', category: 'param'}
      );
      setCrossFadeToast('Applied color settings to all clips');
      window.setTimeout(() => setCrossFadeToast(null), 2200);
    },
    [applyProjectChange]
  );

  const handleApplyFilterPreset = (filter: ClipFilterState, commit = true) => {
    const filterName =
      filter.id !== 'none'
        ? FILTER_PRESETS.find((f) => f.id === filter.id)?.name ?? 'Filter Bar'
        : 'Color Adjust';

    if (filtersScope === 'track' || selectedClip?.type === 'filter') {
      const trackBar = selectedClip?.type === 'filter' ? selectedClip : null;

      if (trackBar) {
        setSelectedClipId(trackBar.id);
        handleUpdateClip(
          trackBar.id,
          (c) => ({
            ...c,
            name: filter.id !== 'none' ? filterName : 'Color Adjust',
            filterPreset: filter,
          }),
          commit
        );
      } else if (filter.id !== 'none') {
        handleAddTrackFilterBar({filterPreset: filter, name: filterName});
      }
      return;
    }

    const target =
      project.clips.find(
        (c) =>
          c.id === selectedClipId &&
          c.type !== 'audio' &&
          c.type !== 'effect' &&
          c.type !== 'filter'
      ) ||
      project.clips.find(
        (c) =>
          c.track === 'main' &&
          playhead >= c.startTime &&
          playhead <= c.startTime + c.duration
      ) ||
      project.clips.find((c) => c.track === 'main');

    if (!target) return;
    setSelectedClipId(target.id);
    handleUpdateClip(target.id, (c) => ({...c, filterPreset: filter}), commit);
  };

  const handleApplyTransitionToAllSeams = useCallback(
    (tr: ClipTransition | undefined) => {
      applyProjectChange(
        (prev) => {
          const seamSourceIds = new Set<string>();
          (['main', 'overlay'] as const).forEach((track) => {
            const ordered = prev.clips
              .filter((c) => c.track === track)
              .sort((a, b) => a.startTime - b.startTime);
            for (let i = 0; i < ordered.length - 1; i++) {
              const a = ordered[i];
              const b = ordered[i + 1];
              if (Math.abs(a.startTime + a.duration - b.startTime) <= 0.12) {
                seamSourceIds.add(a.id);
              }
            }
          });
          if (seamSourceIds.size === 0) return prev;
          return {
            ...prev,
            clips: prev.clips.map((c) =>
              seamSourceIds.has(c.id) ? {...c, transitionOut: tr} : c
            ),
          };
        },
        true,
        {
          label: tr
            ? `Apply ${tr.id} transition to all cuts`
            : 'Remove all transitions',
        }
      );
    },
    [applyProjectChange]
  );

  // Layer Ordering (Bring Forward / Send Backward)
  const handleMoveLayerOrder = (clipId: string, direction: 'up' | 'down') => {
    const trackOrder: Record<TimelineClip['track'], number> = {
      main: 0,
      overlay: 1,
      text: 2,
      audio: -1,
      fx: -1,
    };
    const visual = project.clips
      .filter((c) => c.track !== 'audio' && c.track !== 'fx')
      .sort((a, b) => {
        const zA = a.zIndex ?? trackOrder[a.track] * 100;
        const zB = b.zIndex ?? trackOrder[b.track] * 100;
        if (zB !== zA) return zB - zA;
        return trackOrder[b.track] - trackOrder[a.track];
      });

    const idx = visual.findIndex((c) => c.id === clipId);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= visual.length) return;

    const reordered = [...visual];
    const [item] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, item);

    // Assign clean descending zIndex
    const zMap = new Map<string, number>();
    reordered.forEach((c, i) => {
      zMap.set(c.id, (reordered.length - i) * 10);
    });

    applyProjectChange((prev) => ({
      ...prev,
      clips: prev.clips.map((c) =>
        zMap.has(c.id) ? {...c, zIndex: zMap.get(c.id)} : c
      ),
    }));
  };

  const handleReorderMainClip = useCallback(
    (clipId: string, toIndex: number) => {
      applyProjectChange((prev) => {
        const moved = prev.clips.find(
          (c) => c.id === clipId && c.track === 'main'
        );
        if (!moved) return prev;
        const others = prev.clips
          .filter((c) => c.track === 'main' && c.id !== clipId)
          .sort((a, b) => a.startTime - b.startTime);
        const clampedTo = Math.max(0, Math.min(others.length, toIndex));
        others.splice(clampedTo, 0, moved);

        let cursor = 0;
        const nextTimeMap = new Map<string, number>();
        others.forEach((c) => {
          nextTimeMap.set(c.id, Math.round(cursor * 100) / 100);
          cursor += c.duration;
        });

        return {
          ...prev,
          clips: prev.clips.map((c) =>
            nextTimeMap.has(c.id)
              ? {...c, startTime: nextTimeMap.get(c.id)!}
              : c
          ),
        };
      }, true, {label: 'Reorder main clip', category: 'track'});
    },
    [applyProjectChange]
  );

  // Pro Audio Handlers (Extract Audio, Voiceover, SFX, Track Mute/Solo)
  const handleUpdateTrackAudio = useCallback(
    (track: TrackId, patch: Partial<TrackAudioSettings>) => {
      applyProjectChange((prev) => {
        const existing = prev.trackSettings?.[track] ?? DEFAULT_TRACK_AUDIO;
        return {
          ...prev,
          trackSettings: {
            ...(prev.trackSettings ?? {}),
            [track]: {...existing, ...patch},
          },
        };
      }, true, {label: `${track.toUpperCase()} audio mix`, category: 'track'});
    },
    [applyProjectChange]
  );

  const handleExtractAudio = useCallback(
    async (clipId: string) => {
      const target = projectRef.current.clips.find((c) => c.id === clipId);
      if (!target || target.type !== 'video' || !target.mediaId) return;
      const entry = mediaCacheRef.current.get(target.mediaId);
      if (!entry?.url) return;

      try {
        const wav = await extractAudioToWav(entry.url, {
          sourceStart: target.sourceStart,
          sourceDuration: target.duration * target.speed,
          targetSampleRate: 44100,
        });
        const mediaId = generateId('extaudio');
        await saveMediaBlob(mediaId, wav.blob);
        const objUrl = URL.createObjectURL(wav.blob);
        const audioEl = new Audio(objUrl);
        audioEl.preload = 'auto';
        const decoded = await decodeAudioWaveform(objUrl);

        const newAsset: MediaAsset = {
          id: mediaId,
          name: `${target.name} (Audio)`,
          kind: 'audio',
          duration: Math.round(wav.duration * 100) / 100,
          mimeType: 'audio/wav',
          waveformPeaks: decoded.peaks,
          silentGaps: decoded.silentGaps,
          beatTimes: decoded.beatTimes,
        };
        mediaCacheRef.current.set(mediaId, {
          asset: newAsset,
          url: objUrl,
          isObjectUrl: true,
          audio: audioEl,
        });

        const newAudioClip: TimelineClip = {
          id: generateId('clip'),
          track: 'audio',
          type: 'audio',
          name: `${target.name} Audio`,
          mediaId,
          startTime: target.startTime,
          duration: target.duration,
          sourceStart: 0,
          sourceDuration: newAsset.duration,
          speed: target.speed,
          volume: target.volume,
          muted: false,
          fadeIn: target.fadeIn,
          fadeOut: target.fadeOut,
          transform: {...DEFAULT_TRANSFORM},
          adjustments: {...DEFAULT_ADJUSTMENTS},
          keyframes: [],
        };

        applyProjectChange(
          (prev) => ({
            ...prev,
            mediaLibrary: [newAsset, ...prev.mediaLibrary],
            clips: [
              ...prev.clips.map((c) =>
                c.id === target.id ? {...c, muted: true} : c
              ),
              newAudioClip,
            ],
          }),
          true,
          {
            label: 'Extract audio',
            category: 'track',
            selectedBefore: target.id,
            selectedAfter: newAudioClip.id,
          }
        );
        setSelectedClipId(newAudioClip.id);
        setMediaVersion((v) => v + 1);
      } catch (err) {
        console.error('[Extract Audio Error]', err);
      }
    },
    [applyProjectChange]
  );

  const extractAudioFromVideoUrl = useCallback(
    async (
      sourceUrl: string,
      displayName: string,
      fallbackDuration = 12,
      startTimeOffset?: number
    ) => {
      const wav = await extractAudioToWav(sourceUrl, {
        sourceStart: 0,
        sourceDuration: Math.max(1, fallbackDuration),
        targetSampleRate: 44100,
      });
      const mediaId = generateId('extaudio');
      await saveMediaBlob(mediaId, wav.blob);
      const audioUrl = URL.createObjectURL(wav.blob);
      const audioEl = new Audio(audioUrl);
      audioEl.preload = 'auto';
      const decoded = await decodeAudioWaveform(audioUrl);
      const baseName = displayName.replace(/\.[^/.]+$/, '').slice(0, 28);

      const newAsset: MediaAsset = {
        id: mediaId,
        name: `Extracted · ${baseName}`,
        kind: 'audio',
        duration: Math.round(wav.duration * 100) / 100,
        mimeType: 'audio/wav',
        waveformPeaks: decoded.peaks,
        silentGaps: decoded.silentGaps,
        beatTimes: decoded.beatTimes,
      };
      mediaCacheRef.current.set(mediaId, {
        asset: newAsset,
        url: audioUrl,
        isObjectUrl: true,
        audio: audioEl,
      });

      const existingAudio = projectRef.current.clips.filter(
        (c) => c.track === 'audio'
      );
      const audioStart =
        startTimeOffset !== undefined
          ? Math.max(0, startTimeOffset)
          : existingAudio.reduce(
              (m, c) => Math.max(m, c.startTime + c.duration),
              0
            );
      const newAudioClip: TimelineClip = {
        id: generateId('clip'),
        track: 'audio',
        type: 'audio',
        name: `Extracted · ${baseName}`,
        mediaId,
        startTime: Math.round(audioStart * 100) / 100,
        duration: newAsset.duration,
        sourceStart: 0,
        sourceDuration: newAsset.duration,
        speed: 1,
        volume: 1,
        muted: false,
        transform: {...DEFAULT_TRANSFORM},
        adjustments: {...DEFAULT_ADJUSTMENTS},
        keyframes: [],
      };

      applyProjectChange(
        (prev) => ({
          ...prev,
          mediaLibrary: [newAsset, ...prev.mediaLibrary],
          clips: [...prev.clips, newAudioClip],
        }),
        true,
        {
          label: 'Extract audio from video',
          category: 'track',
          selectedAfter: newAudioClip.id,
        }
      );
      setSelectedClipId(newAudioClip.id);
      setTimelineSelectionKind('clip');
      setActiveDockTool('edit');
      setToolPanelOpen(true);
      setMediaVersion((v) => v + 1);
      triggerSnapHaptic(`extract:${mediaId}`);
      setCrossFadeToast(`Extracted audio: ${baseName}`);
      window.setTimeout(() => setCrossFadeToast(null), 2400);
    },
    [applyProjectChange, playhead]
  );

  const extractAudioFromVideoFile = useCallback(
    async (file: File) => {
      const objUrl = URL.createObjectURL(file);
      let dur = 15;
      try {
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.src = objUrl;
        await new Promise<void>((resolve) => {
          const timer = window.setTimeout(resolve, 3500);
          video.onloadedmetadata = () => {
            window.clearTimeout(timer);
            if (Number.isFinite(video.duration) && video.duration > 0) {
              dur = video.duration;
            }
            resolve();
          };
          video.onerror = () => {
            window.clearTimeout(timer);
            resolve();
          };
        });
        await extractAudioFromVideoUrl(objUrl, file.name, dur);
      } catch (err) {
        console.error('[Extract Audio File Error]', err);
        setImportErrorToast('Could not extract audio from that video file.');
        window.setTimeout(() => setImportErrorToast(null), 2600);
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    },
    [extractAudioFromVideoUrl]
  );

  const extractAudioFromAsset = useCallback(
    async (asset: MediaAsset) => {
      const matchingClip = projectRef.current.clips.find(
        (c) => c.mediaId === asset.id && c.type === 'video'
      );
      if (matchingClip) {
        await handleExtractAudio(matchingClip.id);
        return;
      }
      const entry = mediaCacheRef.current.get(asset.id);
      const url = entry?.url ?? asset.presetUrl;
      if (url) {
        await extractAudioFromVideoUrl(url, asset.name, asset.duration || 12);
      }
    },
    [extractAudioFromVideoUrl, handleExtractAudio]
  );

  const handleOpenExtractAudioVideoGallery = useCallback(() => {
    setMediaPickerTarget({track: 'audio', mode: 'extract-audio'});
  }, []);

  const insertAudioBlobAtPlayhead = useCallback(
    async (blob: Blob, name: string, duration: number, mimeType: string) => {
      const mediaId = generateId('aud');
      await saveMediaBlob(mediaId, blob);
      const objUrl = URL.createObjectURL(blob);
      const audioEl = new Audio(objUrl);
      audioEl.preload = 'auto';
      const decoded = await decodeAudioWaveform(objUrl);

      const newAsset: MediaAsset = {
        id: mediaId,
        name,
        kind: 'audio',
        duration,
        mimeType,
        waveformPeaks: decoded.peaks,
        silentGaps: decoded.silentGaps,
        beatTimes: decoded.beatTimes,
      };
      mediaCacheRef.current.set(mediaId, {
        asset: newAsset,
        url: objUrl,
        isObjectUrl: true,
        audio: audioEl,
      });

      const existingAudio = projectRef.current.clips.filter(
        (c) => c.track === 'audio'
      );
      const audioStart = existingAudio.reduce(
        (m, c) => Math.max(m, c.startTime + c.duration),
        0
      );
      const newClip: TimelineClip = {
        id: generateId('clip'),
        track: 'audio',
        type: 'audio',
        name,
        mediaId,
        startTime: Math.round(audioStart * 100) / 100,
        duration,
        sourceStart: 0,
        sourceDuration: duration,
        speed: 1,
        volume: 1,
        muted: false,
        transform: {...DEFAULT_TRANSFORM},
        adjustments: {...DEFAULT_ADJUSTMENTS},
        keyframes: [],
      };

      applyProjectChange((prev) => ({
        ...prev,
        mediaLibrary: [newAsset, ...prev.mediaLibrary],
        clips: [...prev.clips, newClip],
      }), true);
      setSelectedClipId(newClip.id);
      setInspectorTab('speed');
      setMediaVersion((v) => v + 1);
    },
    [applyProjectChange, playhead]
  );

  const handleSaveVoiceover = useCallback(
    async (blob: Blob, duration: number) => {
      await insertAudioBlobAtPlayhead(
        blob,
        `Voiceover ${formatTimecode(playhead)}`,
        duration,
        blob.type || 'audio/webm'
      );
    },
    [insertAudioBlobAtPlayhead, playhead]
  );

  const handleAddSfx = useCallback(
    async (presetId: SfxPresetId) => {
      const sfx = await generateSfxWavBlob(presetId);
      await insertAudioBlobAtPlayhead(sfx.blob, sfx.name, sfx.duration, 'audio/wav');
    },
    [insertAudioBlobAtPlayhead]
  );

  // Phase 4 Handlers: AI Cutout, Subject Motion Tracking, Beat Sync Auto-Cut
  const handleRunAiCutout = useCallback(
    async (clipId: string, threshold = 48, softness = 2.5) => {
      const target = projectRef.current.clips.find((c) => c.id === clipId);
      if (!target || !target.mediaId) return;
      if (target.type !== 'image' && target.type !== 'video') return;
      const entry = mediaCacheRef.current.get(target.mediaId);
      const sourceEl =
        target.type === 'image'
          ? entry?.image ?? entry?.proxyImage
          : entry?.video ?? entry?.proxyVideo;
      if (!sourceEl) return;

      // Ensure video frame or image pixels are decoded before rasterizing on mobile
      if (sourceEl instanceof HTMLVideoElement) {
        if (sourceEl.readyState < 2 || sourceEl.videoWidth === 0) {
          await new Promise<void>((resolve) => {
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              sourceEl.removeEventListener('loadeddata', finish);
              sourceEl.removeEventListener('seeked', finish);
              sourceEl.removeEventListener('error', finish);
              resolve();
            };
            sourceEl.addEventListener('loadeddata', finish, {once: true});
            sourceEl.addEventListener('seeked', finish, {once: true});
            sourceEl.addEventListener('error', finish, {once: true});
            setTimeout(finish, 1800);
          });
        }
      } else if (sourceEl instanceof HTMLImageElement && !sourceEl.complete) {
        await new Promise<void>((resolve) => {
          sourceEl.addEventListener('load', () => resolve(), {once: true});
          sourceEl.addEventListener('error', () => resolve(), {once: true});
          setTimeout(resolve, 1800);
        });
      }

      const res = await runAiCutoutOnSource(sourceEl, {threshold, softness});
      handleUpdateClip(
        clipId,
        (c) => ({
          ...c,
          aiCutout: {
            ...c.aiCutout,
            enabled: true,
            maskDataUrl: res.maskDataUrl,
            threshold,
            softness,
            engine: res.engine,
          },
        }),
        true
      );
    },
    [handleUpdateClip]
  );

  const handleTrackMotion = useCallback(
    async (clipId: string) => {
      const target = projectRef.current.clips.find((c) => c.id === clipId);
      if (!target) return;
      const mainClip =
        projectRef.current.clips.find(
          (c) =>
            c.track === 'main' &&
            (c.type === 'video' || c.type === 'image') &&
            c.startTime < target.startTime + target.duration &&
            c.startTime + c.duration > target.startTime
        ) ||
        projectRef.current.clips.find(
          (c) => c.track === 'main' && (c.type === 'video' || c.type === 'image')
        );
      if (!mainClip || !mainClip.mediaId) return;

      const entry = mediaCacheRef.current.get(mainClip.mediaId);
      const trackedKeyframes = await trackMotionAcrossClip(
        entry?.video ?? entry?.proxyVideo ?? null,
        entry?.image ?? entry?.proxyImage ?? null,
        target,
        mainClip,
        {x: target.transform.x, y: target.transform.y},
        8
      );
      if (trackedKeyframes.length === 0) return;

      handleUpdateClip(
        clipId,
        (c) => ({
          ...c,
          motionTrackSourceId: mainClip.id,
          keyframes: trackedKeyframes,
        }),
        true
      );
    },
    [handleUpdateClip]
  );

  const handleBeatAutoCut = useCallback(
    async (clipId: string, preset: BeatAutoCutPreset = 'balanced') => {
      const target = projectRef.current.clips.find((c) => c.id === clipId);
      if (!target || target.locked) return;

      const ownAsset = target.mediaId
        ? projectRef.current.mediaLibrary.find((m) => m.id === target.mediaId)
        : undefined;
      let timelineBeats: number[] = [];

      const collectFromAsset = (
        asset: MediaAsset | undefined,
        carrier: TimelineClip
      ) => {
        if (!asset?.beatTimes?.length) return [];
        const rate = Math.max(0.25, carrier.speed || 1);
        return asset.beatTimes
          .map(
            (srcSec) => carrier.startTime + (srcSec - carrier.sourceStart) / rate
          )
          .filter(
            (t) =>
              t > target.startTime + 0.25 &&
              t < target.startTime + target.duration - 0.25
          );
      };

      timelineBeats = collectFromAsset(ownAsset, target);

      // If main video has no beats yet, check overlapping audio track beats
      const audioClips = projectRef.current.clips.filter(
        (c) => c.track === 'audio' && c.mediaId
      );
      if (timelineBeats.length === 0) {
        for (const ac of audioClips) {
          const aAsset = projectRef.current.mediaLibrary.find(
            (m) => m.id === ac.mediaId
          );
          const beats = collectFromAsset(aAsset, ac);
          if (beats.length > 0) {
            timelineBeats = beats;
            break;
          }
        }
      }

      // Decode waveform beats on the fly if no beatTimes cached yet
      if (timelineBeats.length === 0) {
        const candidateCarrier =
          (ownAsset ? {clip: target, asset: ownAsset} : null) ??
          (audioClips[0]?.mediaId
            ? {
                clip: audioClips[0],
                asset: projectRef.current.mediaLibrary.find(
                  (m) => m.id === audioClips[0].mediaId
                ),
              }
            : null);
        if (candidateCarrier?.asset?.id) {
          const mediaUrl =
            mediaCacheRef.current.get(candidateCarrier.asset.id)?.url ||
            candidateCarrier.asset.presetUrl;
          if (mediaUrl) {
            const decoded = await decodeAudioWaveform(mediaUrl, 120);
            if (decoded.beatTimes.length > 0) {
              const updatedAsset: MediaAsset = {
                ...candidateCarrier.asset,
                beatTimes: decoded.beatTimes,
                silentGaps: decoded.silentGaps,
                waveformPeaks: decoded.peaks,
              };
              applyProjectChange(
                (prev) => ({
                  ...prev,
                  mediaLibrary: prev.mediaLibrary.map((m) =>
                    m.id === updatedAsset.id ? updatedAsset : m
                  ),
                }),
                false
              );
              timelineBeats = collectFromAsset(
                updatedAsset,
                candidateCarrier.clip
              );
            }
          }
        }
      }

      const usedDetectedBeats = timelineBeats.length > 0;
      const minGap =
        preset === 'fast' ? 0.28 : preset === 'cinematic' ? 1.15 : 0.55;
      const stepStride =
        preset === 'fast' ? 1 : preset === 'cinematic' ? 3 : 2;

      // Fallback clean BPM grid when clip has no music track
      if (timelineBeats.length === 0) {
        const gridStep =
          preset === 'fast' ? 0.47 : preset === 'cinematic' ? 1.88 : 0.94;
        for (
          let t = target.startTime + gridStep;
          t < target.startTime + target.duration - 0.28;
          t += gridStep
        ) {
          timelineBeats.push(Math.round(t * 100) / 100);
        }
      } else if (stepStride > 1 && timelineBeats.length >= stepStride * 2) {
        timelineBeats = timelineBeats.filter((_, idx) => idx % stepStride === 0);
      }

      if (timelineBeats.length === 0) return;

      timelineBeats = [...timelineBeats].sort((a, b) => a - b);
      const filteredBeats: number[] = [];
      let lastCut = target.startTime;
      for (const bt of timelineBeats) {
        if (
          bt - lastCut >= minGap &&
          target.startTime + target.duration - bt >= 0.28
        ) {
          filteredBeats.push(bt);
          lastCut = bt;
        }
      }
      if (filteredBeats.length === 0) return;

      const boundaries = [
        target.startTime,
        ...filteredBeats,
        target.startTime + target.duration,
      ];
      const safeSpeed = Math.max(0.25, target.speed || 1);
      const baseSrcStart = target.sourceStart || 0;
      const pieces: TimelineClip[] = [];
      for (let i = 0; i < boundaries.length - 1; i++) {
        const segStart = boundaries[i];
        const segDur = Math.round((boundaries[i + 1] - segStart) * 100) / 100;
        if (segDur < 0.24) continue;
        const offsetFromOrig = segStart - target.startTime;
        const segSrcStart =
          target.type === 'video' || target.type === 'audio'
            ? Math.round((baseSrcStart + offsetFromOrig * safeSpeed) * 100) /
              100
            : baseSrcStart;
        pieces.push({
          ...structuredClone(target),
          id: i === 0 ? target.id : generateId('clip'),
          startTime: Math.round(segStart * 100) / 100,
          duration: segDur,
          sourceStart: segSrcStart,
          keyframes: [],
        });
      }
      if (pieces.length <= 1) return;

      applyProjectChange(
        (prev) => ({
          ...prev,
          clips: prev.clips.flatMap((c) => (c.id === target.id ? pieces : [c])),
        }),
        true,
        {
          label: `Beat Auto-Cut (${preset})`,
          category: 'track',
        }
      );
      setSelectedClipId(pieces[0].id);

      const presetLabel =
        preset === 'fast'
          ? 'Fast Reels'
          : preset === 'cinematic'
            ? 'Drop Cut'
            : 'Balanced';
      setCrossFadeToast(
        `${presetLabel}: sliced into ${pieces.length} ${usedDetectedBeats ? 'beat-synced' : 'rhythm'} clips`
      );
      window.setTimeout(() => setCrossFadeToast(null), 2400);
    },
    [applyProjectChange]
  );

  // AI Magic Handlers
  const handleSmartEnhance = useCallback(() => {
    const target =
      projectRef.current.clips.find(
        (c) => c.id === selectedClipId && (c.type === 'video' || c.type === 'image')
      ) ||
      projectRef.current.clips.find(
        (c) =>
          c.track === 'main' &&
          playhead >= c.startTime &&
          playhead <= c.startTime + c.duration
      ) ||
      projectRef.current.clips.find((c) => c.track === 'main');

    if (!target || !canvasRef.current) return;
    const autoPatch = computeAutoEnhanceAdjustments(canvasRef.current);
    handleUpdateClip(
      target.id,
      (c) => ({
        ...c,
        adjustments: {...c.adjustments, ...autoPatch},
      }),
      true
    );
    setSelectedClipId(target.id);
    setInspectorTab('adjust');
  }, [handleUpdateClip, playhead, selectedClipId]);

  const handleTrimSilentGaps = useCallback(() => {
    let trimmedCount = 0;
    const mediaMap = new Map<string, MediaAsset>();
    projectRef.current.mediaLibrary.forEach((m) => mediaMap.set(m.id, m));

    const nextClips: TimelineClip[] = [];
    for (const clip of projectRef.current.clips) {
      const asset = clip.mediaId ? mediaMap.get(clip.mediaId) : undefined;
      const gaps = asset?.silentGaps ?? [];
      if (
        (clip.type !== 'video' && clip.type !== 'audio') ||
        clip.locked ||
        gaps.length === 0
      ) {
        nextClips.push(clip);
        continue;
      }

      const clipSrcEnd = clip.sourceStart + clip.duration * clip.speed;
      const validGaps = gaps.filter(
        (g) => g.start > clip.sourceStart + 0.15 && g.end < clipSrcEnd - 0.15
      );
      if (validGaps.length === 0) {
        nextClips.push(clip);
        continue;
      }

      let curSrc = clip.sourceStart;
      let curTimeline = clip.startTime;
      for (const gap of validGaps) {
        const segSrcDur = gap.start - curSrc;
        if (segSrcDur >= 0.25) {
          const segDur = Math.round((segSrcDur / clip.speed) * 100) / 100;
          nextClips.push({
            ...structuredClone(clip),
            id: trimmedCount === 0 && curSrc === clip.sourceStart ? clip.id : generateId('clip'),
            startTime: Math.round(curTimeline * 100) / 100,
            duration: segDur,
            sourceStart: Math.round(curSrc * 100) / 100,
            keyframes: [],
          });
          curTimeline += segDur;
        }
        curSrc = gap.end;
        trimmedCount++;
      }
      const tailSrc = clipSrcEnd - curSrc;
      if (tailSrc >= 0.25) {
        const tailDur = Math.round((tailSrc / clip.speed) * 100) / 100;
        nextClips.push({
          ...structuredClone(clip),
          id: generateId('clip'),
          startTime: Math.round(curTimeline * 100) / 100,
          duration: tailDur,
          sourceStart: Math.round(curSrc * 100) / 100,
          keyframes: [],
        });
      }
    }

    if (trimmedCount > 0) {
      applyProjectChange((prev) => ({...prev, clips: nextClips}), true);
    }
    return trimmedCount;
  }, [applyProjectChange]);

  const handleSplitClipAtTime = useCallback(
    (clipId: string, splitTime: number) => {
      const targetClip = projectRef.current.clips.find((c) => c.id === clipId);
      if (!targetClip || targetClip.locked) return;
      const splitOffset =
        Math.round((splitTime - targetClip.startTime) * 100) / 100;
      const firstDur = splitOffset;
      const secondDur =
        Math.round((targetClip.duration - splitOffset) * 100) / 100;
      if (firstDur < 0.15 || secondDur < 0.15) return;

      const existingMarkers = targetClip.aiMarkers ?? [];
      const firstHalf: TimelineClip = {
        ...targetClip,
        duration: firstDur,
        aiMarkers: existingMarkers.filter((m) => m.timeOffset < firstDur - 0.1),
      };
      const secondHalf: TimelineClip = {
        ...structuredClone(targetClip),
        id: generateId('clip'),
        startTime: Math.round(splitTime * 100) / 100,
        duration: secondDur,
        sourceStart:
          targetClip.type === 'video' || targetClip.type === 'audio'
            ? Math.round(
                (targetClip.sourceStart + splitOffset * targetClip.speed) * 100
              ) / 100
            : targetClip.sourceStart,
        keyframes: [],
        aiMarkers: existingMarkers
          .filter((m) => m.timeOffset > firstDur + 0.1)
          .map((m) => ({
            ...m,
            timeOffset: Math.round((m.timeOffset - firstDur) * 100) / 100,
          })),
      };

      applyProjectChange(
        (prev) => ({
          ...prev,
          clips: prev.clips.flatMap((c) =>
            c.id === targetClip.id ? [firstHalf, secondHalf] : [c]
          ),
        }),
        true,
        {
          label: 'Split at marker',
          category: 'split',
          selectedBefore: targetClip.id,
          selectedAfter: secondHalf.id,
        }
      );
      setSelectedClipId(secondHalf.id);
      handleScrub(splitTime);
    },
    [applyProjectChange, handleScrub]
  );

  const handleGenerateAiClipMarkers = useCallback((): {
    clipId: string;
    markers: SmartCutMarker[];
  } | null => {
    const target =
      projectRef.current.clips.find(
        (c) =>
          c.id === selectedClipId &&
          (c.type === 'video' || c.type === 'audio') &&
          c.duration >= 1.2
      ) ||
      projectRef.current.clips.find(
        (c) =>
          c.track === 'main' &&
          playhead >= c.startTime &&
          playhead <= c.startTime + c.duration &&
          c.duration >= 1.2
      ) ||
      projectRef.current.clips.find(
        (c) => (c.track === 'main' || c.type === 'audio') && c.duration >= 1.2
      );

    if (!target) return null;

    const mediaMap = new Map(
      projectRef.current.mediaLibrary.map((m) => [m.id, m])
    );
    const ownAsset = target.mediaId ? mediaMap.get(target.mediaId) : undefined;
    const rate = Math.max(0.25, target.speed || 1);
    const candidateOffsets: {offset: number; kind: SmartCutMarker['kind']; label: string}[] =
      [];

    // 1. Silent gap exits make crisp natural dialogue cut boundaries
    if (ownAsset?.silentGaps?.length) {
      for (const gap of ownAsset.silentGaps) {
        const endOffset = (gap.end - target.sourceStart) / rate;
        if (endOffset > 0.45 && endOffset < target.duration - 0.45) {
          candidateOffsets.push({
            offset: Math.round(endOffset * 100) / 100,
            kind: 'cut',
            label: 'Pause Cut',
          });
        }
      }
    }

    // 2. Beat peaks from own clip or overlapping audio track
    const beatOffsets: number[] = [];
    if (ownAsset?.beatTimes?.length) {
      for (const srcSec of ownAsset.beatTimes) {
        const off = (srcSec - target.sourceStart) / rate;
        if (off > 0.5 && off < target.duration - 0.45) {
          beatOffsets.push(off);
        }
      }
    } else {
      for (const ac of projectRef.current.clips) {
        if (ac.track !== 'audio' || !ac.mediaId) continue;
        const aAsset = mediaMap.get(ac.mediaId);
        if (!aAsset?.beatTimes?.length) continue;
        const aRate = Math.max(0.25, ac.speed || 1);
        for (const srcSec of aAsset.beatTimes) {
          const timelineTime = ac.startTime + (srcSec - ac.sourceStart) / aRate;
          const off = timelineTime - target.startTime;
          if (off > 0.5 && off < target.duration - 0.45) {
            beatOffsets.push(off);
          }
        }
      }
    }
    for (let i = 0; i < beatOffsets.length; i++) {
      candidateOffsets.push({
        offset: Math.round(beatOffsets[i] * 100) / 100,
        kind: i % 2 === 0 ? 'highlight' : 'beat',
        label: i % 2 === 0 ? 'Beat Drop' : 'Beat Cut',
      });
    }

    // 3. Fallback pacing cadence if no audio waveform/beats present
    if (candidateOffsets.length < 2) {
      const interval = target.duration > 10 ? 2.8 : target.duration > 5 ? 1.9 : 1.25;
      let cursor = interval;
      let idx = 0;
      while (cursor < target.duration - 0.55 && idx < 6) {
        candidateOffsets.push({
          offset: Math.round(cursor * 100) / 100,
          kind: idx === 0 ? 'highlight' : 'cut',
          label: idx === 0 ? 'Hook Cut' : idx % 2 === 1 ? 'Peak Cut' : 'Pace Cut',
        });
        cursor += interval;
        idx++;
      }
    }

    // Deduplicate & space markers at least 0.7s apart (max 8 markers)
    candidateOffsets.sort((a, b) => a.offset - b.offset);
    const spaced: SmartCutMarker[] = [];
    for (const item of candidateOffsets) {
      const prev = spaced[spaced.length - 1];
      if (!prev || item.offset - prev.timeOffset >= 0.7) {
        spaced.push({
          id: generateId('aim'),
          timeOffset: item.offset,
          kind: item.kind,
          label: item.label,
        });
      }
      if (spaced.length >= 8) break;
    }

    if (spaced.length === 0) return null;

    applyProjectChange(
      (prev) => ({
        ...prev,
        clips: prev.clips.map((c) =>
          c.id === target.id ? {...c, aiMarkers: spaced} : c
        ),
      }),
      true
    );
    setSelectedClipId(target.id);
    return {clipId: target.id, markers: spaced};
  }, [applyProjectChange, playhead, selectedClipId]);

  const handleSplitAllAtAiMarkers = useCallback(
    (clipId: string): number => {
      const target = projectRef.current.clips.find((c) => c.id === clipId);
      if (!target || target.locked || !target.aiMarkers?.length) return 0;

      const cuts = target.aiMarkers
        .map((m) => m.timeOffset)
        .filter((off) => off >= 0.25 && off <= target.duration - 0.25)
        .sort((a, b) => a - b);

      const filtered: number[] = [];
      let prev = 0;
      for (const c of cuts) {
        if (c - prev >= 0.35 && target.duration - c >= 0.25) {
          filtered.push(c);
          prev = c;
        }
      }
      if (filtered.length === 0) return 0;

      const boundaries = [0, ...filtered, target.duration];
      const pieces: TimelineClip[] = [];
      for (let i = 0; i < boundaries.length - 1; i++) {
        const segOffset = boundaries[i];
        const segDur =
          Math.round((boundaries[i + 1] - segOffset) * 100) / 100;
        if (segDur < 0.2) continue;
        pieces.push({
          ...structuredClone(target),
          id: i === 0 ? target.id : generateId('clip'),
          startTime: Math.round((target.startTime + segOffset) * 100) / 100,
          duration: segDur,
          sourceStart:
            target.type === 'video' || target.type === 'audio'
              ? Math.round(
                  (target.sourceStart + segOffset * target.speed) * 100
                ) / 100
              : target.sourceStart,
          keyframes: [],
          aiMarkers: [],
        });
      }
      if (pieces.length <= 1) return 0;

      applyProjectChange(
        (prevProj) => ({
          ...prevProj,
          clips: prevProj.clips.flatMap((c) =>
            c.id === target.id ? pieces : [c]
          ),
        }),
        true
      );
      setSelectedClipId(pieces[0].id);
      return pieces.length;
    },
    [applyProjectChange]
  );

  const handleInsertCaptions = useCallback(
    (
      segments: {
        startTime: number;
        endTime: number;
        text: string;
        words?: CaptionWordTiming[];
      }[],
      preset: CaptionPreset,
      highlightColor: string
    ) => {
      const captionClips: TimelineClip[] = segments.map((seg) => ({
        id: generateId('cap'),
        track: 'text',
        type: 'text',
        name: seg.text,
        startTime: seg.startTime,
        duration: Math.max(0.4, Math.round((seg.endTime - seg.startTime) * 100) / 100),
        sourceStart: 0,
        sourceDuration: 4,
        speed: 1,
        volume: 1,
        muted: false,
        transform: {...DEFAULT_TRANSFORM, y: 28},
        adjustments: {...DEFAULT_ADJUSTMENTS},
        keyframes: [],
        textStyle: {
          ...DEFAULT_TEXT_STYLE,
          text: seg.text,
          fontSize: 54,
          shadow: true,
          outline: true,
          captionPreset: preset,
          highlightColor,
          ...(seg.words && seg.words.length > 0 ? {wordTimings: seg.words} : {}),
        },
      }));
      applyProjectChange((prev) => ({
        ...prev,
        clips: [...prev.clips, ...captionClips],
      }), true);
      if (captionClips[0]) {
        setSelectedClipId(captionClips[0].id);
        setInspectorTab('text');
      }
    },
    [applyProjectChange]
  );

  const handleTranslateCaptions = useCallback(
    (updates: {id: string; text: string}[]) => {
      const map = new Map(updates.map((u) => [u.id, u.text]));
      applyProjectChange((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => {
          const nextText = map.get(c.id);
          if (!nextText || !c.textStyle) return c;
          return {
            ...c,
            name: nextText,
            textStyle: {...c.textStyle, text: nextText},
          };
        }),
      }), true);
    },
    [applyProjectChange]
  );

  const handleInsertHookText = useCallback(
    (text: string) => {
      const hookClip: TimelineClip = {
        id: generateId('hook'),
        track: 'text',
        type: 'text',
        name: text,
        startTime: 0,
        duration: 3,
        sourceStart: 0,
        sourceDuration: 3,
        speed: 1,
        volume: 1,
        muted: false,
        transform: {...DEFAULT_TRANSFORM, y: -18},
        adjustments: {...DEFAULT_ADJUSTMENTS},
        keyframes: [],
        textStyle: {
          ...DEFAULT_TEXT_STYLE,
          text,
          fontSize: 60,
          captionPreset: 'pop-bold',
          highlightColor: '#FF2E93',
          outline: true,
        },
      };
      applyProjectChange((prev) => ({
        ...prev,
        clips: [...prev.clips, hookClip],
      }), true);
      setSelectedClipId(hookClip.id);
      setInspectorTab('text');
    },
    [applyProjectChange]
  );

  const handleInsertGeneratedArtwork = useCallback(
    async (
      title: string,
      svgOrDataUrl: string,
      mode: 'sticker' | 'backdrop',
      width: number,
      height: number
    ) => {
      let blob: Blob;
      let mimeType = 'image/svg+xml';
      if (svgOrDataUrl.startsWith('data:image/')) {
        const commaIdx = svgOrDataUrl.indexOf(',');
        const header = commaIdx > -1 ? svgOrDataUrl.slice(5, commaIdx) : 'image/png;base64';
        mimeType = header.split(';')[0].trim() || 'image/png';
        const base64 = commaIdx > -1 ? svgOrDataUrl.slice(commaIdx + 1) : '';
        const bin = atob(base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) {
          bytes[i] = bin.charCodeAt(i);
        }
        blob = new Blob([bytes], {type: mimeType});
      } else {
        blob = new Blob([svgOrDataUrl], {type: 'image/svg+xml'});
      }

      const mediaId = generateId('aiart');
      await saveMediaBlob(mediaId, blob);
      const objUrl = URL.createObjectURL(blob);

      const img = new Image();
      await new Promise<void>((resolve) => {
        img.onload = () => resolve();
        img.onerror = () => resolve();
        img.src = objUrl;
      });

      const asset: MediaAsset = {
        id: mediaId,
        name: title,
        kind: 'image',
        duration: 5,
        width: img.naturalWidth || width,
        height: img.naturalHeight || height,
        mimeType,
        thumbnailUrl: objUrl,
      };
      mediaCacheRef.current.set(mediaId, {
        asset,
        url: objUrl,
        isObjectUrl: true,
        image: img,
      });

      const targetTrack: TrackId = mode === 'sticker' ? 'overlay' : 'main';
      const newClip: TimelineClip = {
        id: generateId('clip'),
        track: targetTrack,
        type: 'image',
        name: title,
        mediaId,
        startTime: Math.round(playhead * 100) / 100,
        duration: 5,
        sourceStart: 0,
        sourceDuration: 5,
        speed: 1,
        volume: 1,
        muted: true,
        transform:
          mode === 'sticker'
            ? {...DEFAULT_TRANSFORM, scale: 0.7}
            : {...DEFAULT_TRANSFORM},
        adjustments: {...DEFAULT_ADJUSTMENTS},
        keyframes: [],
      };

      applyProjectChange((prev) => ({
        ...prev,
        mediaLibrary: [asset, ...prev.mediaLibrary],
        clips: [...prev.clips, newClip],
      }), true);
      setSelectedClipId(newClip.id);
      setMediaVersion((v) => v + 1);
    },
    [applyProjectChange, playhead]
  );

  const getAssetUrl = useCallback((mediaId?: string) => {
    if (!mediaId) return undefined;
    return mediaCacheRef.current.get(mediaId)?.url;
  }, []);

  const showCrossFadeNotice = useCallback((msg: string) => {
    setCrossFadeToast(msg);
    if (crossFadeToastTimerRef.current !== null) {
      window.clearTimeout(crossFadeToastTimerRef.current);
    }
    crossFadeToastTimerRef.current = window.setTimeout(() => {
      setCrossFadeToast(null);
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (crossFadeToastTimerRef.current !== null) {
        window.clearTimeout(crossFadeToastTimerRef.current);
      }
    };
  }, []);

  const handleToggleCrossFade = useCallback(() => {
    const seam = findClipTransitionSeam(
      projectRef.current.clips,
      selectedClipIdRef.current,
      playheadRef.current
    );
    if (!seam) {
      showCrossFadeNotice(
        'Place 2 video clips side by side (or split with Ctrl+B) to Cross-Fade'
      );
      return;
    }

    const activeCrossFade =
      seam.from.transitionOut?.id === 'cross-dissolve';

    if (activeCrossFade) {
      handleUpdateClip(
        seam.from.id,
        (c) => ({...c, transitionOut: undefined}),
        true,
        'Remove Cross-Fade'
      );
      showCrossFadeNotice(`Cross-Fade removed (${seam.from.name} → ${seam.to.name})`);
    } else {
      const nextDuration = seam.from.transitionOut?.duration ?? 0.6;
      handleUpdateClip(
        seam.from.id,
        (c) => ({
          ...c,
          transitionOut: {
            id: 'cross-dissolve',
            duration: nextDuration,
          },
        }),
        true,
        'Apply Cross-Fade'
      );
      triggerSnapHaptic(`crossfade:${seam.from.id}`);
      if (!isPlayingRef.current) {
        handleScrub(Math.max(0, seam.seamTime - 0.15));
      }
      showCrossFadeNotice(
        `Cross-Fade (${nextDuration.toFixed(1)}s): ${seam.from.name} → ${seam.to.name} · T`
      );
    }
  }, [handleScrub, handleUpdateClip, showCrossFadeNotice]);

  // Keyboard shortcuts (Space play/pause, S or Cmd/Ctrl+B split, Cmd/Ctrl+D duplicate, Cmd/Ctrl+E precision export, Arrow frame step)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement?.tagName || '').toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select') {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        setIsPlaying(false);
        setShowResolutionSheet(false);
        setShowExportChoice(true);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if (
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.key.toLowerCase() === 's'
      ) {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        if (selectedClipId) {
          e.preventDefault();
          handleDuplicateSelected();
        }
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleRedo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.key.toLowerCase() === 't'
      ) {
        e.preventDefault();
        handleToggleCrossFade();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedClipId) {
          e.preventDefault();
          handleDeleteSelected();
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const step = e.shiftKey ? 0.5 : 1 / Math.max(15, projectRef.current.fps || 30);
        handleScrub(Math.max(0, Math.round((playhead - step) * 1000) / 1000));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const step = e.shiftKey ? 0.5 : 1 / Math.max(15, projectRef.current.fps || 30);
        handleScrub(
          Math.min(
            Math.max(10, totalDuration),
            Math.round((playhead + step) * 1000) / 1000
          )
        );
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleSplitAtPlayhead,
    handleDuplicateSelected,
    handleToggleCrossFade,
    handleUndo,
    handleRedo,
    handleDeleteSelected,
    handleScrub,
    playhead,
    totalDuration,
    selectedClipId,
  ]);

  const toggleFullscreen = () => {
    const el = previewWrapRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
      setIsFullscreenPreview(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreenPreview(false);
    }
  };

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreenPreview(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const selectedClip = useMemo(
    () => project.clips.find((c) => c.id === selectedClipId) ?? null,
    [project.clips, selectedClipId]
  );

  const canvasFrame: CanvasFrameSettings =
    project.canvasFrame ?? DEFAULT_CANVAS_FRAME;

  const getClipThumbUrl = useCallback(
    (clip?: TimelineClip | null): string | undefined => {
      if (!clip?.mediaId) return undefined;
      const asset = project.mediaLibrary.find((m) => m.id === clip.mediaId);
      return asset?.thumbnailUrl || asset?.presetUrl;
    },
    [project.mediaLibrary]
  );

  const previewThumbUrl = useMemo(() => {
    const target =
      (selectedClip?.mediaId
        ? project.mediaLibrary.find((m) => m.id === selectedClip.mediaId)
        : undefined) ??
      project.mediaLibrary.find((m) => m.thumbnailUrl || m.presetUrl);
    return target?.thumbnailUrl || target?.presetUrl;
  }, [selectedClip, project.mediaLibrary]);

  const getParentDockGroup = (tool: EditorDockTool): EditorDockTool => {
    if (tool === 'adjust' || tool === 'aspect-ratio' || tool === 'background') {
      return 'edit';
    }
    if (tool === 'filters') return 'filters';
    if (tool === 'animations') return 'effects';
    if (tool === 'stickers') return 'overlay';
    if (tool === 'generate-media' || tool === 'ai-avatar') return 'captions';
    return tool;
  };

  const handleDockToolClick = (tool: EditorDockTool) => {
    if (tool === 'overlay') {
      setToolPanelOpen(false);
      setAudioDrawerOpen(false);
      setTextDrawerOpen(false);
      setTextComposerOpen(false);
      void handleOpenGalleryAppend('overlay');
      return;
    }
    if (toolPanelOpen && activeDockTool === tool && !(tool === 'edit' && editStripCollapsed)) {
      setToolPanelOpen(false);
      setEditStripCollapsed(false);
      setAudioDrawerOpen(false);
      setTextDrawerOpen(false);
      setTextComposerOpen(false);
      if (tool === 'edit') {
        setSelectedClipId(null);
        setTimelineSelectionKind('clip');
        setInlineTextEditClipId(null);
        setCropModeClipId(null);
      }
      return;
    }
    if (tool === 'edit' && !selectedClipId && timelineSelectionKind !== 'ending') {
      const clips = projectRef.current.clips;
      const t = playheadRef.current;
      const playheadClip =
        clips.find(
          (c) =>
            c.track === 'main' &&
            !c.locked &&
            t >= c.startTime - 0.02 &&
            t <= c.startTime + c.duration + 0.02
        ) ??
        clips.find(
          (c) =>
            !c.locked &&
            t >= c.startTime - 0.02 &&
            t <= c.startTime + c.duration + 0.02
        ) ??
        clips.find((c) => c.track === 'main' && !c.locked) ??
        clips.find((c) => !c.locked) ??
        clips[0];
      if (playheadClip) {
        setSelectedClipId(playheadClip.id);
        setTimelineSelectionKind('clip');
      }
    }
    setActiveDockTool(tool);
    setToolPanelOpen(true);
    setEditStripCollapsed(false);
    setAudioDrawerOpen(false);
    setTextDrawerOpen(false);
    setTextComposerOpen(false);
    if (tool === 'captions') setAiFocusSection('captions');
    else if (tool === 'generate-media') setAiFocusSection('generate');
    else setAiFocusSection('all');

    if (tool === 'filters') {
      setFiltersSubTab('filters');
      if (selectedClip?.type === 'filter' || !selectedClip) {
        setFiltersScope('track');
      } else if (selectedClip.type !== 'audio' && selectedClip.type !== 'effect') {
        setFiltersScope('clip');
      }
    }
    if (tool === 'effects') {
      setEffectsSubTab('fx');
      setInspectorTab('fx');
    }
    if (tool === 'animations') {
      setEffectsSubTab('animations');
    }
    if (tool === 'adjust') {
      setInspectorTab('adjust');
      if (selectedClip?.type === 'filter' || !selectedClip) {
        setFiltersScope('track');
      }
    }
    if (tool === 'background') setInspectorTab('frame');
    if (tool === 'audio') {
      setPreferredAudioTab('library');
      setAudioSubTab('studio');
    }
    if (tool === 'text') {
      setTextSubTab('presets');
    }
  };

  const handleOpenAddTextComposer = () => {
    const activeTextClip = selectedClip?.type === 'text' ? selectedClip : null;

    if (activeTextClip) {
      setSelectedClipId(activeTextClip.id);
      setTimelineSelectionKind('clip');
    } else {
      handleAddTextClip({
        text: 'Enter text',
        fontFamily: 'Plus Jakarta Sans',
        color: '#FFFFFF',
        fontSize: 58,
      });
    }
    setActiveDockTool('text');
    setToolPanelOpen(true);
    setTextDrawerOpen(false);
    setTextComposerOpen(true);
  };

  const handleToggleMuteClip = () => {
    const target =
      project.clips.find(
        (c) => c.id === selectedClipId && (c.type === 'video' || c.type === 'audio')
      ) ||
      project.clips.find(
        (c) =>
          c.track === 'main' &&
          playhead >= c.startTime &&
          playhead <= c.startTime + c.duration
      ) ||
      project.clips.find((c) => c.track === 'main');

    if (target) {
      handleUpdateClip(target.id, (c) => ({...c, muted: !c.muted}), true);
      setSelectedClipId(target.id);
    } else {
      handleUpdateTrackAudio('main', {
        muted: !project.trackSettings?.main?.muted,
      });
    }
  };

  const capturePlayheadCoverDataUrl = useCallback((): string | undefined => {
    const canvas = canvasRef.current;
    if (!canvas) return projectRef.current.thumbnailUrl;
    try {
      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = 360;
      thumbCanvas.height = Math.max(
        180,
        Math.round((360 * canvas.height) / Math.max(1, canvas.width))
      );
      const tCtx = thumbCanvas.getContext('2d');
      tCtx?.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
      return thumbCanvas.toDataURL('image/jpeg', 0.85);
    } catch {
      return projectRef.current.thumbnailUrl;
    }
  }, []);

  const handleCaptureCoverFrame = () => {
    const dataUrl = capturePlayheadCoverDataUrl();
    if (dataUrl) {
      applyProjectChange((prev) => ({...prev, thumbnailUrl: dataUrl}), true);
    }
  };

  const applyReplaceClipFile = useCallback(
    async (clipId: string, file: File) => {
      try {
        const kind: MediaKind = file.type.startsWith('video/') ? 'video' : 'image';
        const mediaId = generateId('rep');
        await saveMediaBlob(mediaId, file);
        const objUrl = URL.createObjectURL(file);
        let duration = getStockFileDuration(file) ?? 5;
        let width: number | undefined;
        let height: number | undefined;
        let thumbUrl: string | undefined;

        if (kind === 'image') {
          const img = new Image();
          await new Promise<void>((res) => {
            img.onload = () => res();
            img.onerror = () => res();
            img.src = objUrl;
          });
          width = img.naturalWidth || undefined;
          height = img.naturalHeight || undefined;
          mediaCacheRef.current.set(mediaId, {
            asset: {id: mediaId, name: file.name, kind, duration},
            url: objUrl,
            isObjectUrl: true,
            image: img,
          });
        } else {
          const vid = document.createElement('video');
          vid.preload = 'auto';
          vid.playsInline = true;
          vid.muted = true;
          await new Promise<void>((res) => {
            const done = () => res();
            const timer = window.setTimeout(done, 4000);
            vid.onloadeddata = () => {
              window.clearTimeout(timer);
              duration = Math.max(0.5, Number.isFinite(vid.duration) ? vid.duration : 5);
              width = vid.videoWidth || undefined;
              height = vid.videoHeight || undefined;
              mediaCacheRef.current.set(mediaId, {
                asset: {id: mediaId, name: file.name, kind, duration},
                url: objUrl,
                isObjectUrl: true,
                video: vid,
              });
              done();
            };
            vid.onerror = () => {
              window.clearTimeout(timer);
              done();
            };
            vid.src = objUrl;
          });
        }

        const nextAsset: MediaAsset = {
          id: mediaId,
          name: file.name,
          kind,
          duration: Math.round(duration * 100) / 100,
          width,
          height,
          mimeType: file.type,
          fileSizeBytes: file.size,
          thumbnailUrl: thumbUrl,
        };

        applyProjectChange(
          (prev) => ({
            ...prev,
            mediaLibrary: [nextAsset, ...prev.mediaLibrary],
            clips: prev.clips.map((c) =>
              c.id === clipId
                ? {
                    ...c,
                    type: kind,
                    name: file.name,
                    mediaId,
                    sourceStart: 0,
                    sourceDuration: nextAsset.duration,
                    duration:
                      kind === 'video'
                        ? Math.min(c.duration, nextAsset.duration)
                        : c.duration,
                  }
                : c
            ),
          }),
          true
        );
        setMediaVersion((v) => v + 1);
      } catch {
        setImportErrorToast('Unable to replace clip. Please try again.');
        window.setTimeout(() => {
          if (isMountedRef.current) setImportErrorToast(null);
        }, 2800);
      }
    },
    [applyProjectChange]
  );

  const handleReplaceClipMedia = useCallback((clipId: string) => {
    const target = projectRef.current.clips.find((c) => c.id === clipId);
    if (!target) return;
    if (target.locked) {
      setImportErrorToast('This clip is locked by the template creator.');
      window.setTimeout(() => {
        if (isMountedRef.current) setImportErrorToast(null);
      }, 2600);
      return;
    }
    setIsPlaying(false);
    setUnifiedPickerState({
      purpose: 'replace',
      replaceClipId: clipId,
    });
  }, []);

  const handleToggleOverlayTrack = useCallback(
    (clipId: string) => {
      applyProjectChange(
        (prev) => {
          const nextClips = prev.clips.map((c) => {
            if (c.id !== clipId) return c;
            const nextTrack: TrackId = c.track === 'overlay' ? 'main' : 'overlay';
            return {
              ...c,
              track: nextTrack,
              transform:
                nextTrack === 'overlay'
                  ? {...c.transform, scale: Math.min(0.85, c.transform.scale || 1)}
                  : {
                      ...c.transform,
                      x: 0,
                      y: 0,
                      scale: c.transform.scale < 0.99 ? 1 : c.transform.scale,
                    },
            };
          });
          return {
            ...prev,
            clips: magneticMainTrackRef.current
              ? packMainTrackMagnetic(nextClips)
              : nextClips,
          };
        },
        true,
        {label: 'Switch overlay / main track', category: 'track'}
      );
    },
    [applyProjectChange, packMainTrackMagnetic]
  );

  const handleAutoReframeClip = useCallback(
    (clipId: string, focus: 'center' | 'upper' | 'action') => {
      const target = projectRef.current.clips.find((c) => c.id === clipId);
      if (!target) return;
      const asset = target.mediaId
        ? projectRef.current.mediaLibrary.find((m) => m.id === target.mediaId)
        : undefined;
      const canvasDims = getCanvasDimensions(
        projectRef.current.aspectRatio,
        '1080p'
      );
      const canvasAr = canvasDims.width / Math.max(1, canvasDims.height);
      const srcW = asset?.width ?? canvasDims.width;
      const srcH = asset?.height ?? canvasDims.height;
      const srcAr = srcW / Math.max(1, srcH);

      const arCoverScale =
        srcAr > canvasAr ? srcAr / canvasAr : canvasAr / srcAr;
      const fillScale = Math.min(
        2.2,
        Math.max(1, Math.round(Math.max(1.06, arCoverScale * 0.92) * 100) / 100)
      );
      const scale =
        focus === 'action'
          ? Math.min(2.3, Math.round((fillScale + 0.08) * 100) / 100)
          : fillScale;
      const yOffset = focus === 'upper' ? 8 : focus === 'action' ? -3 : 0;

      applyProjectChange(
        (prev) => ({
          ...prev,
          clips: prev.clips.map((c) =>
            c.id === clipId
              ? {
                  ...c,
                  autoReframe: {enabled: true, focus},
                  transform: {
                    ...c.transform,
                    scale,
                    x: 0,
                    y: yOffset,
                  },
                }
              : c
          ),
        }),
        true,
        {label: 'Auto reframe', category: 'param'}
      );
    },
    [applyProjectChange]
  );

  const handleLipSyncClip = useCallback(
    async (clipId: string, script: string) => {
      const target = projectRef.current.clips.find((c) => c.id === clipId);
      if (!target) return;
      handleUpdateClip(clipId, (c) => ({...c, lipSyncScript: script}), true);
      try {
        const resp = await apiFetch('/api/ai/tts', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({text: script, voiceName: 'Kore'}),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          audioBase64?: string;
          mimeType?: string;
        };
        if (resp.ok && data.audioBase64) {
          const bin = atob(data.audioBase64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) {
            bytes[i] = bin.charCodeAt(i);
          }
          const blob = new Blob([bytes], {type: data.mimeType || 'audio/wav'});
          await insertAudioBlobAtPlayhead(
            blob,
            `LipSync: ${script.slice(0, 18)}`,
            Math.max(1.5, Math.min(target.duration, script.split(/\s+/).length * 0.45)),
            blob.type
          );
          return;
        }
      } catch {
        // Fallback adds synced caption overlay below
      }
      handleInsertCaptions(
        [
          {
            startTime: target.startTime,
            endTime: Math.min(
              target.startTime + target.duration,
              target.startTime + Math.max(2, script.split(/\s+/).length * 0.45)
            ),
            text: script,
          },
        ],
        'pop-bold',
        '#FF2E93'
      );
    },
    [handleInsertCaptions, handleUpdateClip, insertAudioBlobAtPlayhead]
  );

  const handleAiTextFx = useCallback(() => {
    const sel = projectRef.current.clips.find((c) => c.id === selectedClipId);
    if (sel && sel.type === 'text') {
      handleUpdateClip(
        sel.id,
        (c) => ({
          ...c,
          textStyle: {
            ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
            captionPreset: 'neon-glow',
            highlightColor: '#FF2E93',
            outline: true,
            shadow: true,
            fontSize: Math.max(56, c.textStyle?.fontSize ?? 64),
          },
          animation: {
            ...(c.animation ?? {}),
            in: {id: 'pop-in', duration: 0.5},
          },
        }),
        true
      );
      return;
    }
    const newClip: TimelineClip = {
      id: generateId('clip'),
      track: 'text',
      type: 'text',
      name: 'VOOMCUT AI FX',
      startTime: Math.round(playhead * 100) / 100,
      duration: 4,
      sourceStart: 0,
      sourceDuration: 4,
      speed: 1,
      volume: 1,
      muted: false,
      transform: {...DEFAULT_TRANSFORM},
      adjustments: {...DEFAULT_ADJUSTMENTS},
      keyframes: [],
      textStyle: {
        ...DEFAULT_TEXT_STYLE,
        text: 'VOOMCUT AI FX',
        fontFamily: 'Bebas Neue',
        fontSize: 72,
        color: '#FFFFFF',
        captionPreset: 'neon-glow',
        highlightColor: '#FF2E93',
        outline: true,
        shadow: true,
      },
      animation: {
        in: {id: 'pop-in', duration: 0.5},
      },
    };
    applyProjectChange(
      (prev) => ({...prev, clips: [...prev.clips, newClip]}),
      true
    );
    setSelectedClipId(newClip.id);
    setInspectorTab('text');
  }, [applyProjectChange, handleUpdateClip, playhead, selectedClipId]);

  const handleAutoLyrics = useCallback(async () => {
    const audioCandidate =
      projectRef.current.clips.find(
        (c) =>
          c.id === selectedClipId &&
          (c.type === 'audio' || c.type === 'video') &&
          c.mediaId
      ) ||
      projectRef.current.clips.find((c) => c.type === 'audio' && c.mediaId) ||
      projectRef.current.clips.find((c) => c.type === 'video' && c.mediaId);

    if (!audioCandidate || !audioCandidate.mediaId) {
      handleInsertCaptions(
        [
          {startTime: Math.round(playhead * 10) / 10, endTime: Math.round((playhead + 2) * 10) / 10, text: 'Feel the beat drop'},
          {startTime: Math.round((playhead + 2) * 10) / 10, endTime: Math.round((playhead + 4) * 10) / 10, text: 'Move with Voomcut'},
        ],
        'karaoke',
        '#FACC15'
      );
      return;
    }

    const entry = mediaCacheRef.current.get(audioCandidate.mediaId);
    const asset = projectRef.current.mediaLibrary.find(
      (m) => m.id === audioCandidate.mediaId
    );
    if (entry?.url) {
      try {
        const targetDuration = Math.min(90, audioCandidate.duration * audioCandidate.speed);
        const wav = await extractAudioToWav(entry.url, {
          sourceStart: audioCandidate.sourceStart,
          sourceDuration: targetDuration,
          targetSampleRate: 16000,
        });
        const data = await transcribeAudioForCaptions({
          audioBlob: wav.blob,
          audioBase64: wav.base64,
          mimeType: 'audio/wav',
          duration: wav.duration || targetDuration,
          language: 'Auto-detect',
        });
        if (Array.isArray(data.captions) && data.captions.length > 0) {
          handleInsertCaptions(
            data.captions.map((seg) => ({
              startTime: Math.round((audioCandidate.startTime + seg.startTime) * 100) / 100,
              endTime: Math.round((audioCandidate.startTime + seg.endTime) * 100) / 100,
              text: seg.text,
              words: seg.words,
            })),
            'karaoke',
            '#FACC15'
          );
          return;
        }
      } catch {
        // Fallback to beat-synced lyric markers below
      }
    }

    const beats = (asset?.beatTimes ?? []).filter(
      (b) => b >= audioCandidate.sourceStart && b <= audioCandidate.sourceStart + audioCandidate.duration
    );
    const start0 = audioCandidate.startTime;
    if (beats.length >= 2) {
      const segs = beats.slice(0, 6).map((bt, idx) => {
        const t0 = Math.round((start0 + (bt - audioCandidate.sourceStart)) * 100) / 100;
        const nextBt = beats[idx + 1];
        const t1 = nextBt
          ? Math.round((start0 + (nextBt - audioCandidate.sourceStart)) * 100) / 100
          : Math.round((t0 + 1.4) * 100) / 100;
        return {
          startTime: t0,
          endTime: Math.max(t0 + 0.6, t1),
          text: `Lyric line ${idx + 1} ♪`,
        };
      });
      handleInsertCaptions(segs, 'karaoke', '#FACC15');
    } else {
      handleInsertCaptions(
        [
          {startTime: start0, endTime: start0 + 1.8, text: 'Verse 1 · On the beat ♪'},
          {startTime: start0 + 1.8, endTime: start0 + 3.6, text: 'Chorus · Turn it up ♪'},
        ],
        'karaoke',
        '#FACC15'
      );
    }
  }, [handleInsertCaptions, playhead, selectedClipId]);

  const handleEnterCaptions = useCallback(() => {
    const activeTextClip =
      (selectedClip?.type === 'text' ? selectedClip : null) ??
      projectRef.current.clips.find(
        (c) =>
          c.type === 'text' &&
          playhead >= c.startTime &&
          playhead <= c.startTime + c.duration
      );
    if (activeTextClip) {
      setSelectedClipId(activeTextClip.id);
      setInlineTextEditClipId(activeTextClip.id);
      return;
    }
    const newId = generateId('cap');
    const newClip: TimelineClip = {
      id: newId,
      track: 'text',
      type: 'text',
      name: 'Tap to edit caption',
      startTime: Math.round(playhead * 100) / 100,
      duration: 2.5,
      sourceStart: 0,
      sourceDuration: 2.5,
      speed: 1,
      volume: 1,
      muted: false,
      transform: {...DEFAULT_TRANSFORM, y: 28},
      adjustments: {...DEFAULT_ADJUSTMENTS},
      keyframes: [],
      textStyle: {
        ...DEFAULT_TEXT_STYLE,
        text: 'Tap to edit caption',
        captionPreset: 'pop-bold',
        highlightColor: '#FF2E93',
        fontSize: 44,
        outline: true,
      },
    };
    applyProjectChange(
      (prev) => ({...prev, clips: [...prev.clips, newClip]}),
      true,
      {label: 'Add caption', category: 'clip', selectedAfter: newId}
    );
    setSelectedClipId(newId);
    setInlineTextEditClipId(newId);
  }, [applyProjectChange, playhead, selectedClip]);

  const handleApplyCaptionTemplateToClip = useCallback(
    (preset: CaptionPreset, highlightColor: string) => {
      const target =
        (selectedClip?.type === 'text' ? selectedClip : null) ??
        projectRef.current.clips.find((c) => c.type === 'text');
      if (target) {
        handleUpdateClip(
          target.id,
          (c) => ({
            ...c,
            textStyle: {
              ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
              captionPreset: preset,
              highlightColor,
            },
          }),
          true,
          'Caption template'
        );
      } else {
        handleInsertCaptions(
          [
            {
              startTime: Math.round(playhead * 100) / 100,
              endTime: Math.round((playhead + 2.5) * 100) / 100,
              text: 'Voomcut Styled Caption',
            },
          ],
          preset,
          highlightColor
        );
      }
    },
    [handleInsertCaptions, handleUpdateClip, playhead, selectedClip]
  );

  const dockIconMap: Record<EditorDockTool, typeof Scissors> = {
    edit: Scissors,
    audio: Music,
    text: Type,
    effects: Wand2,
    animations: Sparkles,
    overlay: Layers,
    captions: Subtitles,
    filters: Sparkles,
    adjust: SunMedium,
    stickers: Shapes,
    'generate-media': ImagePlus,
    'ai-avatar': UserCheck,
    'aspect-ratio': Frame,
    background: Palette,
  };

  const activeClipForKeyframe = useMemo(() => {
    if (
      selectedClip &&
      selectedClip.type !== 'audio' &&
      !selectedClip.locked
    ) {
      return selectedClip;
    }
    return (
      project.clips.find(
        (c) =>
          c.type !== 'audio' &&
          !c.locked &&
          playhead >= c.startTime - 0.02 &&
          playhead <= c.startTime + c.duration + 0.02
      ) ??
      project.clips.find((c) => c.track === 'main' && !c.locked) ??
      null
    );
  }, [selectedClip, project.clips, playhead]);

  const hasKeyframeAtPlayhead = useMemo(() => {
    if (!activeClipForKeyframe) return false;
    const localOffset = Math.max(
      0,
      Math.min(
        activeClipForKeyframe.duration,
        Math.round((playhead - activeClipForKeyframe.startTime) * 100) / 100
      )
    );
    return activeClipForKeyframe.keyframes.some(
      (k) => Math.abs(k.timeOffset - localOffset) <= 0.08
    );
  }, [activeClipForKeyframe, playhead]);

  const handleToggleKeyframeAtPlayhead = () => {
    if (!activeClipForKeyframe) return;
    setCanvasKeyframeHud(true);
    if (hasKeyframeAtPlayhead) {
      const localOffset = Math.max(
        0,
        Math.min(
          activeClipForKeyframe.duration,
          Math.round((playhead - activeClipForKeyframe.startTime) * 100) / 100
        )
      );
      handleUpdateClip(
        activeClipForKeyframe.id,
        (c) => ({
          ...c,
          keyframes: c.keyframes.filter(
            (k) => Math.abs(k.timeOffset - localOffset) > 0.08
          ),
        }),
        true
      );
      return;
    }
    handleUpdateClip(
      activeClipForKeyframe.id,
      (c) => ({
        ...c,
        keyframes: upsertChannelKeyframeValues(
          c,
          playhead,
          [...TRANSFORM_KEYFRAME_CHANNELS],
          {},
          'ease-in-out'
        ),
      }),
      true
    );
    setSelectedClipId(activeClipForKeyframe.id);
  };

  const handleToggleChannelKeyframe = (
    clipId: string,
    channel: KeyframeChannel | 'all'
  ) => {
    setCanvasKeyframeHud(true);
    handleUpdateClip(
      clipId,
      (c) => ({
        ...c,
        keyframes:
          channel === 'all'
            ? upsertChannelKeyframeValues(
                c,
                playhead,
                [...TRANSFORM_KEYFRAME_CHANNELS],
                {},
                'ease-in-out'
              )
            : toggleChannelKeyframe(c, playhead, channel, 'ease-in-out'),
      }),
      true
    );
  };

  const handleRetimeKeyframe = (
    clipId: string,
    keyframeId: string,
    newTimeOffset: number,
    commit = false
  ) => {
    handleUpdateClip(
      clipId,
      (c) => ({
        ...c,
        keyframes: retimeClipKeyframe(c, keyframeId, newTimeOffset),
      }),
      commit,
      'Retime keyframe'
    );
  };

  const isKeyframeModeActive = Boolean(
    !isPlaying &&
      activeClipForKeyframe &&
      (canvasKeyframeHud ||
        (toolPanelOpen &&
          ((activeDockTool === 'effects' &&
            effectsSubTab === 'fx' &&
            inspectorTab === 'keyframes') ||
            (activeDockTool === 'adjust' && inspectorTab === 'transform'))) ||
        (selectedClip &&
          selectedClip.type !== 'audio' &&
          selectedClip.keyframes.length > 0))
  );

  const isDrawerPanelOpen =
    toolPanelOpen &&
    activeDockTool !== 'edit' &&
    !textComposerOpen &&
    (activeDockTool !== 'audio' || audioDrawerOpen) &&
    (activeDockTool !== 'text' || textDrawerOpen);

  const activeToolLabel =
    activeDockTool === 'filters'
      ? 'Filters & Color Looks'
      : activeDockTool === 'captions' && aiFocusSection === 'clipper'
        ? 'Voomcut AI Clipper'
        : activeDockTool === 'captions' && aiFocusSection === 'all'
          ? 'Voomcut AI Suite'
          : EDITOR_DOCK_TOOLS.find((t) => t.id === activeDockTool)?.label ?? 'Editor';

  const renderSubToolTabs = (
    tabs: {id: string; label: string; active: boolean; onClick: () => void}[]
  ) => (
    <div className="px-3 py-2 border-b border-white/12 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0 bg-[#0D0D12]">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={tab.onClick}
          className={`h-8 px-3 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
            tab.active
              ? 'voomcut-gradient text-white shadow-sm'
              : 'bg-[#14141C] border border-white/15 text-white/75 hover:text-white hover:border-[#FF2E93]/60'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );

  const renderActiveToolContent = () => {
    const parentGroup = getParentDockGroup(activeDockTool);

    if (parentGroup === 'edit') {
      const editTabs = [
        {
          id: 'adjust',
          label: 'Adjust',
          active: activeDockTool === 'adjust' && inspectorTab !== 'transform',
          onClick: () => {
            setActiveDockTool('adjust');
            setInspectorTab('adjust');
          },
        },
        {
          id: 'clip-props',
          label: 'Clip',
          active: activeDockTool === 'adjust' && inspectorTab === 'transform',
          onClick: () => {
            setActiveDockTool('adjust');
            setInspectorTab('transform');
          },
        },
        {
          id: 'aspect-ratio',
          label: 'Ratio',
          active: activeDockTool === 'aspect-ratio',
          onClick: () => setActiveDockTool('aspect-ratio'),
        },
        {
          id: 'background',
          label: 'Canvas',
          active: activeDockTool === 'background',
          onClick: () => {
            setActiveDockTool('background');
            setInspectorTab('frame');
          },
        },
      ];

      return (
        <div className="flex flex-col h-full">
          {renderSubToolTabs(editTabs)}
          <div className="flex-1 min-h-0">
            {activeDockTool === 'aspect-ratio' ? (
              <AspectRatioPanel
                aspectRatio={project.aspectRatio}
                showSafeZones={showSafeZones}
                onSelectRatio={(ratio) =>
                  applyProjectChange((prev) => ({...prev, aspectRatio: ratio}), true)
                }
                onToggleSafeZones={() => setShowSafeZones((s) => !s)}
              />
            ) : (
              <div className="flex flex-col h-full">
                {activeDockTool === 'background' && (
                  <div className="px-3 py-1.5 border-b border-white/12 flex items-center justify-between gap-2 shrink-0 bg-[#14141C]">
                    <span className="text-[11px] text-white/75">
                      Fast Proxy Playback
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreferProxy((p) => !p)}
                      className={`h-6 px-2.5 rounded-md text-[10px] font-semibold cursor-pointer ${
                        preferProxy
                          ? 'bg-[#FF2E93]/20 border border-[#FF2E93] text-[#FF85C0]'
                          : 'bg-[#0D0D12] border border-white/15 text-white/75 hover:text-white'
                      }`}
                    >
                      {preferProxy ? 'Proxy ON' : 'Full Res'}
                    </button>
                  </div>
                )}
                <div className="flex-1 min-h-0">
                  <InspectorPanel
                    clip={selectedClip}
                    playhead={playhead}
                    activeTab={
                      activeDockTool === 'background'
                        ? 'frame'
                        : inspectorTab === 'transform'
                          ? 'transform'
                          : 'adjust'
                    }
                    canvasFrame={canvasFrame}
                    compareMode={compareMode}
                    cropModeClipId={cropModeClipId}
                    eyedropperActive={eyedropperMode}
                    allClips={project.clips}
                    onOpenTransitions={() => {
                      setActiveDockTool('effects');
                      setEffectsSubTab('transitions');
                      setToolPanelOpen(true);
                    }}
                    onTabChange={setInspectorTab}
                    onUpdateClip={handleUpdateClip}
                    onUpdateCanvasFrame={(updater, commit) =>
                      applyProjectChange(
                        (prev) => ({
                          ...prev,
                          canvasFrame: updater(
                            prev.canvasFrame ?? DEFAULT_CANVAS_FRAME
                          ),
                        }),
                        Boolean(commit)
                      )
                    }
                    onToggleCompare={() => {
                      setCompareMode((c) => !c);
                      setCropModeClipId(null);
                    }}
                    onToggleCropMode={(id) => {
                      setCropModeClipId(id);
                      if (id) {
                        setDrawMode(false);
                        setCompareMode(false);
                        setEyedropperMode(false);
                        if (window.innerWidth < 1024) setToolPanelOpen(false);
                      }
                    }}
                    onToggleEyedropper={() => {
                      setEyedropperMode((e) => !e);
                      setDrawMode(false);
                      setCropModeClipId(null);
                      if (window.innerWidth < 1024) setToolPanelOpen(false);
                    }}
                    onFreezeFrame={() => void handleFreezeFrame()}
                    onExtractAudio={(id) => void handleExtractAudio(id)}
                    onRunAiCutout={handleRunAiCutout}
                    onTrackMotion={handleTrackMotion}
                    onBeatAutoCut={handleBeatAutoCut}
                    onScrub={handleScrub}
                    onApplyAdjustToAll={handleApplyAdjustToAllClips}
                    onAddFilterTrackBar={() => handleAddTrackFilterBar()}
                    hideTabs
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      );
    }

    if (parentGroup === 'audio') {
      return (
        <div className="flex flex-col h-full">
          {renderSubToolTabs([
            {
              id: 'studio',
              label: 'Voiceover & SFX',
              active: audioSubTab === 'studio',
              onClick: () => setAudioSubTab('studio'),
            },
            {
              id: 'clip',
              label: 'Clip Mix & EQ',
              active: audioSubTab === 'clip',
              onClick: () => setAudioSubTab('clip'),
            },
          ])}
          <div className="flex-1 min-h-0">
            {audioSubTab === 'studio' ? (
              <AssetDrawer
                activeTab="audio"
                onTabChange={() => {}}
                projectName={project.name}
                aspectRatio={project.aspectRatio}
                totalDuration={totalDuration}
                mediaLibrary={project.mediaLibrary}
                clips={project.clips}
                selectedClip={selectedClip}
                previewThumbUrl={previewThumbUrl}
                drawMode={drawMode}
                brushSettings={brushSettings}
                getAssetUrl={getAssetUrl}
                onToggleDrawMode={(enabled) => {
                  setDrawMode(enabled);
                  if (enabled) setCropModeClipId(null);
                }}
                onChangeBrush={setBrushSettings}
                onUndoStroke={handleUndoStroke}
                onClearStrokes={handleClearStrokes}
                onImportFiles={(files) => void handleImportFiles(files)}
                onAddMediaToTimeline={handleAddMediaToTimeline}
                onAddTextClip={handleAddTextClip}
                onAddShapeClip={handleAddShapeClip}
                onApplyFilterPreset={handleApplyFilterPreset}
                onSaveVoiceover={handleSaveVoiceover}
                onAddSfx={handleAddSfx}
                onSmartEnhance={handleSmartEnhance}
                onTrimSilentGaps={handleTrimSilentGaps}
                onInsertCaptions={handleInsertCaptions}
                onTranslateCaptions={handleTranslateCaptions}
                onInsertHookText={handleInsertHookText}
                onInsertGeneratedArtwork={handleInsertGeneratedArtwork}
                onAddAudioBlob={insertAudioBlobAtPlayhead}
                onExtractAudio={() => void handleOpenExtractAudioVideoGallery()}
                preferredAudioTab={preferredAudioTab}
                aiToolsEnabled={aiToolsEnabled}
                hideTabs
              />
            ) : (
              <InspectorPanel
                clip={
                  (selectedClip &&
                  (selectedClip.type === 'video' || selectedClip.type === 'audio')
                    ? selectedClip
                    : null) ??
                  project.clips.find(
                    (c) =>
                      (c.type === 'audio' || c.type === 'video') &&
                      playhead >= c.startTime &&
                      playhead <= c.startTime + c.duration
                  ) ??
                  project.clips.find(
                    (c) => c.type === 'audio' || c.type === 'video'
                  ) ??
                  null
                }
                playhead={playhead}
                activeTab="speed"
                canvasFrame={canvasFrame}
                compareMode={compareMode}
                cropModeClipId={cropModeClipId}
                eyedropperActive={eyedropperMode}
                trackSettings={project.trackSettings}
                onUpdateTrackAudio={handleUpdateTrackAudio}
                onTabChange={setInspectorTab}
                onUpdateClip={handleUpdateClip}
                onUpdateCanvasFrame={(updater, commit) =>
                  applyProjectChange(
                    (prev) => ({
                      ...prev,
                      canvasFrame: updater(
                        prev.canvasFrame ?? DEFAULT_CANVAS_FRAME
                      ),
                    }),
                    Boolean(commit)
                  )
                }
                onToggleCompare={() => setCompareMode((c) => !c)}
                onToggleCropMode={setCropModeClipId}
                onToggleEyedropper={() => setEyedropperMode((e) => !e)}
                onFreezeFrame={() => void handleFreezeFrame()}
                onExtractAudio={(id) => void handleExtractAudio(id)}
                onRunAiCutout={handleRunAiCutout}
                onTrackMotion={handleTrackMotion}
                onBeatAutoCut={handleBeatAutoCut}
                onScrub={handleScrub}
                hideTabs
              />
            )}
          </div>
        </div>
      );
    }

    if (parentGroup === 'text') {
      const canStyleSelected = selectedClip?.type === 'text';
      const showStyleInspector = canStyleSelected && textSubTab === 'style';

      return (
        <div className="flex flex-col h-full">
          {renderSubToolTabs([
            {
              id: 'presets',
              label: 'Text Tools & Presets',
              active: !showStyleInspector,
              onClick: () => setTextSubTab('presets'),
            },
            ...(canStyleSelected
              ? [
                  {
                    id: 'style',
                    label: 'Style Selected',
                    active: showStyleInspector,
                    onClick: () => {
                      setTextSubTab('style');
                      setInspectorTab('text');
                    },
                  },
                ]
              : []),
          ])}
          <div className="flex-1 min-h-0">
            {showStyleInspector ? (
              <InspectorPanel
                clip={selectedClip}
                playhead={playhead}
                activeTab="text"
                canvasFrame={canvasFrame}
                compareMode={compareMode}
                cropModeClipId={cropModeClipId}
                eyedropperActive={eyedropperMode}
                onTabChange={setInspectorTab}
                onUpdateClip={handleUpdateClip}
                onUpdateCanvasFrame={(updater, commit) =>
                  applyProjectChange(
                    (prev) => ({
                      ...prev,
                      canvasFrame: updater(
                        prev.canvasFrame ?? DEFAULT_CANVAS_FRAME
                      ),
                    }),
                    Boolean(commit)
                  )
                }
                onToggleCompare={() => {
                  setCompareMode((c) => !c);
                  setCropModeClipId(null);
                }}
                onToggleCropMode={setCropModeClipId}
                onToggleEyedropper={() => setEyedropperMode((e) => !e)}
                onFreezeFrame={() => void handleFreezeFrame()}
                onExtractAudio={(id) => void handleExtractAudio(id)}
                onRunAiCutout={handleRunAiCutout}
                onTrackMotion={handleTrackMotion}
                onBeatAutoCut={handleBeatAutoCut}
                onScrub={handleScrub}
                hideTabs
              />
            ) : (
              <AssetDrawer
                activeTab="text"
                onTabChange={() => {}}
                projectName={project.name}
                aspectRatio={project.aspectRatio}
                totalDuration={totalDuration}
                mediaLibrary={project.mediaLibrary}
                clips={project.clips}
                selectedClip={selectedClip}
                previewThumbUrl={previewThumbUrl}
                drawMode={drawMode}
                brushSettings={brushSettings}
                getAssetUrl={getAssetUrl}
                onToggleDrawMode={(enabled) => {
                  setDrawMode(enabled);
                  if (enabled) setCropModeClipId(null);
                }}
                onChangeBrush={setBrushSettings}
                onUndoStroke={handleUndoStroke}
                onClearStrokes={handleClearStrokes}
                onImportFiles={(files) => void handleImportFiles(files)}
                onAddMediaToTimeline={handleAddMediaToTimeline}
                onAddTextClip={(preset) => {
                  handleAddTextClip(preset);
                }}
                onAddShapeClip={handleAddShapeClip}
                onApplyFilterPreset={handleApplyFilterPreset}
                onSaveVoiceover={handleSaveVoiceover}
                onAddSfx={handleAddSfx}
                onSmartEnhance={handleSmartEnhance}
                onTrimSilentGaps={handleTrimSilentGaps}
                onInsertCaptions={handleInsertCaptions}
                onTranslateCaptions={handleTranslateCaptions}
                onInsertHookText={handleInsertHookText}
                onInsertGeneratedArtwork={handleInsertGeneratedArtwork}
                onUpdateClip={handleUpdateClip}
                onSwitchToAiCaptions={() => {
                  setActiveDockTool('captions');
                  setAiFocusSection('captions');
                }}
                onSwitchToStickers={() => setActiveDockTool('stickers')}
                onOpenDrawMode={() => {
                  setActiveDockTool('stickers');
                  setDrawMode(true);
                  if (window.innerWidth < 1024) setToolPanelOpen(false);
                }}
                onSwitchToTts={() => {
                  setPreferredAudioTab('tts');
                  setAudioSubTab('studio');
                  setActiveDockTool('audio');
                }}
                onAutoLyrics={handleAutoLyrics}
                onAiTextFx={handleAiTextFx}
                onOpenAutoCaptionsModal={() => setShowAutoCaptionsModal(true)}
                onEnterCaptions={handleEnterCaptions}
                onApplyCaptionTemplateToClip={handleApplyCaptionTemplateToClip}
                aiFocusSection={aiFocusSection}
                aiToolsEnabled={aiToolsEnabled}
                hideTabs
              />
            )}
          </div>
        </div>
      );
    }

    if (parentGroup === 'filters') {
      const lookPresets = [
        {
          id: 'teal-orange',
          name: 'Teal & Orange',
          filterId: 'blockbuster-teal',
          swatch: 'linear-gradient(135deg, #38BDF8 0%, #FB7185 100%)',
          contrast: 12,
          clarity: 16,
        },
        {
          id: 'warm-film',
          name: 'Warm Film',
          filterId: 'golden-hour',
          swatch: 'linear-gradient(135deg, #F59E0B 0%, #FB7185 100%)',
          contrast: 8,
          clarity: 10,
        },
        {
          id: 'clean-portrait',
          name: 'Clean Portrait',
          filterId: 'creator-clean',
          swatch: 'linear-gradient(135deg, #FBCFE8 0%, #F472B6 100%)',
          contrast: 6,
          clarity: 14,
        },
        {
          id: 'cyber-neon',
          name: 'Cyber Neon',
          filterId: 'voom-glow',
          swatch: 'linear-gradient(135deg, #FF85C0 0%, #FF2E93 100%)',
          contrast: 18,
          clarity: 22,
        },
        {
          id: 'moody-noir',
          name: 'Moody Noir',
          filterId: 'silver-noir',
          swatch: 'linear-gradient(135deg, #9D174D 0%, #F9A8D4 100%)',
          contrast: 22,
          clarity: 18,
        },
        {
          id: 'golden-sunset',
          name: 'Golden Sunset',
          filterId: 'sunset-pink',
          swatch: 'linear-gradient(135deg, #FBBF24 0%, #FF2E93 100%)',
          contrast: 10,
          clarity: 12,
        },
      ];
      const activeVisualClip =
        project.clips.find(
          (c) =>
            c.id === selectedClipId &&
            c.type !== 'audio' &&
            c.type !== 'effect' &&
            c.type !== 'filter'
        ) ||
        project.clips.find(
          (c) =>
            c.track === 'main' &&
            playhead >= c.startTime &&
            playhead <= c.startTime + c.duration
        ) ||
        project.clips.find((c) => c.track === 'main');

      const activeTrackFilterBar =
        selectedClip?.type === 'filter' ? selectedClip : null;

      const filterTargetClip =
        filtersScope === 'track' ? activeTrackFilterBar : activeVisualClip ?? null;

      return (
        <div className="flex flex-col h-full">
          <div className="px-3 py-2 border-b border-white/12 flex items-center justify-between gap-2 shrink-0 bg-[#0D0D12]">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  {id: 'presets', label: 'Presets'},
                  {id: 'filters', label: 'Filters'},
                  {id: 'adjust', label: 'Adjust'},
                  {id: 'quality', label: 'Video quality'},
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setFiltersSubTab(tab.id);
                    if (tab.id === 'adjust') setInspectorTab('adjust');
                  }}
                  className={`h-8 px-3 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    filtersSubTab === tab.id
                      ? 'voomcut-gradient text-white shadow-sm'
                      : 'bg-[#14141C] border border-white/15 text-white/75 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setToolPanelOpen(false)}
              aria-label="Confirm filters"
              title="Confirm"
              className="w-8 h-8 rounded-lg voomcut-gradient text-white flex items-center justify-center shadow-sm cursor-pointer shrink-0 active:scale-95"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll">
            {filtersSubTab === 'presets' ? (
              <div className="p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#14141C] border border-white/15">
                    <button
                      type="button"
                      onClick={() => setFiltersScope('clip')}
                      className={`h-6 px-2 rounded-md text-[10px] font-semibold cursor-pointer ${
                        filtersScope === 'clip'
                          ? 'bg-[#FF2E93]/20 text-white'
                          : 'text-white/65 hover:text-white'
                      }`}
                    >
                      Selected Clip
                    </button>
                    <button
                      type="button"
                      onClick={() => setFiltersScope('track')}
                      className={`h-6 px-2 rounded-md text-[10px] font-semibold cursor-pointer ${
                        filtersScope === 'track'
                          ? 'bg-[#FF2E93]/20 text-[#FF85C0]'
                          : 'text-white/65 hover:text-white'
                      }`}
                    >
                      Timeline Track
                    </button>
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    {filterTargetClip && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            handleApplyAdjustToAllClips(
                              filterTargetClip.adjustments,
                              filterTargetClip.filterPreset
                            )
                          }
                          className="text-[#FF85C0] hover:text-white font-semibold cursor-pointer"
                        >
                          Apply to all
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateClip(
                              filterTargetClip.id,
                              (c) => ({
                                ...c,
                                filterPreset: {id: 'none', intensity: 100},
                                adjustments: {
                                  ...c.adjustments,
                                  contrast: 0,
                                  clarity: 0,
                                },
                              }),
                              true
                            )
                          }
                          className="text-white/65 hover:text-white font-medium cursor-pointer"
                        >
                          Reset
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {lookPresets.map((lp) => {
                    const isActive = filterTargetClip?.filterPreset?.id === lp.filterId;
                    return (
                      <button
                        key={lp.id}
                        type="button"
                        disabled={filtersScope === 'clip' && !activeVisualClip}
                        onClick={() => {
                          if (filtersScope === 'track') {
                            if (activeTrackFilterBar) {
                              handleUpdateClip(
                                activeTrackFilterBar.id,
                                (c) => ({
                                  ...c,
                                  name: lp.name,
                                  filterPreset: {id: lp.filterId, intensity: 88},
                                  adjustments: {
                                    ...c.adjustments,
                                    contrast: lp.contrast,
                                    clarity: lp.clarity,
                                  },
                                }),
                                true
                              );
                            } else {
                              handleAddTrackFilterBar({
                                name: lp.name,
                                filterPreset: {id: lp.filterId, intensity: 88},
                                adjustments: {
                                  ...DEFAULT_ADJUSTMENTS,
                                  contrast: lp.contrast,
                                  clarity: lp.clarity,
                                },
                              });
                            }
                            return;
                          }
                          if (!activeVisualClip) return;
                          handleUpdateClip(
                            activeVisualClip.id,
                            (c) => ({
                              ...c,
                              filterPreset: {id: lp.filterId, intensity: 88},
                              adjustments: {
                                ...c.adjustments,
                                contrast: lp.contrast,
                                clarity: lp.clarity,
                              },
                            }),
                            true
                          );
                        }}
                        className={`rounded-xl border p-2 text-left cursor-pointer transition-all disabled:opacity-40 ${
                          isActive
                            ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                            : 'bg-[#14141C] border-white/15 text-white/80 hover:border-[#FF2E93]/60'
                        }`}
                      >
                        <div
                          className="h-9 w-full rounded-lg mb-1.5 border border-white/15"
                          style={{background: lp.swatch}}
                        />
                        <div className="text-[11px] font-semibold truncate">
                          {lp.name}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : filtersSubTab === 'adjust' ? (
              filtersScope === 'track' && !activeTrackFilterBar ? (
                <div className="p-3.5 space-y-2.5 text-center">
                  <div className="rounded-xl bg-[#14141C] border border-white/15 p-4 space-y-2">
                    <p className="text-xs font-semibold text-white">
                      Add Timeline Color / Filter Bar
                    </p>
                    <p className="text-[11px] text-white/65">
                      Create a draggable, resizable color bar beneath your filmstrip to grade across multiple clips.
                    </p>
                    <div className="flex items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleAddTrackFilterBar()}
                        className="h-8 px-3 rounded-lg voomcut-gradient text-white text-xs font-semibold cursor-pointer"
                      >
                        + Add Track Bar
                      </button>
                      {activeVisualClip && (
                        <button
                          type="button"
                          onClick={() => setFiltersScope('clip')}
                          className="h-8 px-3 rounded-lg bg-[#181822] border border-white/15 text-white/80 hover:text-white text-xs font-medium cursor-pointer"
                        >
                          Edit Clip Instead
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <InspectorPanel
                  clip={filterTargetClip ?? null}
                  playhead={playhead}
                  activeTab="adjust"
                  canvasFrame={canvasFrame}
                  compareMode={compareMode}
                  cropModeClipId={cropModeClipId}
                  eyedropperActive={eyedropperMode}
                  onTabChange={setInspectorTab}
                  onUpdateClip={handleUpdateClip}
                  onUpdateCanvasFrame={(updater, commit) =>
                    applyProjectChange(
                      (prev) => ({
                        ...prev,
                        canvasFrame: updater(
                          prev.canvasFrame ?? DEFAULT_CANVAS_FRAME
                        ),
                      }),
                      Boolean(commit)
                    )
                  }
                  onToggleCompare={() => {
                    setCompareMode((c) => !c);
                    setCropModeClipId(null);
                  }}
                  onToggleCropMode={setCropModeClipId}
                  onToggleEyedropper={() => setEyedropperMode((e) => !e)}
                  onFreezeFrame={() => void handleFreezeFrame()}
                  onExtractAudio={(id) => void handleExtractAudio(id)}
                  onRunAiCutout={handleRunAiCutout}
                  onTrackMotion={handleTrackMotion}
                  onBeatAutoCut={handleBeatAutoCut}
                  onScrub={handleScrub}
                  onOpenGraphEditor={() => {
                    setCanvasKeyframeHud(true);
                    setGraphEditorOpen(true);
                  }}
                  onApplyAdjustToAll={handleApplyAdjustToAllClips}
                  onAddFilterTrackBar={() => handleAddTrackFilterBar()}
                  hideTabs
                />
              )
            ) : filtersSubTab === 'quality' ? (
              <div className="p-3 space-y-3">
                {!activeVisualClip ? (
                  <div className="rounded-xl bg-[#14141C] border border-white/15 p-4 text-center text-xs text-white/70">
                    Select a video or photo clip to adjust video quality.
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateClip(
                            activeVisualClip.id,
                            (c) => ({
                              ...c,
                              videoQualityEnhanced: !c.videoQualityEnhanced,
                              adjustments: !c.videoQualityEnhanced
                                ? {
                                    ...c.adjustments,
                                    clarity: Math.max(c.adjustments.clarity, 24),
                                    contrast: Math.max(c.adjustments.contrast, 10),
                                  }
                                : c.adjustments,
                            }),
                            true
                          )
                        }
                        className={`rounded-xl border p-2.5 text-left cursor-pointer transition-colors ${
                          activeVisualClip.videoQualityEnhanced
                            ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                            : 'bg-[#14141C] border-white/15 text-white/85 hover:border-[#FF2E93]/60'
                        }`}
                      >
                        <div className="text-xs font-semibold">AI Video Quality</div>
                        <div className="text-[10px] text-[#FF85C0] mt-0.5">
                          {activeVisualClip.videoQualityEnhanced
                            ? 'Enhanced UHD Crispness ON'
                            : 'Tap to boost detail & sharpness'}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateClip(
                            activeVisualClip.id,
                            (c) => ({...c, noiseReduced: !c.noiseReduced}),
                            true
                          )
                        }
                        className={`rounded-xl border p-2.5 text-left cursor-pointer transition-colors ${
                          activeVisualClip.noiseReduced
                            ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                            : 'bg-[#14141C] border-white/15 text-white/85 hover:border-[#FF2E93]/60'
                        }`}
                      >
                        <div className="text-xs font-semibold">AI Denoise</div>
                        <div className="text-[10px] text-[#FF85C0] mt-0.5">
                          {activeVisualClip.noiseReduced
                            ? 'Low-light grain reduction ON'
                            : 'Smooth low-light sensor noise'}
                        </div>
                      </button>
                    </div>

                    <div className="rounded-xl bg-[#14141C] border border-white/15 p-2.5 space-y-2.5">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-white/85 font-medium">
                            Sharpen / Clarity
                          </span>
                          <span className="font-mono-tabular text-[#FF5CAA] font-semibold">
                            {activeVisualClip.adjustments.clarity > 0
                              ? `+${activeVisualClip.adjustments.clarity}`
                              : activeVisualClip.adjustments.clarity}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={2}
                          value={activeVisualClip.adjustments.clarity}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            handleUpdateClip(
                              activeVisualClip.id,
                              (c) => ({
                                ...c,
                                adjustments: {...c.adjustments, clarity: val},
                              }),
                              false
                            );
                          }}
                          onPointerUp={() =>
                            handleUpdateClip(activeVisualClip.id, (c) => c, true)
                          }
                          className="voomcut-slider w-full"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-white/85 font-medium">
                            HD Contrast Boost
                          </span>
                          <span className="font-mono-tabular text-[#FF5CAA] font-semibold">
                            {activeVisualClip.adjustments.contrast > 0
                              ? `+${activeVisualClip.adjustments.contrast}`
                              : activeVisualClip.adjustments.contrast}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-40}
                          max={60}
                          step={2}
                          value={activeVisualClip.adjustments.contrast}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            handleUpdateClip(
                              activeVisualClip.id,
                              (c) => ({
                                ...c,
                                adjustments: {...c.adjustments, contrast: val},
                              }),
                              false
                            );
                          }}
                          onPointerUp={() =>
                            handleUpdateClip(activeVisualClip.id, (c) => c, true)
                          }
                          className="voomcut-slider w-full"
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <AssetDrawer
                activeTab="filters"
                onTabChange={() => {}}
                projectName={project.name}
                aspectRatio={project.aspectRatio}
                totalDuration={totalDuration}
                mediaLibrary={project.mediaLibrary}
                clips={project.clips}
                selectedClip={selectedClip}
                previewThumbUrl={previewThumbUrl}
                drawMode={drawMode}
                brushSettings={brushSettings}
                getAssetUrl={getAssetUrl}
                onToggleDrawMode={(enabled) => {
                  setDrawMode(enabled);
                  if (enabled) setCropModeClipId(null);
                }}
                onChangeBrush={setBrushSettings}
                onUndoStroke={handleUndoStroke}
                onClearStrokes={handleClearStrokes}
                onImportFiles={(files) => void handleImportFiles(files)}
                onAddMediaToTimeline={handleAddMediaToTimeline}
                onAddTextClip={handleAddTextClip}
                onAddShapeClip={handleAddShapeClip}
                onApplyFilterPreset={handleApplyFilterPreset}
                onSaveVoiceover={handleSaveVoiceover}
                onAddSfx={handleAddSfx}
                onSmartEnhance={handleSmartEnhance}
                onTrimSilentGaps={handleTrimSilentGaps}
                onInsertCaptions={handleInsertCaptions}
                onTranslateCaptions={handleTranslateCaptions}
                onInsertHookText={handleInsertHookText}
                onInsertGeneratedArtwork={handleInsertGeneratedArtwork}
                aiFocusSection={aiFocusSection}
                aiToolsEnabled={aiToolsEnabled}
                filterScope={filtersScope}
                onChangeFilterScope={setFiltersScope}
                filterTargetClip={filterTargetClip}
                onAddFilterTrackBar={(flt) =>
                  handleAddTrackFilterBar({filterPreset: flt})
                }
                onApplyFilterToAll={handleApplyFilterToAllClips}
                hideTabs
                onDone={() => setToolPanelOpen(false)}
              />
            )}
          </div>
        </div>
      );
    }

    if (parentGroup === 'effects') {
      const fxVisualTarget =
        project.clips.find(
          (c) =>
            c.id === selectedClipId &&
            c.type !== 'audio' &&
            c.type !== 'effect' &&
            c.type !== 'filter'
        ) ||
        project.clips.find(
          (c) =>
            c.track === 'main' &&
            playhead >= c.startTime - 0.02 &&
            playhead <= c.startTime + c.duration + 0.02
        ) ||
        project.clips.find((c) => c.track === 'main') ||
        null;

      const fxTrackTarget =
        selectedClip?.type === 'effect' ? selectedClip : null;

      return (
        <div className="flex flex-col h-full">
          {renderSubToolTabs([
            {
              id: 'fx',
              label: 'Effects',
              active:
                (activeDockTool === 'effects' || activeDockTool === 'animations') &&
                effectsSubTab === 'fx' &&
                inspectorTab !== 'keyframes',
              onClick: () => {
                setActiveDockTool('effects');
                setEffectsSubTab('fx');
                setInspectorTab('fx');
              },
            },
            {
              id: 'animations',
              label: 'Animations',
              active:
                (activeDockTool === 'effects' || activeDockTool === 'animations') &&
                effectsSubTab === 'animations',
              onClick: () => {
                setActiveDockTool('effects');
                setEffectsSubTab('animations');
              },
            },
            {
              id: 'transitions',
              label: 'Transitions',
              active:
                (activeDockTool === 'effects' || activeDockTool === 'animations') &&
                effectsSubTab === 'transitions',
              onClick: () => {
                setActiveDockTool('effects');
                setEffectsSubTab('transitions');
              },
            },
            {
              id: 'keyframes',
              label: 'Keyframes',
              active:
                activeDockTool === 'effects' &&
                effectsSubTab === 'fx' &&
                inspectorTab === 'keyframes',
              onClick: () => {
                setActiveDockTool('effects');
                setEffectsSubTab('fx');
                setInspectorTab('keyframes');
              },
            },
          ])}
          <div className="flex-1 min-h-0">
            {effectsSubTab === 'animations' ? (
              <AnimationsDrawer
                clip={selectedClip}
                activeVisualClip={fxVisualTarget}
                previewThumbUrl={previewThumbUrl}
                onUpdateClip={handleUpdateClip}
                onDone={() => setToolPanelOpen(false)}
              />
            ) : effectsSubTab === 'transitions' ? (() => {
              const seam = findClipTransitionSeam(
                project.clips,
                selectedClipId,
                playhead
              );
              return (
                <TransitionsDrawerPanel
                  clips={project.clips}
                  selectedClipId={selectedClipId}
                  fromThumbUrl={getClipThumbUrl(seam?.from) ?? previewThumbUrl}
                  toThumbUrl={getClipThumbUrl(seam?.to)}
                  onApplyTransition={(fromId, tr, commit) =>
                    handleUpdateClip(
                      fromId,
                      (c) => ({...c, transitionOut: tr}),
                      commit ?? true
                    )
                  }
                  onApplyToAll={handleApplyTransitionToAllSeams}
                  onPreviewSeam={(t, dur) =>
                    handlePreviewTransitionSeam(t, dur ?? 0.6)
                  }
                  onDone={() => setToolPanelOpen(false)}
                />
              );
            })() : inspectorTab === 'keyframes' ? (
              <InspectorPanel
                clip={fxVisualTarget}
                playhead={playhead}
                activeTab="keyframes"
                canvasFrame={canvasFrame}
                compareMode={compareMode}
                cropModeClipId={cropModeClipId}
                eyedropperActive={eyedropperMode}
                onTabChange={setInspectorTab}
                onUpdateClip={handleUpdateClip}
                onUpdateCanvasFrame={(updater, commit) =>
                  applyProjectChange(
                    (prev) => ({
                      ...prev,
                      canvasFrame: updater(
                        prev.canvasFrame ?? DEFAULT_CANVAS_FRAME
                      ),
                    }),
                    Boolean(commit)
                  )
                }
                onToggleCompare={() => {
                  setCompareMode((c) => !c);
                  setCropModeClipId(null);
                }}
                onToggleCropMode={setCropModeClipId}
                onToggleEyedropper={() => setEyedropperMode((e) => !e)}
                onFreezeFrame={() => void handleFreezeFrame()}
                onExtractAudio={(id) => void handleExtractAudio(id)}
                onRunAiCutout={handleRunAiCutout}
                onTrackMotion={handleTrackMotion}
                onBeatAutoCut={handleBeatAutoCut}
                onScrub={handleScrub}
                onOpenGraphEditor={() => {
                  setCanvasKeyframeHud(true);
                  setGraphEditorOpen(true);
                }}
                hideTabs
              />
            ) : (
              <EffectsDrawer
                clip={selectedClip}
                activeVisualClip={fxVisualTarget}
                activeTrackEffectClip={fxTrackTarget}
                previewThumbUrl={previewThumbUrl}
                aiToolsEnabled={aiToolsEnabled}
                onUpdateClip={handleUpdateClip}
                onAddTrackEffect={handleAddTrackEffectBar}
                onDone={() => setToolPanelOpen(false)}
              />
            )}
          </div>
        </div>
      );
    }

    if (parentGroup === 'overlay') {
      return (
        <div className="flex flex-col h-full">
          {renderSubToolTabs([
            {
              id: 'overlay',
              label: 'PIP Layers',
              active: activeDockTool === 'overlay',
              onClick: () => setActiveDockTool('overlay'),
            },
            {
              id: 'stickers',
              label: 'Stickers & Draw',
              active: activeDockTool === 'stickers',
              onClick: () => setActiveDockTool('stickers'),
            },
          ])}
          <div className="flex-1 min-h-0">
            {activeDockTool === 'overlay' ? (
              <OverlayPipPanel
                mediaLibrary={project.mediaLibrary}
                clips={project.clips}
                selectedClip={selectedClip}
                onImportOverlayFiles={(files) =>
                  void handleImportFiles(files, 'overlay')
                }
                onAddAsOverlay={(asset) =>
                  handleAddMediaToTimeline(asset, 'overlay')
                }
                onSelectClip={(id) => setSelectedClipId(id)}
                onUpdateClip={handleUpdateClip}
                onMoveLayerOrder={handleMoveLayerOrder}
                onToggleEyedropper={() => {
                  setEyedropperMode((e) => !e);
                  setDrawMode(false);
                  setCropModeClipId(null);
                  if (window.innerWidth < 1024) setToolPanelOpen(false);
                }}
              />
            ) : (
              <AssetDrawer
                activeTab="shapes"
                onTabChange={() => {}}
                projectName={project.name}
                aspectRatio={project.aspectRatio}
                totalDuration={totalDuration}
                mediaLibrary={project.mediaLibrary}
                clips={project.clips}
                selectedClip={selectedClip}
                previewThumbUrl={previewThumbUrl}
                drawMode={drawMode}
                brushSettings={brushSettings}
                getAssetUrl={getAssetUrl}
                onToggleDrawMode={(enabled) => {
                  setDrawMode(enabled);
                  if (enabled) {
                    setCropModeClipId(null);
                    setEyedropperMode(false);
                    if (window.innerWidth < 1024) setToolPanelOpen(false);
                  }
                }}
                onChangeBrush={setBrushSettings}
                onUndoStroke={handleUndoStroke}
                onClearStrokes={handleClearStrokes}
                onImportFiles={(files) => void handleImportFiles(files)}
                onAddMediaToTimeline={handleAddMediaToTimeline}
                onAddTextClip={handleAddTextClip}
                onAddShapeClip={handleAddShapeClip}
                onApplyFilterPreset={handleApplyFilterPreset}
                onSaveVoiceover={handleSaveVoiceover}
                onAddSfx={handleAddSfx}
                onSmartEnhance={handleSmartEnhance}
                onTrimSilentGaps={handleTrimSilentGaps}
                onInsertCaptions={handleInsertCaptions}
                onTranslateCaptions={handleTranslateCaptions}
                onInsertHookText={handleInsertHookText}
                onInsertGeneratedArtwork={handleInsertGeneratedArtwork}
                aiFocusSection={aiFocusSection}
                aiToolsEnabled={aiToolsEnabled}
                hideTabs
              />
            )}
          </div>
        </div>
      );
    }

    // Captions & Voomcut AI suite group
    return (
      <div className="flex flex-col h-full">
        {renderSubToolTabs([
          {
            id: 'captions',
            label: 'Captions & AI',
            active: activeDockTool === 'captions',
            onClick: () => {
              setActiveDockTool('captions');
              setAiFocusSection('captions');
            },
          },
          {
            id: 'generate-media',
            label: 'Generate',
            active: activeDockTool === 'generate-media',
            onClick: () => {
              setActiveDockTool('generate-media');
              setAiFocusSection('generate');
            },
          },
          {
            id: 'ai-avatar',
            label: 'AI Avatar',
            active: activeDockTool === 'ai-avatar',
            onClick: () => setActiveDockTool('ai-avatar'),
          },
        ])}
        <div className="flex-1 min-h-0">
          {activeDockTool === 'ai-avatar' ? (
            !aiToolsEnabled ? (
              <div className="p-3.5">
                <div className="rounded-xl bg-[#14141C] border border-white/15 p-4 space-y-1.5">
                  <div className="text-xs font-semibold text-[#FF85C0]">
                    Voomcut AI Avatar Paused
                  </div>
                  <p className="text-[11px] text-white/70 leading-relaxed">
                    Voomcut AI tools are temporarily unavailable via live studio
                    settings.
                  </p>
                </div>
              </div>
            ) : (
              <AiAvatarPanel
                onInsertAvatarOverlay={handleInsertGeneratedArtwork}
              />
            )
          ) : (
            <AssetDrawer
              activeTab="ai"
              onTabChange={() => {}}
              projectName={project.name}
              aspectRatio={project.aspectRatio}
              totalDuration={totalDuration}
              mediaLibrary={project.mediaLibrary}
              clips={project.clips}
              selectedClip={selectedClip}
              previewThumbUrl={previewThumbUrl}
              drawMode={drawMode}
              brushSettings={brushSettings}
              getAssetUrl={getAssetUrl}
              onToggleDrawMode={(enabled) => {
                setDrawMode(enabled);
                if (enabled) setCropModeClipId(null);
              }}
              onChangeBrush={setBrushSettings}
              onUndoStroke={handleUndoStroke}
              onClearStrokes={handleClearStrokes}
              onImportFiles={(files) => void handleImportFiles(files)}
              onAddMediaToTimeline={handleAddMediaToTimeline}
              onAddTextClip={handleAddTextClip}
              onAddShapeClip={handleAddShapeClip}
              onApplyFilterPreset={handleApplyFilterPreset}
              onSaveVoiceover={handleSaveVoiceover}
              onAddSfx={handleAddSfx}
              onSmartEnhance={handleSmartEnhance}
              onTrimSilentGaps={handleTrimSilentGaps}
              onGenerateAiClipMarkers={handleGenerateAiClipMarkers}
              onSplitAllAtAiMarkers={handleSplitAllAtAiMarkers}
              onJumpToTime={(t) => handleScrub(t)}
              onInsertCaptions={handleInsertCaptions}
              onTranslateCaptions={handleTranslateCaptions}
              onInsertHookText={handleInsertHookText}
              onInsertGeneratedArtwork={handleInsertGeneratedArtwork}
              onAutoLyrics={handleAutoLyrics}
              onOpenAutoCaptionsModal={() => setShowAutoCaptionsModal(true)}
              onEnterCaptions={handleEnterCaptions}
              onApplyCaptionTemplateToClip={handleApplyCaptionTemplateToClip}
              aiFocusSection={aiFocusSection}
              aiToolsEnabled={aiToolsEnabled}
              hideTabs
            />
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="voomcut-editor-dark editor-viewport-lock relative flex flex-col bg-[#000000] text-white"
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          if (!isFileDragOver) setIsFileDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsFileDragOver(false);
        }
      }}
      onDrop={(e) => {
        setIsFileDragOver(false);
        if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
          e.preventDefault();
          void handleImportFiles(e.dataTransfer.files);
        }
      }}
    >
      {isFileDragOver && (
        <div className="pointer-events-none fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-6">
          <div className="w-full max-w-sm rounded-2xl border-2 border-dashed border-[#FF2E93] bg-[#111117] p-6 text-center shadow-2xl">
            <div className="w-10 h-10 rounded-full voomcut-gradient text-white flex items-center justify-center mx-auto mb-2.5">
              <Sparkles className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-white">Drop Media onto Voomcut</p>
            <p className="text-xs text-white/70 mt-1">
              Release videos, photos, or audio to add them straight to your timeline.
            </p>
          </div>
        </div>
      )}
      <input
        ref={quickImportRef}
        type="file"
        accept="video/*,image/*,audio/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleImportFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* COMPACT TOP BAR */}
      <header className="h-12 px-2.5 sm:px-4 border-b border-white/12 bg-[#09090D] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 sm:gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              hasUnsavedChangesRef.current = false;
              lastSavedProjectRef.current = project;
              onBackToHub(project);
            }}
            aria-label="Close editor and save"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-white/85 hover:text-[#FF2E93] hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setShowSearchModal(true)}
            aria-label="Search tools and clips"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-white/75 hover:text-[#FF2E93] hover:bg-white/10 cursor-pointer shrink-0"
          >
            <Search className="w-4 h-4" />
          </button>

          <input
            type="text"
            value={project.name}
            onChange={(e) =>
              setProject((prev) => ({...prev, name: e.target.value}))
            }
            onBlur={() => applyProjectChange((prev) => prev, true)}
            aria-label="Project title"
            className="hidden sm:block bg-transparent border border-transparent hover:border-white/20 focus:border-[#FF2E93] focus:bg-[#14141C] rounded-lg px-2 py-1 text-xs font-semibold text-white focus:outline-none w-36 md:w-48 truncate"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setShowResolutionSheet((v) => !v);
            }}
            aria-label="Resolution and AI UHD settings"
            aria-expanded={showResolutionSheet}
            className={`h-8 px-3 rounded-full border text-[11px] font-semibold font-mono-tabular flex items-center gap-1 cursor-pointer transition-colors ${
              showResolutionSheet || project.aiUltraHd
                ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                : 'bg-[#14141C] border-white/15 hover:border-[#FF2E93]/60 text-white'
            }`}
          >
            <span>
              {project.aiUltraHd
                ? 'AI UHD'
                : project.resolution === '4k'
                  ? '4K'
                  : project.resolution === '2k'
                    ? '2K'
                    : project.resolution}
              {project.fps !== 30 ? ` · ${project.fps}` : ''}
            </span>
            <ChevronDown className="w-3 h-3 text-white/70" />
          </button>

          <button
            type="button"
            title="Precision Export Settings (Ctrl/Cmd+E)"
            onClick={() => {
              setIsPlaying(false);
              setShowResolutionSheet(false);
              setShowExportChoice(true);
            }}
            className="h-8 px-4 rounded-full voomcut-gradient text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-[#FF2E93]/25 hover:opacity-95 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
          >
            <span>Export</span>
          </button>
        </div>
      </header>

      {/* MAIN STAGE + DESKTOP RIGHT TOOL DRAWER */}
      <div className="h-[49dvh] min-h-[290px] lg:h-auto lg:flex-1 lg:min-h-0 flex flex-row overflow-hidden shrink-0 lg:shrink">
        <main
          ref={previewWrapRef}
          className="relative flex-1 min-w-0 min-h-0 flex flex-col bg-[#000000]"
        >
          {importErrorToast && (
            <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-full bg-[#121218]/95 border border-[#FF2E93] text-xs font-medium text-white shadow-lg backdrop-blur-md">
              {importErrorToast}
            </div>
          )}

          {crossFadeToast && !importErrorToast && (
            <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-full bg-[#121218]/95 border border-[#FF2E93] text-xs font-medium text-white shadow-lg backdrop-blur-md whitespace-nowrap">
              {crossFadeToast}
            </div>
          )}

          {/* Floating Mode Banners (Draw / Eyedropper) */}
          {(drawMode || eyedropperMode) && !cropModeClipId && (
            <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1 rounded-full bg-[#121218]/95 border border-[#FF2E93] shadow-lg backdrop-blur-md">
              <span className="text-[11px] font-medium text-white whitespace-nowrap">
                {eyedropperMode
                  ? 'Tap canvas to pick Chroma Key'
                  : 'Draw / Neon Brush Mode'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setDrawMode(false);
                  setEyedropperMode(false);
                }}
                className="px-2 py-0.5 rounded-full voomcut-gradient text-[10px] font-semibold text-white cursor-pointer"
              >
                Done
              </button>
            </div>
          )}

          {/* Centered Preview Canvas */}
          <CanvasPreview
            aspectRatio={project.aspectRatio}
            clips={project.clips}
            playhead={playhead}
            isPlaying={isPlaying}
            selectedClipId={selectedClipId}
            showSafeZones={showSafeZones}
            canvasFrame={canvasFrame}
            compareMode={compareMode}
            cropModeClipId={cropModeClipId}
            drawMode={drawMode}
            eyedropperMode={eyedropperMode}
            watermarkMode={
              project.watermarkMode ??
              (project.mode === 'photo' ? 'voomcut' : 'outro')
            }
            onChangeWatermarkMode={(mode) =>
              applyProjectChange(
                (prev) => ({...prev, watermarkMode: mode}),
                true,
                {label: 'Update Voomcut watermark'}
              )
            }
            keyframeModeActive={isKeyframeModeActive || graphEditorOpen}
            graphEditorOpen={graphEditorOpen}
            brushSettings={brushSettings}
            mediaCache={mediaCacheRef.current}
            mediaVersion={mediaVersion}
            preferProxy={preferProxy}
            onScrub={handleScrub}
            onToggleGraphEditor={() => {
              setCanvasKeyframeHud(true);
              setGraphEditorOpen((v) => !v);
            }}
            onUpdateClipKeyframes={(clipId, keyframes, commit) =>
              handleUpdateClip(
                clipId,
                (c) => ({...c, keyframes}),
                Boolean(commit),
                'Edit keyframe curve'
              )
            }
            onToggleChannelKeyframe={handleToggleChannelKeyframe}
            onSelectClip={(id) => {
              setSelectedClipId(id);
              setTimelineSelectionKind('clip');
              setEditStripCollapsed(false);
              const found = id ? project.clips.find((c) => c.id === id) : undefined;
              if (found?.type === 'text') setInspectorTab('text');
              else if (found?.type === 'shape') setInspectorTab('shape');
              if (id) {
                setActiveDockTool('edit');
                setToolPanelOpen(true);
              } else {
                setInlineTextEditClipId(null);
                setCropModeClipId(null);
                if (activeDockTool === 'edit') {
                  setToolPanelOpen(false);
                }
              }
            }}
            onUpdateClipPosition={(clipId, x, y, commit) =>
              handleUpdateClip(
                clipId,
                (c) => {
                  const inside =
                    playhead >= c.startTime - 0.02 &&
                    playhead <= c.startTime + c.duration + 0.02;
                  const shouldKey =
                    inside &&
                    (hasAnyChannelKeyframe(c.keyframes, 'position') ||
                      c.keyframes.length > 0);
                  return {
                    ...c,
                    transform: {...c.transform, x, y},
                    keyframes: shouldKey
                      ? upsertChannelKeyframeValues(
                          c,
                          playhead,
                          ['position'],
                          {x, y},
                          'ease-in-out'
                        )
                      : c.keyframes,
                  };
                },
                Boolean(commit)
              )
            }
            onUpdateClipTransform={(clipId, patch, commit) =>
              handleUpdateClip(
                clipId,
                (c) => {
                  const nextTransform = {
                    ...c.transform,
                    ...(patch.x !== undefined ? {x: patch.x} : {}),
                    ...(patch.y !== undefined ? {y: patch.y} : {}),
                    ...(patch.scale !== undefined ? {scale: patch.scale} : {}),
                    ...(patch.rotation !== undefined
                      ? {rotation: patch.rotation}
                      : {}),
                    ...(patch.opacity !== undefined
                      ? {opacity: patch.opacity}
                      : {}),
                  };
                  const touchedChannels: KeyframeChannel[] = [];
                  if (patch.x !== undefined || patch.y !== undefined) {
                    touchedChannels.push('position');
                  }
                  if (patch.scale !== undefined) touchedChannels.push('scale');
                  if (patch.rotation !== undefined) {
                    touchedChannels.push('rotation');
                  }
                  if (patch.opacity !== undefined) {
                    touchedChannels.push('opacity');
                  }
                  const inside =
                    playhead >= c.startTime - 0.02 &&
                    playhead <= c.startTime + c.duration + 0.02;
                  const shouldKey =
                    inside &&
                    touchedChannels.length > 0 &&
                    (touchedChannels.some((ch) =>
                      hasAnyChannelKeyframe(c.keyframes, ch)
                    ) ||
                      c.keyframes.length > 0);
                  return {
                    ...c,
                    transform: nextTransform,
                    keyframes: shouldKey
                      ? upsertChannelKeyframeValues(
                          c,
                          playhead,
                          touchedChannels,
                          patch,
                          'ease-in-out'
                        )
                      : c.keyframes,
                  };
                },
                Boolean(commit)
              )
            }
            onUpdateCrop={(clipId, crop: ClipCrop, commit) =>
              handleUpdateClip(
                clipId,
                (c) => ({...c, crop}),
                Boolean(commit)
              )
            }
            onDrawStroke={handleDrawStroke}
            onPickChromaColor={(hex) => {
              const target =
                project.clips.find((c) => c.id === selectedClipId) ||
                project.clips.find((c) => c.track === 'overlay') ||
                project.clips.find((c) => c.track === 'main');
              if (target) {
                handleUpdateClip(
                  target.id,
                  (c) => ({
                    ...c,
                    chromaKey: {
                      ...(c.chromaKey ?? DEFAULT_CHROMA_KEY),
                      enabled: true,
                      color: hex,
                    },
                  }),
                  true
                );
              }
              setEyedropperMode(false);
            }}
            onRequestEditClip={(id) => {
              setSelectedClipId(id);
              setInlineTextEditClipId(id);
              if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                setToolPanelOpen(false);
              }
            }}
            onRequestImport={() => void handleOpenGalleryAppend()}
            canvasRefExternal={canvasRef}
          />

          {/* Clean Playback Transport Row with Live Timecode Pill */}
          <div className="h-10 px-3 border-t border-white/12 bg-[#0B0B0F] grid grid-cols-[1fr_auto_1fr] items-center gap-2 shrink-0">
            {/* Left: Fullscreen Toggle + Live Timecode Pill */}
            <div className="flex items-center justify-start gap-2 min-w-0">
              <button
                type="button"
                onClick={toggleFullscreen}
                title="Expand / Fullscreen preview"
                aria-label="Toggle fullscreen preview"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-white/80 hover:text-[#FF2E93] hover:bg-white/10 cursor-pointer shrink-0"
              >
                {isFullscreenPreview ? (
                  <Minimize2 className="w-[18px] h-[18px]" />
                ) : (
                  <Maximize2 className="w-[18px] h-[18px]" />
                )}
              </button>

              <div
                aria-label="Current playback timecode"
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#14141C] border border-white/15 text-[11px] font-mono-tabular leading-tight whitespace-nowrap shadow-sm"
              >
                <span className="bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] bg-clip-text text-transparent font-semibold">
                  {formatShortTimecode(playhead)}
                </span>
                <span className="text-white/60">
                  / {formatShortTimecode(totalDuration)}
                </span>
              </div>
            </div>

            {/* Center: Play / Pause */}
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              title="Play / Pause (Space)"
              className="w-9 h-9 rounded-lg text-white hover:text-[#FF2E93] hover:bg-white/10 active:scale-95 flex items-center justify-center transition-colors cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>

            {/* Right: Keyframe Toggle, Undo, Redo */}
            <div className="flex items-center justify-end gap-1">
              <button
                type="button"
                onClick={handleToggleKeyframeAtPlayhead}
                disabled={!activeClipForKeyframe}
                title={
                  hasKeyframeAtPlayhead
                    ? 'Remove keyframe at playhead'
                    : 'Add keyframe at playhead'
                }
                aria-label="Toggle keyframe at playhead"
                className={`w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer transition-colors disabled:opacity-30 disabled:pointer-events-none ${
                  hasKeyframeAtPlayhead
                    ? 'bg-[#FF2E93]/20 text-[#FF2E93] border border-[#FF2E93]'
                    : 'text-white/80 hover:text-[#FF2E93] hover:bg-white/10'
                }`}
              >
                <Diamond
                  className={`w-4 h-4 ${
                    hasKeyframeAtPlayhead ? 'fill-[#FF2E93]' : ''
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={handleUndo}
                disabled={!historyStatus.canUndo}
                title={
                  historyStatus.undoLabel
                    ? `Undo ${historyStatus.undoLabel} (Ctrl/Cmd+Z)`
                    : 'Undo (Ctrl/Cmd+Z)'
                }
                aria-label="Undo"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
              >
                <Undo2 className="w-[18px] h-[18px]" />
              </button>

              <button
                type="button"
                onClick={handleRedo}
                disabled={!historyStatus.canRedo}
                title={
                  historyStatus.redoLabel
                    ? `Redo ${historyStatus.redoLabel} (Ctrl/Cmd+Shift+Z)`
                    : 'Redo (Ctrl/Cmd+Shift+Z)'
                }
                aria-label="Redo"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
              >
                <Redo2 className="w-[18px] h-[18px]" />
              </button>
            </div>
          </div>
        </main>

        {/* Desktop Active Tool Drawer (only for multi-option drawers, never Edit row) */}
        {isDrawerPanelOpen && (
          <aside className="hidden lg:flex w-[304px] xl:w-[328px] shrink-0 border-l border-white/12 bg-[#0D0D12] flex-col min-h-0">
            <div className="h-9 px-3 border-b border-white/12 flex items-center justify-between bg-[#14141C] shrink-0">
              <span className="text-xs font-semibold text-white">
                {activeToolLabel}
              </span>
              <button
                type="button"
                onClick={() => setToolPanelOpen(false)}
                aria-label="Collapse tool drawer"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll">
              {renderActiveToolContent()}
            </div>
          </aside>
        )}
      </div>

      {/* INLINE TEXT / CAPTION QUICK EDITOR (tap any text block on timeline or canvas) */}
      {(() => {
        const inlineClip = inlineTextEditClipId
          ? project.clips.find(
              (c) => c.id === inlineTextEditClipId && c.type === 'text'
            ) ?? null
          : null;
        if (!inlineClip) return null;
        return (
          <InlineTextQuickEditor
            clip={inlineClip}
            playhead={playhead}
            onUpdateClip={handleUpdateClip}
            onOpenFullStyle={() => {
              setInlineTextEditClipId(null);
              setActiveDockTool('text');
              setTextSubTab('style');
              setInspectorTab('text');
              setToolPanelOpen(true);
            }}
            onClose={() => setInlineTextEditClipId(null)}
          />
        );
      })()}

      {/* MULTI-TRACK TIMELINE */}
      <Timeline
        clips={project.clips}
        mediaLibrary={project.mediaLibrary}
        playhead={playhead}
        isPlaying={isPlaying}
        selectedClipId={selectedClipId}
        selectionKind={timelineSelectionKind}
        zoom={zoom}
        snapEnabled={snapEnabled}
        onToggleSnap={() => setSnapEnabled((prev) => !prev)}
        magneticMainTrack={magneticMainTrack}
        onToggleMagneticMainTrack={() => {
          const next = !magneticMainTrackRef.current;
          setMagneticMainTrack(next);
          if (next) {
            applyProjectChange(
              (prev) => ({
                ...prev,
                clips: packMainTrackMagnetic(prev.clips),
              }),
              true,
              {label: 'Magnetic main track ripple', category: 'track'}
            );
          }
        }}
        getAssetUrl={getAssetUrl}
        trackSettings={project.trackSettings}
        coverThumbUrl={project.thumbnailUrl || previewThumbUrl}
        watermarkMode={
          project.watermarkMode ??
          (project.mode === 'photo' ? 'voomcut' : 'outro')
        }
        onChangeWatermarkMode={(mode) => {
          applyProjectChange(
            (prev) => ({...prev, watermarkMode: mode}),
            true,
            {label: 'Update Voomcut watermark'}
          );
          if (!hasEndingOutro(mode) && timelineSelectionKind === 'ending') {
            setTimelineSelectionKind('clip');
            setToolPanelOpen(false);
          }
        }}
        onUpdateTrackAudio={handleUpdateTrackAudio}
        onToggleMuteClip={handleToggleMuteClip}
        onOpenAiClipper={() => {
          setActiveDockTool('captions');
          setAiFocusSection('clipper');
          setToolPanelOpen(true);
          const hasMarkers = project.clips.some(
            (c) => (c.aiMarkers?.length ?? 0) > 0
          );
          if (!hasMarkers) {
            handleGenerateAiClipMarkers();
          }
        }}
        onOpenCoverPicker={() => setShowCoverModal(true)}
        onOpenAudioTool={() => {
          setActiveDockTool('audio');
          setAudioSubTab('studio');
          setAudioDrawerOpen(false);
          setToolPanelOpen(true);
        }}
        onOpenTextTool={() => {
          if (selectedClip?.type !== 'text') {
            setSelectedClipId(null);
          }
          setActiveDockTool('text');
          setTextSubTab('presets');
          setTextDrawerOpen(false);
          setTextComposerOpen(false);
          setToolPanelOpen(true);
        }}
        onOpenOverlayTool={() => void handleOpenGalleryAppend('overlay')}
        onOpenEffectsTool={() => {
          if (selectedClip?.type !== 'effect') {
            setSelectedClipId(null);
          }
          setActiveDockTool('effects');
          setEffectsSubTab('fx');
          setInspectorTab('fx');
          setToolPanelOpen(true);
        }}
        onOpenFiltersTool={() => {
          if (selectedClip?.type !== 'filter') {
            setSelectedClipId(null);
          }
          setActiveDockTool('filters');
          setFiltersSubTab('filters');
          setFiltersScope('track');
          setToolPanelOpen(true);
        }}
        onRequestImport={() => void handleOpenGalleryAppend()}
        onChangeZoom={(nextZoom) =>
          setZoom(Math.max(16, Math.min(200, Math.round(nextZoom))))
        }
        onScrub={handleScrub}
        onSelectClip={(id) => {
          setSelectedClipId(id);
          setTimelineSelectionKind('clip');
          setEditStripCollapsed(false);
          const found = id ? project.clips.find((c) => c.id === id) : undefined;
          if (found?.type === 'text') setInspectorTab('text');
          else if (found?.type === 'shape') setInspectorTab('shape');
          if (!id || found?.type !== 'text') {
            setInlineTextEditClipId(null);
          }
          if (id) {
            setActiveDockTool('edit');
            setToolPanelOpen(true);
          } else {
            setCropModeClipId(null);
            if (activeDockTool === 'edit') {
              setToolPanelOpen(false);
            }
          }
        }}
        onSelectEffectClip={(id) => {
          setSelectedClipId(id);
          setTimelineSelectionKind('effect');
          setEditStripCollapsed(false);
          setInlineTextEditClipId(null);
          setActiveDockTool('edit');
          setToolPanelOpen(true);
        }}
        onSelectEnding={() => {
          setSelectedClipId(null);
          setTimelineSelectionKind('ending');
          setEditStripCollapsed(false);
          setInlineTextEditClipId(null);
          setActiveDockTool('edit');
          setToolPanelOpen(true);
        }}
        onEditTextClip={(id) => {
          setSelectedClipId(id);
          setTimelineSelectionKind('clip');
          setInlineTextEditClipId(id);
          if (typeof window !== 'undefined' && window.innerWidth < 1024) {
            setToolPanelOpen(false);
          }
        }}
        onSplitClipAtTime={handleSplitClipAtTime}
        onOpenTransitionPicker={(fromId, toId) =>
          setTransitionTarget({fromId, toId})
        }
        onDeleteKeyframe={(clipId, kfId) =>
          handleUpdateClip(
            clipId,
            (c) => ({
              ...c,
              keyframes: c.keyframes.filter((k) => k.id !== kfId),
            }),
            true
          )
        }
        onRetimeKeyframe={handleRetimeKeyframe}
        onMoveClip={(clipId, newStartTime, commit) =>
          handleUpdateClip(
            clipId,
            (c) => ({...c, startTime: newStartTime}),
            Boolean(commit),
            'Move clip'
          )
        }
        onReorderMainClip={handleReorderMainClip}
        onTrimClip={(clipId, _edge, newStart, newDur, newSrcStart, commit) =>
          applyProjectChange(
            (prev) => {
              const target = prev.clips.find((c) => c.id === clipId);
              if (!target) return prev;
              if (magneticMainTrackRef.current && target.track === 'main') {
                const mainOrder = prev.clips
                  .filter((c) => c.track === 'main')
                  .sort((a, b) => a.startTime - b.startTime)
                  .map((c) => c.id);
                const updated = prev.clips.map((c) =>
                  c.id === clipId
                    ? {...c, duration: newDur, sourceStart: newSrcStart}
                    : c
                );
                let cursor = 0;
                const startMap = new Map<string, number>();
                for (const id of mainOrder) {
                  const item = updated.find((c) => c.id === id);
                  if (!item) continue;
                  startMap.set(id, Math.round(cursor * 100) / 100);
                  cursor += item.duration;
                }
                return {
                  ...prev,
                  clips: updated.map((c) =>
                    startMap.has(c.id) ? {...c, startTime: startMap.get(c.id)!} : c
                  ),
                };
              }
              return {
                ...prev,
                clips: prev.clips.map((c) =>
                  c.id === clipId
                    ? {
                        ...c,
                        startTime: newStart,
                        duration: newDur,
                        sourceStart: newSrcStart,
                      }
                    : c
                ),
              };
            },
            Boolean(commit),
            {label: 'Trim clip', category: 'param'}
          )
        }
      />

      {/* MOBILE / TABLET COMPACT TOOL DRAWER (never used for Edit row) */}
      {isDrawerPanelOpen && (
        <div
          className={`lg:hidden fixed inset-x-0 bottom-[54px] z-40 rounded-t-2xl bg-[#0D0D12] border-t border-white/15 shadow-2xl flex flex-col overflow-hidden ${
            activeDockTool === 'filters' ||
            activeDockTool === 'adjust' ||
            activeDockTool === 'effects' ||
            activeDockTool === 'animations'
              ? 'h-[45dvh] max-h-[420px]'
              : 'max-h-[34dvh]'
          }`}
        >
          <div className="h-8 px-3 border-b border-white/12 flex items-center justify-between bg-[#14141C] shrink-0">
            <span className="text-[11px] font-semibold text-white">
              {activeToolLabel}
            </span>
            <button
              type="button"
              onClick={() => {
                setToolPanelOpen(false);
                setAudioDrawerOpen(false);
                setTextDrawerOpen(false);
              }}
              aria-label="Close tool drawer"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white/75 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll">
            {renderActiveToolContent()}
          </div>
        </div>
      )}

      {/* SINGLE BOTTOM TOOLBAR: switches cleanly to collapsible << contextual Edit row when a block is selected */}
      {toolPanelOpen && activeDockTool === 'edit' && !editStripCollapsed ? (
        <EditQuickPanel
          clip={selectedClip}
          selectionKind={timelineSelectionKind}
          watermarkMode={
            project.watermarkMode ??
            (project.mode === 'photo' ? 'voomcut' : 'outro')
          }
          playhead={playhead}
          cropModeActive={Boolean(cropModeClipId)}
          onAddOverlay={() => void handleOpenGalleryAppend('overlay')}
          onToggleCollapse={() => setEditStripCollapsed(true)}
          onBack={() => {
            setSelectedClipId(null);
            setInlineTextEditClipId(null);
            setCropModeClipId(null);
            setEditStripCollapsed(false);
            setToolPanelOpen(false);
            setTimelineSelectionKind('clip');
          }}
          onSplit={handleSplitAtPlayhead}
          onDuplicate={handleDuplicateSelected}
          onDelete={handleDeleteSelected}
          onDeleteEffect={handleDeleteSelectedEffect}
          onCopyEffectToAll={handleCopyEffectToAll}
          onDeleteEnding={() => {
            const curWm =
              project.watermarkMode ??
              (project.mode === 'photo' ? 'voomcut' : 'outro');
            applyProjectChange(
              (prev) => ({
                ...prev,
                watermarkMode: curWm === 'both' ? 'voomcut' : 'none',
              }),
              true,
              {label: 'Remove ending watermark'}
            );
            setTimelineSelectionKind('clip');
            setToolPanelOpen(false);
            setPlayhead((p) => Math.min(p, Math.max(0, totalDuration - 0.1)));
          }}
          onChangeWatermarkMode={(mode) =>
            applyProjectChange(
              (prev) => ({...prev, watermarkMode: mode}),
              true,
              {label: 'Update Voomcut watermark'}
            )
          }
          onPreviewEnding={() => {
            setPlayhead(totalDuration);
            setIsPlaying(true);
          }}
          onFreezeFrame={() => void handleFreezeFrame()}
          onToggleCrop={() => {
            if (!selectedClip) return;
            const next =
              cropModeClipId === selectedClip.id ? null : selectedClip.id;
            setCropModeClipId(next);
            if (next) {
              setDrawMode(false);
              setCompareMode(false);
              setEyedropperMode(false);
            }
          }}
          onUpdateClip={handleUpdateClip}
          onToggleEyedropper={() => setEyedropperMode((v) => !v)}
          onUpdateCanvasFrame={(updater, commit) =>
            applyProjectChange(
              (prev) => ({
                ...prev,
                canvasFrame: updater(prev.canvasFrame ?? DEFAULT_CANVAS_FRAME),
              }),
              Boolean(commit)
            )
          }
          onOpenAnimations={() => {
            setActiveDockTool('effects');
            setEffectsSubTab('animations');
            setToolPanelOpen(true);
          }}
          onOpenEffects={() => {
            setActiveDockTool('effects');
            setEffectsSubTab('fx');
            setInspectorTab('fx');
            setToolPanelOpen(true);
          }}
          onOpenAdjust={() => {
            setActiveDockTool('adjust');
            setInspectorTab('adjust');
            setToolPanelOpen(true);
          }}
          onOpenFilters={() => {
            setActiveDockTool('filters');
            setFiltersSubTab('filters');
            setToolPanelOpen(true);
          }}
          onReplaceClip={(id) => void handleReplaceClipMedia(id)}
          onToggleOverlayTrack={handleToggleOverlayTrack}
          onExtractAudio={(id) => void handleExtractAudio(id)}
          onExtractAudioFromGallery={() => void handleOpenExtractAudioVideoGallery()}
          onEditCaptions={() => {
            if (selectedClip?.type === 'text') {
              setInlineTextEditClipId(selectedClip.id);
            } else {
              setShowAutoCaptionsModal(true);
            }
          }}
          onOpenTextStyle={() => {
            setActiveDockTool('text');
            setTextSubTab('style');
            setInspectorTab('text');
            setToolPanelOpen(true);
          }}
          onOpenKeyframes={() => {
            setActiveDockTool('effects');
            setEffectsSubTab('fx');
            setInspectorTab('keyframes');
            setToolPanelOpen(true);
          }}
          onToggleChannelKeyframe={handleToggleChannelKeyframe}
          onApplyFilterToAll={handleApplyFilterToAllClips}
          onApplyAdjustToAll={handleApplyAdjustToAllClips}
          onTrackMotion={handleTrackMotion}
          onAutoReframe={handleAutoReframeClip}
          onLipSyncClip={handleLipSyncClip}
          onRunAiCutout={handleRunAiCutout}
          onBeatAutoCut={handleBeatAutoCut}
          onOpenSpeedCurve={() => {
            setActiveDockTool('audio');
            setAudioSubTab('clip');
            setToolPanelOpen(true);
          }}
          onOpenTranslator={() => {
            setActiveDockTool('captions');
            setAiFocusSection('captions');
            setToolPanelOpen(true);
          }}
          onOpenTransitions={() => {
            setActiveDockTool('effects');
            setEffectsSubTab('transitions');
            setToolPanelOpen(true);
          }}
          onPreviewTime={handleScrub}
          allClips={project.clips}
        />
      ) : toolPanelOpen && activeDockTool === 'audio' ? (
        <nav
          aria-label="Audio tools"
          className="flex items-center gap-1 h-[54px] px-2 bg-[#09090D] border-t border-white/12 shrink-0"
        >
          <button
            type="button"
            onClick={() => {
              setToolPanelOpen(false);
              setAudioDrawerOpen(false);
            }}
            aria-label="Back to editor tools"
            className="w-8 h-[44px] rounded-xl bg-[#14141C] border border-white/15 text-white/80 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          {(
            [
              {
                id: 'extract',
                label: 'Extract',
                Icon: AudioLines,
                active: Boolean(mediaPickerTarget?.mode === 'extract-audio'),
                onClick: () => {
                  setAudioDrawerOpen(false);
                  void handleOpenExtractAudioVideoGallery();
                },
              },
              {
                id: 'library',
                label: 'Sounds',
                Icon: Music,
                active: audioDrawerOpen && preferredAudioTab === 'library',
                onClick: () => {
                  setPreferredAudioTab('library');
                  setAudioSubTab('studio');
                  setAudioDrawerOpen((open) =>
                    open && preferredAudioTab === 'library' ? false : true
                  );
                },
              },
              {
                id: 'sfx',
                label: 'Sound FX',
                Icon: Volume2,
                active: audioDrawerOpen && preferredAudioTab === 'sfx',
                onClick: () => {
                  setPreferredAudioTab('sfx');
                  setAudioSubTab('studio');
                  setAudioDrawerOpen((open) =>
                    open && preferredAudioTab === 'sfx' ? false : true
                  );
                },
              },
              {
                id: 'mic',
                label: 'Record',
                Icon: Mic,
                active: audioDrawerOpen && preferredAudioTab === 'mic',
                onClick: () => {
                  setPreferredAudioTab('mic');
                  setAudioSubTab('studio');
                  setAudioDrawerOpen((open) =>
                    open && preferredAudioTab === 'mic' ? false : true
                  );
                },
              },
              {
                id: 'tts',
                label: 'Text to audio',
                Icon: Wand2,
                active: audioDrawerOpen && preferredAudioTab === 'tts',
                onClick: () => {
                  setPreferredAudioTab('tts');
                  setAudioSubTab('studio');
                  setAudioDrawerOpen((open) =>
                    open && preferredAudioTab === 'tts' ? false : true
                  );
                },
              },
            ] as const
          ).map(({id, label, Icon, active, onClick}) => (
            <button
              key={id}
              type="button"
              onClick={onClick}
              className={`flex-1 min-w-[52px] h-[44px] px-1 rounded-xl flex flex-col items-center justify-center gap-[3px] cursor-pointer transition-colors ${
                active
                  ? 'bg-[#FF2E93]/20 ring-1 ring-[#FF2E93] text-white'
                  : 'text-white/75 hover:text-white hover:bg-white/10'
              }`}
            >
              <Icon className={`w-[18px] h-[18px] ${active ? 'text-[#FF2E93]' : ''}`} />
              <span className="text-[10px] font-medium whitespace-nowrap leading-none truncate max-w-full">
                {label}
              </span>
            </button>
          ))}
        </nav>
      ) : toolPanelOpen && activeDockTool === 'text' ? (
        <nav
          aria-label="Text tools"
          className="flex items-center gap-1 h-[54px] px-2 bg-[#09090D] border-t border-white/12 shrink-0"
        >
          <button
            type="button"
            onClick={() => {
              setToolPanelOpen(false);
              setTextDrawerOpen(false);
              setTextComposerOpen(false);
            }}
            aria-label="Back to editor tools"
            className="w-8 h-[44px] rounded-xl bg-[#14141C] border border-white/15 text-white/80 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          {(
            [
              {
                id: 'text-fx',
                label: 'Text FX',
                Icon: Sparkles,
                active: false,
                onClick: () => handleAiTextFx(),
              },
              {
                id: 'add-text',
                label: 'Add text',
                Icon: Plus,
                active: textComposerOpen,
                onClick: () => handleOpenAddTextComposer(),
              },
              {
                id: 'auto-captions',
                label: 'Auto Captions',
                Icon: Subtitles,
                active: showAutoCaptionsModal,
                onClick: () => setShowAutoCaptionsModal(true),
              },
              {
                id: 'stickers',
                label: 'Stickers',
                Icon: Shapes,
                active: false,
                onClick: () => {
                  setTextComposerOpen(false);
                  setActiveDockTool('stickers');
                  setToolPanelOpen(true);
                },
              },
              {
                id: 'draw',
                label: 'Draw',
                Icon: Pencil,
                active: drawMode,
                onClick: () => {
                  setDrawMode((v) => !v);
                  setCropModeClipId(null);
                },
              },
            ] as const
          ).map(({id, label, Icon, active, onClick}) => (
            <button
              key={id}
              type="button"
              onClick={onClick}
              className={`flex-1 min-w-[52px] h-[44px] px-1 rounded-xl flex flex-col items-center justify-center gap-[3px] cursor-pointer transition-colors ${
                active
                  ? 'bg-[#FF2E93]/20 ring-1 ring-[#FF2E93] text-white'
                  : 'text-white/75 hover:text-white hover:bg-white/10'
              }`}
            >
              <Icon className={`w-[18px] h-[18px] ${active ? 'text-[#FF2E93]' : ''}`} />
              <span className="text-[10px] font-medium whitespace-nowrap leading-none truncate max-w-full">
                {label}
              </span>
            </button>
          ))}
        </nav>
      ) : (
        <nav
          aria-label="Editor tools"
          className="flex items-center overflow-x-auto no-scrollbar h-[54px] px-1.5 bg-[#09090D] border-t border-white/12 shrink-0 touch-pan-x"
        >
          {toolPanelOpen &&
            activeDockTool === 'edit' &&
            editStripCollapsed &&
            (selectedClip || timelineSelectionKind === 'ending') && (
              <>
                <button
                  type="button"
                  onClick={() => setEditStripCollapsed(false)}
                  aria-label="Expand contextual tool strip"
                  title="Restore selected block tools"
                  className="w-8 h-[44px] rounded-xl bg-[#14141C] hover:bg-[#1E1E28] border border-[#FF2E93]/60 text-white flex items-center justify-center shrink-0 cursor-pointer touch-manipulation transition-colors"
                >
                  <ChevronsRight className="w-4 h-4 text-[#FF2E93]" />
                </button>
                <div
                  className="w-px h-6 bg-white/15 mx-1.5 shrink-0"
                  aria-hidden="true"
                />
              </>
            )}
          {EDITOR_DOCK_TOOLS.map((item) => {
            const Icon = dockIconMap[item.id];
            const active =
              toolPanelOpen &&
              (activeDockTool === item.id ||
                (item.id === 'effects' &&
                  getParentDockGroup(activeDockTool) === 'effects' &&
                  activeDockTool !== 'filters'));
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleDockToolClick(item.id)}
                className={`relative flex-none w-[calc(100%/6)] lg:flex-1 lg:min-w-[58px] h-[44px] px-0.5 rounded-xl flex flex-col items-center justify-center gap-[3px] cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#FF2E93]/20 ring-1 ring-[#FF2E93] text-white'
                    : 'text-white/75 hover:text-white hover:bg-white/10'
                }`}
              >
                {item.badge && (
                  <span className="absolute top-0 right-1 px-1 py-0.2 rounded voomcut-gradient text-[7.5px] font-bold text-white leading-tight">
                    {item.badge}
                  </span>
                )}
                <Icon
                  className={`w-[18px] h-[18px] ${
                    active
                      ? 'text-[#FF2E93]'
                      : item.sparkle
                        ? 'text-[#FF5CAA]'
                        : ''
                  }`}
                />
                <span
                  className={`text-[10px] font-medium whitespace-nowrap leading-none ${
                    active ? 'text-[#FF85C0] font-semibold' : ''
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Draggable Floating VoomCut AI Orb */}
      {!toolPanelOpen &&
        !cropModeClipId &&
        !showExportModal &&
        !showPostTemplateModal &&
        !transitionTarget &&
        !showResolutionSheet &&
        !showCoverModal &&
        !showSearchModal &&
        !showAutoCaptionsModal &&
        !mediaPickerTarget && (
          <DraggableAiOrb
            onOpenAiStudio={() => {
              setActiveDockTool('captions');
              setAiFocusSection('all');
              setToolPanelOpen(true);
            }}
          />
        )}

      {/* INTERACTIVE RESIZE / CROP & AI EXPAND BOTTOM SHEET */}
      {cropModeClipId && (() => {
        const cropClip = project.clips.find((c) => c.id === cropModeClipId);
        if (!cropClip) return null;
        return (
          <ResizeCropSheet
            clip={cropClip}
            canvasAspectRatio={project.aspectRatio}
            onUpdateClip={handleUpdateClip}
            onCancel={(originalCrop, originalExpanded) => {
              handleUpdateClip(
                cropClip.id,
                (c) => ({
                  ...c,
                  crop: originalCrop,
                  aiExpanded: originalExpanded,
                }),
                true
              );
              setCropModeClipId(null);
            }}
            onConfirm={() => {
              handleUpdateClip(cropClip.id, (c) => c, true);
              setCropModeClipId(null);
            }}
          />
        );
      })()}

      {/* TOP-ANCHORED RESOLUTION / AI UHD SETTINGS SHEET */}
      {showResolutionSheet && (
        <ResolutionSettingsSheet
          format={project.exportFormat ?? 'video'}
          aiUltraHd={Boolean(project.aiUltraHd)}
          resolution={project.resolution}
          fps={project.fps}
          bitrateMbps={project.exportBitrateMbps ?? 10}
          watermarkMode={
            project.watermarkMode ??
            (project.mode === 'photo' ? 'voomcut' : 'outro')
          }
          aspectRatio={project.aspectRatio}
          totalDuration={Math.max(1, getProjectDuration(project.clips))}
          previewThumbUrl={project.thumbnailUrl || previewThumbUrl}
          onChange={(patch) =>
            applyProjectChange((prev) => ({...prev, ...patch}), true)
          }
          onExport={() => {
            setIsPlaying(false);
            setShowExportChoice(true);
          }}
          onClose={() => setShowResolutionSheet(false)}
        />
      )}

      {/* CLIP TRANSITION HALF-SCREEN BOTTOM DRAWER */}
      {transitionTarget && (() => {
        const fromClip = project.clips.find((c) => c.id === transitionTarget.fromId);
        const toClip = project.clips.find((c) => c.id === transitionTarget.toId);
        if (!fromClip || !toClip) return null;
        return (
          <TransitionPicker
            fromClipName={fromClip.name}
            toClipName={toClip.name}
            fromThumbUrl={getClipThumbUrl(fromClip) ?? previewThumbUrl}
            toThumbUrl={getClipThumbUrl(toClip)}
            current={fromClip.transitionOut}
            onApply={(tr: ClipTransition | undefined, commit?: boolean) =>
              handleUpdateClip(
                fromClip.id,
                (c) => ({...c, transitionOut: tr}),
                commit ?? true
              )
            }
            onApplyToAll={handleApplyTransitionToAllSeams}
            onPreviewTransition={(dur) => {
              const seam = fromClip.startTime + fromClip.duration;
              handlePreviewTransitionSeam(seam, dur);
            }}
            onClose={() => setTransitionTarget(null)}
          />
        );
      })()}

      {/* FULL-SCREEN COVER PICKER */}
      {showCoverModal && (
        <CoverPickerScreen
          aspectRatio={project.aspectRatio}
          clips={project.clips}
          mediaLibrary={project.mediaLibrary}
          initialPlayhead={playhead}
          currentCoverUrl={project.thumbnailUrl || previewThumbUrl}
          canvasFrame={project.canvasFrame}
          mediaCache={mediaCacheRef.current}
          onSaveCover={(dataUrl) => {
            applyProjectChange((prev) => ({...prev, thumbnailUrl: dataUrl}), true);
          }}
          onClearCover={() =>
            applyProjectChange((prev) => ({...prev, thumbnailUrl: undefined}), true)
          }
          onClose={() => setShowCoverModal(false)}
        />
      )}

      {/* UNIFIED VOOMCUT MEDIA GALLERY PICKER (ADD / OVERLAY / REPLACE CLIP) */}
      {unifiedPickerState && (
        <UnifiedMediaPicker
          title={
            unifiedPickerState.purpose === 'replace'
              ? 'Replace Clip'
              : unifiedPickerState.track === 'overlay'
                ? 'Add Overlay / PIP'
                : 'Select Media'
          }
          multiple={unifiedPickerState.purpose !== 'replace'}
          allowedKinds="both"
          includeAllProjectsMedia={false}
          showStockLibrary
          seedAssets={project.mediaLibrary}
          onConfirmFiles={async (files) => {
            if (
              unifiedPickerState.purpose === 'replace' &&
              unifiedPickerState.replaceClipId &&
              files[0]
            ) {
              await applyReplaceClipFile(
                unifiedPickerState.replaceClipId,
                files[0]
              );
            } else {
              await handleImportFiles(files, unifiedPickerState.track);
            }
          }}
          onClose={() => setUnifiedPickerState(null)}
        />
      )}

      {/* QUICK TOOL & CLIP SEARCH MODAL */}
      {showSearchModal && (
        <ToolClipSearchModal
          clips={project.clips}
          onSelectTool={(tool) => {
            if (tool === 'animations') {
              setActiveDockTool('effects');
              setEffectsSubTab('animations');
            } else {
              setActiveDockTool(tool);
            }
            setToolPanelOpen(true);
          }}
          onJumpToClip={(clip) => {
            setSelectedClipId(clip.id);
            handleScrub(clip.startTime);
          }}
          onClose={() => setShowSearchModal(false)}
        />
      )}

      {/* EXPORT CHOICE SHEET (Post as template vs Save to device) */}
      {showExportChoice && (
        <div
          className="fixed inset-0 z-[65] bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowExportChoice(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Export options"
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#14141C] border border-white/15 px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white">Export</h2>
                <p className="text-[11px] text-white/55">
                  Choose how to share &ldquo;{project.name || 'Untitled'}&rdquo;
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowExportChoice(false)}
                aria-label="Close export options"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white/75 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              {onPublishTemplate && creatorProfile && (
                <button
                  type="button"
                  onClick={() => {
                    setShowExportChoice(false);
                    setShowPostTemplateModal(true);
                  }}
                  className="w-full rounded-2xl p-3.5 bg-gradient-to-r from-[#FF6B00]/15 to-[#FF2E93]/20 border border-[#FF2E93]/55 hover:border-[#FF2E93] flex items-center gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#FF6B00] to-[#FF2E93] flex items-center justify-center text-white shrink-0 shadow-md shadow-[#FF2E93]/30">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-white">
                      Post as template
                    </div>
                    <div className="text-[11px] text-white/70 truncate">
                      Add description, hashtags, lock clips &amp; share to Prelisco
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#FF85C0] shrink-0" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowExportChoice(false);
                  setShowExportModal(true);
                }}
                className="w-full rounded-2xl p-3.5 bg-[#0B0B0F] border border-white/15 hover:border-white/30 flex items-center gap-3 text-left transition-colors cursor-pointer"
              >
                <div className="w-11 h-11 rounded-xl bg-[#1F1F2B] border border-white/10 flex items-center justify-center text-white shrink-0">
                  <Download className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-white">
                    Save to device
                  </div>
                  <div className="text-[11px] text-white/60 truncate">
                    Render high-quality video, GIF, or photo locally
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-white/50 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EXPORT MODAL */}
      {showExportModal && (
        <ExportModal
          projectName={project.name}
          aspectRatio={project.aspectRatio}
          resolution={project.resolution}
          fps={project.fps}
          initialFormat={project.exportFormat ?? 'video'}
          aiUltraHd={Boolean(project.aiUltraHd)}
          bitrateMbps={project.exportBitrateMbps ?? 10}
          watermarkMode={
            project.watermarkMode ??
            (project.mode === 'photo' ? 'voomcut' : 'outro')
          }
          clips={project.clips}
          mediaLibrary={project.mediaLibrary}
          playhead={playhead}
          canvasFrame={canvasFrame}
          trackSettings={project.trackSettings}
          mediaCache={mediaCacheRef.current}
          creatorProfile={creatorProfile}
          onOpenManageAccounts={
            onOpenManageAccounts
              ? () => {
                  setShowExportModal(false);
                  onOpenManageAccounts();
                }
              : undefined
          }
          onChangeConfig={(res: ExportResolution, fps: ExportFps, extra) =>
            applyProjectChange(
              (prev) => ({
                ...prev,
                resolution: res,
                fps,
                ...(extra?.bitrateMbps !== undefined
                  ? {exportBitrateMbps: extra.bitrateMbps}
                  : {}),
                ...(extra?.aiUltraHd !== undefined
                  ? {aiUltraHd: extra.aiUltraHd}
                  : {}),
              }),
              true
            )
          }
          onChangeWatermarkMode={(mode) =>
            applyProjectChange(
              (prev) => ({...prev, watermarkMode: mode}),
              true,
              {label: 'Update Voomcut watermark'}
            )
          }
          onOpenPostTemplate={
            onPublishTemplate
              ? () => {
                  setShowExportModal(false);
                  setShowPostTemplateModal(true);
                }
              : undefined
          }
          onExportComplete={(fmt) => onExportComplete?.(project, fmt)}
          onClose={() => setShowExportModal(false)}
        />
      )}

      {/* POST AS TEMPLATE MODAL */}
      {showPostTemplateModal && onPublishTemplate && creatorProfile && (
        <PostTemplateModal
          project={project}
          creatorProfile={creatorProfile}
          tasks={tasks}
          mediaCache={mediaCacheRef.current}
          onCapturePlayheadCover={capturePlayheadCoverDataUrl}
          onPublishTemplate={async (proj, meta) => {
            const nextWatermark =
              meta.advancedOptions?.watermarkMode ?? proj.watermarkMode;
            if (meta.updatedClips || meta.advancedOptions?.watermarkMode) {
              applyProjectChange(
                (prev) => ({
                  ...prev,
                  clips: meta.updatedClips ?? prev.clips,
                  thumbnailUrl: meta.thumbnailUrl ?? prev.thumbnailUrl,
                  watermarkMode: nextWatermark ?? prev.watermarkMode,
                }),
                true
              );
            }
            return await onPublishTemplate(
              {
                ...proj,
                clips: meta.updatedClips ?? proj.clips,
                thumbnailUrl: meta.thumbnailUrl ?? proj.thumbnailUrl,
                watermarkMode: nextWatermark,
              },
              meta
            );
          }}
          onPublishedOpenStudio={(tpl) => {
            setShowPostTemplateModal(false);
            setPublishedStudioTemplate(tpl);
          }}
          onPublishedNavigate={() => {
            setShowPostTemplateModal(false);
            onTemplatePublishedNavigate?.();
          }}
          onOpenApplyCreator={onOpenCreatorApply}
          onClose={() => setShowPostTemplateModal(false)}
        />
      )}

      {/* POST-PUBLISH STUDIO SCREEN */}
      {publishedStudioTemplate && (
        <PostPublishStudioScreen
          template={publishedStudioTemplate}
          creatorProfile={creatorProfile}
          onOpenManageAccounts={
            onOpenManageAccounts
              ? () => {
                  setPublishedStudioTemplate(null);
                  onOpenManageAccounts();
                }
              : undefined
          }
          onDone={() => {
            setPublishedStudioTemplate(null);
            onTemplatePublishedNavigate?.();
          }}
          onClose={() => setPublishedStudioTemplate(null)}
        />
      )}
      {/* MEDIA PICKER SHEET (PLUS + GALLERY SELECTOR + TRIM) */}
      {mediaPickerTarget && (
        <MediaPickerSheet
          currentProjectId={project.id}
          mediaLibrary={project.mediaLibrary}
          targetTrack={mediaPickerTarget.track}
          mode={mediaPickerTarget.mode ?? 'media'}
          hdEnabled={!preferProxy}
          onToggleHd={(nextHd) => setPreferProxy(!nextHd)}
          onImportFiles={(files, forcedTrack) =>
            handleImportFiles(files, forcedTrack)
          }
          onAddMediaToTimeline={handleAddMediaToTimeline}
          onAddTrimmedSelection={handleAddTrimmedSelection}
          onExtractAudioFromFile={extractAudioFromVideoFile}
          onExtractAudioFromAsset={extractAudioFromAsset}
          onOpenAiGenerate={() => {
            setActiveDockTool('generate-media');
            setAiFocusSection('generate');
            setToolPanelOpen(true);
          }}
          onClose={() => setMediaPickerTarget(null)}
        />
      )}

      {/* AUTO CAPTIONS MODAL */}
      {showAutoCaptionsModal && (
        <AutoCaptionsModal
          clips={project.clips}
          selectedClip={selectedClip}
          getAssetUrl={getAssetUrl}
          onInsertCaptions={handleInsertCaptions}
          onClose={() => setShowAutoCaptionsModal(false)}
        />
      )}

      {/* HALF-SCREEN ADD TEXT COMPOSER DRAWER (50dvh) */}
      {textComposerOpen && (
        <TextComposerDrawer
          clip={
            (selectedClip?.type === 'text' ? selectedClip : null) ??
            project.clips.find(
              (c) =>
                c.type === 'text' &&
                playhead >= c.startTime - 0.05 &&
                playhead <= c.startTime + c.duration + 0.05
            ) ??
            null
          }
          onUpdateClip={handleUpdateClip}
          onAddTextClip={handleAddTextClip}
          onConfirm={() => {
            if (selectedClip?.type === 'text') {
              handleUpdateClip(selectedClip.id, (c) => c, true);
            }
            setTextComposerOpen(false);
          }}
          onClose={() => setTextComposerOpen(false)}
        />
      )}
    </div>
  );
}
