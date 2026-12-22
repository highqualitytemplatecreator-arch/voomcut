import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Capacitor} from '@capacitor/core';
import {
  Check,
  Film,
  Image as ImageIcon,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import type {MediaAsset, MediaKind} from '../types/editor';
import {getMediaBlob, listProjects} from '../utils/db';
import {
  ensureMediaLibraryPermissions,
  pickGalleryMedia,
} from '../utils/galleryPicker';
import {
  isNativeGalleryAvailable,
  loadNativeDeviceGallery,
  type NativeGalleryAsset,
  resolveNativeAssetToFile,
} from '../utils/nativeMediaLibrary';
import {
  isJunkFilename,
  STOCK_CATEGORIES,
  STOCK_MEDIA_ITEMS,
  type StockCategory,
  type StockMediaItem,
  stockItemToFile,
} from '../utils/stockMediaLibrary';
import {
  captureCrispImageThumbnail,
  captureCrispVideoThumbnail,
} from '../utils/videoThumb';

export type MediaPickerTab = 'all' | 'videos' | 'photos';
export type MediaPickerAllowedKinds = 'both' | 'photo' | 'video';

export interface UnifiedMediaPickerProps {
  title?: string;
  multiple?: boolean;
  /** Maximum number of clips allowed to be selected (strictly enforced). */
  maxClips?: number;
  /** When set, strictly caps selection to this exact count and enables confirm only when reached. */
  exactClipCount?: number;
  allowedKinds?: MediaPickerAllowedKinds;
  initialTab?: MediaPickerTab;
  confirmLabel?: string;
  seedAssets?: MediaAsset[];
  includeAllProjectsMedia?: boolean;
  /** Show the 300-item built-in VoomCut Stock Media Library organized by category */
  showStockLibrary?: boolean;
  /** Optional helper hint shown softly when no items are loaded yet */
  emptyHint?: string;
  onConfirmFiles: (files: File[]) => void | Promise<void>;
  onClose: () => void;
}

interface GalleryItem {
  id: string;
  name: string;
  kind: Exclude<MediaKind, 'audio'>;
  duration: number;
  timestamp: number;
  thumbUrl?: string;
  file?: File;
  asset?: MediaAsset;
  nativeAsset?: NativeGalleryAsset;
  stockItem?: StockMediaItem;
  sourceLabel?: string;
}

const PICKER_CACHE_VERSION_KEY = 'voomcut_picker_cache_v2';

// Keep user-picked device items and hydrated thumbnails in memory for the session so
// tab switching and re-opening the picker stay instantaneous at 60fps.
const sessionDeviceItems: GalleryItem[] = [];
const hydratedThumbCache = new Map<string, string>();
const SESSION_LIMIT = 100;

function resetStalePickerCacheOnce() {
  try {
    if (localStorage.getItem(PICKER_CACHE_VERSION_KEY) !== '2') {
      sessionDeviceItems.length = 0;
      hydratedThumbCache.clear();
      // Remove any legacy picker cache keys from earlier builds
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (
          key &&
          key !== PICKER_CACHE_VERSION_KEY &&
          (key.startsWith('voomcut_picker_') ||
            key.startsWith('voomcut_media_cache') ||
            key.startsWith('voomcut_recent_media'))
        ) {
          localStorage.removeItem(key);
        }
      }
      localStorage.setItem(PICKER_CACHE_VERSION_KEY, '2');
    }
  } catch {
    // Ignore storage errors in restricted webviews
  }
}

resetStalePickerCacheOnce();

function detectKind(file: File): Exclude<MediaKind, 'audio'> | null {
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('image/')) return 'image';
  const lower = file.name.toLowerCase();
  if (/\.(mp4|mov|m4v|webm|mkv|avi|3gp|ogv)$/.test(lower)) return 'video';
  if (/\.(jpe?g|png|webp|gif|heic|heif|bmp|avif)$/.test(lower)) return 'image';
  return null;
}

