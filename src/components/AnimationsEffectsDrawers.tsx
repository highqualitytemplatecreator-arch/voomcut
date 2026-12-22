import {memo, useEffect, useMemo, useState} from 'react';
import {
  Ban,
  Check,
  Film,
  Layers,
  Plus,
  Search,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AnimationMode,
  ClipAnimationSlot,
  ClipAnimationState,
  ClipEffectPreset,
  EffectTabId,
  TimelineClip,
} from '../types/editor';
import {
  ANIMATION_CATEGORIES,
  ANIMATION_PRESETS,
  type AnimationPresetDef,
  type AnimationPreviewKind,
  buildEffectPreviewCssFilter,
  EFFECT_CATEGORIES_BY_TAB,
  EFFECT_PRESETS,
  EFFECT_TABS,
  type EffectPresetDef,
  type EffectPreviewMotion,
  matchesAnimationCategory,
  matchesEffectCategory,
} from '../utils/presetsCatalog';
import {ASSET_COASTAL_HIGHWAY} from '../utils/templates';

function getAnimationMotionClass(kind: AnimationPreviewKind): string {
  switch (kind) {
    case 'fade':
      return 'vc-target-fade';
    case 'pop':
    case 'bounce':
      return 'vc-target-pop';
    case 'slide-up':
      return 'vc-target-slide-up';
    case 'slide-down':
      return 'vc-target-slide-down';
    case 'slide-left':
      return 'vc-target-slide-left';
    case 'slide-right':
      return 'vc-target-slide-right';
    case 'zoom':
    case 'iris':
      return 'vc-target-zoom';
    case 'spin':
    case 'tilt3d':
      return 'vc-target-spin';
    case 'glitch':
      return 'vc-target-glitch';
    case 'shake':
      return 'vc-target-shake';
    case 'flash':
      return 'vc-target-pulse';
    case 'pendulum':
      return 'vc-target-pendulum';
    case 'whip':
      return 'vc-target-whip';
    case 'blur':
    case 'float':
    default:
      return 'vc-target-float';
  }
}

function getEffectMotionClass(motion: EffectPreviewMotion): string {
  switch (motion) {
    case 'shake':
      return 'vc-target-shake';
    case 'wobble':
      return 'vc-target-wobble';
    case 'roll':
      return 'vc-target-roll';
    case 'mini-zoom':
      return 'vc-target-mini-zoom';
    case 'flash-jitter':
      return 'vc-target-flash-jitter';
    case 'earthquake':
      return 'vc-target-earthquake';
    case 'black-flash':
      return 'vc-target-black-flash';
    case 'white-flash':
      return 'vc-target-white-flash';
    case 'spin-blur':
      return 'vc-target-spin-blur';
    case 'slice':
      return 'vc-target-slice';
    case 'collision':
      return 'vc-target-collision';
    case 'fisheye':
      return 'vc-target-fisheye';
    case 'vhs':
      return 'vc-target-vhs';
    case 'glitch':
    case 'alarm':
    case 'rgb':
      return 'vc-target-glitch';
    case 'pulse':
    case 'rays':
    case 'club':
      return 'vc-target-pulse';
    case 'glow':
    case 'leak':
    case 'neon':
    case 'astral':
      return 'vc-target-fade';
    case 'prism':
      return 'vc-target-pendulum';
    default:
      return 'vc-target-filter';
  }
}

