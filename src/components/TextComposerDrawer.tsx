import {useMemo, useState} from 'react';
import {
  Check,
  Maximize2,
  Minimize2,
  Sparkles,
  X,
} from 'lucide-react';
import {
  type CaptionPreset,
  DEFAULT_TEXT_STYLE,
  type TimelineClip,
} from '../types/editor';
import {ANIMATION_PRESETS} from '../utils/presetsCatalog';
import {
  FONT_FAMILIES,
  TEXT_COLOR_SWATCHES,
} from '../utils/templates';

type ComposerTab = 'templates' | 'fonts' | 'styles' | 'effects' | 'animations';
type TemplateCategory = 'All' | 'Trending' | 'Social' | 'Bold' | 'Neon' | 'Minimal';

interface TextTemplateItem {
  id: string;
  label: string;
  category: Exclude<TemplateCategory, 'All' | 'Trending'>;
  trending?: boolean;
  fontFamily: string;
  color: string;
  fontSize: number;
  fontWeight?: '400' | '600' | '700';
  outline?: boolean;
  shadow?: boolean;
  captionPreset?: CaptionPreset;
  highlightColor?: string;
  cardBg?: string;
  textTransform?: 'uppercase' | 'none';
}

const TEMPLATE_CATEGORIES: TemplateCategory[] = [
  'Trending',
  'Social',
  'Bold',
  'Neon',
  'Minimal',
  'All',
];

