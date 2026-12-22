import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {
  ArrowLeft,
  Download,
  Film,
  Loader2,
  Lock,
  Music2,
  Pause,
  Play,
  Share2,
  Type,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {Capacitor} from '@capacitor/core';
import {Directory, Filesystem} from '@capacitor/filesystem';
import type {
  AspectRatio,
  CreatorProfile,
  PublishedTemplate,
  TimelineClip,
} from '../types/editor';
import {getMediaBlob} from '../utils/db';
import {uploadSharedExportForPrelisco} from '../utils/supabaseData';
import {
  captureCrispImageThumbnail,
  captureCrispVideoThumbnail,
} from '../utils/videoThumb';
import {
  renderVoomcutOutroFrame,
  VOOMCUT_OUTRO_DURATION,
} from '../utils/watermark';
import {PostPublishStudioScreen} from './PostPublishStudioScreen';
import {UnifiedMediaPicker} from './UnifiedMediaPicker';

interface TemplateUsePreviewScreenProps {
  template: PublishedTemplate;
  initialFiles: File[];
  creatorProfile?: CreatorProfile;
  onOpenManageAccounts?: () => void;
  onClose: () => void;
}

interface PreviewSlot {
  id: string;
  clipId: string;
  index: number;
  name: string;
  kind: 'video' | 'image';
  duration: number;
  locked: boolean;
  url: string;
  thumbUrl?: string;
  isObjectUrl: boolean;
}

interface EditableTextItem {
  id: string;
  text: string;
  startTime: number;
  duration: number;
  color: string;
  fontSize: number;
  yPercent: number;
}

type BottomTab = 'clips' | 'audio' | 'text';
type ExportAction = 'save' | 'prelisco';

function detectFileKind(file: File): 'video' | 'image' {
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('image/')) return 'image';
  return /\.(mp4|mov|m4v|webm|mkv|avi|3gp|ogv)$/i.test(file.name)
    ? 'video'
    : 'image';
}

