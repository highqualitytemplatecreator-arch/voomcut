import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Clock,
  Film,
  Flag,
  Lock,
  Pause,
  Play,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AspectRatio,
  PublishedTemplate,
  TimelineClip,
} from '../types/editor';
import {getMediaBlob} from '../utils/db';
import {formatTimecode} from '../utils/timecode';
import {getTemplateRequiredClipCount} from '../utils/templateSlots';

interface ResolvedVisualClip {
  clip: TimelineClip;
  kind: 'video' | 'image';
  url?: string;
  start: number;
  end: number;
  duration: number;
}

interface ResolvedAudioClip {
  clip: TimelineClip;
  url?: string;
  start: number;
  end: number;
}

export interface TemplatePreviewModalProps {
  template: PublishedTemplate;
  creatorHandle: string;
  isOwnTemplate?: boolean;
  isFollowing?: boolean;
  onUseTemplate: (tpl: PublishedTemplate) => void | Promise<void>;
  onFollowCreator?: (handle: string) => void | Promise<void>;
  onOpenCreatorProfile?: (creator: {
    handle: string;
    name?: string;
    avatarUrl?: string;
    creatorId?: string;
  }) => void;
  onReport?: (tpl: PublishedTemplate) => void;
  onClose: () => void;
}

function aspectRatioToCss(ratio?: AspectRatio): string {
  switch (ratio) {
    case '16:9':
      return '16 / 9';
    case '4:5':
      return '4 / 5';
    case '3:4':
      return '3 / 4';
    case '1:1':
      return '1 / 1';
    case '9:16':
    default:
      return '9 / 16';
  }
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

export function TemplatePreviewModal({
  template,
  creatorHandle,
  isOwnTemplate = false,
  isFollowing = false,
  onUseTemplate,
  onFollowCreator,
  onOpenCreatorProfile,
  onReport,
  onClose,
}: TemplatePreviewModalProps) {
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [singleVideoDuration, setSingleVideoDuration] = useState(0);
  const [singleVideoFailed, setSingleVideoFailed] = useState(false);
  const [showCenterFlash, setShowCenterFlash] = useState<'play' | 'pause' | null>(
    null
  );
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});

  const singleVideoRef = useRef<HTMLVideoElement>(null);
  const seqVideoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const flashTimerRef = useRef<number | null>(null);
  const blobUrlsRef = useRef<string[]>([]);

  // Resolve any local IndexedDB blobs for clips missing a public https URL
  // (e.g., when viewing a freshly published template offline or before sync finishes)
  useEffect(() => {
    let cancelled = false;
    const created: string[] = [];

    const loadMedia = async () => {
      const assets = template.projectSnapshot?.mediaLibrary ?? [];
      const nextMap: Record<string, string> = {};
      for (const asset of assets) {
        const direct =
          safeMediaUrl(asset.presetUrl) ?? safeMediaUrl(asset.thumbnailUrl);
        if (direct && !direct.startsWith('blob:')) {
          nextMap[asset.id] = direct;
          continue;
        }
        try {
          const blob = await getMediaBlob(asset.id);
          if (blob && blob.size > 0 && !cancelled) {
            const objUrl = URL.createObjectURL(blob);
            created.push(objUrl);
            nextMap[asset.id] = objUrl;
          } else if (direct) {
            nextMap[asset.id] = direct;
          }
        } catch {
          if (direct) nextMap[asset.id] = direct;
        }
      }
      if (!cancelled) {
        blobUrlsRef.current = created;
        setResolvedUrls(nextMap);
      } else {
        created.forEach((u) => URL.revokeObjectURL(u));
      }
    };

    void loadMedia();
    return () => {
      cancelled = true;
      created.forEach((u) => URL.revokeObjectURL(u));
      blobUrlsRef.current = [];
    };
  }, [template]);

  // Extract ordered visual sequence & audio track from the template snapshot
  const {visualClips, audioClip, sequenceDuration} = useMemo(() => {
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
    const visual: ResolvedVisualClip[] = chosen.map((clip) => {
      const asset = clip.mediaId ? assetById.get(clip.mediaId) : undefined;
      const url =
        (clip.mediaId ? resolvedUrls[clip.mediaId] : undefined) ??
        safeMediaUrl(asset?.presetUrl) ??
        safeMediaUrl(asset?.thumbnailUrl);
      const dur = Math.max(0.5, Number(clip.duration) || asset?.duration || 4);
      const start = Number.isFinite(clip.startTime) ? Math.max(0, clip.startTime) : cursor;
      const end = start + dur;
      cursor = Math.max(cursor, end);
      return {
        clip,
        kind: clip.type === 'video' ? 'video' : 'image',
        url,
        start,
        end,
        duration: dur,
      };
    });

    const firstAudioClip = allClips
      .filter((c) => c.type === 'audio' && !c.muted && c.volume > 0)
      .sort((a, b) => a.startTime - b.startTime)[0];
    let audio: ResolvedAudioClip | undefined;
    if (firstAudioClip) {
      const asset = firstAudioClip.mediaId
        ? assetById.get(firstAudioClip.mediaId)
        : undefined;
      const url =
        (firstAudioClip.mediaId ? resolvedUrls[firstAudioClip.mediaId] : undefined) ??
        safeMediaUrl(asset?.presetUrl);
      if (url) {
        audio = {
          clip: firstAudioClip,
          url,
          start: Math.max(0, firstAudioClip.startTime || 0),
          end:
            Math.max(0, firstAudioClip.startTime || 0) +
            Math.max(0.5, firstAudioClip.duration || 0),
        };
      }
    }

    const total = Math.max(
      1,
      Number(template.duration) || cursor || 5
    );
    return {visualClips: visual, audioClip: audio, sequenceDuration: total};
  }, [template, resolvedUrls]);

  // Decide between single Supabase video preview URL vs multi-clip playback
  const derivedVideoUrl = useMemo(() => {
    const direct = safeMediaUrl(template.previewVideoUrl);
    if (direct && !direct.startsWith('blob:')) return direct;
    const firstVideoClip = visualClips.find((v) => v.kind === 'video' && v.url);
    return firstVideoClip?.url ?? direct;
  }, [template.previewVideoUrl, visualClips]);

  const useSingleVideo = Boolean(derivedVideoUrl) && !singleVideoFailed;
  const totalDuration = useSingleVideo
    ? singleVideoDuration > 0
      ? singleVideoDuration
      : Math.max(1, Number(template.duration) || 5)
    : sequenceDuration;

  // Determine the currently active clip and text overlay during multi-clip playback
  const activeVisual = useMemo(() => {
    if (visualClips.length === 0) return undefined;
    return (
      visualClips.find((v) => currentTime >= v.start && currentTime < v.end) ??
      visualClips[visualClips.length - 1]
    );
  }, [visualClips, currentTime]);

  const activeTextClips = useMemo(() => {
    const allClips = template.projectSnapshot?.clips ?? [];
    return allClips.filter(
      (c) =>
        c.type === 'text' &&
        currentTime >= c.startTime &&
        currentTime < c.startTime + Math.max(0.5, c.duration)
    );
  }, [template.projectSnapshot?.clips, currentTime]);

  // Reset state whenever template changes
  useEffect(() => {
    setIsPlaying(true);
    setCurrentTime(0);
    setSingleVideoFailed(false);
    setSingleVideoDuration(0);
    setMediaNotice(null);
  }, [template.id]);

  // Close cleanly with Escape key
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Sync single video Play/Pause and Mute/Unmute
  useEffect(() => {
    if (!useSingleVideo) return;
    const el = singleVideoRef.current;
    if (!el) return;
    el.muted = isMuted;
    if (isPlaying) {
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Autoplay blocked with sound — retry muted smoothly
          if (!el.muted) {
            el.muted = true;
            setIsMuted(true);
            void el.play().catch(() => {});
          }
        });
      }
    } else {
      el.pause();
    }
  }, [useSingleVideo, isPlaying, isMuted, derivedVideoUrl]);

  // Smooth multi-clip playback clock (rAF) when not using a single video file
  useEffect(() => {
    if (useSingleVideo || !isPlaying) return;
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
  }, [useSingleVideo, isPlaying, totalDuration]);

  // Sync multi-clip video element when activeVisual is a video clip
  useEffect(() => {
    if (useSingleVideo || activeVisual?.kind !== 'video' || !activeVisual.url) {
      return;
    }
    const el = seqVideoRef.current;
    if (!el) return;
    el.muted = isMuted;
    const targetOffset =
      (activeVisual.clip.sourceStart || 0) +
      Math.max(0, currentTime - activeVisual.start) *
        (activeVisual.clip.speed || 1);
    if (Math.abs(el.currentTime - targetOffset) > 0.45) {
      try {
        el.currentTime = targetOffset;
      } catch {
        // Ignore seek errors before ready
      }
    }
    if (isPlaying) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [useSingleVideo, activeVisual, isPlaying, isMuted, currentTime]);

  // Sync audio clip during multi-clip playback
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !audioClip?.url) return;
    audio.muted = isMuted || useSingleVideo;
    if (!useSingleVideo && isPlaying && currentTime >= audioClip.start && currentTime < audioClip.end) {
      const target =
        (audioClip.clip.sourceStart || 0) + (currentTime - audioClip.start);
      if (Math.abs(audio.currentTime - target) > 0.45) {
        try {
          audio.currentTime = target;
        } catch {
          // Ignore seek before ready
        }
      }
      void audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [audioClip, isPlaying, isMuted, useSingleVideo, currentTime]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const triggerPlayToggle = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      setShowCenterFlash(next ? 'play' : 'pause');
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      flashTimerRef.current = window.setTimeout(
        () => setShowCenterFlash(null),
        520
      );
      return next;
    });
  }, []);

  const handleSeek = (ratio: number) => {
    const clamped = Math.max(0, Math.min(1, ratio));
    const target = clamped * totalDuration;
    setCurrentTime(target);
    if (useSingleVideo && singleVideoRef.current) {
      try {
        singleVideoRef.current.currentTime = target;
      } catch {
        // Ignore seek errors
      }
    }
  };

  const progressPct =
    totalDuration > 0
      ? Math.max(0, Math.min(100, (currentTime / totalDuration) * 100))
      : 0;

  const clipLocalProgress =
    activeVisual && activeVisual.duration > 0
      ? Math.max(
          0,
          Math.min(1, (currentTime - activeVisual.start) / activeVisual.duration)
        )
      : 0;

  const clipCount = getVisualClipCount(template);
  const avatarInitials = (template.creatorName || creatorHandle.replace(/^@/, '') || 'VC')
    .slice(0, 2)
    .toUpperCase();

  const followersOnlyLocked =
    !isOwnTemplate &&
    template.advancedOptions?.visibility === 'followers' &&
    !isFollowing;
  const remixDisabled =
    !isOwnTemplate && template.advancedOptions?.allowRemixes === false;

  const audioCheckLabel =
    template.audioCheck?.summary || 'Audio & license check passed';

  const cssAspect = aspectRatioToCss(template.aspectRatio);
  const fallbackPoster =
    safeMediaUrl(template.thumbnailUrl) ??
    visualClips.find((v) => v.url && v.kind === 'image')?.url;

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#0B0B0F] text-white flex flex-col pt-[env(safe-area-inset-top,0px)]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tpl-preview-title"
    >
      {/* Hidden audio track sync for multi-clip templates */}
      {!useSingleVideo && audioClip?.url && (
        <audio
          ref={audioRef}
          src={audioClip.url}
          preload="auto"
          muted={isMuted}
          loop
          className="hidden"
        />
      )}

      {/* Top Bar: Creator identity + Report + X close button */}
      <header className="h-12 px-3.5 border-b border-white/10 bg-[#0B0B0F]/95 backdrop-blur-md flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() =>
            onOpenCreatorProfile?.({
              handle: creatorHandle,
              name: template.creatorName,
              avatarUrl: template.creatorAvatarUrl,
              creatorId: template.creatorId ?? undefined,
            })
          }
          className="flex items-center gap-2 min-w-0 cursor-pointer text-left"
        >
          <div className="w-8 h-8 rounded-full p-[1.5px] bg-gradient-to-br from-[#FF6B00] to-[#FF2E93] shrink-0">
            {template.creatorAvatarUrl ? (
              <img
                src={template.creatorAvatarUrl}
                alt={template.creatorName || creatorHandle}
                referrerPolicy="no-referrer"
                className="w-full h-full rounded-full object-cover object-center bg-[#14141C]"
              />
            ) : (
              <div className="w-full h-full rounded-full bg-[#14141C] flex items-center justify-center text-[10px] font-bold text-[#FF85C0]">
                {avatarInitials}
              </div>
            )}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate leading-tight">
              {creatorHandle}
            </div>
            <div className="text-[10px] text-white/55 truncate leading-tight">
              {template.creatorName || 'VoomCut Creator'}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {onReport && (
            <button
              type="button"
              onClick={() => onReport(template)}
              aria-label="Report template"
              className="h-8 px-2.5 rounded-lg bg-[#14141C] border border-white/10 hover:border-[#FF2E93]/60 text-[11px] font-medium text-white/75 hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5 text-[#FF6B00]" />
              <span className="hidden sm:inline">Report</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="w-9 h-9 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-white/90 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>
      </header>

      {/* Center Stage: Respects real template aspect ratio cleanly */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="flex-1 min-h-0 relative flex items-center justify-center px-3 py-2.5 bg-[#07070A]">
          {/* Soft ambient glow backdrop */}
          {fallbackPoster && (
            <img
              src={fallbackPoster}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full object-cover scale-110 blur-3xl opacity-20"
            />
          )}

          {/* Aspect-Ratio Locked Motion Preview Frame */}
          <div
            style={{
              aspectRatio: cssAspect,
              maxWidth: '100%',
              maxHeight: '100%',
              height:
                template.aspectRatio === '16:9' ? 'auto' : '100%',
              width:
                template.aspectRatio === '16:9' ? '100%' : 'auto',
            }}
            className="relative z-10 rounded-2xl overflow-hidden bg-[#14141C] border border-white/15 shadow-2xl shadow-black/70 select-none flex items-center justify-center"
          >
            {/* Tap-to-Play/Pause Surface */}
            <button
              type="button"
              onClick={triggerPlayToggle}
              aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
              className="w-full h-full relative flex items-center justify-center cursor-pointer focus:outline-none"
            >
              {useSingleVideo && derivedVideoUrl ? (
                <video
                  ref={singleVideoRef}
                  src={derivedVideoUrl}
                  poster={fallbackPoster}
                  playsInline
                  autoPlay
                  loop
                  muted={isMuted}
                  preload="auto"
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration;
                    if (Number.isFinite(dur) && dur > 0) {
                      setSingleVideoDuration(dur);
                    }
                  }}
                  onTimeUpdate={(e) => {
                    setCurrentTime(e.currentTarget.currentTime || 0);
                  }}
                  onError={() => {
                    setSingleVideoFailed(true);
                    if (visualClips.length === 0 && !fallbackPoster) {
                      setMediaNotice('network unstable please try again later');
                    }
                  }}
                  className="w-full h-full object-contain bg-black"
                />
              ) : activeVisual?.kind === 'video' && activeVisual.url ? (
                <video
                  key={activeVisual.clip.id}
                  ref={seqVideoRef}
                  src={activeVisual.url}
                  poster={fallbackPoster}
                  playsInline
                  autoPlay={isPlaying}
                  muted={isMuted}
                  preload="auto"
                  className="w-full h-full object-contain bg-black"
                />
              ) : activeVisual?.url || fallbackPoster ? (
                <img
                  key={activeVisual?.clip.id || template.id}
                  src={activeVisual?.url || fallbackPoster}
                  alt={template.title}
                  referrerPolicy="no-referrer"
                  style={{
                    transform: `scale(${1 + clipLocalProgress * 0.06})`,
                    transition: isPlaying ? 'transform 120ms linear' : 'none',
                  }}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-white/55 px-4 text-center">
                  <Film className="w-8 h-8 text-[#FF6B00]" />
                  <span className="text-xs font-medium">
                    {mediaNotice || 'Preview ready to edit in VoomCut'}
                  </span>
                </div>
              )}

              {/* Live text overlay preview for multi-clip templates */}
              {!useSingleVideo &&
                activeTextClips.map((tc) => (
                  <div
                    key={tc.id}
                    className="pointer-events-none absolute inset-x-3 bottom-12 text-center"
                  >
                    <span className="inline-block px-2.5 py-1 rounded-lg bg-black/55 backdrop-blur-sm text-xs sm:text-sm font-bold text-white shadow">
                      {tc.textStyle?.text || tc.name}
                    </span>
                  </div>
                ))}

              {/* Crisp center Play/Pause feedback overlay */}
              {(!isPlaying || showCenterFlash) && (
                <span className="pointer-events-none absolute w-14 h-14 rounded-full bg-black/60 backdrop-blur-md border border-white/25 flex items-center justify-center text-white shadow-xl transition-opacity">
                  {isPlaying ? (
                    <Play className="w-6 h-6 fill-white ml-0.5" />
                  ) : (
                    <Pause className="w-6 h-6 fill-white" />
                  )}
                </span>
              )}
            </button>

            {/* Bottom Player Overlay Bar: Time + Mute/Unmute + Thin Progress Bar */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 pt-8 pb-2 px-2.5 bg-gradient-to-t from-black/85 via-black/35 to-transparent flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono-tabular font-semibold text-white/90 bg-black/45 backdrop-blur-sm px-1.5 py-0.5 rounded-md">
                  {formatTimecode(currentTime)} / {formatTimecode(totalDuration)}
                </span>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsMuted((m) => !m);
                  }}
                  aria-label={isMuted ? 'Unmute preview' : 'Mute preview'}
                  className="pointer-events-auto w-7 h-7 rounded-full bg-black/60 backdrop-blur-md border border-white/25 text-white flex items-center justify-center cursor-pointer hover:border-[#FF6B00]"
                >
                  {isMuted ? (
                    <VolumeX className="w-3.5 h-3.5 text-white/85" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-[#FF85C0]" />
                  )}
                </button>
              </div>

              {/* Thin Scrubbable Progress Bar */}
              <div
                role="slider"
                aria-label="Preview progress"
                aria-valuemin={0}
                aria-valuemax={Math.round(totalDuration)}
                aria-valuenow={Math.round(currentTime)}
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (rect.width > 0) {
                    handleSeek((e.clientX - rect.left) / rect.width);
                  }
                }}
                className="pointer-events-auto relative h-2.5 flex items-center cursor-pointer"
              >
                <div className="w-full h-[3px] rounded-full bg-white/25 overflow-hidden">
                  <div
                    style={{width: `${progressPct}%`}}
                    className="h-full rounded-full bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] transition-[width] duration-75"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Compact Dark Studio Metadata Panel */}
        <div className="shrink-0 bg-[#14141C] border-t border-white/10 px-3.5 pt-3 pb-2 space-y-2.5">
          <div className="max-w-lg mx-auto space-y-2.5">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="tpl-preview-title"
                  className="text-sm sm:text-base font-bold text-white truncate"
                >
                  {template.title}
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-white/10 text-[10px] font-semibold text-white/80 shrink-0">
                  {template.category || 'Reels'}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-white/65 line-clamp-2 leading-snug">
                {template.description ||
                  'Reusable VoomCut layout with pre-configured timing, layers, and effects.'}
                {template.hashtags && template.hashtags.length > 0 && (
                  <span className="text-[#FF85C0] font-medium ml-1.5">
                    {template.hashtags
                      .map((h) => (h.startsWith('#') ? h : `#${h}`))
                      .join(' ')}
                  </span>
                )}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[#0B0B0F] border border-white/10 py-1.5 px-2">
                <div className="text-[10px] text-white/50">Clips</div>
                <div className="font-mono-tabular text-xs font-bold text-white mt-0.5">
                  {clipCount}
                </div>
              </div>
              <div className="rounded-xl bg-[#0B0B0F] border border-white/10 py-1.5 px-2">
                <div className="text-[10px] text-white/50">Duration</div>
                <div className="font-mono-tabular text-xs font-bold text-white mt-0.5 flex items-center justify-center gap-1">
                  <Clock className="w-3 h-3 text-[#FF6B00]" />
                  <span>{formatTimecode(totalDuration)}</span>
                </div>
              </div>
              <div className="rounded-xl bg-[#0B0B0F] border border-white/10 py-1.5 px-2">
                <div className="text-[10px] text-white/50">Format</div>
                <div className="font-mono-tabular text-xs font-bold text-[#FF85C0] mt-0.5">
                  {template.aspectRatio}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-[#0B0B0F] border border-white/10 px-2.5 py-1.5 flex items-center gap-2 text-[11px] text-emerald-300/90">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">{audioCheckLabel}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Pinned High-Contrast Bottom Use Template Bar */}
      <footer className="shrink-0 bg-[#14141C] border-t border-white/10 px-3.5 pt-2.5 pb-[max(0.875rem,env(safe-area-inset-bottom,0px))]">
        <div className="max-w-lg mx-auto">
          {followersOnlyLocked ? (
            <button
              type="button"
              onClick={() => void onFollowCreator?.(creatorHandle)}
              className="w-full h-11 rounded-xl bg-white/10 border border-white/20 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
            >
              <Lock className="w-4 h-4 text-[#FF6B00]" />
              <span>Follow {creatorHandle} to use</span>
            </button>
          ) : remixDisabled ? (
            <div className="w-full h-11 rounded-xl bg-white/5 border border-white/10 text-white/55 text-sm font-semibold flex items-center justify-center gap-2">
              <Lock className="w-4 h-4" />
              <span>Remixing disabled by creator</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                void onUseTemplate(template);
              }}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] text-white text-sm font-bold shadow-lg shadow-[#FF2E93]/25 hover:opacity-95 active:scale-[0.99] transition-transform cursor-pointer touch-manipulation"
            >
              Use Template
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
