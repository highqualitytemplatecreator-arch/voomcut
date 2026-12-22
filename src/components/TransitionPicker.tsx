import {memo, useEffect, useMemo, useState} from 'react';
import {Ban, Bookmark, Check, Search, Sparkles, Trash2, X} from 'lucide-react';
import type {ClipTransition, TransitionType} from '../types/editor';
import {
  matchesTransitionCategory,
  TRANSITION_CATEGORIES,
  TRANSITION_PRESETS,
  type TransitionPresetMeta,
  type TransitionPreviewKind,
} from '../utils/transitions';
import {ASSET_COASTAL_HIGHWAY} from '../utils/templates';

const DEFAULT_TO_CLIP_THUMB =
  '/src/assets/images/tokyo_night_reels_1796324592684.jpg';

function getTransitionCardMotionClass(kind: TransitionPreviewKind): string {
  switch (kind) {
    case 'slide-left':
    case 'push-left':
      return 'vc-tr-slide-left';
    case 'slide-right':
    case 'push-right':
      return 'vc-tr-slide-right';
    case 'slide-up':
      return 'vc-tr-slide-up';
    case 'slide-down':
      return 'vc-tr-slide-down';
    case 'zoom-in':
      return 'vc-tr-zoom-in';
    case 'zoom-out':
      return 'vc-tr-zoom-out';
    case 'spin':
      return 'vc-tr-spin';
    case 'whip':
      return 'vc-target-whip';
    case 'flip-3d':
      return 'vc-tr-flip-3d';
    case 'cube-3d':
      return 'vc-tr-cube-3d';
    case 'split-h':
    case 'wipe-horiz':
    case 'blinds':
      return 'vc-tr-split-h';
    case 'split-v':
    case 'wipe-vert':
      return 'vc-tr-split-v';
    case 'iris':
    case 'wipe-diag':
      return 'vc-tr-zoom-in';
    case 'glitch':
    case 'pixelate':
      return 'vc-target-glitch';
    case 'shake':
      return 'vc-target-shake';
    case 'prism':
      return 'vc-target-slice';
    case 'blur':
      return 'vc-tr-dissolve';
    case 'flash':
    case 'fade-white':
    case 'fade-black':
    case 'light-leak':
    case 'dissolve':
    default:
      return 'vc-tr-dissolve';
  }
}