function formatTimeMMSS(sec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatBadgeSec(sec: number): string {
  const safe = Math.max(0.1, Number.isFinite(sec) ? sec : 1);
  return `${safe.toFixed(1)}s`;
}

function getExportDimensions(aspectRatio: AspectRatio): {
  width: number;
  height: number;
} {
  switch (aspectRatio) {
    case '16:9':
      return {width: 1280, height: 720};
    case '1:1':
      return {width: 720, height: 720};
    case '4:5':
      return {width: 720, height: 900};
    case '3:4':
      return {width: 720, height: 960};
    case '9:16':
    default:
      return {width: 720, height: 1280};
  }
}

function getAspectClass(aspectRatio: AspectRatio): string {
  switch (aspectRatio) {
    case '16:9':
      return 'aspect-video';
    case '1:1':
      return 'aspect-square';
    case '4:5':
      return 'aspect-[4/5]';
    case '3:4':
      return 'aspect-[3/4]';
    case '9:16':
    default:
      return 'aspect-[9/16]';
  }
}

function pickSupportedRecorderMime(): {mimeType: string; ext: string} {
  const candidates = [
    {mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4'},
    {mimeType: 'video/mp4', ext: 'mp4'},
    {mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm'},
    {mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm'},
    {mimeType: 'video/webm', ext: 'webm'},
  ];
  if (typeof MediaRecorder !== 'undefined') {
    for (const c of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
      } catch {
        // try next codec
      }
    }
  }
  return {mimeType: 'video/webm', ext: 'webm'};
}

function drawCoverImageOrVideo(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  destW: number,
  destH: number
): void {
  if (srcW <= 0 || srcH <= 0) return;
  const srcRatio = srcW / srcH;
  const destRatio = destW / destH;
  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;
  if (srcRatio > destRatio) {
    sw = srcH * destRatio;
    sx = (srcW - sw) / 2;
  } else {
    sh = srcW / destRatio;
    sy = (srcH - sh) / 2;
  }
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, destW, destH);
}

function drawFallbackBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  label: string
): void {
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#14141C');
  grad.addColorStop(0.55, '#1B1120');
  grad.addColorStop(1, '#0B0B0F');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.font = `700 ${Math.round(Math.min(width, height) * 0.045)}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 26), width / 2, height / 2);
}

function drawTextOverlaysOnCanvas(
  ctx: CanvasRenderingContext2D,
  items: EditableTextItem[],
  timeSec: number,
  width: number,
  height: number
): void {
  for (const item of items) {
    if (!item.text.trim()) continue;
    if (timeSec < item.startTime || timeSec > item.startTime + item.duration) {
      continue;
    }
    const fontSize = Math.max(
      20,
      Math.round((item.fontSize / 1080) * Math.min(width, height))
    );
    const y = (item.yPercent / 100) * height;
    ctx.save();
    ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 12;
    ctx.lineWidth = Math.max(2, fontSize * 0.08);
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';

    const lines = item.text.split('\n');
    const lineH = fontSize * 1.24;
    const startY = y - ((lines.length - 1) * lineH) / 2;
    lines.forEach((line, idx) => {
      const ly = startY + idx * lineH;
      ctx.strokeText(line, width / 2, ly);
      ctx.fillStyle = item.color || '#FFFFFF';
      ctx.fillText(line, width / 2, ly);
    });
    ctx.restore();
  }
}

function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function resolveClipLockSets(template: PublishedTemplate): {
  editableIdSet: Set<string> | null;
  lockedIdSet: Set<string> | null;
} {
  const rawSnapshot = template.projectSnapshot;
  const snapMeta = (
    rawSnapshot as typeof rawSnapshot & {
      templateMeta?: {
        editableClipIds?: string[];
        lockedClipIds?: string[];
      };
    }
  ).templateMeta;

  const rawEditableIds = Array.isArray(template.editableClipIds)
    ? template.editableClipIds
    : Array.isArray(snapMeta?.editableClipIds)
      ? snapMeta.editableClipIds
      : undefined;

  const rawLockedIds = Array.isArray(template.lockedClipIds)
    ? template.lockedClipIds
    : Array.isArray(snapMeta?.lockedClipIds)
      ? snapMeta.lockedClipIds
      : undefined;

  return {
    editableIdSet: rawEditableIds ? new Set(rawEditableIds) : null,
    lockedIdSet: rawLockedIds ? new Set(rawLockedIds) : null,
  };
}

function buildInitialVisualClips(template: PublishedTemplate): {
  clip: TimelineClip;
  locked: boolean;
}[] {
  const allClips = Array.isArray(template.projectSnapshot?.clips)
    ? template.projectSnapshot.clips
    : [];
  const {editableIdSet, lockedIdSet} = resolveClipLockSets(template);

  let visualClips = allClips
    .filter((c) => c.track === 'main' && (c.type === 'video' || c.type === 'image'))
    .sort((a, b) => a.startTime - b.startTime);

  if (visualClips.length === 0) {
    visualClips = allClips
      .filter((c) => c.type === 'video' || c.type === 'image')
      .sort((a, b) => a.startTime - b.startTime);
  }

  return visualClips.map((clip) => {
    const explicitlyLocked =
      Boolean(lockedIdSet?.has(clip.id)) ||
      (editableIdSet !== null && !editableIdSet.has(clip.id)) ||
      clip.templateEditable === false;
    const locked =
      lockedIdSet !== null || editableIdSet !== null
        ? explicitlyLocked
        : Boolean(clip.locked);
    return {clip, locked};
  });
}

function buildInitialTextItems(template: PublishedTemplate): EditableTextItem[] {
  const clips = Array.isArray(template.projectSnapshot?.clips)
    ? template.projectSnapshot.clips
    : [];
  return clips
    .filter((c) => c.type === 'text' && c.textStyle?.text)
    .sort((a, b) => a.startTime - b.startTime)
    .map((c) => ({
      id: c.id,
      text: c.textStyle?.text ?? '',
      startTime: Math.max(0, c.startTime),
      duration: Math.max(0.5, c.duration || 2.5),
      color: c.textStyle?.color || '#FFFFFF',
      fontSize: c.textStyle?.fontSize || 54,
      yPercent: Math.max(12, Math.min(88, 50 + (c.transform?.y ?? 25) * 0.45)),
    }));
}

export function TemplateUsePreviewScreen({
  template,
  initialFiles,
  creatorProfile,
  onOpenManageAccounts,
  onClose,
}: TemplateUsePreviewScreenProps) {
  const objectUrlsRef = useRef<string[]>([]);
  const mountedRef = useRef(true);

  const registerObjectUrl = useCallback((url: string) => {
    objectUrlsRef.current.push(url);
    return url;
  }, []);

  // Build ordered slots from template + incoming user-selected files
  const [slots, setSlots] = useState<PreviewSlot[]>(() => {
    const templateClips = buildInitialVisualClips(template);
    const assetMap = new Map(
      (template.projectSnapshot?.mediaLibrary ?? []).map((a) => [a.id, a])
    );

    if (templateClips.length === 0) {
      // Fallback: if template had no explicit visual clips, wrap selected files directly
      const fallbackFiles = initialFiles.length > 0 ? initialFiles : [];
      return fallbackFiles.map((file, idx) => {
        const url = URL.createObjectURL(file);
        objectUrlsRef.current.push(url);
        const kind = detectFileKind(file);
        return {
          id: `slot-${idx}-${file.name}`,
          clipId: `fallback-${idx}`,
          index: idx,
          name: file.name || `Clip ${idx + 1}`,
          kind,
          duration: kind === 'image' ? 3 : 4,
          locked: false,
          url,
          thumbUrl: kind === 'image' ? url : undefined,
          isObjectUrl: true,
        };
      });
    }

    let fileCursor = 0;
    return templateClips.map(({clip, locked}, idx) => {
      const asset = clip.mediaId ? assetMap.get(clip.mediaId) : undefined;
      let chosenFile: File | undefined;
      if (!locked && fileCursor < initialFiles.length) {
        chosenFile = initialFiles[fileCursor++];
      }

      if (chosenFile) {
        const url = URL.createObjectURL(chosenFile);
        objectUrlsRef.current.push(url);
        const kind = detectFileKind(chosenFile);
        return {
          id: `slot-${idx}-${clip.id}`,
          clipId: clip.id,
          index: idx,
          name: chosenFile.name || `Clip ${idx + 1}`,
          kind,
          duration: Math.max(0.8, Number(clip.duration) || 3),
          locked: false,
          url,
          thumbUrl: kind === 'image' ? url : undefined,
          isObjectUrl: true,
        };
      }

      const fallbackUrl =
        asset?.presetUrl ||
        asset?.thumbnailUrl ||
        template.previewVideoUrl ||
        template.thumbnailUrl ||
        '';
      const fallbackThumb =
        asset?.thumbnailUrl ||
        template.thumbnailUrl ||
        (clip.type === 'image' ? asset?.presetUrl : undefined);

      return {
        id: `slot-${idx}-${clip.id}`,
        clipId: clip.id,
        index: idx,
        name: clip.name || `Clip ${idx + 1}`,
        kind: clip.type === 'image' ? 'image' : 'video',
        duration: Math.max(0.8, Number(clip.duration) || 3),
        locked,
        url: fallbackUrl,
        thumbUrl: fallbackThumb,
        isObjectUrl: false,
      };
    });
  });

  // Hydrate missing IndexedDB blobs and crisp video thumbnails asynchronously
  useEffect(() => {
    mountedRef.current = true;
    const assetMap = new Map(
      (template.projectSnapshot?.mediaLibrary ?? []).map((a) => [a.id, a])
    );
    const clipMap = new Map(
      (template.projectSnapshot?.clips ?? []).map((c) => [c.id, c])
    );

    const hydrate = async () => {
      for (const slot of slots) {
        if (!mountedRef.current) return;
        let activeUrl = slot.url;

        // Try IndexedDB if template slot isn't replaced by an object URL and lacks direct URL
        if (!slot.isObjectUrl && !activeUrl) {
          const clip = clipMap.get(slot.clipId);
          const asset = clip?.mediaId ? assetMap.get(clip.mediaId) : undefined;
          if (asset?.id) {
            try {
              const blob = await getMediaBlob(asset.id);
              if (blob && mountedRef.current) {
                activeUrl = registerObjectUrl(URL.createObjectURL(blob));
              }
            } catch {
              // ignore missing local blob
            }
          }
        }

        if (activeUrl && !slot.thumbUrl) {
          try {
            if (slot.kind === 'video') {
              const info = await captureCrispVideoThumbnail(activeUrl, {
                maxEdge: 220,
                quality: 0.72,
              });
              if (!mountedRef.current) return;
              setSlots((prev) =>
                prev.map((s) =>
                  s.id === slot.id
                    ? {
                        ...s,
                        url: activeUrl,
                        thumbUrl: info.thumbnailUrl || s.thumbUrl,
                      }
                    : s
                )
              );
            } else {
              const info = await captureCrispImageThumbnail(activeUrl, {
                maxEdge: 220,
                quality: 0.72,
              });
              if (!mountedRef.current) return;
              setSlots((prev) =>
                prev.map((s) =>
                  s.id === slot.id
                    ? {
                        ...s,
                        url: activeUrl,
                        thumbUrl: info.thumbnailUrl || activeUrl,
                      }
                    : s
                )
              );
            }
          } catch {
            // keep slot without crash
          }
        } else if (activeUrl !== slot.url && mountedRef.current) {
          setSlots((prev) =>
            prev.map((s) => (s.id === slot.id ? {...s, url: activeUrl} : s))
          );
        }
      }
    };

    void hydrate();

    return () => {
      mountedRef.current = false;
    };
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Revoke all created object URLs on unmount
  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      for (const u of urls) {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // ignore revoke errors
        }
      }
    };
  }, []);

  // Audio state
  const defaultAudioLabel =
    template.audioInfo?.trackNames?.[0] ||
    (template.projectSnapshot?.clips?.find((c) => c.track === 'audio')?.name) ||
    'Original';
  const [audioLabel, setAudioLabel] = useState(defaultAudioLabel);
  const [audioUrl, setAudioUrl] = useState<string>(() => {
    const audioClip = template.projectSnapshot?.clips?.find(
      (c) => c.track === 'audio' && c.mediaId
    );
    const audioAsset = audioClip
      ? template.projectSnapshot?.mediaLibrary?.find(
          (a) => a.id === audioClip.mediaId
        )
      : undefined;
    return audioAsset?.presetUrl || template.previewVideoUrl || '';
  });
  const [audioMuted, setAudioMuted] = useState(false);
  const [audioVolume, setAudioVolume] = useState(0.9);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  // Editable text overlays
  const [textItems, setTextItems] = useState<EditableTextItem[]>(() =>
    buildInitialTextItems(template)
  );

  // UI & Playback state
  const [activeTab, setActiveTab] = useState<BottomTab>('clips');
  const [replaceSlotId, setReplaceSlotId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [showExportSheet, setShowExportSheet] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatusText, setExportStatusText] = useState('');
  const [exportError, setExportError] = useState<string | null>(null);
  const [tapBadge, setTapBadge] = useState<'play' | 'pause' | null>(null);
  const [readyToShare, setReadyToShare] = useState<{
    blob: Blob;
    url: string;
    filename: string;
    publicVideoUrl: string | null;
  } | null>(null);

  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const playTimeRef = useRef(0);
  const lastRafRef = useRef<number | null>(null);
  const exportAbortRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Build cumulative slot timeline ranges
  const slotRanges = useMemo(() => {
    let cursor = 0;
    return slots.map((slot) => {
      const start = cursor;
      const end = cursor + Math.max(0.5, slot.duration);
      cursor = end;
      return {slot, start, end};
    });
  }, [slots]);

  const totalDuration = useMemo(() => {
    const sum = slotRanges.reduce(
      (acc, r) => acc + (r.end - r.start),
      0
    );
    return Math.max(1, sum || template.duration || 5);
  }, [slotRanges, template.duration]);

  const activeRange = useMemo(() => {
    if (slotRanges.length === 0) return null;
    const found = slotRanges.find(
      (r) => currentTime >= r.start && currentTime < r.end
    );
    return found ?? slotRanges[slotRanges.length - 1];
  }, [slotRanges, currentTime]);

  const activeSlot = activeRange?.slot ?? null;
  const localSlotTime = activeRange
    ? Math.max(0, currentTime - activeRange.start)
    : 0;

  // Keep master clock running smoothly at 60fps when playing
  useEffect(() => {
    if (!isPlaying || showExportSheet || Boolean(replaceSlotId) || Boolean(readyToShare)) {
      lastRafRef.current = null;
      return;
    }

    let rafId = 0;
    const tick = (now: number) => {
      if (lastRafRef.current === null) {
        lastRafRef.current = now;
      }
      const deltaSec = Math.min(0.1, (now - lastRafRef.current) / 1000);
      lastRafRef.current = now;

      let next = playTimeRef.current + deltaSec;
      if (next >= totalDuration) {
        next = 0;
      }
      playTimeRef.current = next;
      setCurrentTime(next);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      lastRafRef.current = null;
    };
  }, [isPlaying, totalDuration, showExportSheet, replaceSlotId, readyToShare]);

  // Sync active video element playback cleanly
  useEffect(() => {
    const video = previewVideoRef.current;
    if (!video || !activeSlot || activeSlot.kind !== 'video') return;
    if (!activeSlot.url) return;

    const shouldPlay = isPlaying && !showExportSheet && !replaceSlotId && !readyToShare;
    if (Math.abs(video.currentTime - localSlotTime) > 0.35) {
      try {
        video.currentTime = Math.max(0, localSlotTime);
      } catch {
        // ignore seek before ready
      }
    }
    video.muted = Boolean(audioUrl) || audioMuted;
    video.volume = audioMuted ? 0 : audioVolume;

    if (shouldPlay) {
      void video.play().catch(() => {
        video.muted = true;
        void video.play().catch(() => undefined);
      });
    } else {
      video.pause();
    }
  }, [
    activeSlot?.id,
    activeSlot?.kind,
    activeSlot?.url,
    isPlaying,
    showExportSheet,
    replaceSlotId,
    readyToShare,
    audioUrl,
    audioMuted,
    audioVolume,
    localSlotTime,
  ]);

  // Sync background audio track
  useEffect(() => {
    const audio = audioElRef.current;
    if (!audio || !audioUrl) return;
    audio.muted = audioMuted;
    audio.volume = audioMuted ? 0 : audioVolume;

    const shouldPlay = isPlaying && !showExportSheet && !replaceSlotId && !readyToShare;
    if (Math.abs(audio.currentTime - currentTime) > 0.45) {
      try {
        audio.currentTime = Math.max(0, currentTime);
      } catch {
        // ignore seek error before load
      }
    }
    if (shouldPlay) {
      void audio.play().catch(() => undefined);
    } else {
      audio.pause();
    }
  }, [audioUrl, audioMuted, audioVolume, isPlaying, showExportSheet, replaceSlotId, readyToShare, currentTime]);

  const handleTogglePlay = () => {
    setIsPlaying((prev) => {
      const next = !prev;
      setTapBadge(next ? 'play' : 'pause');
      window.setTimeout(() => setTapBadge(null), 480);
      return next;
    });
  };

  const handleScrub = (e: ChangeEvent<HTMLInputElement>) => {
    const val = Math.max(0, Math.min(totalDuration, Number(e.target.value)));
    playTimeRef.current = val;
    setCurrentTime(val);
    if (audioElRef.current && audioUrl) {
      try {
        audioElRef.current.currentTime = val;
      } catch {
        // ignore
      }
    }
    if (previewVideoRef.current && activeRange) {
      try {
        previewVideoRef.current.currentTime = Math.max(0, val - activeRange.start);
      } catch {
        // ignore
      }
    }
  };

  const handleSlotTap = (slot: PreviewSlot) => {
    if (slot.locked) {
      showToast('This clip is locked by the creator');
      return;
    }
    setReplaceSlotId(slot.id);
  };

  const handleReplaceSlotConfirm = async (files: File[]) => {
    const file = files[0];
    const targetId = replaceSlotId;
    setReplaceSlotId(null);
    if (!file || !targetId) return;

    const url = registerObjectUrl(URL.createObjectURL(file));
    const kind = detectFileKind(file);

    setSlots((prev) =>
      prev.map((s) =>
        s.id === targetId
          ? {
              ...s,
              name: file.name || s.name,
              kind,
              url,
              thumbUrl: kind === 'image' ? url : undefined,
              isObjectUrl: true,
            }
          : s
      )
    );

    if (kind === 'video') {
      const info = await captureCrispVideoThumbnail(url, {
        maxEdge: 220,
        quality: 0.72,
      });
      if (mountedRef.current && info.thumbnailUrl) {
        setSlots((prev) =>
          prev.map((s) =>
            s.id === targetId ? {...s, thumbUrl: info.thumbnailUrl} : s
          )
        );
      }
    }
    showToast('Clip replaced');
  };

  const handleReplaceAudioFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const url = registerObjectUrl(URL.createObjectURL(file));
    setAudioUrl(url);
    setAudioLabel(file.name.replace(/\.[^/.]+$/, '').slice(0, 22) || 'Custom');
    setAudioMuted(false);
    showToast('Audio updated');
  };

  const handleCloseExportSheet = () => {
    if (isExporting) {
      exportAbortRef.current = true;
    }
    setShowExportSheet(false);
    setExportError(null);
    setExportProgress(0);
    setExportStatusText('');
  };

  // Real offscreen canvas export with animated 2.0s VoomCut VC ending watermark
  const runTemplateExport = useCallback(
    async (action: ExportAction) => {
      if (isExporting) return;
      exportAbortRef.current = false;
      setIsExporting(true);
      setExportError(null);
      setExportProgress(2);
      setExportStatusText('Preparing clips...');

      const {width, height} = getExportDimensions(template.aspectRatio || '9:16');
      const fps = 30;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setIsExporting(false);
        setExportError("Export couldn't finish. Please try again.");
        return;
      }

      const loadedVideos = new Map<string, HTMLVideoElement>();
      const loadedImages = new Map<string, HTMLImageElement>();
      let audioCtx: AudioContext | null = null;
      let audioSource: AudioBufferSourceNode | null = null;

      try {
        // Preload slot media elements cleanly
        for (let i = 0; i < slots.length; i++) {
          if (exportAbortRef.current) throw new Error('Cancelled');
          const slot = slots[i];
          if (!slot.url) continue;

          if (slot.kind === 'video') {
            const v = document.createElement('video');
            v.playsInline = true;
            v.muted = true;
            v.preload = 'auto';
            if (!slot.url.startsWith('blob:') && !slot.url.startsWith('data:')) {
              v.crossOrigin = 'anonymous';
            }
            v.src = slot.url;
            await new Promise<void>((resolve) => {
              const t = window.setTimeout(resolve, 3500);
              v.onloadeddata = () => {
                window.clearTimeout(t);
                resolve();
              };
              v.onerror = () => {
                window.clearTimeout(t);
                resolve();
              };
            });
            loadedVideos.set(slot.id, v);
          } else {
            const img = new Image();
            if (!slot.url.startsWith('blob:') && !slot.url.startsWith('data:')) {
              img.crossOrigin = 'anonymous';
            }
            await new Promise<void>((resolve) => {
              const t = window.setTimeout(resolve, 3000);
              img.onload = () => {
                window.clearTimeout(t);
                resolve();
              };
              img.onerror = () => {
                window.clearTimeout(t);
                resolve();
              };
              img.src = slot.url;
            });
            loadedImages.set(slot.id, img);
          }
          setExportProgress(Math.round(5 + ((i + 1) / Math.max(1, slots.length)) * 12));
        }

        const stream = canvas.captureStream(fps);

        // Attach audio stream cleanly if unmuted & CORS permits
        if (!audioMuted && audioUrl) {
          try {
            const res = await fetch(audioUrl);
            if (res.ok) {
              const arr = await res.arrayBuffer();
              const AudioCtx =
                window.AudioContext ||
                (window as typeof window & {webkitAudioContext?: typeof AudioContext})
                  .webkitAudioContext;
              if (AudioCtx) {
                audioCtx = new AudioCtx();
                const buffer = await audioCtx.decodeAudioData(arr);
                const dest = audioCtx.createMediaStreamDestination();
                const gain = audioCtx.createGain();
                gain.gain.value = audioVolume;
                audioSource = audioCtx.createBufferSource();
                audioSource.buffer = buffer;
                audioSource.loop = true;
                audioSource.connect(gain);
                gain.connect(dest);
                const track = dest.stream.getAudioTracks()[0];
                if (track) stream.addTrack(track);
              }
            }
          } catch {
            // Skip audio mix quietly if blocked by CORS
          }
        }

        const {mimeType, ext} = pickSupportedRecorderMime();
        const recorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: 3_500_000,
        });
        const chunks: Blob[] = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };

        const donePromise = new Promise<Blob>((resolve, reject) => {
          const stopFallback = window.setTimeout(() => {
            resolve(new Blob(chunks, {type: mimeType.split(';')[0] || 'video/webm'}));
          }, 120000);
          recorder.onstop = () => {
            window.clearTimeout(stopFallback);
            resolve(new Blob(chunks, {type: mimeType.split(';')[0] || 'video/webm'}));
          };
          recorder.onerror = () => {
            window.clearTimeout(stopFallback);
            reject(new Error('Recorder failed'));
          };
        });

        setExportStatusText('Rendering video & ending watermark...');
        recorder.start(100);
        if (audioSource && audioCtx) {
          try {
            audioSource.start(0);
          } catch {
            // ignore
          }
        }

        const exportTotal = totalDuration + VOOMCUT_OUTRO_DURATION;
        const startWall = performance.now();
        let activeVideoId: string | null = null;

        await new Promise<void>((resolve, reject) => {
          const step = () => {
            if (exportAbortRef.current) {
              reject(new Error('Cancelled'));
              return;
            }
            const elapsed = (performance.now() - startWall) / 1000;
            if (elapsed >= exportTotal) {
              resolve();
              return;
            }

            if (elapsed < totalDuration) {
              const range =
                slotRanges.find((r) => elapsed >= r.start && elapsed < r.end) ??
                slotRanges[slotRanges.length - 1];
              const slot = range?.slot;
              ctx.fillStyle = '#0B0B0F';
              ctx.fillRect(0, 0, width, height);

              if (slot) {
                if (slot.kind === 'video') {
                  const vid = loadedVideos.get(slot.id);
                  if (activeVideoId && activeVideoId !== slot.id) {
                    loadedVideos.get(activeVideoId)?.pause();
                  }
                  if (vid) {
                    if (activeVideoId !== slot.id) {
                      activeVideoId = slot.id;
                      try {
                        vid.currentTime = 0;
                      } catch {
                        // ignore
                      }
                      void vid.play().catch(() => undefined);
                    }
                    if (vid.readyState >= 2 && vid.videoWidth > 0) {
                      try {
                        drawCoverImageOrVideo(
                          ctx,
                          vid,
                          vid.videoWidth,
                          vid.videoHeight,
                          width,
                          height
                        );
                      } catch {
                        drawFallbackBackdrop(ctx, width, height, slot.name);
                      }
                    } else {
                      drawFallbackBackdrop(ctx, width, height, slot.name);
                    }
                  } else {
                    drawFallbackBackdrop(ctx, width, height, slot.name);
                  }
                } else {
                  if (activeVideoId) {
                    loadedVideos.get(activeVideoId)?.pause();
                    activeVideoId = null;
                  }
                  const img = loadedImages.get(slot.id);
                  if (img && img.naturalWidth > 0) {
                    try {
                      drawCoverImageOrVideo(
                        ctx,
                        img,
                        img.naturalWidth,
                        img.naturalHeight,
                        width,
                        height
                      );
                    } catch {
                      drawFallbackBackdrop(ctx, width, height, slot.name);
                    }
                  } else {
                    drawFallbackBackdrop(ctx, width, height, slot.name);
                  }
                }
              }

              drawTextOverlaysOnCanvas(ctx, textItems, elapsed, width, height);
            } else {
              // Pause last clip video and render the 2.0s animated VoomCut VC ending watermark
              if (activeVideoId) {
                loadedVideos.get(activeVideoId)?.pause();
                activeVideoId = null;
              }
              if (audioSource) {
                try {
                  audioSource.stop();
                } catch {
                  // ignore
                }
                audioSource = null;
              }
              const outroSec = elapsed - totalDuration;
              renderVoomcutOutroFrame(ctx, width, height, outroSec);
            }

            setExportProgress(
              Math.min(97, Math.round(18 + (elapsed / exportTotal) * 79))
            );
            window.requestAnimationFrame(step);
          };
          window.requestAnimationFrame(step);
        });

        try {
          recorder.stop();
        } catch {
          // already stopped
        }
        // Guard against MediaRecorder.onstop hanging in restricted mobile webviews
        const blob = await Promise.race([
          donePromise,
          new Promise<Blob>((resolve) => {
            window.setTimeout(() => {
              resolve(new Blob(chunks, {type: mimeType.split(';')[0] || 'video/webm'}));
            }, 2500);
          }),
        ]);
        const safeName = (template.title || 'voomcut-template')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 32);
        const filename = `${safeName || 'voomcut-edit'}.${ext}`;

        // Save a local copy to the device immediately
        if (Capacitor.isNativePlatform()) {
          try {
            const base64Data = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onloadend = () => {
                const res = typeof reader.result === 'string' ? reader.result : '';
                const comma = res.indexOf(',');
                resolve(comma >= 0 ? res.slice(comma + 1) : res);
              };
              reader.onerror = () => reject(reader.error);
              reader.readAsDataURL(blob);
            });
            await Filesystem.writeFile({
              path: filename,
              data: base64Data,
              directory: Directory.Cache,
            });
          } catch {
            triggerFileDownload(blob, filename);
          }
        } else {
          triggerFileDownload(blob, filename);
        }

        if (action === 'prelisco') {
          setExportProgress(98);
          setExportStatusText('Preparing share...');

          const creatorHandle = (() => {
            if (template.creatorHandle) {
              return template.creatorHandle.startsWith('@')
                ? template.creatorHandle
                : `@${template.creatorHandle}`;
            }
            const clean = (template.creatorName || 'voomcut.creator')
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9_.]+/g, '');
            return `@${clean || 'voomcut.creator'}`;
          })();

          // Strict 8-second cap so Save & Share never hangs at 98%
          const publicVideoUrl = await Promise.race<string | null>([
            uploadSharedExportForPrelisco({
              blob,
              ext,
              templateId: template.id || '',
              templateTitle: template.title || 'VoomCut Edit',
              creatorHandle,
              durationSec: totalDuration + VOOMCUT_OUTRO_DURATION,
              aspectRatio: template.aspectRatio || '9:16',
            }).catch(() => null),
            new Promise<null>((resolve) => {
              window.setTimeout(() => resolve(null), 8000);
            }),
          ]);

          // Jump cleanly 98% -> 100% and land immediately on Ready to share
          setExportProgress(100);
          setExportStatusText('Ready!');
          const previewObjectUrl = URL.createObjectURL(blob);
          setShowExportSheet(false);
          setExportProgress(0);
          setExportStatusText('');
          setReadyToShare({
            blob,
            url: previewObjectUrl,
            filename,
            publicVideoUrl,
          });
        } else {
          setExportProgress(100);
          setExportStatusText('Ready!');
          const previewObjectUrl = URL.createObjectURL(blob);
          setShowExportSheet(false);
          setExportProgress(0);
          setExportStatusText('');
          setReadyToShare({
            blob,
            url: previewObjectUrl,
            filename,
            publicVideoUrl: null,
          });
          showToast('Saved to device');
        }
      } catch (err) {
        if ((err as Error)?.message !== 'Cancelled') {
          setExportError('network unstable please try again later.');
        }
      } finally {
        loadedVideos.forEach((v) => {
          v.pause();
          v.removeAttribute('src');
        });
        if (audioSource) {
          try {
            audioSource.stop();
          } catch {
            // ignore
          }
        }
        if (audioCtx) {
          void audioCtx.close().catch(() => undefined);
        }
        setIsExporting(false);
      }
    },
    [
      isExporting,
      template.aspectRatio,
      template.title,
      template.id,
      template.creatorHandle,
      template.creatorName,
      slots,
      slotRanges,
      totalDuration,
      textItems,
      audioMuted,
      audioUrl,
      audioVolume,
      showToast,
    ]
  );

  // Active text overlays for live DOM preview
  const activeTexts = useMemo(
    () =>
      textItems.filter(
        (t) =>
          t.text.trim() &&
          currentTime >= t.startTime &&
          currentTime <= t.startTime + t.duration
      ),
    [textItems, currentTime]
  );

  const aspectClass = getAspectClass(template.aspectRatio || '9:16');

  return (
    <div className="fixed inset-0 z-40 bg-[#0B0B0F] text-white flex flex-col overflow-hidden select-none">
      {/* Hidden synced audio element */}
      {audioUrl && (
        <audio
          ref={audioElRef}
          src={audioUrl}
          loop
          playsInline
          preload="auto"
          className="hidden"
        />
      )}

      {/* Hidden device audio picker */}
      <input
        ref={audioFileInputRef}
        type="file"
        accept="audio/*"
        onChange={handleReplaceAudioFile}
        className="hidden"
      />

      {/* Top Bar: < Back | Audio Pill | Export */}
      <header className="shrink-0 h-14 px-3 pt-[env(safe-area-inset-top,0px)] flex items-center justify-between gap-2 bg-[#0B0B0F]/95 border-b border-white/[0.06] z-20">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back to templates"
          className="w-9 h-9 rounded-full bg-[#14141C] border border-white/10 flex items-center justify-center text-white/90 hover:bg-white/10 active:scale-95 transition cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('audio')}
          className="max-w-[54%] px-3 py-1.5 rounded-full bg-[#14141C] border border-white/10 flex items-center gap-1.5 text-xs font-medium text-white/90 hover:bg-white/10 transition cursor-pointer truncate"
        >
          <Music2 className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
          <span className="truncate">{audioLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setIsPlaying(false);
            setExportError(null);
            setShowExportSheet(true);
          }}
          className="px-4 h-9 rounded-full bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] text-xs font-bold text-white shadow-lg shadow-[#FF2E93]/25 hover:opacity-95 active:scale-95 transition cursor-pointer shrink-0"
        >
          Export
        </button>
      </header>

      {/* Center Vertical Video Preview */}
      <main className="flex-1 min-h-0 flex flex-col items-center justify-center px-3 py-2 gap-2">
        <div
          onClick={handleTogglePlay}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              handleTogglePlay();
            }
          }}
          className={`relative h-full max-h-[calc(100%-34px)] w-auto max-w-full ${aspectClass} rounded-2xl overflow-hidden bg-[#14141C] border border-white/10 shadow-2xl cursor-pointer flex items-center justify-center`}
        >
          {activeSlot?.url ? (
            activeSlot.kind === 'video' ? (
              <video
                ref={previewVideoRef}
                key={activeSlot.url}
                src={activeSlot.url}
                playsInline
                preload="auto"
                className="w-full h-full object-cover"
              />
            ) : (
              <img
                src={activeSlot.url}
                alt={activeSlot.name}
                className="w-full h-full object-cover"
              />
            )
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-white/40 px-4 text-center">
              <Film className="w-8 h-8" />
              <span className="text-xs font-medium">
                {activeSlot?.name || 'Template Preview'}
              </span>
            </div>
          )}

          {/* Live Text Overlays */}
          {activeTexts.map((item) => (
            <div
              key={item.id}
              style={{
                top: `${item.yPercent}%`,
                color: item.color || '#FFFFFF',
                fontSize: `${Math.max(14, Math.min(34, item.fontSize * 0.42))}px`,
              }}
              className="absolute left-3 right-3 -translate-y-1/2 text-center font-extrabold drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] pointer-events-none leading-tight break-words"
            >
              {item.text}
            </div>
          ))}

          {/* Brief Play/Pause Feedback */}
          {(tapBadge || !isPlaying) && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/20 pointer-events-none">
              <div className="w-12 h-12 rounded-full bg-black/60 border border-white/15 backdrop-blur-md flex items-center justify-center">
                {tapBadge === 'play' || isPlaying ? (
                  <Pause className="w-5 h-5 text-white" />
                ) : (
                  <Play className="w-5 h-5 text-white ml-0.5" />
                )}
              </div>
            </div>
          )}
        </div>

        {/* Timecode & Thin Scrubbable Progress Bar */}
        <div className="w-full max-w-md flex items-center gap-2.5 px-1 shrink-0">
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-6 h-6 rounded-full bg-[#14141C] border border-white/10 flex items-center justify-center text-white/90 shrink-0 cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="w-3 h-3" />
            ) : (
              <Play className="w-3 h-3 ml-0.5" />
            )}
          </button>
          <span className="text-[11px] font-semibold tabular-nums text-white/75 shrink-0">
            {formatTimeMMSS(currentTime)} / {formatTimeMMSS(totalDuration)}
          </span>
          <input
            type="range"
            min={0}
            max={totalDuration}
            step={0.05}
            value={Math.min(totalDuration, currentTime)}
            onChange={handleScrub}
            aria-label="Preview progress"
            className="flex-1 h-1 accent-[#FF2E93] bg-white/15 rounded-full cursor-pointer"
          />
        </div>
      </main>

      {/* Bottom Panel (Clips Strip / Audio / Text) + Minimal 3-Tab Bar */}
      <section className="shrink-0 bg-[#14141C] border-t border-white/[0.08] pb-[env(safe-area-inset-bottom,0px)]">
        <div className="min-h-[96px] max-h-[150px] px-3 py-2.5 flex items-center overflow-x-auto">
          {activeTab === 'clips' && (
            <div className="flex items-center gap-2 w-full overflow-x-auto pb-0.5">
              {slots.map((slot) => {
                const isActive = activeSlot?.id === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => handleSlotTap(slot)}
                    className={`relative shrink-0 w-[68px] h-[72px] rounded-xl overflow-hidden bg-[#0B0B0F] border transition cursor-pointer ${
                      isActive
                        ? 'border-[#FF6B00] ring-2 ring-[#FF2E93]/40'
                        : 'border-white/10 hover:border-white/25'
                    }`}
                  >
                    {slot.thumbUrl || slot.kind === 'image' ? (
                      <img
                        src={slot.thumbUrl || slot.url}
                        alt={slot.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-white/35">
                        <Film className="w-5 h-5" />
                      </div>
                    )}

                    {/* Slot number */}
                    <span className="absolute top-1 left-1 min-w-[18px] h-[18px] px-1 rounded-md bg-black/75 text-[10px] font-bold text-white flex items-center justify-center">
                      {slot.index + 1}
                    </span>

                    {/* Creator lock badge */}
                    {slot.locked && (
                      <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                        <div className="w-6 h-6 rounded-full bg-black/75 border border-white/20 flex items-center justify-center">
                          <Lock className="w-3 h-3 text-white/90" />
                        </div>
                      </div>
                    )}

                    {/* Duration badge */}
                    <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/75 text-[9px] font-semibold tabular-nums text-white/90">
                      {formatBadgeSec(slot.duration)}
                    </span>
                  </button>
                );
              })}
              {slots.length === 0 && (
                <div className="text-xs text-white/45 px-2">
                  No editable clip slots in this template.
                </div>
              )}
            </div>
          )}

          {activeTab === 'audio' && (
            <div className="w-full flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setAudioMuted((m) => !m)}
                    aria-label={audioMuted ? 'Unmute audio' : 'Mute audio'}
                    className="w-8 h-8 rounded-full bg-[#0B0B0F] border border-white/10 flex items-center justify-center text-white shrink-0 cursor-pointer"
                  >
                    {audioMuted ? (
                      <VolumeX className="w-4 h-4 text-white/50" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-[#FF6B00]" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      {audioLabel}
                    </div>
                    <div className="text-[10px] text-white/45">
                      {audioMuted ? 'Muted' : `${Math.round(audioVolume * 100)}% volume`}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => audioFileInputRef.current?.click()}
                  className="px-3 h-8 rounded-full bg-white/10 border border-white/10 text-[11px] font-semibold text-white flex items-center gap-1.5 hover:bg-white/15 cursor-pointer shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Replace
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={audioMuted ? 0 : audioVolume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setAudioVolume(v);
                  if (v > 0 && audioMuted) setAudioMuted(false);
                }}
                aria-label="Template audio volume"
                className="w-full h-1.5 accent-[#FF2E93] bg-white/15 rounded-full cursor-pointer"
              />
            </div>
          )}

          {activeTab === 'text' && (
            <div className="w-full flex flex-col gap-2 overflow-y-auto max-h-[126px] pr-1">
              {textItems.length === 0 ? (
                <div className="text-xs text-white/45 text-center py-4">
                  This template has no editable text overlays.
                </div>
              ) : (
                textItems.map((item, idx) => (
                  <label
                    key={item.id}
                    className="flex items-center gap-2 bg-[#0B0B0F] border border-white/10 rounded-xl px-2.5 py-1.5"
                  >
                    <span className="text-[10px] font-bold text-[#FF6B00] shrink-0">
                      T{idx + 1}
                    </span>
                    <input
                      type="text"
                      value={item.text}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTextItems((prev) =>
                          prev.map((t) =>
                            t.id === item.id ? {...t, text: val} : t
                          )
                        );
                      }}
                      placeholder="Enter text..."
                      className="flex-1 bg-transparent text-xs text-white placeholder-white/35 focus:outline-none min-w-0"
                    />
                  </label>
                ))
              )}
            </div>
          )}
        </div>

        {/* Minimal 3-Item Bottom Bar */}
        <nav className="grid grid-cols-3 border-t border-white/[0.06] h-12">
          {(
            [
              {id: 'clips', label: 'Clips', Icon: Film},
              {id: 'audio', label: 'Audio', Icon: Music2},
              {id: 'text', label: 'Text', Icon: Type},
            ] as const
          ).map(({id, label, Icon}) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition cursor-pointer ${
                  active ? 'text-[#FF6B00]' : 'text-white/55 hover:text-white/80'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </section>

      {/* Soft Toast Feedback */}
      {toastMsg && (
        <div className="fixed bottom-32 left-1/2 -translate-x-1/2 z-[60] px-3.5 py-2 rounded-full bg-[#14141C]/95 border border-white/15 text-xs font-medium text-white shadow-xl pointer-events-none">
          {toastMsg}
        </div>
      )}

      {/* Single-Slot Replace Media Picker */}
      {replaceSlotId && (
        <UnifiedMediaPicker
          title="Replace clip"
          multiple={false}
          allowedKinds="both"
          confirmLabel="Use clip"
          showStockLibrary
          onConfirmFiles={handleReplaceSlotConfirm}
          onClose={() => setReplaceSlotId(null)}
        />
      )}

      {/* Half-Screen Top Export Sheet */}
      {showExportSheet && (
        <div className="fixed inset-0 z-50 flex flex-col justify-start">
          {/* Backdrop */}
          <button
            type="button"
            aria-label="Close export sheet"
            onClick={handleCloseExportSheet}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm cursor-pointer"
          />

          {/* Sheet Sliding Down From Top */}
          <div className="relative z-10 w-full max-w-lg mx-auto bg-[#14141C] border-b border-x border-white/10 rounded-b-3xl shadow-2xl px-4 pt-[calc(14px+env(safe-area-inset-top,0px))] pb-5 animate-[vcSlideDown_220ms_ease-out]">
            <style>{`
              @keyframes vcSlideDown {
                from { transform: translateY(-28px); opacity: 0; }
                to { transform: translateY(0); opacity: 1; }
              }
            `}</style>

            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-sm font-bold text-white">Export Template</h2>
              <button
                type="button"
                onClick={handleCloseExportSheet}
                aria-label="Close"
                className="w-8 h-8 rounded-full bg-[#0B0B0F] border border-white/10 flex items-center justify-center text-white/75 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Progress Bar When Rendering */}
            {isExporting && (
              <div className="mb-3.5 p-3 rounded-xl bg-[#0B0B0F] border border-white/10">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="flex items-center gap-2 text-white/90 font-medium">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF6B00]" />
                    {exportStatusText || 'Rendering...'}
                  </span>
                  <span className="tabular-nums font-bold text-[#FF2E93]">
                    {exportProgress}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] transition-[width] duration-150"
                    style={{width: `${exportProgress}%`}}
                  />
                </div>
              </div>
            )}

            {/* Friendly Error Message */}
            {exportError && (
              <div className="mb-3 px-3 py-2 rounded-xl bg-[#FF2E93]/15 border border-[#FF2E93]/35 text-xs text-white">
                {exportError}
              </div>
            )}

            {/* Two Clear Export Actions */}
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void runTemplateExport('save')}
                className="w-full h-11 rounded-2xl bg-[#0B0B0F] border border-white/15 hover:bg-white/[0.06] disabled:opacity-50 text-xs font-bold text-white flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#FF6B00]" />
                Save to device (with watermark)
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={() => void runTemplateExport('prelisco')}
                className="w-full h-11 rounded-2xl bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] hover:opacity-95 disabled:opacity-50 text-xs font-bold text-white shadow-lg shadow-[#FF2E93]/25 flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                Save &amp; Share to Prelisco
              </button>
            </div>

            {/* Bottom Pull Handle */}
            <div className="mt-4 flex justify-center">
              <span className="w-10 h-1 rounded-full bg-white/20" />
            </div>
          </div>
        </div>
      )}

      {/* Unified Ready to share screen after template remix export */}
      {readyToShare && (
        <PostPublishStudioScreen
          mode="video"
          template={template}
          creatorProfile={creatorProfile}
          exportedVideoBlob={readyToShare.blob}
          exportedVideoUrl={readyToShare.url}
          exportedFilename={readyToShare.filename}
          publicVideoUrl={readyToShare.publicVideoUrl}
          onOpenManageAccounts={
            onOpenManageAccounts
              ? () => {
                  URL.revokeObjectURL(readyToShare.url);
                  setReadyToShare(null);
                  onOpenManageAccounts();
                }
              : undefined
          }
          onDone={() => {
            URL.revokeObjectURL(readyToShare.url);
            setReadyToShare(null);
            onClose();
          }}
          onClose={() => {
            URL.revokeObjectURL(readyToShare.url);
            setReadyToShare(null);
          }}
        />
      )}
    </div>
  );
}
