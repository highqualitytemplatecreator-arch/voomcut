import {Capacitor} from '@capacitor/core';
import {
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  Plus,
  Send,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Type,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import {useMemo, useRef, useState} from 'react';
import type {CreatorProfile, PublishedTemplate} from '../types/editor';
import {getTierForXp} from '../utils/creatorGrowth';
import {
  buildPreliscoHandoffUrl,
  getCreatorPreliscoUrl,
  getShareRowSocialTargets,
  type VisibleSocialBadge,
} from '../utils/socialLinks';
import {useVisualViewport} from '../utils/useVisualViewport';
import {
  VOOMCUT_AI_ERROR,
  invokeVoomcutChatOrScript,
  invokeVoomcutGenerateImage,
} from '../utils/voomcutAiClient';
import {SocialPlatformIcon} from './SocialLinkBadges';

interface PostPublishStudioScreenProps {
  template: PublishedTemplate;
  creatorProfile?: CreatorProfile;
  /** 'template' when publishing a new template; 'video' when exporting a remix */
  mode?: 'template' | 'video';
  /** Local exported video blob/url when arriving from template remix Export */
  exportedVideoBlob?: Blob | null;
  exportedVideoUrl?: string | null;
  exportedFilename?: string;
  publicVideoUrl?: string | null;
  onOpenManageAccounts?: () => void;
  onDone: () => void;
  onClose: () => void;
}

type AiFilterId = 'clean' | 'neon' | 'cinema' | 'golden' | 'vivid' | 'mono';
type OverlayPosition = 'top' | 'center' | 'bottom';

const FILTER_PRESETS: ReadonlyArray<{
  id: AiFilterId;
  label: string;
  cssFilter: string;
  overlayTint?: string;
}> = [
  {id: 'clean', label: 'Clean', cssFilter: 'none'},
  {
    id: 'neon',
    label: 'Neon Glow',
    cssFilter: 'contrast(1.12) saturate(1.32) brightness(1.04)',
    overlayTint:
      'radial-gradient(circle at 50% 25%, rgba(255,46,147,0.22), transparent 65%)',
  },
  {
    id: 'cinema',
    label: 'Cinema',
    cssFilter: 'contrast(1.18) saturate(0.88) brightness(0.96)',
    overlayTint:
      'linear-gradient(180deg, rgba(16,24,48,0.22), rgba(255,107,0,0.12))',
  },
  {
    id: 'golden',
    label: 'Golden',
    cssFilter: 'sepia(0.24) saturate(1.28) brightness(1.06)',
    overlayTint:
      'linear-gradient(180deg, rgba(255,168,76,0.18), transparent 65%)',
  },
  {
    id: 'vivid',
    label: 'Vivid',
    cssFilter: 'saturate(1.42) contrast(1.08)',
  },
  {
    id: 'mono',
    label: 'Mono',
    cssFilter: 'grayscale(1) contrast(1.2)',
  },
];

const TEXT_COLORS = [
  '#FFFFFF',
  '#FF2E93',
  '#FF6B00',
  '#FFE066',
  '#38BDF8',
  '#111827',
] as const;

export function PostPublishStudioScreen({
  template,
  creatorProfile,
  mode = 'template',
  exportedVideoBlob = null,
  exportedVideoUrl = null,
  exportedFilename,
  publicVideoUrl = null,
  onOpenManageAccounts,
  onDone,
  onClose,
}: PostPublishStudioScreenProps) {
  const viewport = useVisualViewport();

  const [showCustomizeDrawer, setShowCustomizeDrawer] = useState(false);
  const [overlayText, setOverlayText] = useState('');
  const [overlayDraft, setOverlayDraft] = useState('');
  const [overlayColor, setOverlayColor] = useState<string>('#FFFFFF');
  const [overlayPos, setOverlayPos] = useState<OverlayPosition>('bottom');

  const [glowEnabled, setGlowEnabled] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState<AiFilterId>('clean');
  const [previewCoverUrl, setPreviewCoverUrl] = useState<string | undefined>(
    template.thumbnailUrl
  );

  const [aiBusy, setAiBusy] = useState<'glow' | 'filter' | 'hook' | 'cover' | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [sharingPlatform, setSharingPlatform] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const activeFilter = useMemo(
    () =>
      FILTER_PRESETS.find((f) => f.id === selectedFilter) ?? FILTER_PRESETS[0],
    [selectedFilter]
  );

  const shareTargets = useMemo(
    () => getShareRowSocialTargets(creatorProfile?.socialLinks),
    [creatorProfile?.socialLinks]
  );

  const hasPreliscoLinked = shareTargets.some((t) => t.platform === 'prelisco');
  const hasTiktokLinked = shareTargets.some((t) => t.platform === 'tiktok');
  const primaryTarget: VisibleSocialBadge | null = hasPreliscoLinked
    ? shareTargets.find((t) => t.platform === 'prelisco') ?? null
    : hasTiktokLinked
      ? shareTargets.find((t) => t.platform === 'tiktok') ?? null
      : shareTargets[0] ?? null;

  const captionWithHashtags = useMemo(() => {
    const tags = Array.isArray(template.hashtags)
      ? template.hashtags
          .map((t) => t.trim())
          .filter(Boolean)
          .map((t) => (t.startsWith('#') ? t : `#${t}`))
      : [];
    const baseTags = tags.length > 0 ? tags : ['#VoomCut', '#Edit'];
    const titlePart = (template.title || 'VoomCut Edit').trim();
    const descPart = template.description?.trim();
    const lines = [
      descPart ? `${titlePart} — ${descPart}` : titlePart,
      baseTags.join(' '),
    ];
    return lines.join('\n');
  }, [template.title, template.description, template.hashtags]);

  const creatorPreliscoUrl = useMemo(() => {
    const snapMeta = (
      template.projectSnapshot as {
        templateMeta?: {creatorPreliscoUrl?: string};
      }
    )?.templateMeta;
    return (
      template.creatorPreliscoUrl ||
      snapMeta?.creatorPreliscoUrl ||
      getCreatorPreliscoUrl(creatorProfile)
    );
  }, [template, creatorProfile]);

  const creatorHandle = useMemo(() => {
    const raw =
      template.creatorHandle ||
      creatorProfile?.handle ||
      '@voomcut.creator';
    return raw.startsWith('@') ? raw : `@${raw}`;
  }, [template.creatorHandle, creatorProfile?.handle]);

  // Free creator growth stats (zero paid/Pro upsells)
  const xpValue = Math.max(0, Number(creatorProfile?.creatorXp) || 0);
  const tier = getTierForXp(xpValue);
  const nextXp = tier.nextXp ?? tier.minXp;
  const xpProgress = tier.nextXp
    ? Math.min(100, Math.max(4, Math.round(((xpValue - tier.minXp) / Math.max(1, tier.nextXp - tier.minXp)) * 100)))
    : 100;

  const effectiveVideoUrl = exportedVideoUrl || template.previewVideoUrl;
  const shareableVideoUrl = publicVideoUrl || template.previewVideoUrl || null;

  const showNotice = (msg: string, isError = false) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    if (isError) {
      setStatusToast(null);
      setErrorToast(msg);
    } else {
      setErrorToast(null);
      setStatusToast(msg);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setStatusToast(null);
      setErrorToast(null);
    }, 3200);
  };

  const handleApplyOverlayText = () => {
    const clean = overlayDraft.trim();
    if (!clean) return;
    setOverlayText(clean);
    setOverlayDraft('');
    showNotice('Text added to preview');
  };

  const handleAiGlow = async () => {
    const nextGlow = !glowEnabled;
    setGlowEnabled(nextGlow);
    if (!nextGlow) {
      showNotice('Glow turned off');
      return;
    }
    setAiBusy('glow');
    try {
      const reply = await invokeVoomcutChatOrScript({
        mode: 'chat',
        prompt: `Give a 1-short-line neon glow polish tip (max 10 words) for a VoomCut template titled "${template.title}".`,
        projectName: template.title,
        aspectRatio: template.aspectRatio,
        duration: template.duration,
      });
      setSelectedFilter('neon');
      showNotice(reply.slice(0, 72));
    } catch {
      setSelectedFilter('neon');
      showNotice('Glow applied');
    } finally {
      setAiBusy(null);
    }
  };

  const handleAiSuggestFilter = async () => {
    setAiBusy('filter');
    try {
      const reply = await invokeVoomcutChatOrScript({
        mode: 'chat',
        prompt: `Pick the single best look for a video template titled "${template.title}" (${template.category || 'Shorts'}). Reply with exactly ONE word from: clean, neon, cinema, golden, vivid, mono.`,
        projectName: template.title,
        aspectRatio: template.aspectRatio,
        duration: template.duration,
      });
      const lower = reply.toLowerCase();
      const matched =
        FILTER_PRESETS.find((f) => lower.includes(f.id))?.id ?? 'vivid';
      setSelectedFilter(matched);
      showNotice(
        `AI Filter: ${FILTER_PRESETS.find((f) => f.id === matched)?.label || 'Vivid'}`
      );
    } catch {
      showNotice(VOOMCUT_AI_ERROR, true);
    } finally {
      setAiBusy(null);
    }
  };

  const handleAiHookText = async () => {
    setAiBusy('hook');
    try {
      const reply = await invokeVoomcutChatOrScript({
        mode: 'script',
        prompt: `Write ONE punchy short on-screen video hook (max 6 words, no quotes, no hashtags) for a VoomCut template titled "${template.title}".`,
        projectName: template.title,
        aspectRatio: template.aspectRatio,
        duration: template.duration,
      });
      const cleaned = reply
        .replace(/^["'`]+|["'`]+$/g, '')
        .split('\n')[0]
        .trim()
        .slice(0, 48);
      if (cleaned) {
        setOverlayText(cleaned);
        setOverlayPos('top');
        showNotice('AI hook added to preview');
      } else {
        showNotice(VOOMCUT_AI_ERROR, true);
      }
    } catch {
      showNotice(VOOMCUT_AI_ERROR, true);
    } finally {
      setAiBusy(null);
    }
  };

  const handleAiCover = async () => {
    setAiBusy('cover');
    try {
      const result = await invokeVoomcutGenerateImage({
        prompt: `Vibrant vertical studio cover art for "${template.title}", clean lighting, pink and orange cinematic accents, no text`,
        mode: 'cover',
        aspectRatio: template.aspectRatio || '9:16',
      });
      if (result.imageUrl) {
        setPreviewCoverUrl(result.imageUrl);
        showNotice('AI cover generated');
      } else if (result.svg) {
        setPreviewCoverUrl(
          `data:image/svg+xml;utf8,${encodeURIComponent(result.svg)}`
        );
        showNotice('AI cover generated');
      } else {
        showNotice(VOOMCUT_AI_ERROR, true);
      }
    } catch {
      showNotice(VOOMCUT_AI_ERROR, true);
    } finally {
      setAiBusy(null);
    }
  };

  const handleShareToPrelisco = async () => {
    if (sharingPlatform) return;
    setSharingPlatform('prelisco');
    try {
      const handoffUrl = buildPreliscoHandoffUrl({
        templateId: template.id,
        templateTitle: template.title,
        creatorHandle,
        creatorPreliscoUrl,
        creatorVoomcutId: template.creatorVoomcutId || creatorHandle,
        videoUrl: shareableVideoUrl,
      });
      const shareText = `VoomCut · Try this template: ${template.title} by ${creatorHandle}`;

      if (
        typeof navigator !== 'undefined' &&
        navigator.share &&
        Capacitor.isNativePlatform()
      ) {
        try {
          await navigator.share({
            title: template.title,
            text: shareText,
            url: handoffUrl,
          });
          showNotice('Opened Prelisco Studio');
          return;
        } catch {
          // Fall through to direct link handoff
        }
      }

      if (Capacitor.isNativePlatform()) {
        const opened = window.open(handoffUrl, '_system');
        if (!opened) {
          window.location.href = handoffUrl;
        }
        showNotice('Opening Prelisco Studio...');
      } else {
        const opened = window.open(handoffUrl, '_blank', 'noopener,noreferrer');
        if (!opened) {
          try {
            await navigator.clipboard?.writeText(handoffUrl);
            showNotice('Prelisco link copied!');
          } catch {
            showNotice('Ready! Open Prelisco to post.');
          }
        } else {
          showNotice('Opened Prelisco Studio');
        }
      }
    } catch {
      showNotice(VOOMCUT_AI_ERROR, true);
    } finally {
      setSharingPlatform(null);
    }
  };

  const triggerVideoFallbackDownload = () => {
    if (!exportedVideoBlob) return false;
    try {
      const ext = exportedVideoBlob.type.includes('webm') ? 'webm' : 'mp4';
      const fileName =
        exportedFilename || `voomcut_${template.id || 'edit'}.${ext}`;
      const blobUrl = URL.createObjectURL(exportedVideoBlob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fileName;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
      return true;
    } catch {
      return false;
    }
  };

  const handleShareToSocial = async (target: VisibleSocialBadge) => {
    if (target.platform === 'prelisco') {
      await handleShareToPrelisco();
      return;
    }
    if (sharingPlatform) return;
    setSharingPlatform(target.platform);
    try {
      const shareText = `VoomCut · ${captionWithHashtags}`;

      // 1. Prefer native OS share sheet with the exported video file so user can pick composer directly
      if (
        exportedVideoBlob &&
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function'
      ) {
        const ext = exportedVideoBlob.type.includes('webm') ? 'webm' : 'mp4';
        const fileName = exportedFilename || `voomcut_${template.id || 'edit'}.${ext}`;
        const videoFile = new File([exportedVideoBlob], fileName, {
          type: exportedVideoBlob.type || (ext === 'webm' ? 'video/webm' : 'video/mp4'),
        });
        if (!navigator.canShare || navigator.canShare({files: [videoFile]})) {
          try {
            await navigator.share({
              title: template.title || 'VoomCut Edit',
              text: shareText,
              files: [videoFile],
            });
            showNotice(`Shared to ${target.label}`);
            return;
          } catch (shareErr) {
            if ((shareErr as Error)?.name === 'AbortError') {
              return;
            }
            // Fall through to WebView fallback below
          }
        }
      }

      // 2. WebView fallback: download video + copy caption/hashtags + open platform with feed note
      const copiedCaption = await (async () => {
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(
              `${shareText}${shareableVideoUrl ? `\n${shareableVideoUrl}` : ''}`
            );
            return true;
          }
        } catch {
          // Ignore clipboard restrictions
        }
        return false;
      })();

      const downloaded = triggerVideoFallbackDownload();

      let destUrl = target.url;
      if (target.platform === 'whatsapp') {
        const msg = encodeURIComponent(
          `${shareText}${shareableVideoUrl ? `\n${shareableVideoUrl}` : ''}`
        );
        destUrl = `https://wa.me/?text=${msg}`;
      }

      const opened = window.open(destUrl, '_blank', 'noopener,noreferrer');
      if (!opened && Capacitor.isNativePlatform()) {
        window.open(destUrl, '_system');
      }

      const readyPrefix = downloaded
        ? copiedCaption
          ? 'Video saved & caption copied.'
          : 'Video saved.'
        : copiedCaption
          ? 'Caption & hashtags copied.'
          : 'Ready to post.';
      showNotice(
        `${readyPrefix} ${target.label} may open its main feed if direct upload is blocked.`
      );
    } catch {
      showNotice(VOOMCUT_AI_ERROR, true);
    } finally {
      setSharingPlatform(null);
    }
  };

  const posClass =
    overlayPos === 'top'
      ? 'top-3 inset-x-3'
      : overlayPos === 'center'
        ? 'top-1/2 -translate-y-1/2 inset-x-3'
        : 'bottom-3 inset-x-3';

  return (
    <div
      className="fixed inset-x-0 z-[120] bg-[#0B0B0F] text-white flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
      style={
        viewport
          ? {top: `${viewport.offsetTop}px`, height: `${viewport.height}px`}
          : {top: 0, bottom: 0}
      }
      role="dialog"
      aria-modal="true"
      aria-label="Ready to share"
    >
      {/* Header: < back on left, Done on right */}
      <header className="h-12 px-3 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back"
          className="w-9 h-9 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onDone}
          className="h-8 px-3.5 rounded-full text-xs font-bold text-[#FF85C0] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          Done
        </button>
      </header>

      {/* Main Scrollable Balanced Layout */}
      <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll">
        <div className="w-full max-w-md mx-auto px-5 pb-5 flex flex-col items-center gap-4">
          {/* Centered Title + Subtitle */}
          <div className="text-center space-y-0.5">
            <h1 className="text-xl font-extrabold tracking-tight text-white">
              Ready to share
            </h1>
            <p className="text-xs text-white/60">
              {mode === 'template'
                ? 'Congratulations! You have created a template'
                : 'Your video is ready to post'}
            </p>
          </div>

          {/* Crisp Vertical Preview Card (balanced proportions) */}
          <div
            className={`relative w-full max-w-[210px] aspect-[9/16] rounded-2xl overflow-hidden bg-[#14141C] border transition-all duration-300 ${
              glowEnabled
                ? 'border-[#FF2E93] shadow-[0_0_28px_rgba(255,46,147,0.5),0_0_10px_rgba(255,107,0,0.4)]'
                : 'border-white/15 shadow-2xl shadow-black/50'
            }`}
          >
            {effectiveVideoUrl && !previewCoverUrl?.startsWith('data:') ? (
              <video
                src={effectiveVideoUrl}
                poster={previewCoverUrl}
                autoPlay
                loop
                muted
                playsInline
                className="w-full h-full object-cover transition-[filter] duration-300"
                style={{filter: activeFilter.cssFilter}}
              />
            ) : previewCoverUrl ? (
              <img
                src={previewCoverUrl}
                alt={template.title}
                className="w-full h-full object-cover transition-[filter] duration-300"
                style={{filter: activeFilter.cssFilter}}
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-white/50 bg-gradient-to-b from-[#1A1024] to-[#0B0B0F]">
                <Share2 className="w-7 h-7 text-[#FF2E93]" />
                <span className="text-[11px] font-medium px-3 text-center truncate max-w-full">
                  {template.title}
                </span>
              </div>
            )}

            {activeFilter.overlayTint && (
              <div
                className="pointer-events-none absolute inset-0"
                style={{background: activeFilter.overlayTint}}
              />
            )}

            {glowEnabled && (
              <div className="pointer-events-none absolute inset-0 rounded-2xl ring-2 ring-inset ring-[#FF85C0]/60" />
            )}

            {/* VoomCut Corner Stamp */}
            <div className="pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1 rounded px-1.5 py-0.5 bg-black/65 backdrop-blur-sm border border-white/10">
              <span className="w-2.5 h-2.5 rounded-sm bg-gradient-to-br from-[#FF6B00] to-[#FF2E93] text-[7px] font-extrabold text-white flex items-center justify-center leading-none">
                V
              </span>
              <span className="text-[8.5px] font-semibold text-white/95">
                VoomCut
              </span>
            </div>

            {overlayText && (
              <div className={`pointer-events-none absolute ${posClass} flex justify-center`}>
                <span
                  className="px-2.5 py-1 rounded-lg bg-black/45 backdrop-blur-xs text-center font-extrabold text-xs leading-tight max-w-full break-words shadow-md"
                  style={{
                    color: overlayColor,
                    textShadow: glowEnabled
                      ? '0 0 12px rgba(255,46,147,0.9), 0 2px 6px rgba(0,0,0,0.85)'
                      : '0 2px 6px rgba(0,0,0,0.85)',
                  }}
                >
                  {overlayText}
                </span>
              </div>
            )}
          </div>

          {/* Clean White Primary Share Pill directly below preview */}
          <div className="w-full space-y-2">
            <button
              type="button"
              disabled={sharingPlatform !== null}
              onClick={() =>
                void (primaryTarget && primaryTarget.platform !== 'prelisco'
                  ? handleShareToSocial(primaryTarget)
                  : handleShareToPrelisco())
              }
              className="w-full h-12 rounded-full bg-white hover:bg-white/95 active:scale-[0.99] text-[#0B0B0F] text-sm font-bold flex items-center justify-center gap-2 shadow-xl shadow-black/40 transition-all cursor-pointer disabled:opacity-60"
            >
              {sharingPlatform ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#0B0B0F]" />
              ) : primaryTarget ? (
                <SocialPlatformIcon platform={primaryTarget.platform} size={20} />
              ) : (
                <Share2 className="w-4 h-4 text-[#0B0B0F]" />
              )}
              <span>
                {sharingPlatform
                  ? 'Opening...'
                  : primaryTarget
                    ? `Share to ${primaryTarget.label}`
                    : 'Share to Prelisco'}
              </span>
            </button>

            {(statusToast || errorToast) && (
              <div
                className={`rounded-xl px-3 py-2 text-xs text-center border ${
                  errorToast
                    ? 'bg-[#FF2E93]/15 border-[#FF2E93]/45 text-[#FF85C0]'
                    : 'bg-[#14141C] border-white/15 text-white/90'
                }`}
              >
                {errorToast || statusToast}
              </div>
            )}
          </div>

          {/* Circular Social Share Row (strictly active linked accounts + + Link) */}
          <div className="w-full space-y-2">
            <div className="flex items-start justify-center gap-3.5 flex-wrap px-1">
              {shareTargets.map((target) => (
                <button
                  key={target.platform}
                  type="button"
                  disabled={sharingPlatform !== null}
                  onClick={() => void handleShareToSocial(target)}
                  aria-label={`Share to ${target.label}`}
                  className="flex flex-col items-center gap-1.5 min-w-[50px] group cursor-pointer disabled:opacity-50"
                >
                  <div className="w-11 h-11 rounded-full bg-[#14141C] border border-white/15 group-hover:border-[#FF2E93] flex items-center justify-center shadow-md transition-colors overflow-hidden">
                    <SocialPlatformIcon platform={target.platform} size={26} />
                  </div>
                  <span className="text-[10.5px] font-medium text-white/80 leading-none">
                    {target.label}
                  </span>
                </button>
              ))}

              <button
                type="button"
                onClick={() => {
                  if (onOpenManageAccounts) {
                    onOpenManageAccounts();
                  } else {
                    showNotice('Link social accounts in Settings → Manage accounts');
                  }
                }}
                aria-label="Link more social accounts"
                className="flex flex-col items-center gap-1.5 min-w-[50px] group cursor-pointer"
              >
                <div className="w-11 h-11 rounded-full bg-[#14141C] border border-dashed border-[#FF2E93]/55 group-hover:border-[#FF2E93] flex items-center justify-center text-[#FF85C0] transition-colors">
                  <Plus className="w-5 h-5" />
                </div>
                <span className="text-[10.5px] font-medium text-white/65 leading-none">
                  + Link
                </span>
              </button>
            </div>
          </div>

          {/* Compact Add text · AI Glow Modal Trigger (keeps screen clean) */}
          <button
            type="button"
            onClick={() => setShowCustomizeDrawer(true)}
            className="h-8 px-3.5 rounded-full bg-[#14141C] border border-white/15 hover:border-[#FF2E93]/60 text-[11px] font-semibold text-white/85 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FF85C0]" />
            <span>Add text · AI Glow</span>
            <ChevronRight className="w-3.5 h-3.5 text-white/55" />
          </button>

          {/* Bottom Free Creator Growth Card (ZERO Pro / paid upsells) */}
          <div className="w-full rounded-2xl bg-[#14141C] border border-white/10 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#FF6B00]/25 to-[#FF2E93]/25 border border-[#FF2E93]/40 flex items-center justify-center shrink-0">
                  <Zap className="w-3.5 h-3.5 text-[#FF85C0]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">
                    Lv. {tier.level} · {tier.name}
                  </div>
                  <div className="text-[10.5px] text-white/55 truncate">
                    Free creator path to VoomCut Legend
                  </div>
                </div>
              </div>
              <span className="text-[11px] font-mono-tabular font-bold text-[#FF85C0] shrink-0">
                {xpValue.toLocaleString()} XP
              </span>
            </div>

            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] transition-[width] duration-300"
                style={{width: `${xpProgress}%`}}
              />
            </div>

            <p className="text-[10.5px] text-white/60 leading-snug">
              {tier.nextXp
                ? `${Math.max(0, nextXp - xpValue).toLocaleString()} XP to the next rank. Share your edit to earn more remixes and uses.`
                : 'You reached VoomCut Legend! Keep sharing templates to inspire creators.'}
            </p>
          </div>
        </div>
      </div>

      {/* Compact Modal/Sheet for Add text · AI Glow */}
      {showCustomizeDrawer && (
        <div
          className="fixed inset-0 z-[130] bg-black/65 backdrop-blur-xs flex items-end justify-center"
          onClick={() => setShowCustomizeDrawer(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Add text and AI Glow"
        >
          <div
            className="w-full max-w-md max-h-[85dvh] overflow-y-auto voomcut-scroll rounded-t-3xl bg-[#14141C] border-t border-x border-white/15 p-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))] space-y-3.5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-sm font-bold text-white">
                <Sparkles className="w-4 h-4 text-[#FF85C0]" />
                <span>Add text · AI Glow</span>
              </span>
              <button
                type="button"
                onClick={() => setShowCustomizeDrawer(false)}
                aria-label="Close"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white/80 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Add Text Overlay */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
                  <Type className="w-3.5 h-3.5 text-[#FF2E93]" />
                  <span>Add text</span>
                </span>
                {overlayText && (
                  <button
                    type="button"
                    onClick={() => setOverlayText('')}
                    className="text-[10.5px] text-white/55 hover:text-white flex items-center gap-0.5 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleApplyOverlayText();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  enterKeyHint="send"
                  autoComplete="off"
                  maxLength={60}
                  value={overlayDraft}
                  onChange={(e) => setOverlayDraft(e.target.value)}
                  placeholder="Type overlay text..."
                  className="flex-1 h-9 px-3 rounded-xl bg-[#0B0B0F] border border-white/15 text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#FF2E93]"
                />
                <button
                  type="submit"
                  disabled={!overlayDraft.trim()}
                  aria-label="Apply text overlay"
                  className="h-9 px-3 rounded-xl bg-[#FF2E93] text-white flex items-center justify-center disabled:opacity-40 cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  {TEXT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setOverlayColor(hex)}
                      aria-label={`Text color ${hex}`}
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                        overlayColor === hex
                          ? 'border-[#FF2E93] scale-110'
                          : 'border-white/25'
                      }`}
                      style={{backgroundColor: hex}}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  {(['top', 'center', 'bottom'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setOverlayPos(p)}
                      className={`h-7 px-2.5 rounded-lg text-[10.5px] font-medium capitalize cursor-pointer border ${
                        overlayPos === p
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                          : 'bg-[#0B0B0F] border-white/10 text-white/65'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* VoomCut AI Quick Tools */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={aiBusy !== null}
                onClick={() => void handleAiGlow()}
                className={`h-9 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-55 ${
                  glowEnabled
                    ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                    : 'bg-[#0B0B0F] border-white/15 text-white hover:border-[#FF2E93]/60'
                }`}
              >
                {aiBusy === 'glow' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sun className="w-3.5 h-3.5 text-[#FF6B00]" />
                )}
                <span>Glowing</span>
              </button>

              <button
                type="button"
                disabled={aiBusy !== null}
                onClick={() => void handleAiSuggestFilter()}
                className="h-9 px-2.5 rounded-xl bg-[#0B0B0F] border border-white/15 hover:border-[#FF2E93]/60 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-55"
              >
                {aiBusy === 'filter' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#FF2E93]" />
                )}
                <span>AI Filter</span>
              </button>

              <button
                type="button"
                disabled={aiBusy !== null}
                onClick={() => void handleAiHookText()}
                className="h-9 px-2.5 rounded-xl bg-[#0B0B0F] border border-white/15 hover:border-[#FF2E93]/60 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-55"
              >
                {aiBusy === 'hook' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Wand2 className="w-3.5 h-3.5 text-[#FF85C0]" />
                )}
                <span>AI Hook</span>
              </button>

              <button
                type="button"
                disabled={aiBusy !== null}
                onClick={() => void handleAiCover()}
                className="h-9 px-2.5 rounded-xl bg-[#0B0B0F] border border-white/15 hover:border-[#FF2E93]/60 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-55"
              >
                {aiBusy === 'cover' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="w-3.5 h-3.5 text-[#FF6B00]" />
                )}
                <span>AI Cover</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {FILTER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setSelectedFilter(preset.id)}
                  className={`h-7 px-2.5 rounded-lg text-[10.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer border ${
                    selectedFilter === preset.id
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                      : 'bg-[#0B0B0F] border-white/10 text-white/65'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowCustomizeDrawer(false)}
              className="w-full h-10 rounded-full bg-white text-[#0B0B0F] text-xs font-bold cursor-pointer hover:bg-white/95"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
