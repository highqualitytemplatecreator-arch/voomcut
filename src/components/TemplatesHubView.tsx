import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  Bookmark,
  Check,
  ChevronLeft,
  Clock,
  Film,
  Flag,
  Heart,
  Image as ImageIcon,
  Info,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Music,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Scissors,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Smile,
  Sparkles,
  Sticker,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CreatorProfile,
  PublishedTemplate,
  TemplateComment,
  TemplateReportReason,
  TimelineClip,
  VoomcutAdBanner,
} from '../types/editor';
import {getMediaBlob} from '../utils/db';
import {formatRelativeTime, formatTimecode} from '../utils/timecode';
import {getTemplateRequiredClipCount} from '../utils/templateSlots';
import {useVisualViewport} from '../utils/useVisualViewport';
import {
  encodeGifComment,
  encodeStickerComment,
  QUICK_REACTIONS,
  RichCommentBody,
  RichExpressionTray,
  type ExpressionTrayTab,
} from './RichExpressionTray';

const FRIENDLY_NETWORK_ERROR = 'network unstable please try again later';

const REPORT_REASONS: readonly TemplateReportReason[] = [
  'Copyright / Originality',
  'Inappropriate Content',
  'Broken Layout / Spam',
  'Other',
];

function formatCompactCount(value: number): string {
  const n = Math.max(0, Math.round(value));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

function deriveCreatorHandle(tpl: PublishedTemplate): string {
  if (tpl.creatorHandle) {
    return tpl.creatorHandle.startsWith('@')
      ? tpl.creatorHandle
      : `@${tpl.creatorHandle}`;
  }
  const base = (tpl.creatorName || 'voomcut.creator')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.]+/g, '');
  return `@${base || 'voomcut.creator'}`;
}

function safeMediaUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  return undefined;
}

function getVisualClipCount(tpl: PublishedTemplate): number {
  return getTemplateRequiredClipCount(tpl);
}

interface ResolvedSlideClip {
  clip: TimelineClip;
  kind: 'video' | 'image';
  url?: string;
  start: number;
  end: number;
}

interface TemplateFeedSlideProps {
  template: PublishedTemplate;
  creatorHandle: string;
  isActive: boolean;
  isFeedActive: boolean;
  isNearby: boolean;
  isMuted: boolean;
  onAutoplaySoundBlocked: () => void;
  isFollowing: boolean;
  isLiked: boolean;
  isSaved: boolean;
  isOwnTemplate: boolean;
  likeCount: number;
  commentCount: number;
  bookmarkCount: number;
  onToggleFollow?: () => void;
  onToggleLike?: () => void;
  onOpenComments: () => void;
  onToggleSave?: () => void;
  onOpenMore: () => void;
  onUseTemplate: () => void;
  onOpenDetail: () => void;
  onOpenCreatorProfile: () => void;
  onBecameVisible?: () => void;
}