export const TransitionSwatchCard = memo(function TransitionSwatchCard({
  preset,
  fromThumbSrc,
  toThumbSrc,
  isSelected,
  isBookmarked,
  onToggleBookmark,
  onSelect,
}: {
  preset: TransitionPresetMeta;
  fromThumbSrc: string;
  toThumbSrc: string;
  isSelected: boolean;
  isBookmarked?: boolean;
  onToggleBookmark?: () => void;
  onSelect: () => void;
}) {
  const bMotion = getTransitionCardMotionClass(preset.previewKind);
  const isGlitch =
    preset.previewKind === 'glitch' || preset.previewKind === 'prism';
  const isDip =
    preset.previewKind === 'fade-black' ||
    preset.previewKind === 'fade-white' ||
    preset.previewKind === 'flash' ||
    preset.previewKind === 'light-leak';
  const dipBg =
    preset.previewKind === 'fade-black'
      ? '#000000'
      : preset.previewKind === 'fade-white' || preset.previewKind === 'flash'
        ? '#FFFFFF'
        : preset.accent;

  return (
    <div className="vc-card-tile group relative flex flex-col items-center gap-1 text-center">
      <button
        type="button"
        onClick={onSelect}
        className={`w-full aspect-square rounded-xl border relative overflow-hidden bg-[#14141C] transition-all vc-live-card cursor-pointer focus-visible:outline-none ${
          isSelected
            ? 'border-[#FF2E93] ring-2 ring-[#FF2E93]/35'
            : 'border-white/15 group-hover:border-[#FF2E93]'
        }`}
      >
        {/* Outgoing Clip A base frame */}
        <img
          src={fromThumbSrc}
          alt=""
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          className={`absolute inset-0 w-full h-full object-cover opacity-85 ${
            preset.previewKind === 'push-left'
              ? 'vc-tr-slide-right'
              : preset.previewKind === 'shake'
                ? 'vc-target-shake'
                : ''
          }`}
        />

        {/* Incoming Clip B transition layer */}
        <img
          src={toThumbSrc}
          alt={preset.name}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          style={{
            borderRadius:
              preset.previewKind === 'iris' ? '9999px' : undefined,
          }}
          className={`absolute inset-0 w-full h-full object-cover ${bMotion}`}
        />

        {/* Dip / Flash / Light Leak wash */}
        {isDip && (
          <div
            className="absolute inset-0 pointer-events-none vc-tr-dip-overlay"
            style={{
              background:
                preset.previewKind === 'light-leak'
                  ? `radial-gradient(circle at 30% 30%, ${dipBg}, transparent 75%)`
                  : dipBg,
            }}
          />
        )}

        {/* Glitch RGB / Prism accents */}
        {isGlitch && (
          <div
            className="absolute inset-0 pointer-events-none mix-blend-screen opacity-60 vc-target-glitch"
            style={{
              background:
                'linear-gradient(90deg, rgba(255,92,170,0.45) 0%, transparent 45%, rgba(255,46,147,0.45) 100%)',
            }}
          />
        )}

        {/* Blinds / Scan overlay */}
        {preset.previewKind === 'blinds' && (
          <div
            className="absolute inset-0 pointer-events-none opacity-45"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, transparent 0 6px, rgba(0,0,0,0.75) 6px 8px)',
            }}
          />
        )}

        {/* Seam center divider badge */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `linear-gradient(135deg, ${preset.accent}24, transparent 70%)`,
          }}
        />
      </button>

      {onToggleBookmark && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleBookmark();
          }}
          aria-label={isBookmarked ? `Unbookmark ${preset.name}` : `Bookmark ${preset.name}`}
          className={`absolute top-1 right-1 w-5 h-5 rounded-md flex items-center justify-center transition-opacity cursor-pointer ${
            isBookmarked
              ? 'bg-[#FF2E93] text-white opacity-100 shadow'
              : 'bg-black/75 text-white/85 opacity-0 group-hover:opacity-100 hover:text-white'
          }`}
        >
          <Bookmark className={`w-2.5 h-2.5 ${isBookmarked ? 'fill-white' : ''}`} />
        </button>
      )}

      <span
        onClick={onSelect}
        className={`text-[10px] font-medium leading-tight truncate w-full px-0.5 cursor-pointer ${
          isSelected ? 'text-[#FF5CAA] font-semibold' : 'text-white/70'
        }`}
      >
        {preset.name}
      </span>
    </div>
  );
});

const BOOKMARK_STORAGE_KEY = 'voomcut_bookmarked_transitions';