const TEXT_TEMPLATE_ITEMS: TextTemplateItem[] = [
  {
    id: 'tpl-default',
    label: 'Default',
    category: 'Minimal',
    trending: true,
    fontFamily: 'Plus Jakarta Sans',
    color: '#FFFFFF',
    fontSize: 58,
    fontWeight: '600',
    outline: false,
    shadow: true,
    captionPreset: 'none',
    highlightColor: '#FF2E93',
    cardBg: 'linear-gradient(135deg, #FF5CAA, #14141C)',
  },
  {
    id: 'tpl-trendy',
    label: 'TRENDY',
    category: 'Social',
    trending: true,
    fontFamily: 'Impact',
    color: '#FFFFFF',
    fontSize: 70,
    fontWeight: '700',
    outline: true,
    shadow: true,
    captionPreset: 'pop-bold',
    highlightColor: '#FF2E93',
    cardBg: 'linear-gradient(135deg, #181822, #FF2E93)',
    textTransform: 'uppercase',
  },
  {
    id: 'tpl-meta',
    label: 'META',
    category: 'Bold',
    trending: true,
    fontFamily: 'JetBrains Mono',
    color: '#FF5CAA',
    fontSize: 64,
    fontWeight: '700',
    outline: true,
    shadow: true,
    captionPreset: 'neon-glow',
    highlightColor: '#FF2E93',
    cardBg: '#09090D',
    textTransform: 'uppercase',
  },
  {
    id: 'tpl-matte',
    label: 'MATTE',
    category: 'Minimal',
    trending: true,
    fontFamily: 'Trebuchet MS',
    color: '#000000',
    fontSize: 60,
    fontWeight: '700',
    outline: false,
    shadow: false,
    captionPreset: 'minimal',
    highlightColor: '#FF2E93',
    cardBg: '#FFFFFF',
    textTransform: 'uppercase',
  },
  {
    id: 'tpl-cheer-up',
    label: 'Cheer Up',
    category: 'Social',
    trending: true,
    fontFamily: 'Plus Jakarta Sans',
    color: '#FFFFFF',
    fontSize: 64,
    fontWeight: '700',
    outline: true,
    shadow: true,
    captionPreset: 'karaoke',
    highlightColor: '#FF2E93',
    cardBg: '#14141C',
  },
  {
    id: 'tpl-editor',
    label: 'EDITOR',
    category: 'Bold',
    trending: true,
    fontFamily: 'Impact',
    color: '#FF2E93',
    fontSize: 68,
    fontWeight: '700',
    outline: true,
    shadow: true,
    captionPreset: 'none',
    highlightColor: '#FF5CAA',
    cardBg: '#000000',
    textTransform: 'uppercase',
  },
  {
    id: 'tpl-subscribe',
    label: 'SUBSCRIBE',
    category: 'Social',
    trending: true,
    fontFamily: 'Plus Jakarta Sans',
    color: '#FFFFFF',
    fontSize: 56,
    fontWeight: '700',
    outline: false,
    shadow: true,
    captionPreset: 'pop-bold',
    highlightColor: '#FF2E93',
    cardBg: 'linear-gradient(135deg, #14141C, #FF5CAA)',
    textTransform: 'uppercase',
  },
  {
    id: 'tpl-final',
    label: 'FINAL',
    category: 'Neon',
    trending: true,
    fontFamily: 'Impact',
    color: '#FFFFFF',
    fontSize: 72,
    fontWeight: '700',
    outline: true,
    shadow: true,
    captionPreset: 'neon-glow',
    highlightColor: '#FF2E93',
    cardBg: '#09090D',
    textTransform: 'uppercase',
  },
  {
    id: 'tpl-amber-pop',
    label: 'BLUSH',
    category: 'Bold',
    fontFamily: 'Plus Jakarta Sans',
    color: '#FFFFFF',
    fontSize: 66,
    fontWeight: '700',
    outline: true,
    shadow: true,
    captionPreset: 'pop-bold',
    highlightColor: '#FF5CAA',
    cardBg: '#181822',
    textTransform: 'uppercase',
  },
  {
    id: 'tpl-neon-pulse',
    label: 'PULSE',
    category: 'Neon',
    fontFamily: 'JetBrains Mono',
    color: '#FF5CAA',
    fontSize: 62,
    fontWeight: '700',
    outline: false,
    shadow: true,
    captionPreset: 'neon-glow',
    highlightColor: '#FF2E93',
    cardBg: '#000000',
    textTransform: 'uppercase',
  },
  {
    id: 'tpl-editorial',
    label: 'Cinema',
    category: 'Minimal',
    fontFamily: 'Georgia',
    color: '#000000',
    fontSize: 58,
    fontWeight: '600',
    outline: false,
    shadow: false,
    captionPreset: 'none',
    highlightColor: '#FF2E93',
    cardBg: '#FFFFFF',
  },
  {
    id: 'tpl-cyber-cyan',
    label: 'ROSE',
    category: 'Neon',
    fontFamily: 'JetBrains Mono',
    color: '#FFFFFF',
    fontSize: 62,
    fontWeight: '700',
    outline: true,
    shadow: true,
    captionPreset: 'neon-glow',
    highlightColor: '#FF5CAA',
    cardBg: 'linear-gradient(135deg, #FF2E93, #09090D)',
    textTransform: 'uppercase',
  },
  {
    id: 'tpl-clean-sub',
    label: 'Subtitle',
    category: 'Minimal',
    fontFamily: 'Plus Jakarta Sans',
    color: '#FFFFFF',
    fontSize: 46,
    fontWeight: '600',
    outline: false,
    shadow: false,
    captionPreset: 'minimal',
    highlightColor: '#FF2E93',
    cardBg: '#14141C',
  },
  {
    id: 'tpl-viral-hook',
    label: 'HOOK!',
    category: 'Social',
    fontFamily: 'Impact',
    color: '#FFFFFF',
    fontSize: 70,
    fontWeight: '700',
    outline: true,
    shadow: true,
    captionPreset: 'karaoke',
    highlightColor: '#FF2E93',
    cardBg: '#FF2E93',
    textTransform: 'uppercase',
  },
  {
    id: 'tpl-headline',
    label: 'BOLD',
    category: 'Bold',
    fontFamily: 'Impact',
    color: '#FFFFFF',
    fontSize: 76,
    fontWeight: '700',
    outline: true,
    shadow: true,
    captionPreset: 'none',
    highlightColor: '#FF2E93',
    cardBg: '#000000',
    textTransform: 'uppercase',
  },
  {
    id: 'tpl-rose-card',
    label: 'GLOW',
    category: 'Neon',
    fontFamily: 'Plus Jakarta Sans',
    color: '#FF85C0',
    fontSize: 64,
    fontWeight: '700',
    outline: false,
    shadow: true,
    captionPreset: 'neon-glow',
    highlightColor: '#FF2E93',
    cardBg: '#09090D',
    textTransform: 'uppercase',
  },
];

const EXTRA_FONT_OPTIONS = [
  ...FONT_FAMILIES,
  {label: 'Classic Mono', value: 'Courier New'},
  {label: 'Clean Geometric', value: 'system-ui'},
  {label: 'Editorial Display', value: 'Times New Roman'},
];