const TemplateFeedSlide = memo(function TemplateFeedSlide({
  template,
  creatorHandle,
  isActive,
  isFeedActive,
  isNearby,
  isMuted,
  onAutoplaySoundBlocked,
  isFollowing,
  isLiked,
  isSaved,
  isOwnTemplate,
  likeCount,
  commentCount,
  bookmarkCount,
  onToggleFollow,
  onToggleLike,
  onOpenComments,
  onToggleSave,
  onOpenMore,
  onUseTemplate,
  onOpenDetail,
  onOpenCreatorProfile,
  onBecameVisible,
}: TemplateFeedSlideProps) {
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [videoFailed, setVideoFailed] = useState(false);
  const [centerFlash, setCenterFlash] = useState<'play' | 'pause' | null>(null);
  const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});

  const videoRef = useRef<HTMLVideoElement>(null);
  const seqVideoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const flashTimerRef = useRef<number | null>(null);
  const viewReportedRef = useRef(false);

  const effectivelyActive = isActive && isFeedActive;

  // Reset playback state when active slide or tab visibility changes
  useEffect(() => {
    if (effectivelyActive) {
      setIsPlaying(true);
      setVideoFailed(false);
      if (!viewReportedRef.current) {
        viewReportedRef.current = true;
        onBecameVisible?.();
      }
    } else {
      setIsPlaying(false);
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.muted = true;
      }
      if (seqVideoRef.current) {
        seqVideoRef.current.pause();
        seqVideoRef.current.muted = true;
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.muted = true;
      }
    }
  }, [effectivelyActive, onBecameVisible]);

  // Reset timecode only when changing active slide itself
  useEffect(() => {
    if (!isActive) {
      setCurrentTime(0);
    }
  }, [isActive]);

  // Resolve local IndexedDB blobs only for active/nearby slides that lack a public https URL
  useEffect(() => {
    if (!isNearby) return;
    let cancelled = false;
    const created: string[] = [];

    const loadLocalMedia = async () => {
      const assets = template.projectSnapshot?.mediaLibrary ?? [];
      if (assets.length === 0) return;
      const nextMap: Record<string, string> = {};
      let foundAny = false;
      for (const asset of assets) {
        const direct =
          safeMediaUrl(asset.presetUrl) ?? safeMediaUrl(asset.thumbnailUrl);
        if (direct && !direct.startsWith('blob:')) {
          nextMap[asset.id] = direct;
          foundAny = true;
          continue;
        }
        try {
          const blob = await getMediaBlob(asset.id);
          if (blob && blob.size > 0 && !cancelled) {
            const objUrl = URL.createObjectURL(blob);
            created.push(objUrl);
            nextMap[asset.id] = objUrl;
            foundAny = true;
          } else if (direct) {
            nextMap[asset.id] = direct;
            foundAny = true;
          }
        } catch {
          if (direct) {
            nextMap[asset.id] = direct;
            foundAny = true;
          }
        }
      }
      if (!cancelled && foundAny) {
        setResolvedUrls(nextMap);
      } else if (cancelled) {
        created.forEach((u) => URL.revokeObjectURL(u));
      }
    };

    void loadLocalMedia();
    return () => {
      cancelled = true;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [isNearby, template.projectSnapshot?.mediaLibrary]);

  const {visualClips, audioUrl, audioStart, audioEnd, audioSourceStart, seqDuration} =
    useMemo(() => {
      const allClips = template.projectSnapshot?.clips ?? [];
      const assets = template.projectSnapshot?.mediaLibrary ?? [];
      const assetById = new Map(assets.map((a) => [a.id, a]));

      const mainVisual = allClips
        .filter(
          (c) => c.track === 'main' && (c.type === 'video' || c.type === 'image')
        )
        .sort((a, b) => a.startTime - b.startTime);
      const chosen =
        mainVisual.length > 0
          ? mainVisual
          : allClips
              .filter((c) => c.type === 'video' || c.type === 'image')
              .sort((a, b) => a.startTime - b.startTime);

      let cursor = 0;
      const visual: ResolvedSlideClip[] = chosen.map((clip) => {
        const asset = clip.mediaId ? assetById.get(clip.mediaId) : undefined;
        const url =
          (clip.mediaId ? resolvedUrls[clip.mediaId] : undefined) ??
          safeMediaUrl(asset?.presetUrl) ??
          safeMediaUrl(asset?.thumbnailUrl);
        const dur = Math.max(0.5, Number(clip.duration) || asset?.duration || 4);
        const start = Number.isFinite(clip.startTime)
          ? Math.max(0, clip.startTime)
          : cursor;
        const end = start + dur;
        cursor = Math.max(cursor, end);
        return {
          clip,
          kind: clip.type === 'video' ? 'video' : 'image',
          url,
          start,
          end,
        };
      });

      const firstAudio = allClips
        .filter((c) => c.type === 'audio' && !c.muted && c.volume > 0)
        .sort((a, b) => a.startTime - b.startTime)[0];
      const audioAsset = firstAudio?.mediaId
        ? assetById.get(firstAudio.mediaId)
        : undefined;
      const resolvedAudio = firstAudio
        ? (firstAudio.mediaId ? resolvedUrls[firstAudio.mediaId] : undefined) ??
          safeMediaUrl(audioAsset?.presetUrl)
        : undefined;

      return {
        visualClips: visual,
        audioUrl: resolvedAudio,
        audioStart: Math.max(0, firstAudio?.startTime ?? 0),
        audioEnd:
          Math.max(0, firstAudio?.startTime ?? 0) +
          Math.max(0.5, firstAudio?.duration ?? 0),
        audioSourceStart: firstAudio?.sourceStart ?? 0,
        seqDuration: Math.max(1, Number(template.duration) || cursor || 5),
      };
    }, [template, resolvedUrls]);

  const directVideoUrl = useMemo(() => {
    const raw = safeMediaUrl(template.previewVideoUrl);
    if (raw && !raw.startsWith('blob:')) return raw;
    const firstVid = visualClips.find((v) => v.kind === 'video' && v.url);
    return firstVid?.url ?? raw;
  }, [template.previewVideoUrl, visualClips]);

  const useSingleVideo = Boolean(directVideoUrl) && !videoFailed;
  const totalDuration = useSingleVideo
    ? videoDuration > 0
      ? videoDuration
      : Math.max(1, Number(template.duration) || 5)
    : seqDuration;

  const activeVisual = useMemo(() => {
    if (visualClips.length === 0) return undefined;
    return (
      visualClips.find((v) => currentTime >= v.start && currentTime < v.end) ??
      visualClips[visualClips.length - 1]
    );
  }, [visualClips, currentTime]);

  const activeTextClips = useMemo(() => {
    if (!isActive || useSingleVideo) return [];
    const allClips = template.projectSnapshot?.clips ?? [];
    return allClips.filter(
      (c) =>
        c.type === 'text' &&
        currentTime >= c.startTime &&
        currentTime < c.startTime + Math.max(0.5, c.duration)
    );
  }, [isActive, useSingleVideo, template.projectSnapshot?.clips, currentTime]);

  // Sync single video element play/pause & mute state
  useEffect(() => {
    if (!useSingleVideo) return;
    const el = videoRef.current;
    if (!el) return;
    if (effectivelyActive && isPlaying) {
      el.muted = isMuted;
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Browser blocked unmuted autoplay — start muted & wait for first user touch
          if (!el.muted) {
            el.muted = true;
            onAutoplaySoundBlocked();
            void el.play().catch(() => {});
          }
        });
      }
    } else {
      el.pause();
      el.muted = true;
    }
  }, [useSingleVideo, effectivelyActive, isPlaying, isMuted, directVideoUrl, onAutoplaySoundBlocked]);

  // Smooth rAF clock for multi-clip templates when no single previewVideoUrl exists
  useEffect(() => {
    if (!effectivelyActive || useSingleVideo || !isPlaying || visualClips.length === 0) {
      return;
    }
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        return next >= totalDuration ? 0 : next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [effectivelyActive, useSingleVideo, isPlaying, visualClips.length, totalDuration]);

  // Sync multi-clip video playback
  useEffect(() => {
    if (!effectivelyActive || useSingleVideo || activeVisual?.kind !== 'video' || !activeVisual.url) {
      if (seqVideoRef.current) {
        seqVideoRef.current.pause();
        seqVideoRef.current.muted = true;
      }
      return;
    }
    const el = seqVideoRef.current;
    if (!el) return;
    el.muted = isMuted;
    const targetOffset =
      (activeVisual.clip.sourceStart || 0) +
      Math.max(0, currentTime - activeVisual.start) *
        (activeVisual.clip.speed || 1);
    if (Math.abs(el.currentTime - targetOffset) > 0.5) {
      try {
        el.currentTime = targetOffset;
      } catch {
        // Ignore seek errors before ready
      }
    }
    if (isPlaying) {
      void el.play().catch(() => {
        if (!el.muted) {
          el.muted = true;
          onAutoplaySoundBlocked();
          void el.play().catch(() => {});
        }
      });
    } else {
      el.pause();
    }
  }, [effectivelyActive, useSingleVideo, activeVisual, isPlaying, isMuted, currentTime, onAutoplaySoundBlocked]);

  // Sync multi-clip audio track
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    audio.muted = !effectivelyActive || isMuted || useSingleVideo;
    if (
      effectivelyActive &&
      !useSingleVideo &&
      isPlaying &&
      currentTime >= audioStart &&
      currentTime < audioEnd
    ) {
      const target = audioSourceStart + (currentTime - audioStart);
      if (Math.abs(audio.currentTime - target) > 0.5) {
        try {
          audio.currentTime = target;
        } catch {
          // Ignore seek errors before ready
        }
      }
      void audio.play().catch(() => {
        if (!audio.muted) {
          audio.muted = true;
          onAutoplaySoundBlocked();
        }
      });
    } else {
      audio.pause();
    }
  }, [
    effectivelyActive,
    useSingleVideo,
    isPlaying,
    isMuted,
    audioUrl,
    audioStart,
    audioEnd,
    audioSourceStart,
    currentTime,
    onAutoplaySoundBlocked,
  ]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const handleTapCanvas = useCallback(() => {
    if (!isActive) return;
    setIsPlaying((prev) => {
      const next = !prev;
      setCenterFlash(next ? 'play' : 'pause');
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      flashTimerRef.current = window.setTimeout(
        () => setCenterFlash(null),
        460
      );
      return next;
    });
  }, [isActive]);

  const progressPct =
    totalDuration > 0
      ? Math.max(0, Math.min(100, (currentTime / totalDuration) * 100))
      : 0;
  const clipCount = useMemo(() => getVisualClipCount(template), [template]);
  const initials = (template.creatorName || 'VC')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  const followersOnlyLocked =
    !isOwnTemplate &&
    template.advancedOptions?.visibility === 'followers' &&
    !isFollowing;
  const remixDisabled =
    !isOwnTemplate && template.advancedOptions?.allowRemixes === false;

  const shortTitle =
    template.title?.trim() ||
    template.description?.trim() ||
    'VoomCut Template';

  return (
    <article className="relative w-full h-full min-h-full snap-start snap-always bg-[#0B0B0F] overflow-hidden select-none transform-gpu">
      {/* Hidden audio track for multi-clip templates */}
      {isNearby && audioUrl && !useSingleVideo && (
        <audio ref={audioRef} src={audioUrl} preload="metadata" loop />
      )}

      {/* Full-Bleed Edge-to-Edge Media Player */}
      <button
        type="button"
        onClick={handleTapCanvas}
        aria-label={isPlaying ? `Pause ${shortTitle}` : `Play ${shortTitle}`}
        className="absolute inset-0 w-full h-full cursor-pointer focus:outline-none bg-[#0B0B0F]"
      >
        {isNearby && useSingleVideo && directVideoUrl ? (
          <video
            ref={videoRef}
            src={directVideoUrl}
            poster={template.thumbnailUrl}
            muted={isMuted}
            loop
            playsInline
            preload={isActive ? 'auto' : 'metadata'}
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setVideoDuration(d);
            }}
            onTimeUpdate={(e) => {
              if (isActive) setCurrentTime(e.currentTarget.currentTime);
            }}
            onError={() => setVideoFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : isNearby && activeVisual?.kind === 'video' && activeVisual.url ? (
          <video
            key={activeVisual.clip.id}
            ref={seqVideoRef}
            src={activeVisual.url}
            poster={template.thumbnailUrl}
            muted={isMuted}
            loop
            playsInline
            preload={isActive ? 'auto' : 'metadata'}
            className="w-full h-full object-cover"
          />
        ) : activeVisual?.kind === 'image' && activeVisual.url ? (
          <img
            key={activeVisual.clip.id}
            src={activeVisual.url}
            alt={shortTitle}
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : template.thumbnailUrl ? (
          <img
            src={template.thumbnailUrl}
            alt={shortTitle}
            loading={isNearby ? 'eager' : 'lazy'}
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-gradient-to-b from-[#14141C] to-[#0B0B0F] text-white/75">
            <div className="w-16 h-16 rounded-2xl bg-[#14141C] border border-white/10 flex items-center justify-center text-[#FF6B00]">
              {template.mode === 'photo' ? (
                <ImageIcon className="w-8 h-8" />
              ) : (
                <Film className="w-8 h-8" />
              )}
            </div>
            <span className="text-sm font-semibold text-white/90 px-6 truncate max-w-full">
              {shortTitle}
            </span>
          </div>
        )}

        {/* Lightweight synced text overlays for multi-clip templates */}
        {activeTextClips.length > 0 && (
          <div className="pointer-events-none absolute inset-x-6 top-[22%] flex flex-col items-center gap-2 z-10">
            {activeTextClips.slice(0, 2).map((tc) => (
              <span
                key={tc.id}
                className="px-3 py-1 rounded-lg bg-black/55 backdrop-blur-sm text-white text-lg font-extrabold text-center drop-shadow-lg"
              >
                {tc.textStyle?.text || tc.name}
              </span>
            ))}
          </div>
        )}

        {/* Subtle Center Play/Pause Tap Flash */}
        {centerFlash && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
            <span className="w-14 h-14 rounded-full bg-black/50 backdrop-blur-md border border-white/20 flex items-center justify-center text-white shadow-2xl">
              {centerFlash === 'play' ? (
                <Play className="w-6 h-6 fill-white ml-0.5" />
              ) : (
                <Pause className="w-6 h-6 fill-white" />
              )}
            </span>
          </span>
        )}

        {/* Subtle Paused Indicator when user taps to pause */}
        {isActive && !isPlaying && !centerFlash && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
            <span className="w-14 h-14 rounded-full bg-black/45 backdrop-blur-md border border-white/25 flex items-center justify-center text-white shadow-xl">
              <Play className="w-6 h-6 fill-white ml-0.5" />
            </span>
          </span>
        )}
      </button>

      {/* Subtle Top & Bottom Dark Gradients for Crisp Legibility */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/75 via-black/30 to-transparent z-10"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/92 via-black/55 to-transparent z-10"
        aria-hidden="true"
      />

      {/* Right-Side Vertical Social Action Stack */}
      <div className="absolute right-3 bottom-[84px] z-20 flex flex-col items-center gap-3.5">
        {/* Creator Avatar + Follow Badge */}
        <div className="relative flex flex-col items-center pb-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenCreatorProfile();
            }}
            aria-label={`View ${creatorHandle}`}
            className="w-11 h-11 shrink-0 aspect-square rounded-full p-[2px] bg-gradient-to-br from-[#FF6B00] to-[#FF2E93] shadow-lg cursor-pointer touch-manipulation active:scale-95 transition-transform"
          >
            {template.creatorAvatarUrl ? (
              <img
                src={template.creatorAvatarUrl}
                alt={template.creatorName || creatorHandle}
                referrerPolicy="no-referrer"
                className="w-full h-full aspect-square rounded-full object-cover object-center bg-[#14141C]"
              />
            ) : (
              <div className="w-full h-full aspect-square rounded-full bg-[#14141C] flex items-center justify-center text-xs font-bold text-white">
                {initials || 'VC'}
              </div>
            )}
          </button>
          {onToggleFollow && !isOwnTemplate && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFollow();
              }}
              aria-label={
                isFollowing
                  ? `Unfollow ${creatorHandle}`
                  : `Follow ${creatorHandle}`
              }
              className={`-mt-2.5 w-5 h-5 rounded-full flex items-center justify-center border border-[#0B0B0F] shadow-md cursor-pointer touch-manipulation active:scale-90 transition-transform ${
                isFollowing
                  ? 'bg-white text-[#FF2E93]'
                  : 'bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] text-white'
              }`}
            >
              {isFollowing ? (
                <Check className="w-3 h-3 stroke-[3]" />
              ) : (
                <Plus className="w-3 h-3 stroke-[3]" />
              )}
            </button>
          )}
        </div>

        {/* Heart / Like */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleLike?.();
          }}
          aria-label={`Like ${shortTitle}`}
          className="flex flex-col items-center gap-0.5 cursor-pointer touch-manipulation active:scale-90 transition-transform"
        >
          <span className="w-10 h-10 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center">
            <Heart
              className={`w-6 h-6 transition-colors ${
                isLiked
                  ? 'fill-[#FF2E93] text-[#FF2E93]'
                  : 'text-white drop-shadow'
              }`}
            />
          </span>
          <span className="text-[10.5px] font-mono-tabular font-semibold text-white drop-shadow">
            {formatCompactCount(likeCount)}
          </span>
        </button>

        {/* Comment */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenComments();
          }}
          aria-label={`Comments for ${shortTitle}`}
          className="flex flex-col items-center gap-0.5 cursor-pointer touch-manipulation active:scale-90 transition-transform"
        >
          <span className="w-10 h-10 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center">
            <MessageCircle className="w-6 h-6 text-white drop-shadow" />
          </span>
          <span className="text-[10.5px] font-mono-tabular font-semibold text-white drop-shadow">
            {formatCompactCount(commentCount)}
          </span>
        </button>

        {/* Bookmark / Save */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave?.();
          }}
          aria-label={`Save ${shortTitle}`}
          className="flex flex-col items-center gap-0.5 cursor-pointer touch-manipulation active:scale-90 transition-transform"
        >
          <span className="w-10 h-10 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center">
            <Bookmark
              className={`w-6 h-6 transition-colors ${
                isSaved
                  ? 'fill-[#FF6B00] text-[#FF6B00]'
                  : 'text-white drop-shadow'
              }`}
            />
          </span>
          <span className="text-[10.5px] font-mono-tabular font-semibold text-white drop-shadow">
            {formatCompactCount(bookmarkCount)}
          </span>
        </button>
      </div>

      {/* Bottom Overlay: Info + Pinned Full-Width Use Template Button */}
      <div className="absolute inset-x-0 bottom-0 z-20 px-3.5 pb-3 pt-4 flex flex-col gap-2.5 pointer-events-none">
        {/* Bottom-Left Compact Creator Info */}
        <div className="pointer-events-auto max-w-[calc(100%-64px)] space-y-1.5">
          {/* Sleek VoomCut · Try this template Pill */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetail();
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15 hover:border-[#FF6B00]/70 hover:bg-black/70 text-[11px] font-semibold text-white shadow-lg transition active:scale-95 cursor-pointer touch-manipulation"
          >
            <span className="w-4 h-4 rounded-[5px] bg-gradient-to-br from-[#FF6B00] to-[#FF2E93] flex items-center justify-center shrink-0">
              <svg
                viewBox="0 0 32 32"
                fill="none"
                className="w-3 h-3"
                aria-hidden="true"
              >
                <path
                  d="M6.5 8.5L14.2 23.5H17.8L25.5 8.5H20.8L16 18.2L11.2 8.5H6.5Z"
                  fill="#FFFFFF"
                />
                <path d="M21 6.5L26 9.5L21 12.5V6.5Z" fill="#FFFFFF" />
              </svg>
            </span>
            <span className="whitespace-nowrap">
              <span className="font-bold">VoomCut</span>
              <span className="mx-1 text-white/55">·</span>
              <span className="text-white/95">Try this template</span>
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenCreatorProfile();
            }}
            className="text-sm font-bold text-white drop-shadow hover:underline cursor-pointer text-left truncate block max-w-full"
          >
            {creatorHandle}
          </button>

          <p className="text-xs text-white/90 leading-snug truncate drop-shadow">
            {shortTitle}
          </p>

          <div className="flex items-center gap-3 text-[11px] font-mono-tabular text-white/80">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3 text-white/75" />
              <span>{formatTimecode(template.duration)}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <Film className="w-3 h-3 text-white/75" />
              <span>{clipCount}</span>
            </span>
          </div>
        </div>

        {/* Thin Smooth Playback Progress Line */}
        <div className="w-full h-[2px] rounded-full bg-white/20 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] transition-[width] duration-100 ease-linear"
            style={{width: `${progressPct}%`}}
          />
        </div>

        {/* Full-Width Pinned Use Template Button (#FF2E93) + Options Menu (...) */}
        <div className="pointer-events-auto w-full flex items-center gap-2">
          {followersOnlyLocked ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFollow?.();
              }}
              className="flex-1 min-w-0 h-11 rounded-full bg-[#14141C]/90 border border-white/20 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer touch-manipulation active:scale-[0.98] transition-transform"
            >
              <Lock className="w-4 h-4 text-[#FF6B00]" />
              <span>Follow to use</span>
            </button>
          ) : remixDisabled ? (
            <div className="flex-1 min-w-0 h-11 rounded-full bg-[#14141C]/80 border border-white/15 text-white/70 text-sm font-semibold inline-flex items-center justify-center gap-2">
              <Lock className="w-4 h-4" />
              <span>Remix off</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUseTemplate();
              }}
              className="flex-1 min-w-0 h-11 rounded-full bg-[#FF2E93] hover:bg-[#EC4899] text-white text-sm font-bold shadow-[0_6px_22px_rgba(255,46,147,0.42)] hover:opacity-95 active:scale-[0.98] transition-transform cursor-pointer touch-manipulation"
            >
              Use template
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenMore();
            }}
            aria-label={`More options for ${shortTitle}`}
            className="w-11 h-11 rounded-full bg-black/50 backdrop-blur-md border border-white/15 hover:border-white/35 text-white flex items-center justify-center shrink-0 cursor-pointer touch-manipulation active:scale-95 transition-transform"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>
      </div>
    </article>
  );
});

