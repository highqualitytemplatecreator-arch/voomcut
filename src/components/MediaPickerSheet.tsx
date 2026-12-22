import {useEffect, useMemo, useState} from 'react';
import {
  AudioLines,
  Check,
  ChevronLeft,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Plus,
  Scissors,
  ShieldAlert,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type {MediaAsset, MediaKind, TrackId, VoomcutProject} from '../types/editor';
import {getMediaBlob, listProjects} from '../utils/db';
import {
  ensureMediaLibraryPermissions,
  pickGalleryMedia,
} from '../utils/galleryPicker';
import {ASSET_COASTAL_HIGHWAY} from '../utils/templates';
import {formatShortTimecode} from '../utils/timecode';
import {captureCrispVideoThumbnail} from '../utils/videoThumb';

type SourceTab = 'recent' | 'generated' | 'spaces' | 'stock';
type MediaFilter = 'all' | 'video' | 'photo';

export interface TrimmedPickerSelection {
  name: string;
  kind: MediaKind;
  asset?: MediaAsset;
  file?: File;
  trimStart: number;
  trimEnd: number;
  sourceDuration: number;
  thumbUrl?: string;
}

interface SelectableMediaItem {
  key: string;
  source: SourceTab;
  name: string;
  kind: MediaKind;
  duration: number;
  width?: number;
  height?: number;
  thumbUrl?: string;
  spaceName?: string;
  asset?: MediaAsset;
  stockSpec?: {
    id: string;
    label: string;
    c1: string;
    c2: string;
    c3: string;
    imageUrl?: string;
  };
}

const STUDIO_STOCK_BACKDROPS: {
  id: string;
  label: string;
  c1: string;
  c2: string;
  c3: string;
  imageUrl?: string;
}[] = [
  {
    id: 'stock-coastal',
    label: 'Coastal Cinema',
    c1: '#FFF5FA',
    c2: '#FF2E93',
    c3: '#831843',
    imageUrl: ASSET_COASTAL_HIGHWAY,
  },
  {
    id: 'stock-amber-dusk',
    label: 'Pink Studio Glow',
    c1: '#FF5CAA',
    c2: '#FF2E93',
    c3: '#831843',
  },
  {
    id: 'stock-midnight-grid',
    label: 'Berry Neon',
    c1: '#FBCFE8',
    c2: '#DB2777',
    c3: '#831843',
  },
  {
    id: 'stock-rose-velvet',
    label: 'Rose Velvet',
    c1: '#FFE4F1',
    c2: '#FF2E93',
    c3: '#9D174D',
  },
  {
    id: 'stock-gold-editorial',
    label: 'Peach Rose',
    c1: '#FCE7F3',
    c2: '#F472B6',
    c3: '#BE185D',
  },
  {
    id: 'stock-emerald-noir',
    label: 'Pearl Blush',
    c1: '#FFFFFF',
    c2: '#FBCFE8',
    c3: '#DB2777',
  },
  {
    id: 'stock-violet-haze',
    label: 'Orchid Haze',
    c1: '#FDF2F8',
    c2: '#EC4899',
    c3: '#831843',
  },
  {
    id: 'stock-slate-minimal',
    label: 'Minimal Matte',
    c1: '#FFFFFF',
    c2: '#FFF5FA',
    c3: '#FBCFE8',
  },
];

function renderStockThumbSvg(c1: string, c2: string, c3: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 640"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="55%" stop-color="${c2}"/><stop offset="100%" stop-color="${c3}"/></linearGradient></defs><rect width="360" height="640" fill="url(#g)"/><circle cx="275" cy="140" r="110" fill="rgba(255,255,255,0.12)"/><circle cx="70" cy="520" r="130" fill="rgba(0,0,0,0.22)"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

async function createStockPngFile(spec: {
  label: string;
  c1: string;
  c2: string;
  c3: string;
  imageUrl?: string;
}): Promise<File | null> {
  if (spec.imageUrl) {
    try {
      const res = await fetch(spec.imageUrl);
      if (res.ok) {
        const blob = await res.blob();
        return new File([blob], `${spec.label}.jpg`, {
          type: blob.type || 'image/jpeg',
        });
      }
    } catch {
      // Fall through to canvas synthesis
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
  grad.addColorStop(0, spec.c1);
  grad.addColorStop(0.55, spec.c2);
  grad.addColorStop(1, spec.c3);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1920);

  const glow = ctx.createRadialGradient(800, 380, 30, 800, 380, 520);
  glow.addColorStop(0, 'rgba(255,255,255,0.22)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1080, 1920);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png', 0.92)
  );
  if (!blob) return null;
  const slug = spec.label.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  return new File([blob], `${slug}.png`, {type: 'image/png'});
}

function isGeneratedAsset(asset: MediaAsset): boolean {
  const n = asset.name.toLowerCase();
  return (
    n.includes('ai ') ||
    n.includes('ai_') ||
    n.includes('generated') ||
    n.includes('avatar') ||
    n.includes('freeze') ||
    asset.id.startsWith('ai_')
  );
}

async function probeFileMetadata(
  file: File
): Promise<{duration: number; thumbUrl?: string; kind: MediaKind}> {
  const kind: MediaKind = file.type.startsWith('video/')
    ? 'video'
    : file.type.startsWith('audio/')
      ? 'audio'
      : 'image';
  const objUrl = URL.createObjectURL(file);
  try {
    if (kind === 'image') {
      let thumbUrl: string | undefined;
      await new Promise<void>((resolve) => {
        const img = new Image();
        const timer = window.setTimeout(resolve, 2500);
        img.onload = () => {
          window.clearTimeout(timer);
          try {
            const c = document.createElement('canvas');
            c.width = 240;
            c.height = 135;
            c.getContext('2d')?.drawImage(img, 0, 0, 240, 135);
            thumbUrl = c.toDataURL('image/jpeg', 0.78);
          } catch {
            // ignore
          }
          resolve();
        };
        img.onerror = () => {
          window.clearTimeout(timer);
          resolve();
        };
        img.src = objUrl;
      });
      return {duration: 5, thumbUrl, kind};
    }

    if (kind === 'video') {
      const probed = await captureCrispVideoThumbnail(objUrl, {
        maxEdge: 280,
        quality: 0.78,
      });
      return {
        duration: probed.duration,
        thumbUrl: probed.thumbnailUrl,
        kind,
      };
    }
    return {duration: 8, kind};
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

export function MediaPickerSheet({
  currentProjectId,
  mediaLibrary,
  targetTrack,
  mode = 'media',
  hdEnabled,
  onToggleHd,
  onImportFiles,
  onAddMediaToTimeline,
  onAddTrimmedSelection,
  onExtractAudioFromFile,
  onExtractAudioFromAsset,
  onOpenAiGenerate,
  onClose,
}: {
  currentProjectId: string;
  mediaLibrary: MediaAsset[];
  targetTrack?: TrackId;
  mode?: 'media' | 'extract-audio';
  hdEnabled: boolean;
  onToggleHd: (nextHd: boolean) => void;
  onImportFiles: (
    files: File[],
    forcedTrack?: TrackId,
    trimRanges?: {startTime: number; duration: number}[]
  ) => Promise<void>;
  onAddMediaToTimeline: (
    asset: MediaAsset,
    targetTrack?: TrackId,
    trimRange?: {sourceStart: number; duration: number}
  ) => void;
  onAddTrimmedSelection?: (
    items: TrimmedPickerSelection[],
    targetTrack?: TrackId
  ) => Promise<void>;
  onExtractAudioFromFile?: (file: File) => Promise<void>;
  onExtractAudioFromAsset?: (asset: MediaAsset) => Promise<void>;
  onOpenAiGenerate?: () => void;
  onClose: () => void;
}) {
  const [sourceTab, setSourceTab] = useState<SourceTab>('recent');
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>(
    mode === 'extract-audio' ? 'video' : 'all'
  );
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [spacesItems, setSpacesItems] = useState<SelectableMediaItem[]>([]);
  const [loadingSpaces, setLoadingSpaces] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);

  // Trim / range confirmation screen state before adding clips onto timeline
  const [step, setStep] = useState<'grid' | 'trim'>('grid');
  const [trimItems, setTrimItems] = useState<TrimmedPickerSelection[]>([]);
  const [activeTrimIdx, setActiveTrimIdx] = useState(0);

  useEffect(() => {
    let active = true;
    void ensureMediaLibraryPermissions().then((perm) => {
      if (active && !perm.granted && perm.message) {
        setPermissionNotice(perm.message);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (sourceTab !== 'spaces') return;
    let active = true;
    setLoadingSpaces(true);
    void listProjects()
      .then((allProjects: VoomcutProject[]) => {
        if (!active) return;
        const collected: SelectableMediaItem[] = [];
        const seen = new Set<string>();
        for (const proj of allProjects) {
          if (proj.id === currentProjectId) continue;
          for (const asset of proj.mediaLibrary) {
            if (seen.has(asset.id)) continue;
            seen.add(asset.id);
            collected.push({
              key: `space:${asset.id}`,
              source: 'spaces',
              name: asset.name,
              kind: asset.kind,
              duration: asset.duration,
              width: asset.width,
              height: asset.height,
              thumbUrl: asset.thumbnailUrl || asset.presetUrl,
              spaceName: proj.name,
              asset,
            });
          }
        }
        setSpacesItems(collected);
      })
      .finally(() => {
        if (active) setLoadingSpaces(false);
      });
    return () => {
      active = false;
    };
  }, [sourceTab, currentProjectId]);

  const recentItems = useMemo<SelectableMediaItem[]>(() => {
    return [...mediaLibrary]
      .reverse()
      .filter((a) => a.kind !== 'audio')
      .map((asset) => ({
        key: `recent:${asset.id}`,
        source: 'recent' as const,
        name: asset.name,
        kind: asset.kind,
        duration: asset.duration,
        width: asset.width,
        height: asset.height,
        thumbUrl: asset.thumbnailUrl || asset.presetUrl,
        asset,
      }));
  }, [mediaLibrary]);

  const generatedItems = useMemo<SelectableMediaItem[]>(() => {
    return recentItems
      .filter((item) => item.asset && isGeneratedAsset(item.asset))
      .map((item) => ({
        ...item,
        key: `gen:${item.asset!.id}`,
        source: 'generated' as const,
      }));
  }, [recentItems]);

  const stockItems = useMemo<SelectableMediaItem[]>(() => {
    return STUDIO_STOCK_BACKDROPS.map((spec) => ({
      key: `stock:${spec.id}`,
      source: 'stock' as const,
      name: spec.label,
      kind: 'image' as const,
      duration: 5,
      width: 1080,
      height: 1920,
      thumbUrl: spec.imageUrl || renderStockThumbSvg(spec.c1, spec.c2, spec.c3),
      stockSpec: spec,
    }));
  }, []);

  const currentItems = useMemo(() => {
    const raw =
      sourceTab === 'recent'
        ? recentItems
        : sourceTab === 'generated'
          ? generatedItems
          : sourceTab === 'spaces'
            ? spacesItems
            : stockItems;

    if (mode === 'extract-audio') {
      return raw.filter((i) => i.kind === 'video');
    }
    if (mediaFilter === 'all') return raw;
    if (mediaFilter === 'video') return raw.filter((i) => i.kind === 'video');
    return raw.filter((i) => i.kind === 'image');
  }, [
    sourceTab,
    mediaFilter,
    mode,
    recentItems,
    generatedItems,
    spacesItems,
    stockItems,
  ]);

  const allItemsMap = useMemo(() => {
    const map = new Map<string, SelectableMediaItem>();
    [...recentItems, ...generatedItems, ...spacesItems, ...stockItems].forEach(
      (item) => map.set(item.key, item)
    );
    return map;
  }, [recentItems, generatedItems, spacesItems, stockItems]);

  const toggleSelect = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleBrowseDevice = async (forceVideoOnly = false) => {
    setPermissionNotice(null);
    const wantsVideoOnly =
      forceVideoOnly || mode === 'extract-audio' || mediaFilter === 'video';
    const accept = wantsVideoOnly
      ? 'video/*'
      : mediaFilter === 'photo'
        ? 'image/*'
        : 'video/*,image/*';
    const res = await pickGalleryMedia({
      accept,
      multiple: true,
    });
    if (res.permissionDenied && res.permissionMessage) {
      setPermissionNotice(res.permissionMessage);
      return;
    }
    if (res.canceled || res.files.length === 0) return;

    setIsApplying(true);
    try {
      if ((forceVideoOnly || mode === 'extract-audio') && onExtractAudioFromFile) {
        for (const f of res.files) {
          await onExtractAudioFromFile(f);
        }
        onClose();
        return;
      }

      // Open the trim/range confirmation preview screen for device-picked files
      const staged: TrimmedPickerSelection[] = [];
      for (const f of res.files) {
        const meta = await probeFileMetadata(f);
        staged.push({
          name: f.name,
          kind: meta.kind,
          file: f,
          trimStart: 0,
          trimEnd: meta.duration,
          sourceDuration: meta.duration,
          thumbUrl: meta.thumbUrl,
        });
      }
      if (staged.length > 0) {
        setTrimItems(staged);
        setActiveTrimIdx(0);
        setStep('trim');
      }
    } finally {
      setIsApplying(false);
    }
  };

  const handleProceedToTrimOrExtract = async (extractAudioOnly = false) => {
    if (selectedKeys.length === 0) return;
    setIsApplying(true);
    try {
      if (extractAudioOnly) {
        let extractedAny = false;
        for (const key of selectedKeys) {
          const item = allItemsMap.get(key);
          if (!item) continue;
          if (item.source === 'spaces' && item.asset && onExtractAudioFromFile) {
            const blob = await getMediaBlob(item.asset.id);
            if (blob) {
              const file = new File([blob], item.asset.name, {
                type: item.asset.mimeType || blob.type || 'video/mp4',
              });
              await onExtractAudioFromFile(file);
              extractedAny = true;
              continue;
            }
          }
          if (item.asset && onExtractAudioFromAsset) {
            await onExtractAudioFromAsset(item.asset);
            extractedAny = true;
          }
        }
        if (extractedAny) {
          onClose();
          return;
        }
      }

      const staged: TrimmedPickerSelection[] = [];
      for (const key of selectedKeys) {
        const item = allItemsMap.get(key);
        if (!item) continue;

        if ((item.source === 'recent' || item.source === 'generated') && item.asset) {
          const maxD = Math.max(0.5, item.asset.duration || item.duration || 5);
          staged.push({
            name: item.name,
            kind: item.kind,
            asset: item.asset,
            trimStart: 0,
            trimEnd: maxD,
            sourceDuration: maxD,
            thumbUrl: item.thumbUrl,
          });
        } else if (item.source === 'spaces' && item.asset) {
          const blob = await getMediaBlob(item.asset.id);
          if (blob) {
            const file = new File([blob], item.asset.name, {
              type: item.asset.mimeType || blob.type || 'application/octet-stream',
            });
            const maxD = Math.max(0.5, item.asset.duration || 5);
            staged.push({
              name: item.name,
              kind: item.kind,
              file,
              trimStart: 0,
              trimEnd: maxD,
              sourceDuration: maxD,
              thumbUrl: item.thumbUrl,
            });
          } else {
            const maxD = Math.max(0.5, item.asset.duration || 5);
            staged.push({
              name: item.name,
              kind: item.kind,
              asset: item.asset,
              trimStart: 0,
              trimEnd: maxD,
              sourceDuration: maxD,
              thumbUrl: item.thumbUrl,
            });
          }
        } else if (item.source === 'stock' && item.stockSpec) {
          const f = await createStockPngFile(item.stockSpec);
          if (f) {
            staged.push({
              name: item.name,
              kind: 'image',
              file: f,
              trimStart: 0,
              trimEnd: 5,
              sourceDuration: 5,
              thumbUrl: item.thumbUrl,
            });
          }
        }
      }

      if (staged.length > 0) {
        setTrimItems(staged);
        setActiveTrimIdx(0);
        setStep('trim');
      }
    } finally {
      setIsApplying(false);
    }
  };

  const handleConfirmAddTrimmed = async () => {
    if (trimItems.length === 0) return;
    setIsApplying(true);
    try {
      if (onAddTrimmedSelection) {
        await onAddTrimmedSelection(trimItems, targetTrack);
      } else {
        const filesToImport: File[] = [];
        const fileRanges: {startTime: number; duration: number}[] = [];
        for (const item of trimItems) {
          const dur = Math.max(0.3, Math.round((item.trimEnd - item.trimStart) * 100) / 100);
          if (item.asset) {
            onAddMediaToTimeline(item.asset, targetTrack, {
              sourceStart: item.trimStart,
              duration: dur,
            });
          } else if (item.file) {
            filesToImport.push(item.file);
            fileRanges.push({startTime: item.trimStart, duration: dur});
          }
        }
        if (filesToImport.length > 0) {
          await onImportFiles(filesToImport, targetTrack, fileRanges);
        }
      }
      onClose();
    } finally {
      setIsApplying(false);
    }
  };

  const handleExtractActiveTrimAudio = async () => {
    const active = trimItems[activeTrimIdx];
    if (!active) return;
    setIsApplying(true);
    try {
      if (active.file && onExtractAudioFromFile) {
        await onExtractAudioFromFile(active.file);
        onClose();
      } else if (active.asset && onExtractAudioFromAsset) {
        await onExtractAudioFromAsset(active.asset);
        onClose();
      }
    } finally {
      setIsApplying(false);
    }
  };

  const sourceTabs: {id: SourceTab; label: string}[] = [
    {id: 'recent', label: 'Recent'},
    {id: 'generated', label: 'Generated'},
    {id: 'spaces', label: 'Spaces'},
    {id: 'stock', label: 'Stock'},
  ];

  const filterTabs: {id: MediaFilter; label: string}[] =
    mode === 'extract-audio'
      ? [{id: 'video', label: 'Videos'}]
      : [
          {id: 'all', label: 'All'},
          {id: 'video', label: 'Videos'},
          {id: 'photo', label: 'Photos'},
        ];

  const selectedHasVideo = selectedKeys.some(
    (k) => allItemsMap.get(k)?.kind === 'video'
  );
  const activeTrim = trimItems[activeTrimIdx] ?? null;

  return (
    <div
      className="fixed inset-0 z-50 h-[100dvh] bg-[#000000] text-white flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-picker-title"
    >
      {/* Top Bar */}
      <header className="h-12 px-3 sm:px-5 border-b border-white/15 bg-[#0D0D12] flex items-center justify-between gap-2 shrink-0">
        {step === 'trim' ? (
          <button
            type="button"
            onClick={() => setStep('grid')}
            aria-label="Back to media selection"
            className="h-9 px-2.5 rounded-xl flex items-center gap-1 text-xs font-semibold text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close media picker"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        {step === 'grid' && mode === 'extract-audio' ? (
          <div className="flex items-center justify-center min-w-0">
            <label htmlFor="media-picker-title" className="sr-only">
              Video Album Filter
            </label>
            <select
              id="media-picker-title"
              value={sourceTab}
              onChange={(e) => setSourceTab(e.target.value as SourceTab)}
              aria-label="Video album filter"
              className="h-8 px-3 rounded-xl bg-[#14141C] border border-white/15 text-xs font-semibold text-white focus:outline-none focus:border-[#FF2E93] cursor-pointer"
            >
              <option value="recent">Recent</option>
              <option value="spaces">All Projects</option>
              <option value="generated">Studio Clips</option>
            </select>
          </div>
        ) : (
          <h2
            id="media-picker-title"
            className="text-sm font-semibold text-white truncate"
          >
            {step === 'trim'
              ? 'Trim & Range Preview'
              : targetTrack === 'overlay'
                ? 'Add Overlay Media'
                : 'Select Media'}
          </h2>
        )}

        <button
          type="button"
          onClick={() => void handleBrowseDevice(mode === 'extract-audio')}
          disabled={isApplying}
          className="h-8 px-3 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
        >
          <Upload className="w-3.5 h-3.5 text-[#FF2E93]" />
          <span>{mode === 'extract-audio' ? 'Video Gallery' : 'Device'}</span>
        </button>
      </header>

      {step === 'trim' && activeTrim ? (
        <>
          {/* Trim / Range Preview Screen */}
          <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll p-4 flex flex-col items-center justify-between gap-4">
            {trimItems.length > 1 && (
              <div className="w-full max-w-2xl flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {trimItems.map((item, idx) => (
                  <button
                    key={`${item.name}-${idx}`}
                    type="button"
                    onClick={() => setActiveTrimIdx(idx)}
                    className={`h-8 px-3 rounded-lg border text-xs font-medium whitespace-nowrap flex items-center gap-1.5 cursor-pointer shrink-0 ${
                      idx === activeTrimIdx
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                        : 'bg-[#14141C] border-white/15 text-white/75'
                    }`}
                  >
                    <span className="font-mono-tabular text-[10px] text-[#FF5CAA]">
                      #{idx + 1}
                    </span>
                    <span className="max-w-[110px] truncate">{item.name}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="relative w-full max-w-xs aspect-[9/16] max-h-[44dvh] rounded-2xl overflow-hidden bg-[#14141C] border border-white/20 shadow-xl flex items-center justify-center">
              {activeTrim.thumbUrl ? (
                <img
                  src={activeTrim.thumbUrl}
                  alt={activeTrim.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Film className="w-10 h-10 text-[#FF2E93]" />
              )}
              <div className="absolute bottom-2.5 inset-x-2.5 rounded-xl bg-black/80 backdrop-blur-sm border border-white/15 px-3 py-1.5 flex items-center justify-between text-[11px]">
                <span className="text-white font-medium truncate pr-2">
                  {activeTrim.name}
                </span>
                <span className="font-mono-tabular font-semibold text-[#FF85C0] shrink-0">
                  {(activeTrim.trimEnd - activeTrim.trimStart).toFixed(1)}s
                </span>
              </div>
            </div>

            <div className="w-full max-w-xl rounded-2xl bg-[#14141C] border border-white/15 p-3.5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white flex items-center gap-1.5">
                  <Scissors className="w-3.5 h-3.5 text-[#FF2E93]" />
                  <span>Clip Range</span>
                </span>
                <span className="font-mono-tabular text-white/75">
                  {formatShortTimecode(activeTrim.trimStart)} –{' '}
                  {formatShortTimecode(activeTrim.trimEnd)} (
                  {(activeTrim.trimEnd - activeTrim.trimStart).toFixed(1)}s)
                </span>
              </div>

              {activeTrim.kind === 'video' ? (
                <div className="space-y-2">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10.5px] text-white/60">
                      <span>Start</span>
                      <span className="font-mono-tabular text-[#FF5CAA]">
                        {activeTrim.trimStart.toFixed(1)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0.2, activeTrim.trimEnd - 0.3)}
                      step={0.1}
                      value={activeTrim.trimStart}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setTrimItems((prev) =>
                          prev.map((it, idx) =>
                            idx === activeTrimIdx
                              ? {...it, trimStart: Math.min(val, it.trimEnd - 0.3)}
                              : it
                          )
                        );
                      }}
                      className="voomcut-slider w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[10.5px] text-white/60">
                      <span>End</span>
                      <span className="font-mono-tabular text-[#FF85C0]">
                        {activeTrim.trimEnd.toFixed(1)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={Math.min(activeTrim.sourceDuration, activeTrim.trimStart + 0.3)}
                      max={Math.max(0.5, activeTrim.sourceDuration)}
                      step={0.1}
                      value={activeTrim.trimEnd}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setTrimItems((prev) =>
                          prev.map((it, idx) =>
                            idx === activeTrimIdx
                              ? {...it, trimEnd: Math.max(val, it.trimStart + 0.3)}
                              : it
                          )
                        );
                      }}
                      className="voomcut-slider w-full"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex justify-between text-[10.5px] text-white/60">
                    <span>Photo Duration</span>
                    <span className="font-mono-tabular text-[#FF5CAA]">
                      {(activeTrim.trimEnd - activeTrim.trimStart).toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={15}
                    step={0.5}
                    value={activeTrim.trimEnd - activeTrim.trimStart}
                    onChange={(e) => {
                      const dur = Number(e.target.value);
                      setTrimItems((prev) =>
                        prev.map((it, idx) =>
                          idx === activeTrimIdx
                            ? {...it, trimStart: 0, trimEnd: dur, sourceDuration: dur}
                            : it
                        )
                      );
                    }}
                    className="voomcut-slider w-full"
                  />
                </div>
              )}
            </div>
          </div>

          <footer className="px-3 sm:px-5 py-2.5 border-t border-white/15 bg-[#0D0D12] shrink-0">
            <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
              {activeTrim.kind === 'video' &&
              (onExtractAudioFromFile || onExtractAudioFromAsset) ? (
                <button
                  type="button"
                  disabled={isApplying}
                  onClick={() => void handleExtractActiveTrimAudio()}
                  className="h-9 px-3 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <AudioLines className="w-3.5 h-3.5 text-[#FF2E93]" />
                  <span>Extract and add audio</span>
                </button>
              ) : (
                <span className="text-xs text-white/60 font-mono-tabular">
                  {trimItems.length} clip{trimItems.length > 1 ? 's' : ''} ready
                </span>
              )}

              <button
                type="button"
                disabled={isApplying}
                onClick={() => void handleConfirmAddTrimmed()}
                className="h-9 px-6 rounded-xl voomcut-gradient text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-md shadow-[#FF2E93]/25 disabled:opacity-40 cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {isApplying
                    ? 'Adding...'
                    : trimItems.length > 1
                      ? `Add (${trimItems.length})`
                      : 'Add'}
                </span>
              </button>
            </div>
          </footer>
        </>
      ) : (
        <>
          {/* Top Source Tabs: Recent | Generated | Spaces | Stock */}
          <div className="px-3 sm:px-5 pt-2.5 pb-2 border-b border-white/15 bg-[#0D0D12] space-y-2 shrink-0">
            <div className="max-w-4xl mx-auto grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#14141C] border border-white/15">
              {sourceTabs.map((t) => {
                const active = sourceTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSourceTab(t.id)}
                    className={`h-8 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      active
                        ? 'voomcut-gradient text-white shadow-sm'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* All / Videos / Photos Filter Tabs */}
            <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {filterTabs.map((f) => {
                  const active = mediaFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setMediaFilter(f.id)}
                      className={`h-7 px-3 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                          : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

              <span className="text-[11px] font-mono-tabular text-white/60">
                {currentItems.length} {currentItems.length === 1 ? 'item' : 'items'}
              </span>
            </div>
          </div>

          {/* Permission Alert Banner */}
          {permissionNotice && (
            <div className="px-3 sm:px-5 pt-2 shrink-0">
              <div className="max-w-4xl mx-auto rounded-xl bg-[#FF2E93]/15 border border-[#FF2E93]/45 px-3 py-2 flex items-center justify-between gap-2 text-xs text-white">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldAlert className="w-4 h-4 text-[#FF5CAA] shrink-0" />
                  <span className="truncate">{permissionNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleBrowseDevice(mode === 'extract-audio')}
                  className="h-7 px-2.5 rounded-lg voomcut-gradient text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                >
                  Allow
                </button>
              </div>
            </div>
          )}

          {/* Selectable Grid */}
          <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll p-3 sm:p-5">
            <div className="max-w-4xl mx-auto">
              {sourceTab === 'spaces' && loadingSpaces ? (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="aspect-square rounded-xl bg-[#14141C] border border-white/15 animate-pulse"
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {sourceTab === 'recent' && (
                    <button
                      type="button"
                      onClick={() => void handleBrowseDevice(mode === 'extract-audio')}
                      className="aspect-square rounded-xl border border-dashed border-[#FF2E93]/60 bg-[#14141C] hover:bg-[#FF2E93]/15 flex flex-col items-center justify-center gap-1.5 p-2 text-center cursor-pointer transition-colors"
                    >
                      <div className="w-9 h-9 rounded-full voomcut-gradient text-white flex items-center justify-center shadow-md">
                        {mode === 'extract-audio' ? (
                          <AudioLines className="w-4 h-4" />
                        ) : (
                          <Plus className="w-4 h-4" />
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-white">
                        {mode === 'extract-audio' ? 'Video Gallery' : 'Phone Gallery'}
                      </span>
                      <span className="text-[9.5px] text-white/60">
                        {mode === 'extract-audio'
                          ? 'Choose video to extract'
                          : 'Videos & Photos'}
                      </span>
                    </button>
                  )}

                  {currentItems.map((item) => {
                    const selectedIndex = selectedKeys.indexOf(item.key);
                    const isSelected = selectedIndex >= 0;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => toggleSelect(item.key)}
                        className={`group relative aspect-square rounded-xl overflow-hidden bg-[#14141C] border text-left cursor-pointer transition-all ${
                          isSelected
                            ? 'border-[#FF2E93] ring-2 ring-[#FF2E93]/70'
                            : 'border-white/15 hover:border-[#FF5CAA]'
                        }`}
                      >
                        {item.thumbUrl ? (
                          <img
                            src={item.thumbUrl}
                            alt={item.name}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-white/60">
                            {item.kind === 'video' ? (
                              <Film className="w-6 h-6 text-[#FF2E93]" />
                            ) : (
                              <ImageIcon className="w-6 h-6 text-[#FF5CAA]" />
                            )}
                            <span className="text-[10px] px-2 truncate max-w-full">
                              {item.name}
                            </span>
                          </div>
                        )}

                        <span
                          className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold transition-all ${
                            isSelected
                              ? 'voomcut-gradient text-white ring-2 ring-white/90 shadow-md'
                              : 'bg-black/65 border border-white/75 text-transparent group-hover:border-white'
                          }`}
                        >
                          {isSelected ? (
                            selectedIndex + 1
                          ) : (
                            <Check className="w-3 h-3" />
                          )}
                        </span>

                        {item.spaceName && (
                          <span className="absolute top-1.5 left-1.5 max-w-[65%] px-1.5 py-0.5 rounded bg-black/80 text-[9px] font-medium text-white truncate">
                            {item.spaceName}
                          </span>
                        )}

                        <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/90 via-black/45 to-transparent flex items-end justify-between gap-1 pointer-events-none">
                          <span className="text-[10px] text-white font-medium truncate">
                            {item.name}
                          </span>
                          {item.kind === 'video' ? (
                            <span className="text-[10px] font-mono-tabular font-semibold text-white bg-black/80 px-1.5 py-0.5 rounded shrink-0">
                              {formatShortTimecode(item.duration)}
                            </span>
                          ) : (
                            <span className="text-[9px] font-mono-tabular font-semibold text-[#FF85C0] bg-black/80 px-1 py-0.5 rounded shrink-0">
                              IMG
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}

                  {currentItems.length === 0 && sourceTab !== 'recent' && (
                    <div className="col-span-full rounded-2xl bg-[#14141C] border border-white/15 p-6 text-center space-y-2.5">
                      {sourceTab === 'generated' ? (
                        <>
                          <Sparkles className="w-6 h-6 text-[#FF2E93] mx-auto" />
                          <p className="text-xs font-semibold text-white">
                            No AI Generated Media Yet
                          </p>
                          <p className="text-[11px] text-white/60">
                            Generate custom visuals or freeze frames in Voomcut AI Studio and they appear here.
                          </p>
                          {onOpenAiGenerate && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenAiGenerate();
                              }}
                              className="h-8 px-4 rounded-xl voomcut-gradient text-white text-xs font-semibold cursor-pointer"
                            >
                              Generate Artwork
                            </button>
                          )}
                        </>
                      ) : (
                        <>
                          <FolderOpen className="w-6 h-6 text-white/60 mx-auto" />
                          <p className="text-xs font-semibold text-white">
                            No Clips in Other Project Spaces
                          </p>
                          <p className="text-[11px] text-white/60">
                            Media imported into your other Voomcut projects can be reused right here.
                          </p>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Action Bar: HD Toggle + Extract and add audio + Next */}
          <footer className="px-3 sm:px-5 py-2.5 border-t border-white/15 bg-[#0D0D12] shrink-0">
            <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
              {mode === 'extract-audio' ? (
                <button
                  type="button"
                  onClick={() => void handleBrowseDevice(true)}
                  disabled={isApplying}
                  className="h-9 px-3 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Upload className="w-3.5 h-3.5 text-[#FF2E93]" />
                  <span>Open Video Gallery</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onToggleHd(!hdEnabled)}
                    aria-pressed={hdEnabled}
                    className={`h-9 px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      hdEnabled
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                        : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                    }`}
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                        hdEnabled
                          ? 'voomcut-gradient border-transparent text-white'
                          : 'border-white/30'
                      }`}
                    >
                      {hdEnabled && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </span>
                    <span>HD</span>
                  </button>

                  {(onExtractAudioFromFile || onExtractAudioFromAsset) && (
                    <button
                      type="button"
                      disabled={isApplying}
                      onClick={() => {
                        if (selectedHasVideo) {
                          void handleProceedToTrimOrExtract(true);
                        } else {
                          void handleBrowseDevice(true);
                        }
                      }}
                      className="h-9 px-2.5 rounded-xl bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[11px] font-medium text-white flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <AudioLines className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
                      <span>Extract and add audio</span>
                    </button>
                  )}
                </div>
              )}

              <span className="text-xs text-white/70 font-mono-tabular truncate">
                {selectedKeys.length === 0
                  ? mode === 'extract-audio'
                    ? 'Select video'
                    : 'Tap clips'
                  : `${selectedKeys.length} selected`}
              </span>

              <button
                type="button"
                disabled={selectedKeys.length === 0 || isApplying}
                onClick={() =>
                  void handleProceedToTrimOrExtract(mode === 'extract-audio')
                }
                className="min-h-[46px] px-5 rounded-xl voomcut-gradient text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-md shadow-[#FF2E93]/25 disabled:opacity-40 cursor-pointer shrink-0"
              >
                <span>
                  {isApplying
                    ? mode === 'extract-audio'
                      ? 'Extracting...'
                      : 'Loading...'
                    : mode === 'extract-audio'
                      ? selectedKeys.length > 1
                        ? `Extract and add audio (${selectedKeys.length})`
                        : 'Extract and add audio'
                      : selectedKeys.length > 0
                        ? `Next (${selectedKeys.length})`
                        : 'Next'}
                </span>
              </button>
            </div>
          </footer>
        </>
      )}
    </div>
  );
}