const AnimationSwatchCard = memo(function AnimationSwatchCard({
  preset,
  thumbSrc,
  isSelected,
  onSelect,
}: {
  preset: AnimationPresetDef;
  thumbSrc: string;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const motionClass = getAnimationMotionClass(preset.previewKind);
  return (
    <button
      type="button"
      onClick={onSelect}
      className="vc-card-tile group flex flex-col items-center gap-1 text-center cursor-pointer focus-visible:outline-none"
    >
      <div
        className={`w-full aspect-square rounded-xl border relative overflow-hidden bg-[#14141C] transition-all vc-live-card ${
          isSelected
            ? 'border-[#FF2E93] ring-2 ring-[#FF2E93]/35'
            : 'border-white/15 group-hover:border-[#FF5CAA]'
        }`}
      >
        <img
          src={thumbSrc}
          alt={preset.label}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          className={`w-full h-full object-cover opacity-90 ${motionClass}`}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `linear-gradient(135deg, ${preset.accent}38, transparent 72%)`,
          }}
        />
      </div>
      <span
        className={`text-[10px] font-medium leading-tight truncate w-full px-0.5 ${
          isSelected ? 'text-white font-semibold' : 'text-white/70'
        }`}
      >
        {preset.label}
      </span>
    </button>
  );
});

