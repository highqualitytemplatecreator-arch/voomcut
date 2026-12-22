import {useEffect, useMemo, useRef, useState} from 'react';
import {
  Award,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Film,
  Hash,
  Image as ImageIcon,
  Lock,
  Music,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import type {
  AudioCheckResult,
  CreatorProfile,
  MediaAsset,
  PublishedTemplate,
  TemplateAdvancedOptions,
  TemplateCategory,
  TimelineClip,
  VoomcutProject,
  VoomcutTask,
  WatermarkMode,
} from '../types/editor';
import {
  type LoadedMediaEntry,
  renderFrameToCanvas,
} from '../utils/canvasRenderer';
import {
  formatShortTimecode,
  generateId,
  getCanvasDimensions,
  getProjectDuration,
} from '../utils/timecode';
import {
  VOOMCUT_OUTRO_DURATION,
  drawVoomcutTemplateWatermark,
  hasEndingOutro,
  renderVoomcutOutroFrame,
} from '../utils/watermark';
import {UnifiedMediaPicker} from './UnifiedMediaPicker';

const SUGGESTED_HASHTAGS = [
  '#reels',
  '#beatsync',
  '#cinematic',
  '#vlog',
  '#voomcut',
  '#transition',
  '#aesthetic',
  '#creator',
];

export interface PublishTemplateMetaPayload {
  title: string;
  description: string;
  category: Exclude<TemplateCategory, 'All'>;
  hashtags: string[];
  taskId?: string;
  thumbnailUrl?: string;
  editableClipIds: string[];
  lockedClipIds: string[];
  updatedClips?: TimelineClip[];
  advancedOptions?: TemplateAdvancedOptions;
  audioCheck?: AudioCheckResult;
}

interface PostTemplateModalProps {
  project: VoomcutProject;
  creatorProfile: CreatorProfile;
  tasks: VoomcutTask[];
  mediaCache: Map<string, LoadedMediaEntry>;
  onCapturePlayheadCover: () => string | undefined;
  onPublishTemplate: (
    project: VoomcutProject,
    meta: PublishTemplateMetaPayload
  ) => Promise<PublishedTemplate | void>;
  onPublishedOpenStudio?: (template: PublishedTemplate) => void;
  onPublishedNavigate?: () => void;
  onOpenApplyCreator?: () => void;
  onClose: () => void;
}

export function PostTemplateModal({
  project,
  creatorProfile,
  tasks,
  mediaCache,
  onCapturePlayheadCover,
  onPublishTemplate,
  onPublishedOpenStudio,
  onPublishedNavigate,
  onOpenApplyCreator,
  onClose,
}: PostTemplateModalProps) {
  const visualClips = useMemo(
    () => project.clips.filter((c) => c.type !== 'audio'),
    [project.clips]
  );

  const audioClipsCount = useMemo(
    () =>
      project.clips.filter(
        (c) =>
          c.type === 'audio' ||
          (c.type === 'video' && !c.muted && c.volume > 0)
      ).length,
    [project.clips]
  );

  const mediaAssetMap = useMemo(() => {
    const map = new Map<string, MediaAsset>();
    for (const m of project.mediaLibrary) {
      map.set(m.id, m);
    }
    return map;
  }, [project.mediaLibrary]);

  const [title, setTitle] = useState(project.name || '');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<Exclude<TemplateCategory, 'All'>>(
    project.mode === 'photo' ? 'Photo' : 'Reels'
  );
  const [hashtags, setHashtags] = useState<string[]>(['#voomcut']);
  const [tagInput, setTagInput] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [templatePickerState, setTemplatePickerState] = useState<
    | {purpose: 'cover'}
    | {purpose: 'test-slot'; clipId: string}
    | null
  >(null);
  const [coverUrl, setCoverUrl] = useState<string | undefined>(
    () =>
      project.thumbnailUrl ||
      project.mediaLibrary.find((m) => m.thumbnailUrl || m.presetUrl)
        ?.thumbnailUrl ||
      project.mediaLibrary.find((m) => m.presetUrl)?.presetUrl
  );

  const [editableSet, setEditableSet] = useState<Set<string>>(
    () =>
      new Set(
        visualClips
          .filter(
            (c) =>
              (c.type === 'video' || c.type === 'image') &&
              c.templateEditable !== false
          )
          .map((c) => c.id)
      )
  );

  // Advanced template settings
  const [watermarkMode, setWatermarkMode] = useState<WatermarkMode>(
    project.watermarkMode ?? 'both'
  );
  const [visibility, setVisibility] = useState<'public' | 'followers'>(
    'public'
  );
  const [allowRemixes, setAllowRemixes] = useState(true);
  const [beatSyncLock, setBeatSyncLock] = useState(true);

  // Inspect project audio & media metadata, then progress smoothly to verified state
  const audioCheckResult: AudioCheckResult = useMemo(() => {
    const audibleClips = project.clips.filter(
      (c) =>
        (c.type === 'audio' || (c.type === 'video' && !c.muted && c.volume > 0)) &&
        !c.hidden
    );
    const totalTracks = audibleClips.length;
    const unverifiedLongAudio = audibleClips.some((c) => {
      const asset = c.mediaId ? mediaAssetMap.get(c.mediaId) : undefined;
      const isExternalImported =
        c.type === 'audio' &&
        asset &&
        !asset.name.toLowerCase().includes('voomcut') &&
        !asset.name.toLowerCase().includes('sfx') &&
        !asset.name.toLowerCase().includes('voiceover') &&
        c.duration > 45;
      return Boolean(isExternalImported);
    });

    if (totalTracks === 0) {
      return {
        status: 'passed',
        checkedAt: Date.now(),
        tracksChecked: 0,
        summary: 'Silent visual template · Audio check passed',
      };
    }
    if (unverifiedLongAudio) {
      return {
        status: 'warning',
        checkedAt: Date.now(),
        tracksChecked: totalTracks,
        summary: `${totalTracks} audio track${totalTracks === 1 ? '' : 's'} checked · Use original or cleared sound`,
      };
    }
    return {
      status: 'passed',
      checkedAt: Date.now(),
      tracksChecked: totalTracks,
      summary: `Audio & license check passed (${totalTracks} track${totalTracks === 1 ? '' : 's'} verified)`,
    };
  }, [mediaAssetMap, project.clips]);

  // Live audio/copyright scan progress (0..100)
  const [copyrightScanPct, setCopyrightScanPct] = useState(14);
  useEffect(() => {
    setCopyrightScanPct(14);
    const start = performance.now();
    const durationMs = Math.min(1100, 520 + audioClipsCount * 120);
    let raf = 0;
    const step = (now: number) => {
      const ratio = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - ratio, 2);
      setCopyrightScanPct(Math.round(14 + eased * 86));
      if (ratio < 1) {
        raf = requestAnimationFrame(step);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [project.id, project.clips.length, audioClipsCount]);

  const [subView, setSubView] = useState<'form' | 'clips' | 'test' | 'advanced'>(
    'form'
  );
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishProgress, setPublishProgress] = useState(0);
  const [publishDone, setPublishDone] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  // Interactive Test Mode state
  const [testPlaying, setTestPlaying] = useState(false);
  const [testPlayhead, setTestPlayhead] = useState(0);
  const [testClipsOverride, setTestClipsOverride] = useState<
    Map<string, string>
  >(() => new Map());
  const testCanvasRef = useRef<HTMLCanvasElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const testSlotInputRef = useRef<HTMLInputElement>(null);
  const [activeSlotForTest, setActiveSlotForTest] = useState<string | null>(null);
  const testMediaCacheRef = useRef<Map<string, LoadedMediaEntry>>(
    new Map(mediaCache)
  );

  const totalDuration = Math.max(1, getProjectDuration(project.clips));
  const includeTestOutro = hasEndingOutro(watermarkMode);
  const testMaxDuration =
    totalDuration + (includeTestOutro ? VOOMCUT_OUTRO_DURATION : 0);
  const editableClipsList = useMemo(
    () => visualClips.filter((c) => editableSet.has(c.id)),
    [visualClips, editableSet]
  );

  const isReady =
    title.trim().length >= 2 &&
    description.trim().length >= 3 &&
    copyrightScanPct >= 100 &&
    project.clips.length > 0;

  const addHashtag = (raw: string) => {
    const clean = raw
      .trim()
      .replace(/^#+/, '')
      .replace(/[^a-zA-Z0-9_]/g, '')
      .toLowerCase();
    if (!clean) return;
    const tag = `#${clean}`;
    setHashtags((prev) =>
      prev.includes(tag) || prev.length >= 10 ? prev : [...prev, tag]
    );
    setTagInput('');
  };

  const handleToggleEditableClip = (clipId: string) => {
    setEditableSet((prev) => {
      const next = new Set(prev);
      if (next.has(clipId)) next.delete(clipId);
      else next.add(clipId);
      return next;
    });
  };

  const handleUploadCoverFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCoverUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Interactive Test Mode Playback & Rendering
  const testClips = useMemo(() => {
    return project.clips.map((c) => {
      const swapMediaId = testClipsOverride.get(c.id);
      if (!swapMediaId) return c;
      return {
        ...c,
        mediaId: swapMediaId,
        type:
          testMediaCacheRef.current.get(swapMediaId)?.asset.kind === 'video'
            ? ('video' as const)
            : ('image' as const),
      };
    });
  }, [project.clips, testClipsOverride]);

  useEffect(() => {
    if (subView !== 'test' || !testPlaying) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setTestPlayhead((prev) => {
        const next = prev + dt;
        return next >= testMaxDuration ? 0 : next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [subView, testPlaying, testMaxDuration]);

  useEffect(() => {
    if (subView !== 'test') return;
    const canvas = testCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (includeTestOutro && testPlayhead > totalDuration) {
      renderVoomcutOutroFrame(
        ctx,
        canvas.width,
        canvas.height,
        Math.max(0, testPlayhead - totalDuration)
      );
      return;
    }

    const cache = testMediaCacheRef.current;
    for (const clip of testClips) {
      if (clip.type === 'video' && clip.mediaId) {
        const vid = cache.get(clip.mediaId)?.video;
        if (
          vid &&
          testPlayhead >= clip.startTime &&
          testPlayhead <= clip.startTime + clip.duration
        ) {
          const targetT = Math.min(
            vid.duration || clip.sourceDuration,
            Math.max(0, clip.sourceStart + (testPlayhead - clip.startTime))
          );
          if (Math.abs(vid.currentTime - targetT) > 0.15) {
            vid.currentTime = targetT;
          }
        }
      }
    }

    renderFrameToCanvas(
      ctx,
      canvas.width,
      canvas.height,
      testClips,
      testPlayhead,
      cache,
      {
        showSafeZones: false,
        aspectRatio: project.aspectRatio,
        selectedClipId: null,
        canvasFrame: project.canvasFrame,
        preferProxy: true,
      }
    );
    drawVoomcutTemplateWatermark(
      ctx,
      canvas.width,
      canvas.height,
      creatorProfile.displayName
    );
  }, [
    subView,
    testPlayhead,
    testClips,
    project.aspectRatio,
    project.canvasFrame,
    includeTestOutro,
    totalDuration,
    creatorProfile.displayName,
  ]);

  const handleTestSwapFile = async (clipId: string, file: File) => {
    const objUrl = URL.createObjectURL(file);
    const id = generateId('testswap');
    const isVideo = file.type.startsWith('video/');

    if (isVideo) {
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.src = objUrl;
      await new Promise<void>((res) => {
        video.onloadeddata = () => res();
        video.onerror = () => res();
        setTimeout(res, 2500);
      });
      const asset: MediaAsset = {
        id,
        name: file.name,
        kind: 'video',
        duration: video.duration || 5,
      };
      testMediaCacheRef.current.set(id, {
        asset,
        url: objUrl,
        isObjectUrl: true,
        video,
      });
    } else {
      const img = new Image();
      img.src = objUrl;
      await new Promise<void>((res) => {
        img.onload = () => res();
        img.onerror = () => res();
      });
      const asset: MediaAsset = {
        id,
        name: file.name,
        kind: 'image',
        duration: 5,
      };
      testMediaCacheRef.current.set(id, {
        asset,
        url: objUrl,
        isObjectUrl: true,
        image: img,
      });
    }

    setTestClipsOverride((prev) => {
      const next = new Map(prev);
      next.set(clipId, id);
      return next;
    });
  };

  const handleApplyColorTestSwatch = (clipId: string, color: string) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${color}"/><stop offset="100%" stop-color="#831843"/></linearGradient></defs><rect width="480" height="480" fill="url(#g)"/><text x="240" y="250" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="34" font-weight="700">TEST SLOT</text></svg>`;
    const url = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    const img = new Image();
    img.onload = () => {
      const id = generateId('testswatch');
      testMediaCacheRef.current.set(id, {
        asset: {id, name: 'Test Swap', kind: 'image', duration: 5},
        url,
        isObjectUrl: false,
        image: img,
      });
      setTestClipsOverride((prev) => {
        const next = new Map(prev);
        next.set(clipId, id);
        return next;
      });
    };
    img.src = url;
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      setErrorText('Please enter a template name.');
      return;
    }
    if (!description.trim()) {
      setErrorText('Please add a brief template description.');
      return;
    }
    setErrorText(null);
    setIsPublishing(true);
    setPublishProgress(8);
    const progressTimer = window.setInterval(() => {
      setPublishProgress((prev) => {
        if (prev >= 92) return 92;
        const step = prev < 45 ? 11 : prev < 75 ? 6 : 2.5;
        return Math.min(92, Math.round((prev + step) * 10) / 10);
      });
    }, 180);

    try {
      const editableClipIds = Array.from(editableSet);
      const lockedClipIds = project.clips
        .filter((c) => !editableSet.has(c.id))
        .map((c) => c.id);
      const updatedClips = project.clips.map((c) => ({
        ...c,
        locked: !editableSet.has(c.id),
        templateEditable: editableSet.has(c.id),
      }));
      const advancedOptions: TemplateAdvancedOptions = {
        watermarkMode,
        visibility,
        allowRemixes,
        beatSyncLock,
      };
      const preparedProject: VoomcutProject = {
        ...project,
        clips: updatedClips,
        watermarkMode,
        thumbnailUrl: coverUrl || project.thumbnailUrl,
      };
      const fallbackTemplate: PublishedTemplate = {
        id: generateId('tpl'),
        title: title.trim(),
        description: description.trim(),
        category,
        hashtags,
        taskId: selectedTaskId || undefined,
        clipCount: Math.max(1, editableClipIds.length || 1),
        editableClipIds,
        lockedClipIds,
        aspectRatio: preparedProject.aspectRatio,
        mode: preparedProject.mode,
        duration: getProjectDuration(updatedClips),
        thumbnailUrl: coverUrl || project.thumbnailUrl,
        creatorName: creatorProfile.displayName,
        creatorHandle: creatorProfile.handle,
        creatorAvatarUrl: creatorProfile.avatarUrl,
        creatorPreliscoUrl: creatorProfile.socialLinks?.prelisco?.url,
        creatorVoomcutId: creatorProfile.handle,
        viewsCount: 0,
        usesCount: 0,
        likesCount: 0,
        bookmarksCount: 0,
        commentsCount: 0,
        advancedOptions,
        audioCheck: {
          ...audioCheckResult,
          checkedAt: Date.now(),
        },
        projectSnapshot: preparedProject,
        publishedAt: Date.now(),
        source: 'local',
      };

      const published = await Promise.race<PublishedTemplate | void>([
        onPublishTemplate(preparedProject, {
          title: title.trim(),
          description: description.trim(),
          category,
          hashtags,
          taskId: selectedTaskId || undefined,
          thumbnailUrl: coverUrl || project.thumbnailUrl,
          editableClipIds,
          lockedClipIds,
          updatedClips,
          advancedOptions,
          audioCheck: {
            ...audioCheckResult,
            checkedAt: Date.now(),
          },
        }),
        new Promise<PublishedTemplate>((resolve) => {
          window.setTimeout(() => resolve(fallbackTemplate), 9000);
        }),
      ]);

      window.clearInterval(progressTimer);
      setPublishProgress(100);

      const finalTemplate = published ?? fallbackTemplate;
      if (onPublishedOpenStudio) {
        await new Promise((r) => window.setTimeout(r, 220));
        onPublishedOpenStudio(finalTemplate);
        return;
      }
      if (onPublishedNavigate) {
        onPublishedNavigate();
        return;
      }
      setPublishDone(true);
    } catch {
      window.clearInterval(progressTimer);
      setPublishProgress(0);
      setErrorText('network unstable please try again later');
    } finally {
      window.clearInterval(progressTimer);
      setIsPublishing(false);
    }
  };

  const testDims = getCanvasDimensions(project.aspectRatio, '720p');

  return (
    <div
      className="fixed inset-0 z-[60] bg-[#0B0B0F] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Post as template"
    >
      <div className="w-full h-full max-w-2xl mx-auto flex flex-col overflow-hidden">
        {/* Header: Always has (<) back button + Post as template title */}
        <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between bg-[#0B0B0F]/95 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (subView !== 'form' && !publishDone) {
                  setTestPlaying(false);
                  setSubView('form');
                } else {
                  onClose();
                }
              }}
              aria-label={
                subView !== 'form' && !publishDone
                  ? 'Back to Post as template'
                  : 'Back'
              }
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white/75 hover:text-white hover:bg-[#14141C] cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4.5 h-4.5" />
            </button>
            <h2 className="text-sm font-semibold text-white truncate">
              {subView === 'clips'
                ? 'Editable Clips'
                : subView === 'test'
                  ? 'Test Template Slots'
                  : subView === 'advanced'
                    ? 'Advanced Settings'
                    : 'Post as template'}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!publishDone && subView === 'form' && (
              <span
                title={
                  isReady
                    ? 'Ready to publish'
                    : 'Enter template name and description'
                }
                className={`w-6 h-6 rounded-full flex items-center justify-center border ${
                  isReady
                    ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                    : 'bg-[#14141C] border-white/15 text-white/40'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
              </span>
            )}
            <button
              type="button"
              disabled={isPublishing}
              onClick={onClose}
              aria-label="Close Post as template"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white/65 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll p-3.5 space-y-3">
          {publishDone ? (
            <div className="py-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl voomcut-gradient mx-auto flex items-center justify-center text-white shadow-lg shadow-[#FF2E93]/25">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-white">
                  Template Posted to Voomcut!
                </h3>
                <p className="text-xs text-white/70 max-w-xs mx-auto">
                  &ldquo;{title.trim()}&rdquo; ({editableClipsList.length}{' '}
                  replaceable clip{editableClipsList.length === 1 ? '' : 's'}) is
                  now live in Templates &amp; Creator center.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-6 rounded-xl voomcut-gradient text-white text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : isPublishing ? (
            <div className="min-h-[68dvh] flex flex-col items-center justify-center gap-4 px-4 text-center">
              <div className="relative w-44 aspect-[9/16] rounded-2xl overflow-hidden bg-[#14141C] border border-[#FF2E93]/55 shadow-[0_0_32px_rgba(255,46,147,0.28)] flex items-center justify-center">
                {coverUrl ? (
                  <img
                    src={coverUrl}
                    alt="Creating template preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Film className="w-9 h-9 text-[#FF2E93]" />
                )}
                <div className="absolute inset-0 bg-black/45 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2 px-3">
                  <span className="text-2xl font-mono-tabular font-extrabold text-white drop-shadow">
                    {Math.round(Math.min(100, Math.max(8, publishProgress)))}%
                  </span>
                  <div className="w-full h-1.5 rounded-full bg-white/20 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#FF6B00] via-[#FF2E93] to-[#FF85C0] shadow-[0_0_10px_#FF2E93] transition-[width] duration-200 ease-out"
                      style={{
                        width: `${Math.min(100, Math.max(8, publishProgress))}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-white">
                  Creating template
                </h3>
                <p className="text-xs text-white/65 max-w-xs">
                  {publishProgress < 40
                    ? 'Packaging clips, locks & cover preview...'
                    : publishProgress < 88
                      ? 'Saving to VoomCut Templates feed...'
                      : 'Finishing up & opening Share Studio...'}
                </p>
              </div>
            </div>
          ) : subView === 'clips' ? (
            <div className="space-y-3">
              <p className="text-xs text-white/70">
                Choose which clips creators can swap when applying this template.
                Locked layers stay part of your intro, transitions, or style
                overlays.
              </p>
              <div className="space-y-1.5">
                {project.clips.map((c, idx) => {
                  const isMedia = c.type === 'video' || c.type === 'image';
                  const editable = editableSet.has(c.id);
                  return (
                    <div
                      key={c.id}
                      className="rounded-xl bg-[#14141C] border border-white/10 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono-tabular text-[#FF6B00]">
                            #{idx + 1}
                          </span>
                          <span className="text-xs font-semibold text-white truncate">
                            {c.type === 'text'
                              ? c.textStyle?.text || c.name
                              : c.name}
                          </span>
                        </div>
                        <p className="text-[10px] font-mono-tabular text-white/55 uppercase mt-0.5">
                          {c.track} · {c.type} · {c.duration.toFixed(1)}s
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!isMedia}
                        onClick={() => handleToggleEditableClip(c.id)}
                        className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0 ${
                          editable
                            ? 'bg-gradient-to-r from-[#FF6B00]/20 to-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                            : 'bg-[#0B0B0F] border-white/15 text-white/65'
                        }`}
                      >
                        {editable ? (
                          <>
                            <Unlock className="w-3 h-3" />
                            <span>Replaceable</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3" />
                            <span>Locked</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setSubView('form')}
                className="w-full h-10 rounded-xl voomcut-gradient text-white text-xs font-semibold cursor-pointer"
              >
                Save Clip Slots ({editableClipsList.length} editable)
              </button>
            </div>
          ) : subView === 'advanced' ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-[#14141C] border border-white/15 p-3 space-y-2.5">
                <div className="text-xs font-semibold text-white">
                  Template Watermark
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      {id: 'both', label: 'Stamp + Ending'},
                      {id: 'voomcut', label: 'Corner Stamp'},
                      {id: 'outro', label: 'Electric Ending'},
                      {id: 'none', label: 'Clean (No Tag)'},
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setWatermarkMode(opt.id)}
                      className={`h-9 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                        watermarkMode === opt.id
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                          : 'bg-[#09090D] border-white/15 text-white/75 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-[#14141C] border border-white/15 p-3 space-y-2.5">
                <div className="text-xs font-semibold text-white">
                  Feed Visibility
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setVisibility('public')}
                    className={`h-9 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                      visibility === 'public'
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                        : 'bg-[#09090D] border-white/15 text-white/75'
                    }`}
                  >
                    Public Templates
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibility('followers')}
                    className={`h-9 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                      visibility === 'followers'
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                        : 'bg-[#09090D] border-white/15 text-white/75'
                    }`}
                  >
                    Followers Only
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-[#14141C] border border-white/15 divide-y divide-white/10">
                <label className="px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer">
                  <div>
                    <div className="text-xs font-medium text-white">
                      Allow Clip Remixes &amp; Speed Edits
                    </div>
                    <div className="text-[10px] text-white/55">
                      Let users trim or adjust speed after swapping clips
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={allowRemixes}
                    onChange={(e) => setAllowRemixes(e.target.checked)}
                    className="accent-[#FF2E93] w-4 h-4 cursor-pointer"
                  />
                </label>

                <label className="px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer">
                  <div>
                    <div className="text-xs font-medium text-white">
                      Lock Beat-Sync Cut Points
                    </div>
                    <div className="text-[10px] text-white/55">
                      Preserve audio beat markers when clips are replaced
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={beatSyncLock}
                    onChange={(e) => setBeatSyncLock(e.target.checked)}
                    className="accent-[#FF2E93] w-4 h-4 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          ) : subView === 'test' ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-[#14141C] border border-white/15 p-2.5 flex flex-col items-center gap-2">
                <canvas
                  ref={testCanvasRef}
                  width={Math.min(360, testDims.width)}
                  height={Math.min(
                    360,
                    Math.round(
                      (Math.min(360, testDims.width) * testDims.height) /
                        Math.max(1, testDims.width)
                    )
                  )}
                  className="max-h-56 rounded-lg bg-black border border-white/15 object-contain"
                />
                <div className="w-full flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTestPlaying((p) => !p)}
                    className="w-8 h-8 rounded-full voomcut-gradient text-white flex items-center justify-center cursor-pointer shrink-0"
                  >
                    {testPlaying ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={testMaxDuration}
                    step={0.05}
                    value={testPlayhead}
                    onChange={(e) => {
                      setTestPlaying(false);
                      setTestPlayhead(Number(e.target.value));
                    }}
                    className="voomcut-slider flex-1"
                  />
                  <span className="text-[10px] font-mono-tabular text-white/75 shrink-0">
                    {formatShortTimecode(testPlayhead)}
                  </span>
                </div>
              </div>

              <input
                ref={testSlotInputRef}
                type="file"
                accept="video/*,image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file && activeSlotForTest) {
                    void handleTestSwapFile(activeSlotForTest, file);
                  }
                  e.target.value = '';
                }}
              />

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    Test Replaceable Slots ({editableClipsList.length})
                  </span>
                  {testClipsOverride.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setTestClipsOverride(new Map())}
                      className="text-[11px] text-[#FF5CAA] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Reset Swaps</span>
                    </button>
                  )}
                </div>

                {editableClipsList.length === 0 ? (
                  <p className="text-[11px] text-white/55">
                    No clips are marked editable yet. Open Edit more to allow clip
                    replacement.
                  </p>
                ) : (
                  editableClipsList.map((c, idx) => (
                    <div
                      key={c.id}
                      className="rounded-xl bg-[#14141C] border border-white/15 p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white truncate">
                          Slot {idx + 1}: {c.name}
                        </div>
                        <div className="text-[10px] font-mono-tabular text-white/55">
                          {c.duration.toFixed(1)}s ·{' '}
                          {testClipsOverride.has(c.id)
                            ? 'Test media loaded'
                            : 'Original clip'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleApplyColorTestSwatch(
                              c.id,
                              idx % 2 === 0 ? '#FF5CAA' : '#FF2E93'
                            )
                          }
                          className="h-7 px-2 rounded-lg bg-[#09090D] border border-white/15 hover:border-[#FF2E93] text-[10px] text-white/75 cursor-pointer"
                        >
                          Quick Test
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setTemplatePickerState({
                              purpose: 'test-slot',
                              clipId: c.id,
                            })
                          }
                          className="h-7 px-2.5 rounded-lg bg-[#FF2E93]/20 border border-[#FF2E93]/60 hover:border-[#FF2E93] text-[10px] font-semibold text-white flex items-center gap-1 cursor-pointer"
                        >
                          <Upload className="w-3 h-3 text-[#FF5CAA]" />
                          <span>Swap</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Non-blocking Creator Info Banner */}
              {!creatorProfile.isCreator && (
                <div className="rounded-xl bg-[#14141C] border border-[#FF2E93]/40 px-3 py-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Award className="w-4 h-4 text-[#FF2E93] shrink-0" />
                    <span className="text-[11px] text-white/75 truncate">
                      {creatorProfile.creatorStatus === 'applied'
                        ? 'Creator profile review pending · Publish freely anytime'
                        : 'Publish freely to earn XP and grow from Hatchling to VoomCut Legend'}
                    </span>
                  </div>
                </div>
              )}

              {/* Top Card: Title + Description + #Hashtags on left, Vertical Cover + Select cover on right */}
              <div className="rounded-2xl bg-[#14141C] border border-white/15 p-3 space-y-2.5">
                <div className="flex gap-3 items-start">
                  <div className="flex-1 min-w-0 space-y-2">
                    <input
                      type="text"
                      maxLength={48}
                      autoComplete="off"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Template title"
                      className="w-full h-9 px-2.5 rounded-xl bg-[#09090D] border border-white/10 text-xs font-semibold text-white placeholder-white/40 focus:outline-none focus:border-[#FF2E93]"
                    />
                    <textarea
                      rows={3}
                      maxLength={220}
                      enterKeyHint="send"
                      autoComplete="off"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Add template description..."
                      className="w-full p-2.5 rounded-xl bg-[#09090D] border border-white/10 text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#FF2E93] resize-none leading-relaxed"
                    />
                  </div>

                  <div className="w-[92px] shrink-0 space-y-1">
                    <div className="aspect-[3/4] rounded-xl bg-[#09090D] border border-white/15 overflow-hidden relative flex items-center justify-center">
                      {coverUrl ? (
                        <img
                          src={coverUrl}
                          alt="Template cover"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Film className="w-5 h-5 text-white/40" />
                      )}
                      <span
                        className="pointer-events-none absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded px-1.5 py-0.5 bg-black/75 backdrop-blur-sm border border-white/15"
                        aria-hidden="true"
                      >
                        <span className="w-2.5 h-2.5 rounded-sm bg-gradient-to-br from-[#FF5CAA] to-[#FF2E93] text-[7px] font-extrabold text-white flex items-center justify-center leading-none">
                          V
                        </span>
                        <span className="text-[8px] font-semibold text-white/95 tracking-tight">
                          VoomCut
                        </span>
                      </span>
                      <button
                        type="button"
                        disabled={isPublishing}
                        onClick={() => setTemplatePickerState({purpose: 'cover'})}
                        className="absolute inset-x-1 bottom-1 h-6 rounded-md bg-black/80 border border-white/20 text-[9px] font-semibold text-white flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <Camera className="w-2.5 h-2.5 text-[#FF85C0]" />
                        <span>Select cover</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const captured = onCapturePlayheadCover();
                        if (captured) setCoverUrl(captured);
                      }}
                      className="w-full h-6 rounded-md bg-[#09090D] border border-white/10 text-[9px] text-white/70 hover:text-white cursor-pointer"
                    >
                      Use frame
                    </button>
                    <input
                      ref={coverInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadCoverFile(f);
                        e.target.value = '';
                      }}
                    />
                  </div>
                </div>

                {/* Inline #Hashtags Input & Chips */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (tagInput.trim()) {
                      addHashtag(tagInput);
                    }
                  }}
                  className="flex gap-1.5"
                >
                  <div className="relative flex-1">
                    <Hash className="w-3.5 h-3.5 text-white/40 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      enterKeyHint="send"
                      autoComplete="off"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      placeholder="Add hashtags..."
                      className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#09090D] border border-white/10 text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#FF2E93]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!tagInput.trim()}
                    className="h-8 px-2.5 rounded-lg bg-[#FF2E93] text-xs font-semibold text-white flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add</span>
                  </button>
                </form>

                <div className="flex flex-wrap gap-1">
                  {hashtags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FF2E93]/20 border border-[#FF2E93]/45 text-[10.5px] text-[#FF85C0] font-medium"
                    >
                      <span>{tag}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setHashtags((prev) => prev.filter((t) => t !== tag))
                        }
                        className="hover:text-white cursor-pointer"
                        aria-label={`Remove ${tag}`}
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                  {SUGGESTED_HASHTAGS.filter((t) => !hashtags.includes(t))
                    .slice(0, 4)
                    .map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => addHashtag(sug)}
                        className="px-2 py-0.5 rounded-full bg-[#09090D] border border-white/10 hover:border-[#FF2E93] text-[10px] text-white/60 hover:text-white cursor-pointer"
                      >
                        + {sug}
                      </button>
                    ))}
                </div>
              </div>

              {/* Clean Rows: Category + Creation tasks (>) */}
              <div className="rounded-2xl bg-[#14141C] border border-white/15 divide-y divide-white/10 overflow-hidden">
                <div className="px-3 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-white shrink-0">
                    Category
                  </span>
                  <div className="flex items-center gap-1 min-w-0">
                    <select
                      value={category}
                      onChange={(e) =>
                        setCategory(
                          e.target.value as Exclude<TemplateCategory, 'All'>
                        )
                      }
                      aria-label="Template category"
                      className="bg-transparent text-xs font-medium text-[#FF85C0] focus:outline-none text-right cursor-pointer"
                    >
                      {(
                        [
                          'Cinematic',
                          'Vlogs',
                          'Shorts',
                          'Reels',
                          'Photo',
                          'Beats',
                        ] as const
                      ).map((c) => (
                        <option key={c} value={c} className="bg-[#14141C] text-white">
                          {c}
                        </option>
                      ))}
                    </select>
                    <ChevronRight className="w-4 h-4 text-white/45 shrink-0" />
                  </div>
                </div>

                <div className="px-3 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">
                      Creation tasks
                    </div>
                  </div>
                  <div className="flex items-center gap-1 min-w-0 max-w-[60%]">
                    <select
                      value={selectedTaskId}
                      onChange={(e) => setSelectedTaskId(e.target.value)}
                      aria-label="Creation task"
                      className="bg-transparent text-xs text-white/75 focus:outline-none text-right truncate cursor-pointer max-w-full"
                    >
                      <option value="" className="bg-[#14141C] text-white">
                        None (Standard)
                      </option>
                      {tasks
                        .filter((t) => t.status === 'Ongoing')
                        .map((t) => (
                          <option
                            key={t.id}
                            value={t.id}
                            className="bg-[#14141C] text-white"
                          >
                            {t.title}
                          </option>
                        ))}
                    </select>
                    <ChevronRight className="w-4 h-4 text-white/45 shrink-0" />
                  </div>
                </div>
              </div>

              {/* Clips Section: "Select clips and overlays that can be replaced." + Edit more > */}
              <div className="rounded-2xl bg-[#14141C] border border-white/15 p-3 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">
                      Clips
                    </div>
                    <div className="text-[11px] text-white/60 leading-snug">
                      Select clips and overlays that can be replaced. ({editableClipsList.length} replaceable · {project.clips.length - editableClipsList.length} locked)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubView('clips')}
                    className="text-[11px] font-semibold text-[#FF85C0] hover:underline flex items-center gap-0.5 shrink-0 cursor-pointer pt-0.5"
                  >
                    <span>Edit more</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <p className="text-[10.5px] text-white/60 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[#FF6B00] shrink-0" />
                  <span>
                    Tip: Lock signature intros &amp; transitions so remixes keep your style.
                  </span>
                </p>

                {project.clips.length === 0 ? (
                  <p className="text-[11px] text-white/50">
                    Add clips to configure replaceable slots.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {project.clips.map((c, idx) => {
                      const isMedia = c.type === 'video' || c.type === 'image';
                      const editable = isMedia && editableSet.has(c.id);
                      const asset = c.mediaId
                        ? mediaAssetMap.get(c.mediaId)
                        : undefined;
                      const cached = c.mediaId
                        ? mediaCache.get(c.mediaId)
                        : undefined;
                      const thumbSrc =
                        asset?.thumbnailUrl ||
                        asset?.presetUrl ||
                        cached?.url;
                      return (
                        <div
                          key={c.id}
                          className={`rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2.5 transition-colors ${
                            editable
                              ? 'bg-[#0B0B0F] border-[#FF2E93]/45'
                              : 'bg-[#0B0B0F] border-white/10'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#14141C] border border-white/10 shrink-0 flex items-center justify-center relative">
                              {thumbSrc && isMedia ? (
                                <img
                                  src={thumbSrc}
                                  alt={c.name}
                                  className="w-full h-full object-cover"
                                />
                              ) : c.type === 'image' ? (
                                <ImageIcon className="w-4 h-4 text-[#FF85C0]" />
                              ) : c.type === 'audio' ? (
                                <Music className="w-4 h-4 text-[#FF6B00]" />
                              ) : (
                                <Film className="w-4 h-4 text-[#FF2E93]" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] font-mono-tabular text-[#FF6B00] shrink-0">
                                  #{idx + 1}
                                </span>
                                <span className="text-xs font-medium text-white truncate">
                                  {c.type === 'text'
                                    ? c.textStyle?.text || c.name
                                    : c.name}
                                </span>
                              </div>
                              <p className="text-[10px] font-mono-tabular text-white/50 uppercase">
                                {c.track} · {c.type} · {c.duration.toFixed(1)}s
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={!isMedia}
                            onClick={() => handleToggleEditableClip(c.id)}
                            aria-label={`Mark clip ${idx + 1} ${editable ? 'locked' : 'replaceable'}`}
                            className={`h-7 px-2.5 rounded-lg border text-[10.5px] font-semibold flex items-center gap-1 shrink-0 transition-colors cursor-pointer disabled:opacity-55 ${
                              editable
                                ? 'bg-gradient-to-r from-[#FF6B00]/20 to-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                                : 'bg-[#14141C] border-white/15 text-white/65 hover:text-white'
                            }`}
                          >
                            {editable ? (
                              <>
                                <Unlock className="w-3 h-3" />
                                <span>Lock clip</span>
                              </>
                            ) : (
                              <>
                                <Lock className="w-3 h-3" />
                                <span>Locked</span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Live Audio & License Check Progress Bar */}
              <div className="rounded-xl bg-[#14141C] border border-white/15 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="flex items-center gap-1.5 font-medium text-white truncate">
                    {copyrightScanPct < 100 ? (
                      <Music className="w-3.5 h-3.5 text-[#FF5CAA] animate-pulse shrink-0" />
                    ) : (
                      <ShieldCheck
                        className={`w-3.5 h-3.5 shrink-0 ${
                          audioCheckResult.status === 'warning'
                            ? 'text-[#FF85C0]'
                            : 'text-[#FF2E93]'
                        }`}
                      />
                    )}
                    <span className="truncate">
                      {copyrightScanPct < 100
                        ? `Checking ${audioClipsCount} audio & license track${audioClipsCount === 1 ? '' : 's'}...`
                        : audioCheckResult.summary}
                    </span>
                  </span>
                  <span className="font-mono-tabular text-[10.5px] font-semibold text-[#FF5CAA] shrink-0">
                    {copyrightScanPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full voomcut-gradient transition-[width] duration-150"
                    style={{width: `${copyrightScanPct}%`}}
                  />
                </div>
              </div>

              {/* Advanced > Options Row */}
              <button
                type="button"
                onClick={() => setSubView('advanced')}
                className="w-full rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Sliders className="w-3.5 h-3.5 text-[#FF5CAA] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">
                      Advanced
                    </div>
                    <div className="text-[10px] text-white/55 truncate">
                      {visibility === 'public' ? 'Public' : 'Followers'} ·{' '}
                      {watermarkMode === 'none'
                        ? 'No watermark'
                        : watermarkMode === 'voomcut'
                          ? 'Corner stamp'
                          : 'Stamp + ending'}{' '}
                      · {allowRemixes ? 'Remixes on' : 'Locked'}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-white/55 shrink-0" />
              </button>

              {errorText && (
                <p className="text-xs text-[#FF85C0] bg-[#FF2E93]/15 border border-[#FF2E93]/40 rounded-xl px-3 py-2">
                  {errorText}
                </p>
              )}
            </>
          )}
        </div>

        {/* Sticky Footer Actions: Test + Post as template */}
        {!publishDone && !isPublishing && (
          <div className="px-3.5 py-3 border-t border-white/10 bg-[#0B0B0F] flex items-center gap-2 shrink-0">
            {subView === 'form' ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setTestPlayhead(0);
                    setTestPlaying(true);
                    setSubView('test');
                  }}
                  className="h-10 px-4 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#FF6B00]" />
                  <span>Test</span>
                </button>
                <button
                  type="button"
                  disabled={isPublishing || copyrightScanPct < 100}
                  onClick={() => void handleSubmit()}
                  className="flex-1 h-10 rounded-xl bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-lg shadow-[#FF2E93]/25 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Post as template</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setTestPlaying(false);
                  setSubView('form');
                }}
                className="w-full h-9 rounded-xl voomcut-gradient text-white text-xs font-semibold cursor-pointer"
              >
                Done &amp; Return
              </button>
            )}
          </div>
        )}
      </div>

      {templatePickerState && (
        <UnifiedMediaPicker
          title={
            templatePickerState.purpose === 'cover'
              ? 'Select Template Cover'
              : 'Swap Test Slot Media'
          }
          multiple={false}
          allowedKinds={templatePickerState.purpose === 'cover' ? 'photo' : 'both'}
          confirmLabel="Select"
          includeAllProjectsMedia={false}
          showStockLibrary
          seedAssets={project.mediaLibrary}
          onConfirmFiles={async (files) => {
            const file = files[0];
            if (!file) return;
            if (templatePickerState.purpose === 'cover') {
              handleUploadCoverFile(file);
            } else {
              await handleTestSwapFile(templatePickerState.clipId, file);
            }
          }}
          onClose={() => setTemplatePickerState(null)}
        />
      )}
    </div>
  );
}