function loadBookmarkedTransitions(): string[] {
  try {
    const raw = localStorage.getItem(BOOKMARK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function TransitionCatalogBody({
  selectedId,
  duration,
  fromThumbUrl,
  toThumbUrl,
  onSelectTransition,
  onChangeDuration,
  onApplyToAll,
  onRemove,
  onConfirm,
}: {
  selectedId: TransitionType | undefined;
  duration: number;
  fromThumbUrl?: string;
  toThumbUrl?: string;
  onSelectTransition: (tr: ClipTransition | undefined) => void;
  onChangeDuration: (nextDuration: number, commit: boolean) => void;
  onApplyToAll?: (tr: ClipTransition | undefined) => void;
  onRemove?: () => void;
  onConfirm?: () => void;
}) {
  const [category, setCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyBookmarks, setOnlyBookmarks] = useState(false);
  const [applyAllChecked, setApplyAllChecked] = useState(false);
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(() =>
    loadBookmarkedTransitions()
  );

  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARK_STORAGE_KEY, JSON.stringify(bookmarkedIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [bookmarkedIds]);

  const toggleBookmark = (id: string) => {
    setBookmarkedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const fromSrc = fromThumbUrl || ASSET_COASTAL_HIGHWAY;
  const toSrc =
    toThumbUrl && toThumbUrl !== fromSrc
      ? toThumbUrl
      : DEFAULT_TO_CLIP_THUMB;

  const visiblePresets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return TRANSITION_PRESETS.filter((p) => {
      if (onlyBookmarks && !bookmarkedIds.includes(p.id)) return false;
      if (!matchesTransitionCategory(p, category)) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [bookmarkedIds, category, onlyBookmarks, searchQuery]);

  const activeId = selectedId ?? 'none';

  const handleSelect = (tr: ClipTransition | undefined) => {
    if (applyAllChecked && onApplyToAll) {
      onApplyToAll(tr);
    } else {
      onSelectTransition(tr);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 px-3 pt-2 pb-2.5 gap-2">
      {/* Search Row + Bookmark Filter + ✓ Confirm Button */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-white/50 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${TRANSITION_PRESETS.length} transitions...`}
            className="w-full h-8 pl-8 pr-7 rounded-xl bg-[#14141C] border border-white/15 text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#FF2E93]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear transition search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-white/55 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setOnlyBookmarks((v) => !v)}
          aria-label="Filter bookmarked transitions"
          title={`Bookmarked (${bookmarkedIds.length})`}
          className={`h-8 px-2.5 rounded-xl border flex items-center justify-center gap-1 text-[11px] font-medium cursor-pointer shrink-0 transition-colors ${
            onlyBookmarks
              ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
              : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
          }`}
        >
          <Bookmark className={`w-3.5 h-3.5 ${onlyBookmarks ? 'fill-[#FF2E93]' : ''}`} />
          {bookmarkedIds.length > 0 && (
            <span className="font-mono-tabular text-[10px]">{bookmarkedIds.length}</span>
          )}
        </button>
        {onConfirm && (
          <button
            type="button"
            onClick={onConfirm}
            aria-label="Confirm transition"
            title="Confirm transition"
            className="w-8 h-8 rounded-xl voomcut-gradient text-white flex items-center justify-center shadow-sm cursor-pointer shrink-0 active:scale-95 transition-transform"
          >
            <Check className="w-4 h-4 stroke-[2.5]" />
          </button>
        )}
      </div>

      {/* Horizontal Category Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 shrink-0">
        {TRANSITION_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`h-6 px-2.5 rounded-lg text-[10.5px] font-medium whitespace-nowrap border cursor-pointer transition-colors shrink-0 ${
              category === cat
                ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                : 'bg-[#14141C] border-white/15 text-white/70 hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* 4-Column Live Animated Transition Grid */}
      <div className="flex-1 min-h-0 grid grid-cols-4 gap-2 overflow-y-auto voomcut-scroll pr-0.5 content-start">
        <button
          type="button"
          onClick={() => handleSelect(undefined)}
          className="vc-card-tile group flex flex-col items-center gap-1 text-center cursor-pointer focus-visible:outline-none"
        >
          <div
            className={`w-full aspect-square rounded-xl border bg-[#14141C] flex items-center justify-center transition-colors ${
              activeId === 'none'
                ? 'border-[#FF2E93] ring-2 ring-[#FF2E93]/35 text-[#FF5CAA]'
                : 'border-white/15 text-white/55 group-hover:text-white group-hover:border-white/35'
            }`}
          >
            <Ban className="w-5 h-5" />
          </div>
          <span
            className={`text-[10px] font-medium leading-tight ${
              activeId === 'none' ? 'text-[#FF5CAA] font-semibold' : 'text-white/70'
            }`}
          >
            None
          </span>
        </button>

        {visiblePresets.length === 0 ? (
          <div className="col-span-3 flex items-center justify-center text-xs text-white/55 py-6">
            {onlyBookmarks
              ? 'No bookmarked transitions yet. Tap the bookmark icon on any card.'
              : 'No transitions match your filter.'}
          </div>
        ) : (
          visiblePresets.map((preset) => (
            <TransitionSwatchCard
              key={preset.id}
              preset={preset}
              fromThumbSrc={fromSrc}
              toThumbSrc={toSrc}
              isSelected={activeId === preset.id}
              isBookmarked={bookmarkedIds.includes(preset.id)}
              onToggleBookmark={() => toggleBookmark(preset.id)}
              onSelect={() => handleSelect({id: preset.id, duration})}
            />
          ))
        )}
      </div>

      {/* Compact Duration Slider + Apply to all + Remove Action */}
      <div className="shrink-0 rounded-xl bg-[#14141C] border border-white/15 px-2.5 py-2 space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-white/75 font-medium whitespace-nowrap">
              Duration
            </span>
            <span className="font-mono-tabular text-[#FF5CAA] whitespace-nowrap">
              {duration.toFixed(1)}s
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onApplyToAll && (
              <label className="flex items-center gap-1.5 text-[10.5px] font-medium text-white cursor-pointer select-none px-1.5 py-0.5 rounded-lg hover:bg-white/10">
                <input
                  type="checkbox"
                  checked={applyAllChecked}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setApplyAllChecked(checked);
                    if (checked && selectedId) {
                      onApplyToAll({id: selectedId, duration});
                    }
                  }}
                  className="w-3.5 h-3.5 rounded accent-[#FF2E93] cursor-pointer"
                />
                <span>Apply to all</span>
              </label>
            )}
            {onRemove && (
              <button
                type="button"
                disabled={activeId === 'none'}
                onClick={() => {
                  if (applyAllChecked && onApplyToAll) {
                    onApplyToAll(undefined);
                  } else {
                    onRemove();
                  }
                }}
                className="h-6 px-2 rounded-lg bg-[#181822] border border-white/15 hover:border-[#FF2E93] text-[10.5px] font-medium text-[#FF85C0] flex items-center gap-1 cursor-pointer disabled:opacity-35 disabled:pointer-events-none shrink-0"
              >
                <Trash2 className="w-3 h-3" />
                <span>Remove</span>
              </button>
            )}
          </div>
        </div>
        <input
          type="range"
          min={0.1}
          max={2.5}
          step={0.1}
          value={duration}
          onChange={(e) => {
            const next = Number(e.target.value);
            onChangeDuration(next, false);
          }}
          onPointerUp={(e) => {
            const next = Number((e.target as HTMLInputElement).value);
            onChangeDuration(next, true);
            if (applyAllChecked && selectedId && onApplyToAll) {
              onApplyToAll({id: selectedId, duration: next});
            }
          }}
          className="voomcut-slider w-full"
        />
      </div>
    </div>
  );
}

interface TransitionPickerProps {
  fromClipName: string;
  toClipName: string;
  fromThumbUrl?: string;
  toThumbUrl?: string;
  current?: ClipTransition;
  onApply: (transition: ClipTransition | undefined, commit?: boolean) => void;
  onApplyToAll?: (transition: ClipTransition | undefined) => void;
  onPreviewTransition: (duration: number) => void;
  onClose: () => void;
}

export function TransitionPicker({
  fromClipName,
  toClipName,
  fromThumbUrl,
  toThumbUrl,
  current,
  onApply,
  onApplyToAll,
  onPreviewTransition,
  onClose,
}: TransitionPickerProps) {
  const [selectedId, setSelectedId] = useState<TransitionType | undefined>(
    current?.id
  );
  const [duration, setDuration] = useState<number>(current?.duration ?? 0.6);

  return (
    <>
      {/* Subtle scrim leaving top header, preview canvas & timeline visible above */}
      <div
        className="fixed inset-0 z-40 bg-black/75"
        onClick={onClose}
        aria-hidden="true"
      />
      <section
        className="fixed inset-x-0 bottom-0 z-50 h-[50dvh] max-h-[520px] min-h-[340px] rounded-t-2xl bg-[#09090D] border-t border-white/15 shadow-2xl flex flex-col overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Clip Transition"
      >
        {/* Drag handle pill + Header */}
        <div className="pt-1.5 pb-1.5 px-3 border-b border-white/15 bg-[#0D0D12] shrink-0">
          <div className="w-9 h-1 rounded-full bg-white/25 mx-auto mb-1.5" />
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
              <h3 className="text-xs font-semibold text-white whitespace-nowrap shrink-0">
                Clip Transition
              </h3>
              <span className="text-[11px] text-white/60 truncate">
                · {fromClipName} → {toClipName}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close transition drawer"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <TransitionCatalogBody
          selectedId={selectedId}
          duration={duration}
          fromThumbUrl={fromThumbUrl}
          toThumbUrl={toThumbUrl}
          onSelectTransition={(tr) => {
            if (!tr) {
              setSelectedId(undefined);
              onApply(undefined, true);
              return;
            }
            setSelectedId(tr.id);
            onApply(tr, true);
            onPreviewTransition(tr.duration);
          }}
          onChangeDuration={(nextDuration, commit) => {
            setDuration(nextDuration);
            if (selectedId) {
              onApply({id: selectedId, duration: nextDuration}, commit);
              if (commit) onPreviewTransition(nextDuration);
            }
          }}
          onApplyToAll={
            onApplyToAll
              ? (tr) => {
                  setSelectedId(tr?.id);
                  onApplyToAll(tr);
                  if (tr) onPreviewTransition(tr.duration);
                }
              : undefined
          }
          onRemove={() => {
            setSelectedId(undefined);
            onApply(undefined, true);
          }}
          onConfirm={() => {
            if (selectedId) {
              onApply({id: selectedId, duration}, true);
            }
            onClose();
          }}
        />
      </section>
    </>
  );
}