const EffectSwatchCard = memo(function EffectSwatchCard({
  fx,
  thumbSrc,
  isSelected,
  onSelect,
}: {
  fx: EffectPresetDef;
  thumbSrc: string;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const cssFilter = useMemo(() => buildEffectPreviewCssFilter(fx), [fx]);
  const motionClass = getEffectMotionClass(fx.previewMotion);
  const p = fx.params;
  const isSplit4 = p.prismSplit === 4 || fx.previewMotion === 'split4';

  return (
    <button
      type="button"
      onClick={onSelect}
      className="vc-card-tile group flex flex-col items-center gap-1 text-center cursor-pointer focus-visible:outline-none"
    >
      <div
        className={`w-full aspect-square rounded-xl border relative overflow-hidden bg-[#14141C] transition-all vc-live-card ${
          isSelected
            ? 'border-[#FF2E93] ring-2 ring-[#FF2E93]/35'
            : 'border-white/15 group-hover:border-[#FF5CAA]'
        }`}
      >
        {isSplit4 ? (
          <div className="w-full h-full grid grid-cols-2 grid-rows-2 gap-[1px] bg-black vc-target-pulse">
            {[0, 1, 2, 3].map((idx) => (
              <img
                key={idx}
                src={thumbSrc}
                alt=""
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                style={{
                  filter: cssFilter,
                  transform: idx % 2 === 1 ? 'scaleX(-1)' : undefined,
                }}
                className="w-full h-full object-cover"
              />
            ))}
          </div>
        ) : (
          <img
            src={thumbSrc}
            alt={fx.label}
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            style={{filter: cssFilter}}
            className={`w-full h-full object-cover ${motionClass}`}
          />
        )}

        {/* Chromatic RGB Channel Echo */}
        {((p.rgbSplit ?? 0) > 0 || fx.previewMotion === 'rgb') && (
          <div
            className="absolute inset-0 pointer-events-none mix-blend-screen opacity-55 vc-target-glitch"
            style={{
              background:
                'linear-gradient(90deg, rgba(34,211,238,0.45) 0%, transparent 45%, rgba(255,46,147,0.45) 100%)',
            }}
          />
        )}

        {/* Rolling Film Sprockets */}
        {p.rollFilm && (
          <div className="absolute inset-0 pointer-events-none flex justify-between px-0.5 vc-target-roll">
            <div className="w-1.5 h-full bg-black/85 border-r border-dashed border-white/40" />
            <div className="w-1.5 h-full bg-black/85 border-l border-dashed border-white/40" />
          </div>
        )}

        {/* Glass Break Fracture Lines */}
        {p.glassBreak && (
          <svg
            viewBox="0 0 60 60"
            className="absolute inset-0 w-full h-full pointer-events-none opacity-85 vc-target-shake"
          >
            <path
              d="M30 30 L4 8 M30 30 L55 12 M30 30 L56 48 M30 30 L10 54 M30 30 L28 2 M18 18 L44 20 L38 42 L15 38 Z"
              stroke="rgba(255,255,255,0.9)"
              strokeWidth="1.2"
              fill="none"
            />
          </svg>
        )}

        {/* Red Light / Alarm Wash */}
        {p.redLight && (
          <div
            className="absolute inset-0 pointer-events-none mix-blend-screen vc-target-fade"
            style={{
              background:
                'radial-gradient(circle at 50% 45%, rgba(255,46,147,0.72), rgba(0,0,0,0.4))',
            }}
          />
        )}

        {/* Color Beams & Stage Beams */}
        {(p.colorBeams || p.stageBeams) && (
          <div
            className="absolute -inset-2 pointer-events-none mix-blend-screen vc-target-beam-rock"
            style={{
              background: p.stageBeams
                ? 'conic-gradient(from 165deg at 50% 0%, transparent 0deg, rgba(255,46,147,0.65) 18deg, transparent 36deg, rgba(255,92,170,0.6) 54deg, transparent 74deg)'
                : 'conic-gradient(from 160deg at 50% 0%, transparent 0deg, rgba(255,46,147,0.65) 15deg, transparent 30deg, rgba(244,114,182,0.65) 45deg, transparent 60deg, rgba(255,92,170,0.6) 75deg, transparent 90deg)',
            }}
          />
        )}

        {/* Pulsing Sun Rays */}
        {p.pulsingRays && (
          <div
            className="absolute -inset-3 pointer-events-none mix-blend-screen vc-target-spin-blur"
            style={{
              background:
                'repeating-conic-gradient(from 0deg, rgba(255,228,130,0.45) 0deg 14deg, transparent 14deg 45deg)',
            }}
          />
        )}

        {/* Slash Reveal Sweep */}
        {p.slashReveal && (
          <div
            className="absolute inset-y-0 -inset-x-4 pointer-events-none mix-blend-screen vc-target-sweep"
            style={{
              background:
                'linear-gradient(90deg, transparent 25%, rgba(255,220,168,0.85) 50%, transparent 75%)',
            }}
          />
        )}

        {/* Panel Strobe Grid */}
        {p.panelStrobe && (
          <div className="absolute inset-0 pointer-events-none grid grid-cols-2 grid-rows-2">
            <div className="bg-white/35 vc-target-fade" />
            <div className="bg-transparent" />
            <div className="bg-transparent" />
            <div className="bg-white/30 vc-target-white-flash" />
          </div>
        )}

        {/* Retro Scanlines */}
        {((p.vhs ?? 0) > 0 || fx.previewMotion === 'vhs') && (
          <div
            className="absolute inset-0 pointer-events-none opacity-45 vc-target-vhs"
            style={{
              backgroundImage:
                'repeating-linear-gradient(to bottom, transparent 0 2px, rgba(0,0,0,0.65) 2px 3px)',
            }}
          />
        )}

        {/* Rainbow Spectrum Border */}
        {p.rainbowFrame && (
          <div
            className="absolute inset-0 pointer-events-none rounded-xl border-[3px] border-transparent vc-target-rainbow-ring"
            style={{
              boxShadow: 'inset 0 0 0 2.5px #FF2E93, inset 0 0 8px #FF5CAA',
            }}
          />
        )}

        {/* Vignette Ring */}
        {(p.vignette ?? 0) >= 35 && (
          <div
            className="absolute inset-0 pointer-events-none vc-target-fade"
            style={{
              background:
                'radial-gradient(circle, transparent 42%, rgba(0,0,0,0.75) 100%)',
            }}
          />
        )}

        {p.lightLeakColor && (
          <div
            className="absolute inset-0 pointer-events-none mix-blend-screen vc-target-fade"
            style={{
              background: `radial-gradient(circle at 25% 25%, rgba(${p.lightLeakColor.join(',')},0.75), transparent 72%)`,
            }}
          />
        )}
        {p.duotone && (
          <div
            className="absolute inset-0 pointer-events-none mix-blend-color opacity-80"
            style={{
              background: `linear-gradient(135deg, rgb(${p.duotone.dark.join(',')}), rgb(${p.duotone.light.join(',')}))`,
            }}
          />
        )}
        {p.neonEdge && (
          <div
            className="absolute inset-0 pointer-events-none ring-2 ring-inset vc-target-fade"
            style={{
              boxShadow: `inset 0 0 12px ${fx.accent}`,
            }}
          />
        )}
        {fx.isNew && (
          <span className="absolute top-1 right-1 px-1 rounded bg-[#FF2E93] text-white text-[7px] font-bold leading-tight">
            NEW
          </span>
        )}
      </div>
      <span
        className={`text-[10px] font-medium leading-tight truncate w-full px-0.5 ${
          isSelected ? 'text-white font-semibold' : 'text-white/70'
        }`}
      >
        {fx.label}
      </span>
    </button>
  );
});

/* -------------------------------------------------------------------------- */
/* 1. ANIMATIONS DRAWER (IN / OUT / COMBO + 4-COL GRID + SEARCH + ✓ CONFIRM)  */
/* -------------------------------------------------------------------------- */
export function AnimationsDrawer({
  clip,
  activeVisualClip,
  previewThumbUrl,
  onUpdateClip,
  onDone,
}: {
  clip: TimelineClip | null;
  activeVisualClip?: TimelineClip | null;
  previewThumbUrl?: string;
  onUpdateClip: (
    clipId: string,
    updater: (clip: TimelineClip) => TimelineClip,
    commit?: boolean
  ) => void;
  onDone?: () => void;
}) {
  const [mode, setMode] = useState<AnimationMode>('in');
  const [category, setCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const thumbSrc = previewThumbUrl || ASSET_COASTAL_HIGHWAY;

  const targetClip =
    clip &&
    clip.type !== 'audio' &&
    clip.type !== 'effect' &&
    clip.type !== 'filter'
      ? clip
      : activeVisualClip &&
          activeVisualClip.type !== 'audio' &&
          activeVisualClip.type !== 'effect' &&
          activeVisualClip.type !== 'filter'
        ? activeVisualClip
        : null;

  const modes: {id: AnimationMode; label: string}[] = [
    {id: 'in', label: 'In'},
    {id: 'out', label: 'Out'},
    {id: 'combo', label: 'Combo'},
  ];

  const activeSlot: ClipAnimationSlot | undefined = targetClip?.animation?.[mode];
  const activeId = activeSlot?.id ?? 'none';
  const activeDuration =
    activeSlot?.duration ?? (mode === 'combo' ? 1.5 : 0.6);

  const visiblePresets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ANIMATION_PRESETS.filter((p) => {
      if (p.mode !== mode) return false;
      if (!matchesAnimationCategory(p, category)) return false;
      if (q && !p.label.toLowerCase().includes(q) && !p.desc.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [mode, category, searchQuery]);

  const applySlot = (
    nextSlot: ClipAnimationSlot | undefined,
    commit = true
  ) => {
    if (!targetClip) return;
    onUpdateClip(
      targetClip.id,
      (c) => {
        const nextAnim: ClipAnimationState = {...(c.animation ?? {})};
        if (!nextSlot || nextSlot.id === 'none') {
          delete nextAnim[mode];
        } else {
          nextAnim[mode] = nextSlot;
        }
        return {...c, animation: nextAnim};
      },
      commit
    );
  };

  if (!targetClip) {
    return (
      <div className="p-3.5">
        <div className="rounded-xl bg-[#14141C] border border-white/15 p-4 text-center space-y-1.5">
          <Sparkles className="w-5 h-5 text-[#FF2E93] mx-auto" />
          <p className="text-xs font-semibold text-white">
            Select a Video, Photo, Overlay, or Text Clip
          </p>
          <p className="text-[11px] text-white/60">
            Tap any visual clip on the timeline to animate its In, Out, or Combo motion.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-2.5 space-y-2">
      {/* Active Clip Target Chip */}
      <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-[#14141C] border border-white/15 text-[10.5px]">
        <span className="text-white/60 flex items-center gap-1.5 min-w-0">
          <Film className="w-3 h-3 text-[#FF2E93] shrink-0" />
          <span className="truncate text-white font-medium">
            Clip: {targetClip.name}
          </span>
        </span>
        <span className="text-[9.5px] font-mono-tabular text-[#FF85C0] shrink-0">
          {targetClip.duration.toFixed(1)}s
        </span>
      </div>

      {/* Mode Selector: In | Out | Combo */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#14141C] border border-white/15">
        {modes.map((m) => {
          const hasAssigned = Boolean(targetClip.animation?.[m.id]?.id);
          const isCurrent = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`h-7 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                isCurrent
                  ? 'voomcut-gradient text-white shadow-sm'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              <span>{m.label}</span>
              {hasAssigned && (
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isCurrent ? 'bg-white' : 'bg-[#FF2E93]'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Search Bar + ✓ Confirm Button */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-white/50 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${ANIMATION_PRESETS.filter((p) => p.mode === mode).length} ${mode} animations...`}
            className="w-full h-8 pl-8 pr-7 rounded-xl bg-[#14141C] border border-white/15 text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#FF2E93]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear animation search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-white/55 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => onDone?.()}
          aria-label="Confirm animation"
          title="Confirm animation"
          className="w-8 h-8 rounded-xl voomcut-gradient text-white flex items-center justify-center shadow-sm cursor-pointer shrink-0 active:scale-95 transition-transform"
        >
          <Check className="w-4 h-4 stroke-[2.5]" />
        </button>
      </div>

      {/* Horizontal Category Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {ANIMATION_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`h-6 px-2.5 rounded-lg text-[10.5px] font-medium whitespace-nowrap border cursor-pointer transition-colors ${
              category === cat
                ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                : 'bg-[#14141C] border-white/15 text-white/70 hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* 4-Column Visual Card Grid */}
      <div className="grid grid-cols-4 gap-2 max-h-[172px] overflow-y-auto voomcut-scroll pr-0.5">
        <button
          type="button"
          onClick={() => applySlot(undefined, true)}
          className="group flex flex-col items-center gap-1 text-center cursor-pointer focus-visible:outline-none"
        >
          <div
            className={`w-full aspect-square rounded-xl border bg-[#14141C] flex items-center justify-center transition-colors ${
              activeId === 'none'
                ? 'border-[#FF2E93] ring-2 ring-[#FF2E93]/35 text-white'
                : 'border-white/15 text-white/55 group-hover:text-white group-hover:border-[#FF5CAA]'
            }`}
          >
            <Ban className="w-5 h-5" />
          </div>
          <span
            className={`text-[10px] font-medium leading-tight ${
              activeId === 'none' ? 'text-white font-semibold' : 'text-white/70'
            }`}
          >
            None
          </span>
        </button>

        {visiblePresets.map((preset) => (
          <AnimationSwatchCard
            key={preset.id}
            preset={preset}
            thumbSrc={thumbSrc}
            isSelected={activeId === preset.id}
            onSelect={() =>
              applySlot({id: preset.id, duration: activeDuration}, true)
            }
          />
        ))}
      </div>

      {/* Duration Slider + Apply Strip */}
      <div className="rounded-xl bg-[#14141C] border border-white/15 px-2.5 py-2 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-white/75 font-medium">
            {mode === 'combo' ? 'Combo Span' : 'Duration'}
          </span>
          <span className="font-mono-tabular text-[#FF85C0]">
            {activeId === 'none'
              ? 'Off'
              : `${ANIMATION_PRESETS.find((p) => p.id === activeId)?.label ?? activeId} · ${activeDuration.toFixed(1)}s`}
          </span>
        </div>
        <input
          type="range"
          min={0.2}
          max={Math.max(0.5, Math.min(3.0, targetClip.duration))}
          step={0.1}
          disabled={activeId === 'none'}
          value={activeDuration}
          onChange={(e) =>
            applySlot({id: activeId, duration: Number(e.target.value)}, false)
          }
          onPointerUp={(e) =>
            applySlot(
              {
                id: activeId,
                duration: Number((e.target as HTMLInputElement).value),
              },
              true
            )
          }
          className="voomcut-slider w-full disabled:opacity-35"
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. EFFECTS DRAWER (4-COL GRID + SEARCH + ✓ CONFIRM + CATEGORY TABS)        */
/* -------------------------------------------------------------------------- */
export function EffectsDrawer({
  clip,
  activeVisualClip,
  activeTrackEffectClip,
  previewThumbUrl,
  aiToolsEnabled = true,
  onUpdateClip,
  onAddTrackEffect,
  onDone,
}: {
  clip: TimelineClip | null;
  activeVisualClip?: TimelineClip | null;
  activeTrackEffectClip?: TimelineClip | null;
  previewThumbUrl?: string;
  aiToolsEnabled?: boolean;
  onUpdateClip: (
    clipId: string,
    updater: (clip: TimelineClip) => TimelineClip,
    commit?: boolean
  ) => void;
  onAddTrackEffect?: (preset: ClipEffectPreset) => void;
  onDone?: () => void;
}) {
  const [tab, setTab] = useState<EffectTabId>('video');
  const [category, setCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [scope, setScope] = useState<'clip' | 'track'>(() =>
    clip?.type === 'effect' || (!clip && Boolean(onAddTrackEffect))
      ? 'track'
      : 'clip'
  );

  useEffect(() => {
    if (clip?.type === 'effect') {
      setScope('track');
    } else if (clip && clip.type !== 'audio' && clip.type !== 'filter') {
      setScope('clip');
    }
  }, [clip?.id, clip?.type]);

  const thumbSrc = previewThumbUrl || ASSET_COASTAL_HIGHWAY;

  const clipTarget =
    clip &&
    clip.type !== 'audio' &&
    clip.type !== 'effect' &&
    clip.type !== 'filter'
      ? clip
      : activeVisualClip &&
          activeVisualClip.type !== 'audio' &&
          activeVisualClip.type !== 'effect' &&
          activeVisualClip.type !== 'filter'
        ? activeVisualClip
        : null;

  const trackTarget =
    clip?.type === 'effect' ? clip : activeTrackEffectClip ?? null;

  const effectiveTarget = scope === 'track' ? trackTarget : clipTarget;
  const activeEffect = effectiveTarget?.effectPreset;
  const activeId = activeEffect?.id ?? 'none';
  const activeIntensity = activeEffect?.intensity ?? 80;
  const activeSpeed = activeEffect?.speed ?? 1;

  const categories = EFFECT_CATEGORIES_BY_TAB[tab];
  const visibleEffects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return EFFECT_PRESETS.filter((fx) => {
      if (fx.tab !== tab) return false;
      if (!matchesEffectCategory(fx, category)) return false;
      if (q && !fx.label.toLowerCase().includes(q) && !fx.desc.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [tab, category, searchQuery]);

  const applyEffect = (nextPreset: ClipEffectPreset | undefined, commit = true) => {
    if (scope === 'track') {
      if (trackTarget) {
        onUpdateClip(trackTarget.id, (c) => ({...c, effectPreset: nextPreset}), commit);
      } else if (nextPreset && onAddTrackEffect) {
        onAddTrackEffect(nextPreset);
      }
      return;
    }
    if (!clipTarget) return;
    onUpdateClip(clipTarget.id, (c) => ({...c, effectPreset: nextPreset}), commit);
  };

  if (scope === 'clip' && !clipTarget && !onAddTrackEffect) {
    return (
      <div className="p-3.5">
        <div className="rounded-xl bg-[#14141C] border border-white/15 p-4 text-center space-y-1.5">
          <Wand2 className="w-5 h-5 text-[#FF2E93] mx-auto" />
          <p className="text-xs font-semibold text-white">
            Select a Visual Clip for Effects
          </p>
          <p className="text-[11px] text-white/60">
            Tap any video, photo, or overlay clip to preview Video, Body, Style, or AI effects live.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-2.5 space-y-2">
      {/* Scope Bar: Selected Clip vs Timeline Track + Add Bar */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex-1 min-w-0 grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#14141C] border border-white/15">
          <button
            type="button"
            disabled={!clipTarget}
            onClick={() => setScope('clip')}
            className={`h-6 px-2 rounded-md text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors disabled:opacity-35 ${
              scope === 'clip'
                ? 'bg-[#FF2E93]/20 text-white ring-1 ring-[#FF2E93]/50'
                : 'text-white/70 hover:text-white'
            }`}
          >
            <Film className="w-3 h-3 text-[#FF2E93] shrink-0" />
            <span className="truncate">
              {clipTarget ? `Clip: ${clipTarget.name}` : 'Selected Clip'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setScope('track')}
            className={`h-6 px-2 rounded-md text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
              scope === 'track'
                ? 'bg-[#FF2E93]/20 text-[#FF85C0] ring-1 ring-[#FF2E93]/60'
                : 'text-white/70 hover:text-white'
            }`}
          >
            <Layers className="w-3 h-3 text-[#FF2E93] shrink-0" />
            <span className="truncate">Timeline Track</span>
          </button>
        </div>

        {onAddTrackEffect && (
          <button
            type="button"
            onClick={() => {
              const chosenPreset: ClipEffectPreset =
                activeEffect && activeId !== 'none'
                  ? {...activeEffect}
                  : {
                      id: visibleEffects[0]?.id ?? 'vhs-retro',
                      tab,
                      intensity: 80,
                      speed: 1,
                    };
              setScope('track');
              onAddTrackEffect(chosenPreset);
            }}
            title="Create a new draggable multi-clip Effect bar on the timeline"
            className="h-7 px-2 rounded-lg bg-[#FF2E93]/20 border border-[#FF2E93]/50 hover:border-[#FF2E93] text-[10px] font-semibold text-white flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
          >
            <Plus className="w-3 h-3" />
            <span>Track Bar</span>
          </button>
        )}
      </div>

      {/* Effect Tabs */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#14141C] border border-white/15">
        {EFFECT_TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setCategory('All');
              }}
              className={`relative h-7 px-1 rounded-lg text-[9.5px] font-semibold flex items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                active
                  ? 'voomcut-gradient text-white shadow-sm'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              <span className="truncate">{t.label}</span>
              {t.isNew && (
                <span className="px-1 rounded bg-[#FF2E93] text-white text-[7px] font-bold leading-tight shrink-0">
                  NEW
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Search Bar + ✓ Confirm Button */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-white/50 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${EFFECT_PRESETS.filter((fx) => fx.tab === tab).length} ${EFFECT_TABS.find((t) => t.id === tab)?.label.toLowerCase()}...`}
            className="w-full h-8 pl-8 pr-7 rounded-xl bg-[#14141C] border border-white/15 text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#FF2E93]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear effect search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-white/55 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => onDone?.()}
          aria-label="Confirm effect"
          title="Confirm effect"
          className="w-8 h-8 rounded-xl voomcut-gradient text-white flex items-center justify-center shadow-sm cursor-pointer shrink-0 active:scale-95 transition-transform"
        >
          <Check className="w-4 h-4 stroke-[2.5]" />
        </button>
      </div>

      {/* Categories */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`h-6 px-2.5 rounded-lg text-[10.5px] font-medium whitespace-nowrap border cursor-pointer transition-colors ${
              category === cat
                ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                : 'bg-[#14141C] border-white/15 text-white/70 hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {tab === 'ai' && !aiToolsEnabled ? (
        <div className="rounded-xl bg-[#14141C] border border-white/15 p-3 text-[11px] text-white/70">
          Voomcut AI effects are currently paused in studio settings.
        </div>
      ) : (
        /* 4-Column Visual Card Grid */
        <div className="grid grid-cols-4 gap-2 max-h-[158px] overflow-y-auto voomcut-scroll pr-0.5">
          <button
            type="button"
            onClick={() => applyEffect(undefined, true)}
            className="group flex flex-col items-center gap-1 text-center cursor-pointer focus-visible:outline-none"
          >
            <div
              className={`w-full aspect-square rounded-xl border bg-[#14141C] flex items-center justify-center transition-colors ${
                activeId === 'none'
                  ? 'border-[#FF2E93] ring-2 ring-[#FF2E93]/35 text-white'
                  : 'border-white/15 text-white/55 group-hover:text-white group-hover:border-[#FF5CAA]'
              }`}
            >
              <Ban className="w-5 h-5" />
            </div>
            <span
              className={`text-[10px] font-medium leading-tight ${
                activeId === 'none' ? 'text-white font-semibold' : 'text-white/70'
              }`}
            >
              None
            </span>
          </button>

          {visibleEffects.map((fx) => (
            <EffectSwatchCard
              key={fx.id}
              fx={fx}
              thumbSrc={thumbSrc}
              isSelected={activeId === fx.id}
              onSelect={() =>
                applyEffect(
                  {
                    id: fx.id,
                    tab: fx.tab,
                    intensity: activeId === fx.id ? activeIntensity : 80,
                    speed: activeId === fx.id ? activeSpeed : 1,
                  },
                  true
                )
              }
            />
          ))}
        </div>
      )}

      {/* Intensity & Speed Sliders */}
      <div className="rounded-xl bg-[#14141C] border border-white/15 px-2.5 py-2 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-white/75 font-medium">
            {scope === 'track' ? 'Track FX Intensity' : 'Clip FX Intensity'}
          </span>
          <span className="font-mono-tabular text-[#FF85C0] truncate max-w-[170px]">
            {activeId === 'none'
              ? scope === 'track' && !trackTarget
                ? 'Tap any effect to add bar'
                : 'Original'
              : `${EFFECT_PRESETS.find((e) => e.id === activeId)?.label ?? activeId} · ${activeIntensity}%`}
          </span>
        </div>
        <div className="flex items-center gap-2.5">
          <input
            type="range"
            min={10}
            max={100}
            disabled={activeId === 'none'}
            value={activeId === 'none' ? 10 : activeIntensity}
            onChange={(e) => {
              if (activeEffect) {
                applyEffect(
                  {...activeEffect, intensity: Number(e.target.value)},
                  false
                );
              }
            }}
            onPointerUp={(e) => {
              if (activeEffect) {
                applyEffect(
                  {
                    ...activeEffect,
                    intensity: Number((e.target as HTMLInputElement).value),
                  },
                  true
                );
              }
            }}
            aria-label="Effect intensity"
            className="voomcut-slider flex-1 disabled:opacity-35"
          />
          <span className="text-[10px] text-white/55 shrink-0">Spd</span>
          <input
            type="range"
            min={0.25}
            max={3}
            step={0.05}
            disabled={activeId === 'none'}
            value={activeId === 'none' ? 1 : activeSpeed}
            onChange={(e) => {
              if (activeEffect) {
                applyEffect(
                  {...activeEffect, speed: Number(e.target.value)},
                  false
                );
              }
            }}
            onPointerUp={(e) => {
              if (activeEffect) {
                applyEffect(
                  {
                    ...activeEffect,
                    speed: Number((e.target as HTMLInputElement).value),
                  },
                  true
                );
              }
            }}
            aria-label="Effect speed"
            className="voomcut-slider w-20 disabled:opacity-35"
          />
          <span className="text-[10px] font-mono-tabular text-[#FF85C0] w-8 text-right shrink-0">
            {activeSpeed.toFixed(1)}x
          </span>
        </div>
      </div>
    </div>
  );
}