interface TemplatesHubViewProps {
  templates: PublishedTemplate[];
  ads?: VoomcutAdBanner[];
  creatorProfile?: CreatorProfile;
  favoriteIds?: string[];
  likedIds?: string[];
  followedCreators?: string[];
  blockedHandles?: string[];
  templateComments?: Record<string, TemplateComment[]>;
  supabaseConfigured: boolean;
  isSyncing: boolean;
  onSyncTemplates: () => Promise<void>;
  onDeleteTemplate: (templateId: string) => Promise<void>;
  onPreviewTemplate: (template: PublishedTemplate) => Promise<void>;
  onUseTemplate: (template: PublishedTemplate) => Promise<void>;
  onToggleFavorite?: (templateId: string) => Promise<void>;
  onToggleLike?: (templateId: string) => Promise<void>;
  onToggleFollowCreator?: (creatorHandle: string) => Promise<void>;
  onAddComment?: (templateId: string, text: string) => Promise<void>;
  onOpenComments?: (templateId: string) => Promise<void>;
  onShareTemplate?: (template: PublishedTemplate) => Promise<void> | void;
  onReportTemplate?: (
    template: PublishedTemplate,
    reason: TemplateReportReason,
    details?: string
  ) => Promise<boolean>;
  onOpenAutoCut?: () => void;
  onTryAiTool?: () => void;
  onOpenCreatorProfile?: (creator: {
    handle: string;
    name?: string;
    avatarUrl?: string;
    creatorId?: string;
  }) => void;
  /** False whenever user switches tab, opens a profile, or opens a modal — immediately pauses & mutes feed */
  isFeedActive?: boolean;
  /** Optional starting template when opened as a full-screen player from a creator profile */
  initialTemplateId?: string;
  /** When provided, displays a floating back arrow to close the overlay player */
  onClosePlayer?: () => void;
  /** Optional compact header label shown when opened via onClosePlayer */
  playerTitle?: string;
}