function formatVideoBadge(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

async function probeGalleryItem(file: File): Promise<GalleryItem | null> {
  const kind = detectKind(file);
  if (!kind) return null;

  const objUrl = URL.createObjectURL(file);
  let duration = 5;
  let thumbUrl: string | undefined;

  try {
    if (kind === 'image') {
      const res = await captureCrispImageThumbnail(objUrl, {
        maxEdge: 320,
        quality: 0.78,
      });
      thumbUrl = res.thumbnailUrl;
    } else {
      const res = await captureCrispVideoThumbnail(objUrl, {
        maxEdge: 320,
        quality: 0.78,
      });
      duration = res.duration;
      thumbUrl = res.thumbnailUrl;
    }
  } finally {
    URL.revokeObjectURL(objUrl);
  }

  const id = `dev:${file.name}:${file.size}:${file.lastModified}`;
  if (thumbUrl) {
    hydratedThumbCache.set(id, thumbUrl);
  }

  return {
    id,
    name: file.name,
    kind,
    duration: Math.round(duration * 100) / 100,
    timestamp: file.lastModified || Date.now(),
    thumbUrl,
    file,
  };
}

function pushSessionItems(incoming: GalleryItem[]) {
  for (const item of incoming) {
    const existingIdx = sessionDeviceItems.findIndex((i) => i.id === item.id);
    if (existingIdx >= 0) {
      sessionDeviceItems.splice(existingIdx, 1);
    }
    sessionDeviceItems.unshift(item);
  }
  if (sessionDeviceItems.length > SESSION_LIMIT) {
    sessionDeviceItems.length = SESSION_LIMIT;
  }
}

async function resolveItemToFile(item: GalleryItem): Promise<File | null> {
  if (item.stockItem) {
    return stockItemToFile(item.stockItem);
  }
  if (item.file) return item.file;
  if (item.nativeAsset) {
    return resolveNativeAssetToFile(item.nativeAsset);
  }
  if (!item.asset) return null;

  try {
    const blob = await getMediaBlob(item.asset.id);
    if (blob && blob.size > 0) {
      return new File([blob], item.name, {
        type:
          item.asset.mimeType ||
          blob.type ||
          (item.kind === 'video' ? 'video/mp4' : 'image/jpeg'),
        lastModified: item.timestamp,
      });
    }

    const remoteUrl = item.asset.presetUrl || item.asset.thumbnailUrl;
    if (remoteUrl) {
      const res = await fetch(remoteUrl);
      if (res.ok) {
        const fetched = await res.blob();
        if (fetched.size > 0) {
          return new File([fetched], item.name, {
            type:
              fetched.type ||
              (item.kind === 'video' ? 'video/mp4' : 'image/jpeg'),
            lastModified: item.timestamp,
          });
        }
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function UnifiedMediaPicker({
  title = 'Select Media',
  multiple = true,
  maxClips,
  exactClipCount,
  allowedKinds = 'both',
  initialTab,
  confirmLabel,
  seedAssets = [],
  includeAllProjectsMedia = false,
  showStockLibrary = true,
  emptyHint,
  onConfirmFiles,
  onClose,
}: UnifiedMediaPickerProps) {
  const effectiveMaxClips = useMemo(() => {
    if (!multiple) return 1;
    if (typeof exactClipCount === 'number' && Number.isFinite(exactClipCount) && exactClipCount >= 1) {
      return Math.round(exactClipCount);
    }
    if (typeof maxClips === 'number' && Number.isFinite(maxClips) && maxClips >= 1) {
      return Math.round(maxClips);
    }
    return undefined;
  }, [multiple, exactClipCount, maxClips]);
  const hasExactCount =
    multiple &&
    typeof exactClipCount === 'number' &&
    Number.isFinite(exactClipCount) &&
    exactClipCount >= 1;
  const requiredExactCount = hasExactCount ? Math.round(exactClipCount!) : undefined;
  const isNative = isNativeGalleryAvailable();
  const defaultTab: MediaPickerTab =
    initialTab ??
    (allowedKinds === 'photo'
      ? 'photos'
      : allowedKinds === 'video'
        ? 'videos'
        : 'all');

  const [activeTab, setActiveTab] = useState<MediaPickerTab>(defaultTab);
  const [activeCategory, setActiveCategory] = useState<StockCategory>('All');
  const [deviceItems, setDeviceItems] = useState<GalleryItem[]>(() => [
    ...sessionDeviceItems,
  ]);
  const [nativeItems, setNativeItems] = useState<GalleryItem[]>([]);
  const [isSyncingNative, setIsSyncingNative] = useState(isNative);
  const [projectItems, setProjectItems] = useState<GalleryItem[]>([]);
  const [hydratedThumbs, setHydratedThumbs] = useState<Record<string, string>>(
    () => Object.fromEntries(hydratedThumbCache)
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [visibleCount, setVisibleCount] = useState(30);
  const [isLoadingDevice, setIsLoadingDevice] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);

  const webInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const hydratingRef = useRef<Set<string>>(new Set());

  const acceptAttr = useMemo(() => {
    if (allowedKinds === 'photo' || activeTab === 'photos') return 'image/*';
    if (allowedKinds === 'video' || activeTab === 'videos') return 'video/*';
    return 'image/*,video/*';
  }, [allowedKinds, activeTab]);

  // Automatically scan & sync all native Android/iOS device videos and photos sorted newest first
  const syncNativeGallery = useCallback(async () => {
    if (!isNative) return;
    setIsSyncingNative(true);
    setPermissionNotice(null);
    try {
      const kind =
        allowedKinds === 'photo'
          ? 'image'
          : allowedKinds === 'video'
            ? 'video'
            : 'all';
      const result = await loadNativeDeviceGallery({kind, limit: 150});
      if (result.permissionDenied) {
        setPermissionNotice(
          result.message ||
            'Allow Photos & Videos access for VoomCut in your device Settings.'
        );
        return;
      }
      if (result.items.length > 0) {
        const mapped: GalleryItem[] = result.items.map((n) => ({
          id: `nat:${n.id}`,
          name: n.name,
          kind: n.kind,
          duration: n.duration || 5,
          timestamp: n.timestamp || Date.now(),
          thumbUrl: n.thumbDataUrl,
          nativeAsset: n,
        }));
        setNativeItems(mapped);
      }
    } catch {
      setErrorText('Unable to scan phone gallery right now. Please try again.');
    } finally {
      setIsSyncingNative(false);
    }
  }, [isNative, allowedKinds]);

  useEffect(() => {
    let active = true;
    if (isNative) {
      void syncNativeGallery();
    } else {
      void ensureMediaLibraryPermissions().then((perm) => {
        if (active && !perm.granted && perm.message) {
          setPermissionNotice(perm.message);
        }
      });
    }
    return () => {
      active = false;
    };
  }, [isNative, syncNativeGallery]);

  // Load recent in-app project media so users immediately see existing project clips too
  useEffect(() => {
    if (!includeAllProjectsMedia) return;
    let active = true;
    void listProjects()
      .then((projects) => {
        if (!active) return;
        const collected: GalleryItem[] = [];
        const seen = new Set<string>();
        for (const proj of projects) {
          for (const asset of proj.mediaLibrary) {
            if (asset.kind === 'audio' || seen.has(asset.id)) continue;
            seen.add(asset.id);
            collected.push({
              id: `proj:${asset.id}`,
              name: asset.name,
              kind: asset.kind === 'video' ? 'video' : 'image',
              duration: asset.duration || 5,
              timestamp: proj.updatedAt || Date.now(),
              thumbUrl: asset.thumbnailUrl || asset.presetUrl,
              asset,
              sourceLabel: proj.name,
            });
          }
        }
        setProjectItems(collected);
      })
      .catch(() => {
        // Silent fallback: device gallery remains fully usable
      });
    return () => {
      active = false;
    };
  }, [includeAllProjectsMedia]);

  const stockGalleryItems = useMemo<GalleryItem[]>(() => {
    if (!showStockLibrary) return [];
    return STOCK_MEDIA_ITEMS.map((item, idx) => ({
      id: item.id,
      name: item.title,
      kind: item.kind,
      duration: item.duration,
      timestamp: 1_000_000 - idx,
      thumbUrl: item.imageSrc,
      stockItem: item,
    }));
  }, [showStockLibrary]);

  const allItems = useMemo(() => {
    const merged: GalleryItem[] = [];
    const seen = new Set<string>();

    const pushUnique = (item: GalleryItem) => {
      if (seen.has(item.id)) return;
      if (allowedKinds === 'photo' && item.kind !== 'image') return;
      if (allowedKinds === 'video' && item.kind !== 'video') return;
      seen.add(item.id);
      merged.push(item);
    };

    // 1. User's freshly imported phone media always appears first
    for (const item of deviceItems) pushUnique(item);
    for (const item of nativeItems) {
      if (!isJunkFilename(item.name)) pushUnique(item);
    }

    // 2. Explicit project seed assets (skip stale junk/test filenames)
    for (let i = seedAssets.length - 1; i >= 0; i--) {
      const asset = seedAssets[i];
      if (asset.kind === 'audio' || isJunkFilename(asset.name)) continue;
      pushUnique({
        id: `seed:${asset.id}`,
        name: asset.name,
        kind: asset.kind === 'video' ? 'video' : 'image',
        duration: asset.duration || 5,
        timestamp: Date.now() - i,
        thumbUrl: asset.thumbnailUrl || asset.presetUrl,
        asset,
      });
    }

    // 3. Optional cross-project media (disabled by default to keep picker clean)
    for (const item of projectItems) {
      if (!seen.has(`seed:${item.asset?.id}`) && !isJunkFilename(item.name)) {
        pushUnique(item);
      }
    }

    // 4. Built-in 300-item VoomCut Stock Media Library
    for (const item of stockGalleryItems) {
      pushUnique(item);
    }

    return merged;
  }, [
    deviceItems,
    nativeItems,
    seedAssets,
    projectItems,
    stockGalleryItems,
    allowedKinds,
  ]);

  const filteredItems = useMemo(() => {
    let base = allItems;
    if (activeTab === 'videos') {
      base = base.filter((i) => i.kind === 'video');
    } else if (activeTab === 'photos') {
      base = base.filter((i) => i.kind === 'image');
    }
    if (showStockLibrary && activeCategory !== 'All') {
      base = base.filter((i) =>
        i.stockItem ? i.stockItem.category === activeCategory : true
      );
    }
    return base;
  }, [allItems, activeTab, showStockLibrary, activeCategory]);

  // Reset pagination to first 30 items and scroll cleanly to top on tab/category change
  useEffect(() => {
    setVisibleCount(30);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [activeTab, activeCategory]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleCount),
    [filteredItems, visibleCount]
  );
  const hasMoreItems = visibleCount < filteredItems.length;

  // Smoothly load 30 more items as the user scrolls near the bottom
  useEffect(() => {
    if (!hasMoreItems) return;
    const sentinel = loadMoreRef.current;
    const root = scrollContainerRef.current;
    if (!sentinel || !root || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) => Math.min(filteredItems.length, prev + 30));
        }
      },
      {root, rootMargin: '420px 0px'}
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreItems, filteredItems.length]);

  // Background thumbnail hydration for any video tile missing a crisp non-black frame
  useEffect(() => {
    const missingVideos = filteredItems
      .filter(
        (item) =>
          item.kind === 'video' &&
          !item.thumbUrl &&
          !hydratedThumbs[item.id] &&
          !hydratedThumbCache.has(item.id) &&
          !hydratingRef.current.has(item.id)
      )
      .slice(0, 12);

    if (missingVideos.length === 0) return;

    let cancelled = false;
    const run = async () => {
      for (const item of missingVideos) {
        if (cancelled) break;
        hydratingRef.current.add(item.id);
        let objUrl: string | undefined;
        let revoke = false;
        try {
          if (item.file) {
            objUrl = URL.createObjectURL(item.file);
            revoke = true;
          } else if (item.asset) {
            const blob = await getMediaBlob(item.asset.id);
            if (blob && blob.size > 0) {
              objUrl = URL.createObjectURL(blob);
              revoke = true;
            } else if (item.asset.presetUrl) {
              objUrl = item.asset.presetUrl;
            }
          } else if (item.nativeAsset?.uri && isNative) {
            objUrl = Capacitor.convertFileSrc(item.nativeAsset.uri);
          }

          if (!objUrl) continue;
          const result = await captureCrispVideoThumbnail(objUrl, {
            maxEdge: 280,
            quality: 0.76,
          });
          if (result.thumbnailUrl && !cancelled) {
            hydratedThumbCache.set(item.id, result.thumbnailUrl);
            setHydratedThumbs((prev) => ({
              ...prev,
              [item.id]: result.thumbnailUrl!,
            }));
          }
        } catch {
          // Gracefully keep styled video card
        } finally {
          if (revoke && objUrl) {
            URL.revokeObjectURL(objUrl);
          }
        }
      }
    };
    void run();

    return () => {
      cancelled = true;
    };
  }, [filteredItems, hydratedThumbs, isNative]);

  const itemById = useMemo(() => {
    const map = new Map<string, GalleryItem>();
    allItems.forEach((it) => map.set(it.id, it));
    return map;
  }, [allItems]);

  const ingestFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      setErrorText(null);
      setIsLoadingDevice(true);
      try {
        const probed = await Promise.all(files.map((f) => probeGalleryItem(f)));
        const valid = probed.filter((x): x is GalleryItem => Boolean(x));
        if (valid.length === 0) {
          setErrorText('Please choose supported video or photo files.');
          return;
        }
        pushSessionItems(valid);
        setDeviceItems([...sessionDeviceItems]);
        setHydratedThumbs(Object.fromEntries(hydratedThumbCache));

        if (multiple) {
          let skippedCount = 0;
          setSelectedIds((prev) => {
            const next = [...prev];
            for (const item of valid) {
              if (next.includes(item.id)) continue;
              if (effectiveMaxClips && next.length >= effectiveMaxClips) {
                skippedCount++;
                continue;
              }
              next.push(item.id);
            }
            return next;
          });
          if (skippedCount > 0 && effectiveMaxClips) {
            setErrorText(
              `This template uses exactly ${effectiveMaxClips} ${effectiveMaxClips === 1 ? 'clip' : 'clips'}. Extra clips were skipped.`
            );
          }
        } else {
          setSelectedIds([valid[0].id]);
        }

        if (allowedKinds === 'both') {
          const hasVid = valid.some((v) => v.kind === 'video');
          const hasImg = valid.some((v) => v.kind === 'image');
          if (hasVid && !hasImg && activeTab === 'photos') {
            setActiveTab('videos');
          } else if (hasImg && !hasVid && activeTab === 'videos') {
            setActiveTab('photos');
          }
        }
      } catch {
        setErrorText('network unstable please try again later');
      } finally {
        setIsLoadingDevice(false);
      }
    },
    [multiple, effectiveMaxClips, allowedKinds, activeTab]
  );

  const handleOpenDeviceGallery = async () => {
    setErrorText(null);
    setPermissionNotice(null);

    if (Capacitor.isNativePlatform()) {
      setIsLoadingDevice(true);
      try {
        const res = await pickGalleryMedia({
          accept: acceptAttr,
          multiple,
        });
        if (res.permissionDenied) {
          setPermissionNotice(
            res.permissionMessage ||
              'Allow Photos & Videos access for VoomCut in your device Settings.'
          );
          return;
        }
        if (res.canceled || res.files.length === 0) return;
        await ingestFiles(res.files);
      } catch {
        setErrorText('network unstable please try again later');
      } finally {
        setIsLoadingDevice(false);
      }
      return;
    }

    webInputRef.current?.click();
  };

  const isAtClipLimit = Boolean(
    effectiveMaxClips && selectedIds.length >= effectiveMaxClips
  );

  const handleToggleItem = (id: string) => {
    setErrorText(null);
    if (!multiple) {
      setSelectedIds((prev) => (prev[0] === id ? [] : [id]));
      return;
    }
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((x) => x !== id);
      }
      if (effectiveMaxClips && prev.length >= effectiveMaxClips) {
        return prev;
      }
      return [...prev, id];
    });
  };

  const canConfirmSelection = requiredExactCount
    ? selectedIds.length === requiredExactCount
    : selectedIds.length > 0;

  const handleConfirm = async () => {
    if (!canConfirmSelection) return;
    setErrorText(null);
    setIsSubmitting(true);
    try {
      const cappedIds = effectiveMaxClips
        ? selectedIds.slice(0, effectiveMaxClips)
        : selectedIds;
      const files: File[] = [];
      for (const id of cappedIds) {
        const item = itemById.get(id);
        if (!item) continue;
        const resolved = await resolveItemToFile(item);
        if (resolved) files.push(resolved);
      }
      if (files.length === 0) {
        setErrorText('Unable to load the selected media. Please try again.');
        return;
      }
      await onConfirmFiles(
        effectiveMaxClips ? files.slice(0, effectiveMaxClips) : files
      );
      onClose();
    } catch {
      setErrorText('network unstable please try again later');
    } finally {
      setIsSubmitting(false);
    }
  };

  const tabs: {id: MediaPickerTab; label: string}[] =
    allowedKinds === 'photo'
      ? [{id: 'photos', label: 'Photos'}]
      : allowedKinds === 'video'
        ? [{id: 'videos', label: 'Videos'}]
        : [
            {id: 'all', label: 'All'},
            {id: 'videos', label: 'Videos'},
            {id: 'photos', label: 'Photos'},
          ];

  const ctaText =
    confirmLabel ||
    (multiple
      ? requiredExactCount
        ? 'Next'
        : selectedIds.length > 0
          ? `Add (${selectedIds.length})`
          : 'Add'
      : 'Select');

  return (
    <div
      className="fixed inset-0 z-[80] bg-[#0B0B0F] text-white flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <input
        ref={webInputRef}
        type="file"
        accept={acceptAttr}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = '';
          if (picked.length > 0) void ingestFiles(picked);
        }}
      />

      {/* Top Bar */}
      <header className="h-12 px-3 border-b border-white/10 bg-[#0B0B0F]/95 backdrop-blur-md flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          aria-label="Close media picker"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-white/80 hover:text-white hover:bg-[#14141C] cursor-pointer shrink-0 disabled:opacity-45"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm font-semibold text-white truncate">{title}</h2>
          {effectiveMaxClips && multiple && (
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold font-mono-tabular shrink-0 ${
                selectedIds.length === effectiveMaxClips
                  ? 'bg-[#FF2E93] text-white'
                  : 'bg-[#14141C] border border-white/15 text-white/85'
              }`}
            >
              {selectedIds.length}/{effectiveMaxClips}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isNative && (
            <button
              type="button"
              onClick={() => void syncNativeGallery()}
              disabled={isSyncingNative}
              aria-label="Refresh device gallery"
              className="w-8 h-8 rounded-lg bg-[#14141C] border border-white/10 hover:border-[#FF2E93] flex items-center justify-center text-white/75 hover:text-white cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isSyncingNative ? 'animate-spin' : ''}`}
              />
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleOpenDeviceGallery()}
            disabled={isLoadingDevice || isSubmitting}
            className="h-8 px-2.5 rounded-lg bg-[#14141C] border border-white/15 hover:border-[#FF2E93] text-[11px] font-semibold text-white flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            {isLoadingDevice ? (
              <Loader2 className="w-3.5 h-3.5 text-[#FF6B00] animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5 text-[#FF6B00]" />
            )}
            <span>Gallery</span>
          </button>
        </div>
      </header>

      {/* 3 Clean Top Tabs: All | Videos | Photos */}
      {tabs.length > 1 && (
        <div className="border-b border-white/10 bg-[#0B0B0F] shrink-0">
          <div className="max-w-3xl mx-auto grid grid-cols-3">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative h-10 text-xs sm:text-[13px] font-semibold transition-colors cursor-pointer ${
                    active ? 'text-white' : 'text-white/55 hover:text-white/85'
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span className="absolute inset-x-6 bottom-0 h-[2.5px] rounded-full bg-gradient-to-r from-[#FF6B00] to-[#FF2E93]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Sleek Horizontal Category Filter Bar */}
      {showStockLibrary && (
        <div className="border-b border-white/10 bg-[#0B0B0F] shrink-0">
          <div className="max-w-3xl mx-auto px-2.5 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {STOCK_CATEGORIES.map((cat) => {
              const isActive = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`h-7 px-3 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] text-white shadow-sm shadow-[#FF2E93]/25'
                      : 'bg-[#14141C] border border-white/10 text-white/65 hover:text-white hover:border-white/25'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Notices / Friendly Errors */}
      {(permissionNotice || errorText) && (
        <div className="px-3 pt-2 shrink-0 max-w-3xl w-full mx-auto space-y-1.5">
          {permissionNotice && (
            <div className="rounded-xl bg-[#14141C] border border-[#FF2E93]/45 px-3 py-2 flex items-center justify-between gap-2 text-[11px] text-white">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldAlert className="w-4 h-4 text-[#FF6B00] shrink-0" />
                <span className="truncate">{permissionNotice}</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  void (isNative ? syncNativeGallery() : handleOpenDeviceGallery())
                }
                className="h-7 px-2.5 rounded-lg bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] text-[10.5px] font-semibold text-white shrink-0 cursor-pointer"
              >
                Allow
              </button>
            </div>
          )}
          {errorText && (
            <div className="rounded-xl bg-[#14141C] border border-[#FF2E93]/55 px-3 py-2 text-[11px] text-[#FF85C0] text-center">
              {errorText}
            </div>
          )}
        </div>
      )}

      {/* Clean 3-Column Rounded Thumbnail Grid (paginated 30 at a time for 60fps) */}
      <div
        ref={scrollContainerRef}
        onScroll={(e) => {
          if (!hasMoreItems) return;
          const el = e.currentTarget;
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 420) {
            setVisibleCount((prev) => Math.min(filteredItems.length, prev + 30));
          }
        }}
        className="flex-1 min-h-0 overflow-y-auto voomcut-scroll p-2 sm:p-3"
      >
        <div className="max-w-3xl mx-auto">
          {!isNative && filteredItems.length === 0 && (
            <div className="mb-2.5 rounded-xl bg-[#14141C] border border-white/10 px-3 py-2 text-[11px] text-white/65 text-center">
              In browser preview, tap <strong className="text-white">+ Gallery</strong> to pick multiple videos or photos from your device.
            </div>
          )}

          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            {/* First tile: direct device gallery import */}
            <button
              type="button"
              onClick={() => void handleOpenDeviceGallery()}
              disabled={isLoadingDevice || isSubmitting}
              className="aspect-square rounded-xl border border-dashed border-[#FF2E93]/55 bg-[#14141C] hover:border-[#FF6B00] hover:bg-[#14141C]/80 flex flex-col items-center justify-center gap-1.5 p-2 text-center cursor-pointer transition-colors disabled:opacity-50"
            >
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#FF6B00] to-[#FF2E93] text-white flex items-center justify-center shadow-md shadow-[#FF2E93]/25">
                {isLoadingDevice ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
              </div>
              <span className="text-[11px] font-semibold text-white leading-tight">
                {allowedKinds === 'photo' || activeTab === 'photos'
                  ? 'Add Photos'
                  : allowedKinds === 'video' || activeTab === 'videos'
                    ? 'Add Videos'
                    : 'From Phone'}
              </span>
              <span className="text-[9.5px] text-white/50 leading-tight">
                {multiple ? 'Select multiple' : 'Tap to browse'}
              </span>
            </button>

            {isSyncingNative &&
              filteredItems.length === 0 &&
              [1, 2, 3, 4, 5].map((n) => (
                <div
                  key={`skel-${n}`}
                  className="aspect-square rounded-xl bg-[#14141C] border border-white/10 animate-pulse"
                />
              ))}

            {visibleItems.map((item) => {
              const selIdx = selectedIds.indexOf(item.id);
              const isSelected = selIdx >= 0;
              const isLockedOut = !isSelected && isAtClipLimit && multiple;
              const resolvedThumb = item.thumbUrl || hydratedThumbs[item.id];
              const stk = item.stockItem;

              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={isLockedOut}
                  onClick={() => handleToggleItem(item.id)}
                  className={`group relative aspect-square rounded-xl overflow-hidden bg-[#14141C] border text-left transition-all [content-visibility:auto] [contain-intrinsic-size:120px] ${
                    isSelected
                      ? 'border-[#FF2E93] ring-2 ring-[#FF2E93]/80 cursor-pointer active:scale-[0.98]'
                      : isLockedOut
                        ? 'border-white/5 opacity-40 cursor-not-allowed'
                        : 'border-white/10 hover:border-white/30 cursor-pointer active:scale-[0.98]'
                  }`}
                >
                  {resolvedThumb ? (
                    <>
                      <img
                        src={resolvedThumb}
                        alt={item.name}
                        loading="lazy"
                        decoding="async"
                        style={
                          stk
                            ? {
                                filter: stk.cssFilter,
                                objectPosition: stk.objectPosition,
                                transform:
                                  stk.scale !== 1
                                    ? `scale(${stk.scale})`
                                    : undefined,
                              }
                            : undefined
                        }
                        className="w-full h-full object-cover"
                      />
                      {stk?.tintOverlay && (
                        <div
                          className="pointer-events-none absolute inset-0"
                          style={{backgroundColor: stk.tintOverlay}}
                        />
                      )}
                    </>
                  ) : item.kind === 'video' ? (
                    <div className="w-full h-full bg-gradient-to-br from-[#1F1629] via-[#171723] to-[#261622] flex flex-col items-center justify-center gap-1.5 px-2">
                      <div className="w-8 h-8 rounded-full bg-white/10 border border-white/20 flex items-center justify-center">
                        <Play className="w-3.5 h-3.5 text-[#FF85C0] fill-[#FF85C0] ml-0.5" />
                      </div>
                      <span className="text-[9.5px] text-white/70 truncate max-w-full">
                        {item.name}
                      </span>
                    </div>
                  ) : (
                    <div className="w-full h-full bg-[#14141C] flex flex-col items-center justify-center gap-1 text-white/55 px-1">
                      <ImageIcon className="w-6 h-6 text-[#FF6B00]" />
                      <span className="text-[9.5px] truncate max-w-full">
                        {item.name}
                      </span>
                    </div>
                  )}

                  {/* Subtle dark gradient legibility rim for title & badges */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />

                  {/* Subtle selection veil */}
                  {isSelected && (
                    <div className="absolute inset-0 bg-[#FF2E93]/18 pointer-events-none" />
                  )}

                  {/* Selection Badge: Numbered (1, 2, 3...) for multi-select, Check for single-select */}
                  <span
                    className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold transition-all ${
                      isSelected
                        ? 'bg-gradient-to-br from-[#FF6B00] to-[#FF2E93] text-white ring-2 ring-white shadow-md'
                        : 'bg-black/50 border border-white/75 text-transparent'
                    }`}
                  >
                    {isSelected ? (
                      multiple ? (
                        selIdx + 1
                      ) : (
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      )
                    ) : null}
                  </span>

                  {/* Clean Short Title (Bottom-Left) */}
                  <span
                    className={`pointer-events-none absolute left-1.5 bottom-1.5 ${
                      item.kind === 'video' ? 'right-14' : 'right-1.5'
                    } text-[9.5px] font-medium text-white/90 truncate leading-tight drop-shadow-sm`}
                  >
                    {item.name}
                  </span>

                  {/* Video Duration Badge (Bottom-Right) */}
                  {item.kind === 'video' && (
                    <span className="absolute right-1.5 bottom-1.5 px-1.5 py-0.5 rounded-md bg-black/75 backdrop-blur-sm font-mono-tabular text-[9.5px] font-semibold text-white leading-none flex items-center gap-0.5">
                      <Film className="w-2.5 h-2.5 text-[#FF85C0]" />
                      <span>{formatVideoBadge(item.duration || 0)}</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {hasMoreItems && (
            <div
              ref={loadMoreRef}
              className="py-4 flex flex-col items-center justify-center gap-2"
            >
              <button
                type="button"
                onClick={() =>
                  setVisibleCount((prev) =>
                    Math.min(filteredItems.length, prev + 30)
                  )
                }
                className="h-8 px-4 rounded-xl bg-[#14141C] border border-white/10 hover:border-[#FF2E93]/60 text-[11px] font-semibold text-white/80 hover:text-white cursor-pointer transition-colors"
              >
                Load more ({visibleItems.length} / {filteredItems.length})
              </button>
            </div>
          )}

          {!isSyncingNative && filteredItems.length === 0 && (
            <div className="mt-6 text-center px-4 space-y-1.5">
              <p className="text-xs font-semibold text-white/80">
                {activeTab === 'videos'
                  ? 'No videos in picker yet'
                  : activeTab === 'photos'
                    ? 'No photos in picker yet'
                    : 'No media in picker yet'}
              </p>
              <p className="text-[11px] text-white/50 max-w-xs mx-auto">
                {emptyHint ||
                  'Tap + Gallery to select photos or videos directly from your device.'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Sticky Confirm Bar */}
      <footer className="px-3.5 py-3 border-t border-white/10 bg-[#0B0B0F] shrink-0">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white font-mono-tabular truncate">
              {effectiveMaxClips && multiple
                ? `${selectedIds.length}/${effectiveMaxClips} selected`
                : selectedIds.length === 0
                  ? multiple
                    ? 'Tap thumbnails in order'
                    : 'Select one item'
                  : `${selectedIds.length} selected`}
            </div>
            {requiredExactCount && selectedIds.length < requiredExactCount && (
              <div className="text-[10.5px] text-white/55 truncate">
                Select {requiredExactCount - selectedIds.length} more{' '}
                {requiredExactCount - selectedIds.length === 1 ? 'clip' : 'clips'}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!canConfirmSelection || isSubmitting}
            onClick={() => void handleConfirm()}
            className="h-10 min-w-[116px] px-5 rounded-xl bg-[#FF2E93] hover:bg-[#EC4899] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 shadow-lg shadow-[#FF2E93]/30 disabled:opacity-40 cursor-pointer touch-manipulation shrink-0 transition active:scale-[0.98]"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading...</span>
              </>
            ) : (
              <span>{ctaText}</span>
            )}
          </button>
        </div>
      </footer>
    </div>
  );
}