const EXTRA_COLOR_SWATCHES = Array.from(
  new Set([
    ...TEXT_COLOR_SWATCHES,
    '#FFFFFF',
    '#000000',
    '#FFE4F1',
    '#F9A8D4',
    '#FF5CAA',
    '#FF2E93',
    '#FF85C0',
  ])
);

export function TextComposerDrawer({
  clip,
  onUpdateClip,
  onAddTextClip,
  onConfirm,
  onClose,
}: {
  clip: TimelineClip | null;
  onUpdateClip: (
    clipId: string,
    updater: (clip: TimelineClip) => TimelineClip,
    commit?: boolean
  ) => void;
  onAddTextClip: (preset?: {
    text: string;
    fontFamily: string;
    color: string;
    fontSize: number;
    captionPreset?: CaptionPreset;
    highlightColor?: string;
  }) => void;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const [activeTab, setActiveTab] = useState<ComposerTab>('templates');
  const [category, setCategory] = useState<TemplateCategory>('Trending');
  const [expandedInput, setExpandedInput] = useState(false);

  const style = clip?.textStyle ?? DEFAULT_TEXT_STYLE;
  const textValue = clip?.textStyle?.text ?? '';
  const displayInputValue = textValue === 'Enter text' ? '' : textValue;

  const filteredTemplates = useMemo(() => {
    if (category === 'All') return TEXT_TEMPLATE_ITEMS;
    if (category === 'Trending') {
      return TEXT_TEMPLATE_ITEMS.filter((t) => t.trending);
    }
    return TEXT_TEMPLATE_ITEMS.filter((t) => t.category === category);
  }, [category]);

  const handleTextChange = (nextText: string, commit: boolean) => {
    if (clip && clip.type === 'text') {
      onUpdateClip(
        clip.id,
        (c) => ({
          ...c,
          name: nextText.trim() || 'Text Layer',
          textStyle: {
            ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
            text: nextText,
          },
        }),
        commit
      );
      return;
    }
    if (nextText.trim()) {
      onAddTextClip({
        text: nextText,
        fontFamily: style.fontFamily,
        color: style.color,
        fontSize: style.fontSize,
        captionPreset: style.captionPreset,
        highlightColor: style.highlightColor,
      });
    }
  };

  const applyTemplate = (tpl: TextTemplateItem) => {
    const existingText = clip?.textStyle?.text?.trim();
    const isGenericPlaceholder =
      !existingText ||
      existingText === 'Voomcut Studio' ||
      existingText === 'Tap to edit' ||
      existingText === 'Enter text';
    const nextText = isGenericPlaceholder ? tpl.label : existingText;

    if (clip && clip.type === 'text') {
      onUpdateClip(
        clip.id,
        (c) => ({
          ...c,
          name: nextText,
          textStyle: {
            ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
            text: nextText,
            fontFamily: tpl.fontFamily,
            color: tpl.color,
            fontSize: tpl.fontSize,
            fontWeight: tpl.fontWeight ?? '700',
            outline: Boolean(tpl.outline),
            shadow: tpl.shadow ?? true,
            captionPreset: tpl.captionPreset ?? 'none',
            highlightColor: tpl.highlightColor ?? '#FF2E93',
          },
        }),
        true
      );
    } else {
      onAddTextClip({
        text: nextText,
        fontFamily: tpl.fontFamily,
        color: tpl.color,
        fontSize: tpl.fontSize,
        captionPreset: tpl.captionPreset ?? 'none',
        highlightColor: tpl.highlightColor ?? '#FF2E93',
      });
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/70"
        onClick={onConfirm}
        aria-hidden="true"
      />
      <section
        className="fixed inset-x-0 bottom-0 z-50 h-[50dvh] max-h-[540px] min-h-[330px] rounded-t-2xl bg-[#09090D] border-t border-white/15 shadow-2xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom,0px)]"
        role="dialog"
        aria-modal="true"
        aria-label="Add text composer"
      >
        {/* Drag Handle + Input Bar: Enter text + Expand Toggle + Confirm ✓ */}
        <div className="px-3 pt-1.5 pb-2 border-b border-white/15 bg-[#0D0D12] shrink-0 space-y-1.5">
          <div className="w-9 h-1 rounded-full bg-white/25 mx-auto" />
          <div className="flex items-start gap-1.5">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close text composer"
              className="w-8 h-8 rounded-xl bg-[#14141C] border border-white/15 text-white/70 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="relative flex-1 min-w-0">
              {expandedInput ? (
                <textarea
                  rows={2}
                  value={displayInputValue}
                  onChange={(e) => handleTextChange(e.target.value, false)}
                  onBlur={() => {
                    if (clip) onUpdateClip(clip.id, (c) => c, true);
                  }}
                  placeholder="Enter text"
                  className="w-full py-1.5 pl-3 pr-8 rounded-xl bg-[#14141C] border border-white/15 focus:border-[#FF2E93] text-xs text-white placeholder-white/40 focus:outline-none resize-none"
                />
              ) : (
                <input
                  type="text"
                  value={displayInputValue}
                  onChange={(e) => handleTextChange(e.target.value, false)}
                  onBlur={() => {
                    if (clip) onUpdateClip(clip.id, (c) => c, true);
                  }}
                  placeholder="Enter text"
                  className="w-full h-8 pl-3 pr-8 rounded-xl bg-[#14141C] border border-white/15 focus:border-[#FF2E93] text-xs text-white placeholder-white/40 focus:outline-none"
                />
              )}
              <button
                type="button"
                onClick={() => setExpandedInput((v) => !v)}
                aria-label={expandedInput ? 'Collapse input' : 'Expand input'}
                title={expandedInput ? 'Collapse' : 'Expand'}
                className="absolute right-1.5 top-1.5 w-5 h-5 rounded-md flex items-center justify-center text-white/55 hover:text-white cursor-pointer"
              >
                {expandedInput ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={onConfirm}
              aria-label="Confirm text"
              title="Done"
              className="w-8 h-8 rounded-xl voomcut-gradient text-white flex items-center justify-center shadow-sm cursor-pointer shrink-0 active:scale-95 transition-transform"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {/* 5 Tabs: Templates | Fonts | Styles | Effects | Animations */}
        <div className="px-3 pt-2 pb-1.5 border-b border-white/15 shrink-0">
          <div className="grid grid-cols-5 gap-1 p-0.5 rounded-xl bg-[#14141C] border border-white/15">
            {(
              [
                {id: 'templates', label: 'Templates'},
                {id: 'fonts', label: 'Fonts'},
                {id: 'styles', label: 'Styles'},
                {id: 'effects', label: 'Effects'},
                {id: 'animations', label: 'Animations'},
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`h-7 rounded-lg text-[10.5px] font-semibold truncate cursor-pointer transition-colors ${
                  activeTab === t.id
                    ? 'voomcut-gradient text-white shadow-sm'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tab Body */}
        <div className="flex-1 min-h-0 flex flex-col px-3 py-2 gap-2 overflow-hidden">
          {activeTab === 'templates' && (
            <>
              {/* Category Filter Pills: Trending | Social | Bold | Neon | Minimal */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                {TEMPLATE_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`h-6 px-2.5 rounded-lg text-[10.5px] font-medium whitespace-nowrap border cursor-pointer shrink-0 transition-colors ${
                      category === cat
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                        : 'bg-[#14141C] border-white/15 text-white/70 hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* 4-Column Visual Template Grid */}
              <div className="flex-1 min-h-0 grid grid-cols-4 gap-2 overflow-y-auto voomcut-scroll pr-0.5 content-start">
                {filteredTemplates.map((tpl) => {
                  const isActive =
                    clip?.type === 'text' &&
                    style.fontFamily === tpl.fontFamily &&
                    style.color === tpl.color &&
                    (style.captionPreset ?? 'none') === (tpl.captionPreset ?? 'none');
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl)}
                      className={`group flex flex-col items-center gap-1 text-center cursor-pointer focus-visible:outline-none`}
                    >
                      <div
                        className={`w-full aspect-square rounded-xl border flex items-center justify-center px-1.5 overflow-hidden transition-all ${
                          isActive
                            ? 'border-[#FF2E93] ring-2 ring-[#FF2E93]/35'
                            : 'border-white/15 group-hover:border-[#FF2E93]'
                        }`}
                        style={{
                          background: tpl.cardBg ?? '#14141C',
                        }}
                      >
                        <span
                          className="text-[12px] font-bold leading-tight truncate max-w-full"
                          style={{
                            fontFamily: tpl.fontFamily,
                            color: tpl.color,
                            textTransform: tpl.textTransform ?? 'none',
                            textShadow:
                              tpl.captionPreset === 'neon-glow'
                                ? `0 0 8px ${tpl.highlightColor || '#FF2E93'}`
                                : tpl.shadow
                                  ? '0 2px 6px rgba(0,0,0,0.85)'
                                  : 'none',
                            WebkitTextStroke: tpl.outline
                              ? '0.6px rgba(0,0,0,0.85)'
                              : undefined,
                            backgroundColor:
                              tpl.captionPreset === 'pop-bold'
                                ? tpl.highlightColor || '#FF2E93'
                                : undefined,
                            padding:
                              tpl.captionPreset === 'pop-bold'
                                ? '2px 6px'
                                : undefined,
                            borderRadius:
                              tpl.captionPreset === 'pop-bold' ? '6px' : undefined,
                          }}
                        >
                          {tpl.label}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] leading-tight truncate w-full px-0.5 ${
                          isActive ? 'text-white font-semibold' : 'text-white/70'
                        }`}
                      >
                        {tpl.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {activeTab === 'fonts' && (
            <div className="flex-1 min-h-0 grid grid-cols-2 sm:grid-cols-3 gap-2 overflow-y-auto voomcut-scroll pr-0.5 content-start">
              {EXTRA_FONT_OPTIONS.map((font) => {
                const active =
                  clip?.type === 'text' && style.fontFamily === font.value;
                return (
                  <button
                    key={font.value}
                    type="button"
                    onClick={() => {
                      if (clip && clip.type === 'text') {
                        onUpdateClip(
                          clip.id,
                          (c) => ({
                            ...c,
                            textStyle: {
                              ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
                              fontFamily: font.value,
                            },
                          }),
                          true
                        );
                      } else {
                        onAddTextClip({
                          text: textValue || 'Voomcut',
                          fontFamily: font.value,
                          color: style.color,
                          fontSize: style.fontSize,
                        });
                      }
                    }}
                    style={{fontFamily: font.value}}
                    className={`h-11 px-3 rounded-xl border text-xs font-semibold truncate cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                        : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                    }`}
                  >
                    {font.label}
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'styles' && (
            <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll space-y-3 pr-0.5">
              <div className="flex flex-wrap gap-2">
                {EXTRA_COLOR_SWATCHES.map((sw) => (
                  <button
                    key={sw}
                    type="button"
                    onClick={() => {
                      if (!clip) return;
                      onUpdateClip(
                        clip.id,
                        (c) => ({
                          ...c,
                          textStyle: {
                            ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
                            color: sw,
                          },
                        }),
                        true
                      );
                    }}
                    aria-label={`Color ${sw}`}
                    className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                      style.color === sw
                        ? 'border-[#FF2E93] ring-2 ring-white/40 scale-110'
                        : 'border-white/25'
                    }`}
                    style={{backgroundColor: sw}}
                  />
                ))}
              </div>

              <div className="rounded-xl bg-[#14141C] border border-white/15 p-2.5 space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-white/75">Size</span>
                  <span className="font-mono-tabular text-[#FF85C0]">
                    {style.fontSize}px
                  </span>
                </div>
                <input
                  type="range"
                  min={24}
                  max={128}
                  value={style.fontSize}
                  onChange={(e) => {
                    if (!clip) return;
                    const nextSize = Number(e.target.value);
                    onUpdateClip(
                      clip.id,
                      (c) => ({
                        ...c,
                        textStyle: {
                          ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
                          fontSize: nextSize,
                        },
                      }),
                      false
                    );
                  }}
                  onPointerUp={() => {
                    if (clip) onUpdateClip(clip.id, (c) => c, true);
                  }}
                  className="voomcut-slider w-full"
                />
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (!clip) return;
                    onUpdateClip(
                      clip.id,
                      (c) => ({
                        ...c,
                        textStyle: {
                          ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
                          outline: !c.textStyle?.outline,
                        },
                      }),
                      true
                    );
                  }}
                  className={`h-9 rounded-xl border text-xs font-medium cursor-pointer ${
                    style.outline
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                      : 'bg-[#14141C] border-white/15 text-white/75'
                  }`}
                >
                  Stroke
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!clip) return;
                    onUpdateClip(
                      clip.id,
                      (c) => ({
                        ...c,
                        textStyle: {
                          ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
                          shadow: !c.textStyle?.shadow,
                        },
                      }),
                      true
                    );
                  }}
                  className={`h-9 rounded-xl border text-xs font-medium cursor-pointer ${
                    style.shadow
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                      : 'bg-[#14141C] border-white/15 text-white/75'
                  }`}
                >
                  Shadow
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!clip) return;
                    onUpdateClip(
                      clip.id,
                      (c) => ({
                        ...c,
                        textStyle: {
                          ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
                          captionPreset:
                            c.textStyle?.captionPreset === 'pop-bold'
                              ? 'none'
                              : 'pop-bold',
                          highlightColor:
                            c.textStyle?.highlightColor || '#FF2E93',
                        },
                      }),
                      true
                    );
                  }}
                  className={`h-9 rounded-xl border text-xs font-medium cursor-pointer ${
                    style.captionPreset === 'pop-bold'
                      ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                      : 'bg-[#14141C] border-white/15 text-white/75'
                  }`}
                >
                  Pill Box
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    {id: '400', label: 'Regular'},
                    {id: '600', label: 'Semi Bold'},
                    {id: '700', label: 'Bold'},
                  ] as const
                ).map(({id, label}) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      if (!clip) return;
                      onUpdateClip(
                        clip.id,
                        (c) => ({
                          ...c,
                          textStyle: {
                            ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
                            fontWeight: id,
                          },
                        }),
                        true
                      );
                    }}
                    className={`h-8 rounded-xl border text-[11px] font-medium flex items-center justify-center cursor-pointer ${
                      (style.fontWeight ?? '700') === id
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                        : 'bg-[#14141C] border-white/15 text-white/75'
                    }`}
                  >
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'effects' && (
            <div className="flex-1 min-h-0 grid grid-cols-2 sm:grid-cols-3 gap-2 overflow-y-auto voomcut-scroll pr-0.5 content-start">
              {(
                [
                  {id: 'none', label: 'Clean Classic', accent: '#FFFFFF'},
                  {id: 'pop-bold', label: 'Pop Pill', accent: '#FF2E93'},
                  {id: 'neon-glow', label: 'Neon Glow', accent: '#FF5CAA'},
                  {id: 'karaoke', label: 'Karaoke Highlight', accent: '#FF2E93'},
                  {id: 'minimal', label: 'Minimal Subtitle', accent: '#FF85C0'},
                ] as const
              ).map((ef) => {
                const active = (style.captionPreset ?? 'none') === ef.id;
                return (
                  <button
                    key={ef.id}
                    type="button"
                    onClick={() => {
                      if (clip && clip.type === 'text') {
                        onUpdateClip(
                          clip.id,
                          (c) => ({
                            ...c,
                            textStyle: {
                              ...(c.textStyle ?? DEFAULT_TEXT_STYLE),
                              captionPreset: ef.id,
                              highlightColor: ef.accent,
                            },
                          }),
                          true
                        );
                      } else {
                        onAddTextClip({
                          text: textValue || ef.label,
                          fontFamily: style.fontFamily,
                          color: '#FFFFFF',
                          fontSize: style.fontSize,
                          captionPreset: ef.id,
                          highlightColor: ef.accent,
                        });
                      }
                    }}
                    className={`h-11 px-3 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                      active
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                        : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" style={{color: ef.accent}} />
                    <span className="truncate">{ef.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'animations' && (
            <div className="flex-1 min-h-0 grid grid-cols-3 sm:grid-cols-4 gap-2 overflow-y-auto voomcut-scroll pr-0.5 content-start">
              {ANIMATION_PRESETS.filter((p) => p.mode === 'in' || p.mode === 'combo')
                .slice(0, 12)
                .map((anim) => {
                  const slotKey = anim.mode;
                  const active = clip?.animation?.[slotKey]?.id === anim.id;
                  return (
                    <button
                      key={anim.id}
                      type="button"
                      onClick={() => {
                        if (!clip) return;
                        onUpdateClip(
                          clip.id,
                          (c) => ({
                            ...c,
                            animation: {
                              ...(c.animation ?? {}),
                              [slotKey]: {
                                id: anim.id,
                                duration: slotKey === 'combo' ? 1.5 : 0.6,
                              },
                            },
                          }),
                          true
                        );
                      }}
                      className={`h-10 px-2 rounded-xl border text-[11px] font-medium truncate cursor-pointer ${
                        active
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                          : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                      }`}
                    >
                      {anim.label}
                    </button>
                  );
                })}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