export function TemplatesHubView({
  templates,
  creatorProfile,
  favoriteIds = [],
  likedIds = [],
  followedCreators = [],
  blockedHandles = [],
  templateComments = {},
  isSyncing,
  onSyncTemplates,
  onDeleteTemplate,
  onPreviewTemplate,
  onUseTemplate,
  onToggleFavorite,
  onToggleLike,
  onToggleFollowCreator,
  onAddComment,
  onOpenComments,
  onShareTemplate,
  onReportTemplate,
  onOpenAutoCut,
  onTryAiTool,
  onOpenCreatorProfile,
  isFeedActive = true,
  initialTemplateId,
  onClosePlayer,
  playerTitle,
}: TemplatesHubViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<
    'All' | 'Trending' | 'Cinematic' | 'Vlogs' | 'Shorts'
  >('All');
  const [dismissedFeedTip, setDismissedFeedTip] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  // Auto-play with sound ON by default; gracefully fall back to muted until first touch if browser blocks autoplay
  const [isMuted, setIsMuted] = useState(false);
  const [needsTouchUnmute, setNeedsTouchUnmute] = useState(false);

  const handleAutoplaySoundBlocked = useCallback(() => {
    setIsMuted(true);
    setNeedsTouchUnmute(true);
  }, []);

  useEffect(() => {
    if (!needsTouchUnmute || !isFeedActive) return;
    const unmuteOnFirstGesture = () => {
      setIsMuted(false);
      setNeedsTouchUnmute(false);
    };
    window.addEventListener('pointerdown', unmuteOnFirstGesture, {
      once: true,
      capture: true,
    });
    window.addEventListener('touchstart', unmuteOnFirstGesture, {
      once: true,
      capture: true,
    });
    return () => {
      window.removeEventListener('pointerdown', unmuteOnFirstGesture, {
        capture: true,
      });
      window.removeEventListener('touchstart', unmuteOnFirstGesture, {
        capture: true,
      });
    };
  }, [needsTouchUnmute, isFeedActive]);

  const [moreTarget, setMoreTarget] = useState<PublishedTemplate | null>(null);
  const [showLicenseInfo, setShowLicenseInfo] = useState(false);
  const [detailTarget, setDetailTarget] = useState<PublishedTemplate | null>(null);
  const [detailPaused, setDetailPaused] = useState(false);
  const detailVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!isFeedActive && detailVideoRef.current) {
      detailVideoRef.current.pause();
      detailVideoRef.current.muted = true;
    }
  }, [isFeedActive]);

  const [commentTarget, setCommentTarget] = useState<PublishedTemplate | null>(
    null
  );
  const [commentDraft, setCommentDraft] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentTrayOpen, setCommentTrayOpen] = useState(false);
  const [commentTrayTab, setCommentTrayTab] =
    useState<ExpressionTrayTab>('emoji');
  const commentInputRef = useRef<HTMLInputElement | null>(null);
  const commentSendingRef = useRef(false);
  const commentVp = useVisualViewport(Boolean(commentTarget));
  const didScrollInitialRef = useRef(false);

  const [reportTarget, setReportTarget] = useState<PublishedTemplate | null>(
    null
  );
  const [reportReason, setReportReason] = useState<TemplateReportReason>(
    'Copyright / Originality'
  );
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const feedScrollRef = useRef<HTMLDivElement>(null);
  const scrollRafRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  const blockedHandleSet = useMemo(
    () =>
      new Set(
        blockedHandles
          .map((h) => h.replace(/^@+/, '').trim().toLowerCase())
          .filter(Boolean)
      ),
    [blockedHandles]
  );

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = templates.filter((tpl) => {
      const cleanHandle = deriveCreatorHandle(tpl)
        .replace(/^@+/, '')
        .trim()
        .toLowerCase();
      if (cleanHandle && blockedHandleSet.has(cleanHandle)) return false;

      if (categoryFilter === 'Cinematic') {
        const hayCat = `${tpl.category ?? ''} ${tpl.title} ${tpl.description ?? ''} ${(tpl.hashtags ?? []).join(' ')}`.toLowerCase();
        if (
          tpl.category !== 'Cinematic' &&
          tpl.category !== 'Cinema' &&
          !/(cinema|cinematic|film|movie|lut|grade)/.test(hayCat)
        ) {
          return false;
        }
      } else if (categoryFilter === 'Vlogs') {
        const hayCat = `${tpl.category ?? ''} ${tpl.title} ${tpl.description ?? ''} ${(tpl.hashtags ?? []).join(' ')}`.toLowerCase();
        if (
          tpl.category !== 'Vlogs' &&
          !/(vlog|travel|daily|day in|routine|story|cafe|trip)/.test(hayCat)
        ) {
          return false;
        }
      } else if (categoryFilter === 'Shorts') {
        const hayCat = `${tpl.category ?? ''} ${tpl.title} ${tpl.description ?? ''} ${(tpl.hashtags ?? []).join(' ')}`.toLowerCase();
        if (
          tpl.category !== 'Shorts' &&
          tpl.category !== 'Reels' &&
          tpl.duration > 30 &&
          !/(short|reel|quick|beat|tiktok|clip)/.test(hayCat)
        ) {
          return false;
        }
      }

      if (q) {
        const hashtags = (tpl.hashtags ?? []).join(' ');
        const hay =
          `${tpl.title} ${tpl.description ?? ''} ${tpl.creatorName ?? ''} ${tpl.creatorHandle ?? ''} ${hashtags}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (categoryFilter === 'Trending') {
      return [...list].sort((a, b) => {
        const scoreA =
          (Number(a.usesCount) || 0) * 3 +
          (Number(a.likesCount) || 0) * 2 +
          (Number(a.viewsCount) || 0);
        const scoreB =
          (Number(b.usesCount) || 0) * 3 +
          (Number(b.likesCount) || 0) * 2 +
          (Number(b.viewsCount) || 0);
        return scoreB - scoreA || (b.publishedAt || 0) - (a.publishedAt || 0);
      });
    }
    return list;
  }, [templates, blockedHandleSet, searchQuery, categoryFilter]);

  // Keep activeIndex valid when filtered list shrinks
  useEffect(() => {
    if (activeIndex >= filteredTemplates.length && filteredTemplates.length > 0) {
      setActiveIndex(0);
      feedScrollRef.current?.scrollTo({top: 0, behavior: 'auto'});
    }
  }, [filteredTemplates.length, activeIndex]);

  // Jump straight to initialTemplateId when opened from a creator's profile grid
  useEffect(() => {
    if (!initialTemplateId || didScrollInitialRef.current) return;
    const idx = filteredTemplates.findIndex((t) => t.id === initialTemplateId);
    if (idx < 0) return;
    didScrollInitialRef.current = true;
    setActiveIndex(idx);
    const scrollToTarget = () => {
      const container = feedScrollRef.current;
      if (!container) return;
      container.scrollTo({top: idx * container.clientHeight, behavior: 'auto'});
    };
    requestAnimationFrame(scrollToTarget);
  }, [initialTemplateId, filteredTemplates]);

  const handleFeedScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const container = feedScrollRef.current;
      if (!container || container.clientHeight <= 0) return;
      const nextIdx = Math.round(container.scrollTop / container.clientHeight);
      if (nextIdx >= 0 && nextIdx < filteredTemplates.length) {
        setActiveIndex((prev) => (prev === nextIdx ? prev : nextIdx));
      }
    });
  }, [filteredTemplates.length]);

  const handleShareTemplate = useCallback(
    async (tpl: PublishedTemplate) => {
      setMoreTarget(null);
      try {
        void onShareTemplate?.(tpl);
        const shareTitle = `${tpl.title} · VoomCut Template`;
        const shareText = `Check out "${tpl.title}" by ${deriveCreatorHandle(tpl)} on VoomCut`;
        if (typeof navigator !== 'undefined' && navigator.share) {
          await navigator.share({
            title: shareTitle,
            text: shareText,
            url: window.location.href,
          });
        } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(window.location.href);
        }
        showToast('Template link copied.');
      } catch {
        showToast('Template link ready to share.');
      }
    },
    [onShareTemplate, showToast]
  );

  const handleOpenReport = (tpl: PublishedTemplate) => {
    setMoreTarget(null);
    setShowLicenseInfo(false);
    setReportReason('Copyright / Originality');
    setReportDetails('');
    setReportTarget(tpl);
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!reportTarget || !onReportTemplate) return;
    setReportBusy(true);
    try {
      const synced = await onReportTemplate(
        reportTarget,
        reportReason,
        reportDetails
      );
      setReportTarget(null);
      showToast(synced ? 'Report submitted.' : 'Report saved for review.');
    } catch {
      showToast(FRIENDLY_NETWORK_ERROR);
    } finally {
      setReportBusy(false);
    }
  };

  const sendRichCommentPayload = async (
    payload: string,
    opts?: {fromTextInput?: boolean}
  ) => {
    if (!commentTarget || !onAddComment || commentSendingRef.current) return;
    const trimmed = payload.trim();
    if (!trimmed) return;
    const targetId = commentTarget.id;
    commentSendingRef.current = true;
    // Clear input immediately for snappy mobile send; App adds comment optimistically
    if (opts?.fromTextInput) {
      setCommentDraft('');
    } else {
      setCommentTrayOpen(false);
    }
    setCommentBusy(true);
    try {
      await onAddComment(targetId, trimmed);
    } catch {
      if (opts?.fromTextInput) {
        setCommentDraft(trimmed);
      }
      showToast(FRIENDLY_NETWORK_ERROR);
    } finally {
      setCommentBusy(false);
      commentSendingRef.current = false;
    }
  };

  const handleSubmitComment = async (e: FormEvent) => {
    e.preventDefault();
    await sendRichCommentPayload(commentDraft, {fromTextInput: true});
  };

  const handleRefresh = async () => {
    try {
      await onSyncTemplates();
    } catch {
      showToast(FRIENDLY_NETWORK_ERROR);
    }
  };

  const handleSafeUseTemplate = async (tpl: PublishedTemplate) => {
    try {
      await onUseTemplate(tpl);
    } catch {
      showToast(FRIENDLY_NETWORK_ERROR);
    }
  };

  const handleSafeToggle = async (fn?: () => Promise<void>) => {
    if (!fn) return;
    try {
      await fn();
    } catch {
      showToast(FRIENDLY_NETWORK_ERROR);
    }
  };

  const isOwnTemplateCheck = (tpl: PublishedTemplate) => {
    const handle = deriveCreatorHandle(tpl).toLowerCase();
    return Boolean(
      tpl.source === 'local' ||
        (creatorProfile &&
          (tpl.creatorName === creatorProfile.displayName ||
            handle === creatorProfile.handle.toLowerCase()))
    );
  };

  return (
    <div className="relative flex-1 min-h-0 w-full bg-[#0B0B0F] overflow-hidden flex flex-col">
      {/* Clean Floating Top Bar (Translucent Dark Overlay) */}
      {onClosePlayer ? (
        <div className="absolute top-0 inset-x-0 z-30 px-3 pt-[calc(0.625rem+env(safe-area-inset-top,0px))] pb-2 flex items-center justify-between gap-2 pointer-events-none">
          <button
            type="button"
            onClick={onClosePlayer}
            aria-label="Back to profile"
            className="pointer-events-auto h-9 w-9 rounded-full bg-black/50 backdrop-blur-md border border-white/15 hover:border-[#FF6B00] text-white flex items-center justify-center shrink-0 cursor-pointer touch-manipulation active:scale-95 transition-transform"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          {playerTitle && (
            <span className="px-3 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/10 text-xs font-bold text-white truncate max-w-[65%]">
              {playerTitle}
            </span>
          )}
          <div className="w-9 h-9 shrink-0" aria-hidden="true" />
        </div>
      ) : (
        <div className="absolute top-0 inset-x-0 z-30 px-3 pt-[calc(0.625rem+env(safe-area-inset-top,0px))] pb-1.5 flex flex-col gap-2 pointer-events-none">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => (onOpenAutoCut ?? onTryAiTool)?.()}
              aria-label="Open Auto Cut"
              title="Auto Cut"
              className="pointer-events-auto h-9 w-9 rounded-full bg-black/45 backdrop-blur-md border border-white/15 hover:border-[#FF6B00] text-white flex items-center justify-center shrink-0 cursor-pointer touch-manipulation active:scale-95 transition-transform"
            >
              <Scissors className="w-4 h-4 text-[#FF6B00]" />
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.blur();
              }}
              className="pointer-events-auto flex-1 min-w-0 h-9 rounded-full bg-black/45 backdrop-blur-md border border-white/15 focus-within:border-[#FF2E93] flex items-center px-3 gap-2"
            >
              <Search className="w-3.5 h-3.5 text-white/75 shrink-0" />
              <input
                type="search"
                enterKeyHint="send"
                autoComplete="off"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search VoomCut"
                className="flex-1 min-w-0 bg-transparent text-xs text-white placeholder-white/60 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="w-5 h-5 rounded-full flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </form>
          </div>

          {/* Category Filter Tabs */}
          <div
            className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
            role="tablist"
            aria-label="Template categories"
          >
            {(['All', 'Trending', 'Cinematic', 'Vlogs', 'Shorts'] as const).map(
              (cat) => {
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setCategoryFilter(cat);
                      setActiveIndex(0);
                      feedScrollRef.current?.scrollTo({top: 0, behavior: 'smooth'});
                    }}
                    className={`h-7 px-3 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 backdrop-blur-md border transition-colors cursor-pointer touch-manipulation ${
                      active
                        ? 'bg-[#FF2E93] border-[#FF2E93] text-white shadow-sm shadow-[#FF2E93]/35'
                        : 'bg-black/45 border-white/15 text-white/85 hover:text-white hover:border-white/35'
                    }`}
                  >
                    {cat}
                  </button>
                );
              }
            )}
          </div>

          {/* Subtle Dismissible Smart Tip */}
          {!dismissedFeedTip && (
            <div className="pointer-events-auto self-start inline-flex items-center gap-1.5 max-w-[92%] rounded-full bg-black/55 backdrop-blur-md border border-white/15 pl-2.5 pr-1 py-1 text-[10.5px] text-white/90">
              <Sparkles className="w-3 h-3 text-[#FF85C0] shrink-0" />
              <span className="truncate">
                Tip: Post templates to earn XP &amp; try Auto Cut for instant beats
              </span>
              <button
                type="button"
                onClick={() => setDismissedFeedTip(true)}
                aria-label="Dismiss tip"
                className="w-4.5 h-4.5 rounded-full flex items-center justify-center text-white/60 hover:text-white shrink-0 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Transient Feedback Toast */}
      {toastMessage && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-40 max-w-[90vw] rounded-full bg-[#14141C]/95 backdrop-blur-md border border-white/15 px-3.5 py-1.5 flex items-center gap-1.5 text-xs text-white font-medium shadow-2xl">
          <Check className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
          <span className="truncate">{toastMessage}</span>
        </div>
      )}

      {/* Full-Screen Vertical Swipe Feed OR Dark Studio Empty State */}
      {filteredTemplates.length === 0 ? (
        <div className="flex-1 min-h-0 flex items-center justify-center p-6 bg-[#0B0B0F]">
          <div className="w-full max-w-xs rounded-2xl bg-[#14141C] border border-white/10 p-5 text-center space-y-3 shadow-2xl">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#FF6B00] to-[#FF2E93] mx-auto flex items-center justify-center text-white">
              <Film className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-white">
                {templates.length === 0
                  ? 'No templates yet'
                  : 'No matching templates'}
              </h2>
              <p className="text-xs text-white/60 leading-relaxed">
                {templates.length === 0
                  ? 'Post a template from the editor or start a quick edit with Auto Cut.'
                  : 'Try another search term to explore VoomCut templates.'}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              {templates.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="h-9 px-4 rounded-full bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] text-white text-xs font-semibold cursor-pointer"
                >
                  Clear search
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => (onOpenAutoCut ?? onTryAiTool)?.()}
                    className="h-9 px-4 rounded-full bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Scissors className="w-3.5 h-3.5" />
                    <span>Auto Cut</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRefresh()}
                    disabled={isSyncing}
                    className="h-9 px-3.5 rounded-full bg-[#0B0B0F] border border-white/15 text-xs font-semibold text-white/90 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-[#FF6B00]' : ''}`}
                    />
                    <span>{isSyncing ? 'Syncing' : 'Refresh'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div
          ref={feedScrollRef}
          onScroll={handleFeedScroll}
          className="flex-1 min-h-0 w-full overflow-y-auto overscroll-y-contain snap-y snap-mandatory no-scrollbar"
        >
          {filteredTemplates.map((tpl, idx) => {
            const creatorHandle = deriveCreatorHandle(tpl);
            const isFollowing = followedCreators.some(
              (h) => h.toLowerCase() === creatorHandle.toLowerCase()
            );
            const isLiked = likedIds.includes(tpl.id);
            const isSaved = favoriteIds.includes(tpl.id);
            const comments = templateComments[tpl.id] ?? [];
            const likeCount =
              (tpl.likesCount ?? 0) +
              (isLiked && (tpl.likesCount ?? 0) === 0 ? 1 : 0);
            const bookmarkCount =
              (tpl.bookmarksCount ?? 0) +
              (isSaved && (tpl.bookmarksCount ?? 0) === 0 ? 1 : 0);
            const commentCount = Math.max(
              tpl.commentsCount ?? 0,
              comments.length
            );
            const isOwn = isOwnTemplateCheck(tpl);

            return (
              <TemplateFeedSlide
                key={tpl.id}
                template={tpl}
                creatorHandle={creatorHandle}
                isActive={idx === activeIndex}
                isFeedActive={
                  isFeedActive &&
                  !commentTarget &&
                  !moreTarget &&
                  !reportTarget &&
                  !detailTarget
                }
                isNearby={Math.abs(idx - activeIndex) <= 1}
                isMuted={isMuted}
                onAutoplaySoundBlocked={handleAutoplaySoundBlocked}
                isFollowing={isFollowing}
                isLiked={isLiked}
                isSaved={isSaved}
                isOwnTemplate={isOwn}
                likeCount={likeCount}
                commentCount={commentCount}
                bookmarkCount={bookmarkCount}
                onToggleFollow={
                  onToggleFollowCreator
                    ? () =>
                        void handleSafeToggle(() =>
                          onToggleFollowCreator(creatorHandle)
                        )
                    : undefined
                }
                onToggleLike={
                  onToggleLike
                    ? () => void handleSafeToggle(() => onToggleLike(tpl.id))
                    : undefined
                }
                onOpenComments={() => {
                  setCommentDraft('');
                  setCommentTarget(tpl);
                  void onOpenComments?.(tpl.id).catch(() => {
                    showToast(FRIENDLY_NETWORK_ERROR);
                  });
                }}
                onToggleSave={
                  onToggleFavorite
                    ? () =>
                        void handleSafeToggle(() => onToggleFavorite(tpl.id))
                    : undefined
                }
                onOpenMore={() => {
                  setShowLicenseInfo(false);
                  setMoreTarget(tpl);
                }}
                onUseTemplate={() => void handleSafeUseTemplate(tpl)}
                onOpenDetail={() => {
                  setDetailPaused(false);
                  setDetailTarget(tpl);
                }}
                onOpenCreatorProfile={() =>
                  onOpenCreatorProfile?.({
                    handle: creatorHandle,
                    name: tpl.creatorName,
                    avatarUrl: tpl.creatorAvatarUrl,
                    creatorId: tpl.creatorId ?? undefined,
                  })
                }
                onBecameVisible={() => {
                  void onPreviewTemplate(tpl).catch(() => {});
                }}
              />
            );
          })}
        </div>
      )}

      {/* Slide-Up Comments Drawer with Rich Emoji/Sticker/GIF Keyboard */}
      {commentTarget && (
        <div
          className="fixed inset-x-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center"
          style={
            commentVp
              ? {top: `${commentVp.offsetTop}px`, height: `${commentVp.height}px`}
              : {top: 0, bottom: 0}
          }
          onClick={() => {
            setCommentTarget(null);
            setCommentTrayOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Template comments"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#14141C] border border-white/10 shadow-2xl flex flex-col overflow-hidden ${
              commentVp?.keyboardOpen
                ? 'max-h-[96%] pb-0'
                : 'max-h-[82dvh] pb-[env(safe-area-inset-bottom,0px)]'
            }`}
          >
            <div className="flex justify-center pt-2 pb-1 sm:hidden">
              <span className="w-9 h-1 rounded-full bg-white/20" />
            </div>
            <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-white truncate">
                  Comments
                </h2>
                <p className="text-[11px] text-white/55">
                  {(templateComments[commentTarget.id] ?? []).length} comment
                  {(templateComments[commentTarget.id] ?? []).length === 1
                    ? ''
                    : 's'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCommentTarget(null);
                  setCommentTrayOpen(false);
                }}
                aria-label="Close comments"
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/75 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll p-4 space-y-3">
              {(templateComments[commentTarget.id] ?? []).length === 0 ? (
                <div className="py-10 text-center space-y-1.5">
                  <MessageCircle className="w-6 h-6 text-[#FF6B00] mx-auto" />
                  <p className="text-xs font-semibold text-white">
                    No comments yet
                  </p>
                  <p className="text-[11px] text-white/55">
                    Be the first to react or leave a comment.
                  </p>
                </div>
              ) : (
                (templateComments[commentTarget.id] ?? []).map((c) => (
                  <div
                    key={c.id}
                    className="flex items-start gap-2.5"
                  >
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#FF6B00] to-[#FF2E93] p-[1.5px] shrink-0">
                      {c.authorAvatarUrl ? (
                        <img
                          src={c.authorAvatarUrl}
                          alt={c.authorName}
                          className="w-full h-full rounded-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full rounded-full bg-[#0B0B0F] flex items-center justify-center text-[10px] font-bold text-white">
                          {(c.authorName || 'VC').slice(0, 2).toUpperCase()}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-white truncate">
                          {c.authorHandle || c.authorName}
                        </span>
                        <span className="text-[10px] text-white/45 shrink-0">
                          {formatRelativeTime(c.createdAt)}
                        </span>
                      </div>
                      <RichCommentBody text={c.text} />
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Quick Reaction Strip */}
            <div className="px-3 py-1.5 border-t border-white/[0.06] bg-[#0B0B0F] flex items-center justify-between gap-1 overflow-x-auto no-scrollbar">
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    setCommentDraft((prev) => `${prev}${emoji}`.slice(0, 240));
                    commentInputRef.current?.focus();
                  }}
                  aria-label={`Add reaction ${emoji}`}
                  className="h-8 min-w-[34px] rounded-full hover:bg-white/10 active:scale-90 transition flex items-center justify-center text-lg cursor-pointer shrink-0"
                >
                  {emoji}
                </button>
              ))}
            </div>

            {/* Composer Bar with Emoji / Sticker / GIF Toggle */}
            <form
              onSubmit={(e) => void handleSubmitComment(e)}
              className="px-3 py-2 bg-[#0B0B0F] flex items-center gap-1.5"
            >
              <button
                type="button"
                onClick={() => {
                  if (commentTrayOpen && commentTrayTab === 'emoji') {
                    setCommentTrayOpen(false);
                    commentInputRef.current?.focus();
                  } else {
                    setCommentTrayTab('emoji');
                    setCommentTrayOpen(true);
                  }
                }}
                aria-label="Emoji keyboard"
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition ${
                  commentTrayOpen && commentTrayTab === 'emoji'
                    ? 'bg-[#FF6B00]/20 text-[#FF6B00]'
                    : 'text-white/65 hover:text-white hover:bg-white/10'
                }`}
              >
                <Smile className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (commentTrayOpen && commentTrayTab === 'stickers') {
                    setCommentTrayOpen(false);
                    commentInputRef.current?.focus();
                  } else {
                    setCommentTrayTab('stickers');
                    setCommentTrayOpen(true);
                  }
                }}
                aria-label="Stickers"
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition ${
                  commentTrayOpen && commentTrayTab === 'stickers'
                    ? 'bg-[#FF2E93]/20 text-[#FF2E93]'
                    : 'text-white/65 hover:text-white hover:bg-white/10'
                }`}
              >
                <Sticker className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (commentTrayOpen && commentTrayTab === 'gifs') {
                    setCommentTrayOpen(false);
                    commentInputRef.current?.focus();
                  } else {
                    setCommentTrayTab('gifs');
                    setCommentTrayOpen(true);
                  }
                }}
                aria-label="GIF reactions"
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition ${
                  commentTrayOpen && commentTrayTab === 'gifs'
                    ? 'bg-[#FF85C0]/20 text-[#FF85C0]'
                    : 'text-white/65 hover:text-white hover:bg-white/10'
                }`}
              >
                <Sparkles className="w-4 h-4" />
              </button>

              <input
                ref={commentInputRef}
                type="text"
                enterKeyHint="send"
                autoComplete="off"
                maxLength={240}
                value={commentDraft}
                onFocus={() => setCommentTrayOpen(false)}
                onChange={(e) => setCommentDraft(e.target.value)}
                placeholder="Add a comment..."
                className="flex-1 min-w-0 h-9 px-3 rounded-full bg-[#14141C] border border-white/15 text-xs text-white placeholder-white/45 focus:outline-none focus:border-[#FF2E93]"
              />
              <button
                type="submit"
                disabled={!commentDraft.trim()}
                aria-label="Send comment"
                className="w-9 h-9 rounded-full bg-[#FF2E93] hover:bg-[#EC4899] text-white flex items-center justify-center disabled:opacity-45 cursor-pointer shrink-0 transition active:scale-95"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>

            {commentTrayOpen && (
              <RichExpressionTray
                activeTab={commentTrayTab}
                onChangeTab={setCommentTrayTab}
                onSelectEmoji={(em) =>
                  setCommentDraft((prev) => `${prev}${em}`.slice(0, 240))
                }
                onSelectSticker={(sticker) =>
                  void sendRichCommentPayload(encodeStickerComment(sticker.id))
                }
                onSelectGif={(gif) =>
                  void sendRichCommentPayload(encodeGifComment(gif.id))
                }
                onSwitchToKeyboard={() => {
                  setCommentTrayOpen(false);
                  commentInputRef.current?.focus();
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* Sleek More (•••) Bottom Sheet */}
      {moreTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center"
          onClick={() => {
            setMoreTarget(null);
            setShowLicenseInfo(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Template options"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl bg-[#14141C] border border-white/10 shadow-2xl overflow-hidden pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]"
          >
            <div className="flex justify-center pt-2 pb-1 sm:hidden">
              <span className="w-9 h-1 rounded-full bg-white/20" />
            </div>
            <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white truncate">
                {moreTarget.title}
              </span>
              <button
                type="button"
                onClick={() => {
                  setMoreTarget(null);
                  setShowLicenseInfo(false);
                }}
                aria-label="Close options"
                className="w-7 h-7 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/75 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-2 space-y-1">
              <button
                type="button"
                onClick={() => void handleShareTemplate(moreTarget)}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/5 text-xs font-semibold text-white flex items-center gap-3 cursor-pointer text-left"
              >
                <Share2 className="w-4 h-4 text-[#FF6B00] shrink-0" />
                <span>Share link</span>
              </button>

              <button
                type="button"
                onClick={() => setShowLicenseInfo((v) => !v)}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/5 text-xs font-semibold text-white flex items-center justify-between cursor-pointer text-left"
              >
                <span className="flex items-center gap-3">
                  <Info className="w-4 h-4 text-white/80 shrink-0" />
                  <span>Audio &amp; license info</span>
                </span>
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              </button>

              {showLicenseInfo && (
                <div className="mx-3 mb-1 rounded-xl bg-[#0B0B0F] border border-white/10 p-3 space-y-1.5 text-[11px] text-white/75">
                  <div className="flex items-center gap-2 text-white font-semibold">
                    <Music className="w-3.5 h-3.5 text-[#FF6B00]" />
                    <span>VoomCut Community Audio</span>
                  </div>
                  <p className="leading-relaxed">
                    Free to remix and export inside VoomCut. Credit{' '}
                    <span className="text-white font-medium">
                      {deriveCreatorHandle(moreTarget)}
                    </span>{' '}
                    when sharing externally.
                  </p>
                </div>
              )}

              {onReportTemplate && (
                <button
                  type="button"
                  onClick={() => handleOpenReport(moreTarget)}
                  className="w-full px-3 py-2.5 rounded-xl hover:bg-white/5 text-xs font-semibold text-white flex items-center gap-3 cursor-pointer text-left"
                >
                  <Flag className="w-4 h-4 text-[#FF2E93] shrink-0" />
                  <span>Report</span>
                </button>
              )}

              {isOwnTemplateCheck(moreTarget) && (
                <button
                  type="button"
                  onClick={() => {
                    const id = moreTarget.id;
                    setMoreTarget(null);
                    void onDeleteTemplate(id)
                      .then(() => showToast('Template removed.'))
                      .catch(() => showToast(FRIENDLY_NETWORK_ERROR));
                  }}
                  className="w-full px-3 py-2.5 rounded-xl hover:bg-[#FF2E93]/15 text-xs font-semibold text-[#FF2E93] flex items-center gap-3 cursor-pointer text-left"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>Delete template</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Report Template Bottom Sheet */}
      {reportTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center"
          onClick={() => setReportTarget(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tpl-report-title"
        >
          <form
            onSubmit={(e) => void handleSubmitReport(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#14141C] border border-white/10 overflow-hidden shadow-2xl pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]"
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <Flag className="w-4 h-4 text-[#FF2E93] shrink-0" />
                <h2
                  id="tpl-report-title"
                  className="text-sm font-bold text-white truncate"
                >
                  Report Template
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                aria-label="Close report"
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/75 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div className="space-y-1.5">
                {REPORT_REASONS.map((reason) => {
                  const active = reportReason === reason;
                  return (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => setReportReason(reason)}
                      className={`w-full px-3 py-2.5 rounded-xl border text-left text-xs font-medium flex items-center justify-between cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#FF2E93]/15 border-[#FF2E93] text-white'
                          : 'bg-[#0B0B0F] border-white/10 text-white/75 hover:border-white/25'
                      }`}
                    >
                      <span>{reason}</span>
                      {active && <Check className="w-3.5 h-3.5 text-[#FF2E93]" />}
                    </button>
                  );
                })}
              </div>

              <textarea
                rows={2}
                enterKeyHint="send"
                autoComplete="off"
                maxLength={500}
                value={reportDetails}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (!reportBusy) void handleSubmitReport(e);
                  }
                }}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Additional details (optional)"
                className="w-full p-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#FF2E93] resize-none"
              />

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  className="px-3 py-2 rounded-full text-xs font-medium text-white/65 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reportBusy}
                  className="px-4 py-2 rounded-full bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {reportBusy ? 'Submitting...' : 'Submit'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Full-Screen Template Detail View (from "VoomCut · Try this template" pill) */}
      {detailTarget && (() => {
        const detailHandle = deriveCreatorHandle(detailTarget);
        const detailVideoUrl = safeMediaUrl(detailTarget.previewVideoUrl);
        const detailThumbUrl = safeMediaUrl(detailTarget.thumbnailUrl);
        const detailUses = Math.max(0, detailTarget.usesCount ?? 0);
        const detailHashtags = Array.isArray(detailTarget.hashtags)
          ? detailTarget.hashtags
              .map((h) => (h.startsWith('#') ? h : `#${h}`))
              .slice(0, 6)
          : [];
        const detailCaption =
          detailTarget.description?.trim() || detailTarget.title;

        return (
          <div className="fixed inset-0 z-50 bg-[#0B0B0F] text-white flex flex-col overflow-hidden select-none">
            {/* Top Bar: < Back Left | Centered VoomCut Brand Mark */}
            <header className="shrink-0 h-14 px-3 pt-[env(safe-area-inset-top,0px)] flex items-center justify-between bg-[#0B0B0F]/95 border-b border-white/[0.06]">
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                aria-label="Back to templates"
                className="w-9 h-9 rounded-full bg-[#14141C] border border-white/10 flex items-center justify-center text-white/90 hover:bg-white/10 active:scale-95 transition cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#FF6B00] to-[#FF2E93] flex items-center justify-center shadow-md shadow-[#FF2E93]/25">
                  <svg
                    viewBox="0 0 32 32"
                    fill="none"
                    className="w-4 h-4"
                    aria-hidden="true"
                  >
                    <path
                      d="M6.5 8.5L14.2 23.5H17.8L25.5 8.5H20.8L16 18.2L11.2 8.5H6.5Z"
                      fill="#FFFFFF"
                    />
                    <path d="M21 6.5L26 9.5L21 12.5V6.5Z" fill="#FFFFFF" />
                  </svg>
                </span>
                <span className="text-base font-extrabold tracking-tight">
                  <span className="text-white">Voom</span>
                  <span className="bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] bg-clip-text text-transparent">
                    Cut
                  </span>
                </span>
              </div>

              <div className="w-9 h-9 shrink-0" aria-hidden="true" />
            </header>

            {/* Center: Large 9:16 Vertical Preview */}
            <main className="flex-1 min-h-0 flex flex-col items-center justify-center px-4 py-3 gap-3 overflow-hidden">
              <div
                onClick={() => {
                  const vid = detailVideoRef.current;
                  if (!vid) return;
                  if (vid.paused) {
                    setDetailPaused(false);
                    void vid.play().catch(() => {
                      vid.muted = true;
                      void vid.play().catch(() => undefined);
                    });
                  } else {
                    setDetailPaused(true);
                    vid.pause();
                  }
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault();
                    const vid = detailVideoRef.current;
                    if (!vid) return;
                    if (vid.paused) {
                      setDetailPaused(false);
                      void vid.play().catch(() => undefined);
                    } else {
                      setDetailPaused(true);
                      vid.pause();
                    }
                  }
                }}
                className="relative h-full max-h-[calc(100%-86px)] w-auto max-w-full aspect-[9/16] rounded-2xl overflow-hidden bg-[#14141C] border border-white/10 shadow-2xl cursor-pointer flex items-center justify-center"
              >
                {detailVideoUrl ? (
                  <video
                    ref={detailVideoRef}
                    src={detailVideoUrl}
                    poster={detailThumbUrl}
                    autoPlay
                    loop
                    playsInline
                    preload="auto"
                    onPlay={() => setDetailPaused(false)}
                    onPause={() => setDetailPaused(true)}
                    onLoadedData={(e) => {
                      const vid = e.currentTarget;
                      vid.muted = false;
                      void vid.play().catch(() => {
                        vid.muted = true;
                        void vid.play().catch(() => undefined);
                      });
                    }}
                    className="w-full h-full object-cover"
                  />
                ) : detailThumbUrl ? (
                  <img
                    src={detailThumbUrl}
                    alt={detailTarget.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-white/45 px-4 text-center">
                    <Film className="w-8 h-8" />
                    <span className="text-xs font-medium">{detailTarget.title}</span>
                  </div>
                )}

                {detailVideoUrl && detailPaused && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/25 pointer-events-none">
                    <div className="w-12 h-12 rounded-full bg-black/60 border border-white/20 backdrop-blur-md flex items-center justify-center">
                      <Play className="w-5 h-5 text-white fill-white ml-0.5" />
                    </div>
                  </div>
                )}
              </div>

              {/* Below Preview: @creatorhandle + compact uses badge + caption/hashtags */}
              <div className="w-full max-w-sm shrink-0 space-y-1.5 px-1">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailTarget;
                      setDetailTarget(null);
                      onOpenCreatorProfile?.({
                        handle: detailHandle,
                        name: target.creatorName,
                        avatarUrl: target.creatorAvatarUrl,
                        creatorId: target.creatorId ?? undefined,
                      });
                    }}
                    className="text-sm font-bold text-white hover:underline truncate cursor-pointer"
                  >
                    {detailHandle}
                  </button>
                  <span className="px-2 py-0.5 rounded-full bg-[#14141C] border border-white/10 text-[11px] font-semibold tabular-nums text-white/80 shrink-0">
                    {formatCompactCount(detailUses)} uses
                  </span>
                </div>

                <p className="text-xs text-white/80 line-clamp-2 leading-snug">
                  {detailCaption}
                </p>

                {detailHashtags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {detailHashtags.map((tag) => (
                      <span
                        key={tag}
                        className="text-[11px] font-medium text-[#FF6B00]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </main>

            {/* Bottom Full-Width Use Template in VoomCut CTA */}
            <footer className="shrink-0 px-4 pt-2 pb-[calc(14px+env(safe-area-inset-bottom,0px))] bg-[#0B0B0F] border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() => {
                  const tpl = detailTarget;
                  setDetailTarget(null);
                  void handleSafeUseTemplate(tpl);
                }}
                className="w-full max-w-md mx-auto h-12 rounded-full bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] text-white text-sm font-bold shadow-[0_8px_24px_rgba(255,46,147,0.4)] hover:opacity-95 active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
              >
                <span className="w-4 h-4 rounded-[4px] bg-white/20 flex items-center justify-center shrink-0">
                  <svg
                    viewBox="0 0 32 32"
                    fill="none"
                    className="w-3 h-3"
                    aria-hidden="true"
                  >
                    <path
                      d="M6.5 8.5L14.2 23.5H17.8L25.5 8.5H20.8L16 18.2L11.2 8.5H6.5Z"
                      fill="#FFFFFF"
                    />
                    <path d="M21 6.5L26 9.5L21 12.5V6.5Z" fill="#FFFFFF" />
                  </svg>
                </span>
                <span>Use template in VoomCut</span>
              </button>
            </footer>
          </div>
        );
      })()}
    </div>
  );
}
