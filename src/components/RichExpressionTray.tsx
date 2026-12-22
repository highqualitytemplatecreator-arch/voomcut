import {useMemo, useState} from 'react';
import {
  Keyboard,
  Search,
  Smile,
  Sparkles,
  Sticker,
} from 'lucide-react';

export type ExpressionTrayTab = 'emoji' | 'stickers' | 'gifs';

export const QUICK_REACTIONS: readonly string[] = [
  '🔥',
  '❤️',
  '😂',
  '👏',
  '😍',
  '✨',
  '🎬',
  '💯',
];

const EMOJI_CATEGORIES: ReadonlyArray<{
  id: string;
  label: string;
  emojis: readonly string[];
}> = [
  {
    id: 'popular',
    label: 'Popular',
    emojis: [
      '🔥', '❤️', '😍', '😂', '👏', '✨', '💯', '🎬',
      '🙌', '🎉', '😎', '🤩', '😭', '🥰', '💖', '🚀',
      '⚡', '🌟', '🎥', '🎵', '💥', '👌', '🤝', '🫶',
    ],
  },
  {
    id: 'faces',
    label: 'Faces',
    emojis: [
      '😀', '😁', '😄', '😅', '🤣', '😊', '😇', '🙂',
      '😉', '😌', '😘', '😋', '😜', '🤪', '🥳', '😏',
      '🥺', '😮', '😱', '🤯', '😴', '🤔', '🫡', '🤫',
    ],
  },
  {
    id: 'hearts',
    label: 'Love',
    emojis: [
      '❤️', '🩷', '🧡', '💛', '💚', '💙', '💜', '🖤',
      '🤍', '💕', '💞', '💓', '💗', '💘', '💝', '❣️',
      '🌹', '💐', '🦋', '🌸', '🌈', '💫', '⭐', '👑',
    ],
  },
  {
    id: 'studio',
    label: 'Creator',
    emojis: [
      '🎬', '🎥', '📹', '📸', '🎞️', '🎧', '🎤', '🎵',
      '🎶', '🎹', '🥁', '🔊', '💡', '🎨', '✂️', '🖌️',
      '📱', '💻', '🏆', '🥇', '📈', '💎', '🎯', '🚀',
    ],
  },
  {
    id: 'hands',
    label: 'Hands',
    emojis: [
      '👍', '👎', '👏', '🙌', '👐', '🤲', '🤝', '🙏',
      '✌️', '🤞', '🤟', '🤘', '👌', '🤌', '👈', '👉',
      '☝️', '✋', '👋', '🤙', '💪', '🫶', '🫡', '✍️',
    ],
  },
];

export interface StudioStickerItem {
  id: string;
  label: string;
  emoji: string;
  sublabel: string;
  gradient: string;
  glow: string;
}

export const STUDIO_STICKERS: readonly StudioStickerItem[] = [
  {
    id: 'fire_cut',
    label: 'FIRE',
    emoji: '🔥',
    sublabel: 'Pure heat',
    gradient: 'from-[#FF6B00] to-[#FF2E93]',
    glow: 'shadow-[#FF6B00]/35',
  },
  {
    id: 'masterpiece',
    label: '10/10',
    emoji: '🏆',
    sublabel: 'Masterpiece',
    gradient: 'from-[#F59E0B] to-[#FF6B00]',
    glow: 'shadow-[#F59E0B]/35',
  },
  {
    id: 'so_clean',
    label: 'CLEAN',
    emoji: '✨',
    sublabel: 'So smooth',
    gradient: 'from-[#FF2E93] to-[#A855F7]',
    glow: 'shadow-[#FF2E93]/35',
  },
  {
    id: 'love_it',
    label: 'LOVE',
    emoji: '💖',
    sublabel: 'Big vibe',
    gradient: 'from-[#FF2E93] to-[#FB7185]',
    glow: 'shadow-[#FB7185]/35',
  },
  {
    id: 'viral_hit',
    label: 'VIRAL',
    emoji: '🚀',
    sublabel: 'To the moon',
    gradient: 'from-[#06B6D4] to-[#6366F1]',
    glow: 'shadow-[#06B6D4]/35',
  },
  {
    id: 'cinema',
    label: 'CINEMA',
    emoji: '🎬',
    sublabel: 'Absolute',
    gradient: 'from-[#FF6B00] to-[#EC4899]',
    glow: 'shadow-[#EC4899]/35',
  },
  {
    id: 'clap',
    label: 'BOOM',
    emoji: '👏',
    sublabel: 'Bravo!',
    gradient: 'from-[#10B981] to-[#06B6D4]',
    glow: 'shadow-[#10B981]/35',
  },
  {
    id: 'wow',
    label: 'WOAH',
    emoji: '🤯',
    sublabel: 'Mind blown',
    gradient: 'from-[#8B5CF6] to-[#FF2E93]',
    glow: 'shadow-[#8B5CF6]/35',
  },
  {
    id: 'beat_sync',
    label: 'SYNC',
    emoji: '🎵',
    sublabel: 'On beat',
    gradient: 'from-[#FF6B00] to-[#F43F5E]',
    glow: 'shadow-[#F43F5E]/35',
  },
  {
    id: 'goal',
    label: 'GOAL',
    emoji: '🎯',
    sublabel: 'Nailed it',
    gradient: 'from-[#EF4444] to-[#FF6B00]',
    glow: 'shadow-[#EF4444]/35',
  },
  {
    id: 'crown',
    label: 'KING',
    emoji: '👑',
    sublabel: 'Top tier',
    gradient: 'from-[#FBBF24] to-[#FF6B00]',
    glow: 'shadow-[#FBBF24]/35',
  },
  {
    id: 'zap',
    label: 'FAST',
    emoji: '⚡',
    sublabel: 'Ultra crisp',
    gradient: 'from-[#3B82F6] to-[#EC4899]',
    glow: 'shadow-[#3B82F6]/35',
  },
];

export interface StudioGifItem {
  id: string;
  label: string;
  tags: string;
  emoji: string;
  accentA: string;
  accentB: string;
  motionClass: string;
  tagline: string;
}

export const STUDIO_GIFS: readonly StudioGifItem[] = [
  {
    id: 'gif_fire',
    label: 'FLAMES',
    tags: 'fire hot lit amazing flame',
    emoji: '🔥',
    accentA: '#FF6B00',
    accentB: '#FF2E93',
    motionClass: 'animate-bounce',
    tagline: 'ON FIRE',
  },
  {
    id: 'gif_applause',
    label: 'APPLAUSE',
    tags: 'clap bravo congrats good nice',
    emoji: '👏',
    accentA: '#F59E0B',
    accentB: '#FF6B00',
    motionClass: 'animate-pulse',
    tagline: 'STANDING OVATION',
  },
  {
    id: 'gif_heart',
    label: 'BIG LOVE',
    tags: 'heart love cute thanks sweet',
    emoji: '💖',
    accentA: '#FF2E93',
    accentB: '#FB7185',
    motionClass: 'animate-bounce',
    tagline: 'LOVE THIS EDIT',
  },
  {
    id: 'gif_mindblown',
    label: 'WHOA!',
    tags: 'wow shock mind blown insane crazy',
    emoji: '🤯',
    accentA: '#8B5CF6',
    accentB: '#FF2E93',
    motionClass: 'animate-pulse',
    tagline: 'UNREAL TRANSITION',
  },
  {
    id: 'gif_laugh',
    label: 'LOL',
    tags: 'funny laugh lol haha comedy',
    emoji: '😂',
    accentA: '#FBBF24',
    accentB: '#EC4899',
    motionClass: 'animate-bounce',
    tagline: 'TOO FUNNY',
  },
  {
    id: 'gif_party',
    label: 'PARTY',
    tags: 'party celebrate hype yay win',
    emoji: '🎉',
    accentA: '#06B6D4',
    accentB: '#FF2E93',
    motionClass: 'animate-bounce',
    tagline: 'HYPE DROP',
  },
  {
    id: 'gif_sparkle',
    label: 'SHINING',
    tags: 'sparkle glow clean aesthetic smooth',
    emoji: '✨',
    accentA: '#FF6B00',
    accentB: '#FBBF24',
    motionClass: 'animate-spin',
    tagline: 'SO SMOOTH',
  },
  {
    id: 'gif_rocket',
    label: 'GOING UP',
    tags: 'rocket viral trending fast up',
    emoji: '🚀',
    accentA: '#3B82F6',
    accentB: '#06B6D4',
    motionClass: 'animate-bounce',
    tagline: 'TRENDING NOW',
  },
  {
    id: 'gif_music',
    label: 'BEAT DROP',
    tags: 'music beat sound audio vibe dance',
    emoji: '🎧',
    accentA: '#A855F7',
    accentB: '#FF6B00',
    motionClass: 'animate-pulse',
    tagline: 'PERFECT SYNC',
  },
  {
    id: 'gif_cinema',
    label: 'CINEMA',
    tags: 'movie film edit cinema reel video',
    emoji: '🎬',
    accentA: '#FF2E93',
    accentB: '#FF6B00',
    motionClass: 'animate-pulse',
    tagline: 'PURE CINEMA',
  },
];

const STICKER_PREFIX = '[[vc:sticker:';
const GIF_PREFIX = '[[vc:gif:';
const TOKEN_SUFFIX = ']]';

export function encodeStickerComment(stickerId: string): string {
  return `${STICKER_PREFIX}${stickerId}${TOKEN_SUFFIX}`;
}

export function encodeGifComment(gifId: string): string {
  return `${GIF_PREFIX}${gifId}${TOKEN_SUFFIX}`;
}

export function findStickerById(id: string): StudioStickerItem | undefined {
  return STUDIO_STICKERS.find((s) => s.id === id);
}

export function findGifById(id: string): StudioGifItem | undefined {
  return STUDIO_GIFS.find((g) => g.id === id);
}

export function RichCommentBody({text}: {text: string}) {
  const trimmed = text.trim();

  if (trimmed.startsWith(STICKER_PREFIX) && trimmed.endsWith(TOKEN_SUFFIX)) {
    const id = trimmed.slice(STICKER_PREFIX.length, -TOKEN_SUFFIX.length);
    const sticker = findStickerById(id);
    if (sticker) {
      return (
        <div
          className={`mt-1 inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-gradient-to-br ${sticker.gradient} shadow-lg ${sticker.glow} border border-white/25`}
        >
          <span className="text-2xl leading-none select-none">{sticker.emoji}</span>
          <div className="leading-tight">
            <div className="text-[11px] font-black tracking-wide text-white">
              {sticker.label}
            </div>
            <div className="text-[9px] font-semibold text-white/85">
              {sticker.sublabel}
            </div>
          </div>
        </div>
      );
    }
  }

  if (trimmed.startsWith(GIF_PREFIX) && trimmed.endsWith(TOKEN_SUFFIX)) {
    const id = trimmed.slice(GIF_PREFIX.length, -TOKEN_SUFFIX.length);
    const gif = findGifById(id);
    if (gif) {
      return (
        <div
          className="mt-1 inline-flex items-center gap-2.5 px-3 py-2 rounded-xl border border-white/20 overflow-hidden relative shadow-lg"
          style={{
            background: `linear-gradient(135deg, ${gif.accentA}33, ${gif.accentB}44), #14141C`,
          }}
        >
          <span
            className={`text-2xl leading-none select-none ${gif.motionClass}`}
            style={{animationDuration: '1.4s'}}
          >
            {gif.emoji}
          </span>
          <div className="min-w-0 leading-tight pr-1">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-black tracking-wide text-white">
                {gif.label}
              </span>
              <span className="px-1 py-0.2 rounded bg-black/45 border border-white/20 text-[8px] font-bold text-white/90">
                GIF
              </span>
            </div>
            <div className="text-[9.5px] font-medium text-white/80">
              {gif.tagline}
            </div>
          </div>
        </div>
      );
    }
  }

  return (
    <p className="text-xs text-white/85 mt-0.5 break-words leading-relaxed">
      {text}
    </p>
  );
}

interface RichExpressionTrayProps {
  activeTab: ExpressionTrayTab;
  onChangeTab: (tab: ExpressionTrayTab) => void;
  onSelectEmoji: (emoji: string) => void;
  onSelectSticker?: (sticker: StudioStickerItem) => void;
  onSelectGif?: (gif: StudioGifItem) => void;
  onSwitchToKeyboard?: () => void;
  /** When false, hides Stickers and GIFs tabs (e.g. plain-text bio fields) */
  allowMedia?: boolean;
  compact?: boolean;
}

export function RichExpressionTray({
  activeTab,
  onChangeTab,
  onSelectEmoji,
  onSelectSticker,
  onSelectGif,
  onSwitchToKeyboard,
  allowMedia = true,
  compact = false,
}: RichExpressionTrayProps) {
  const [emojiCategory, setEmojiCategory] = useState('popular');
  const [gifQuery, setGifQuery] = useState('');

  const activeEmojis = useMemo(
    () =>
      EMOJI_CATEGORIES.find((c) => c.id === emojiCategory)?.emojis ??
      EMOJI_CATEGORIES[0].emojis,
    [emojiCategory]
  );

  const filteredGifs = useMemo(() => {
    const q = gifQuery.trim().toLowerCase();
    if (!q) return STUDIO_GIFS;
    return STUDIO_GIFS.filter(
      (g) =>
        g.label.toLowerCase().includes(q) ||
        g.tagline.toLowerCase().includes(q) ||
        g.tags.includes(q)
    );
  }, [gifQuery]);

  const effectiveTab: ExpressionTrayTab = allowMedia ? activeTab : 'emoji';

  return (
    <div className="bg-[#0E0E15] border-t border-white/10 text-white select-none">
      {/* Top Switcher Bar */}
      <div className="px-2.5 pt-1.5 pb-1 flex items-center justify-between gap-2 border-b border-white/[0.06]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChangeTab('emoji')}
            className={`h-7 px-2.5 rounded-full text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition ${
              effectiveTab === 'emoji'
                ? 'bg-gradient-to-r from-[#FF6B00]/25 to-[#FF2E93]/25 border border-[#FF2E93]/60 text-white'
                : 'text-white/60 hover:text-white'
            }`}
          >
            <Smile className="w-3.5 h-3.5 text-[#FF6B00]" />
            <span>Emoji</span>
          </button>

          {allowMedia && (
            <>
              <button
                type="button"
                onClick={() => onChangeTab('stickers')}
                className={`h-7 px-2.5 rounded-full text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition ${
                  effectiveTab === 'stickers'
                    ? 'bg-gradient-to-r from-[#FF6B00]/25 to-[#FF2E93]/25 border border-[#FF2E93]/60 text-white'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                <Sticker className="w-3.5 h-3.5 text-[#FF2E93]" />
                <span>Stickers</span>
              </button>

              <button
                type="button"
                onClick={() => onChangeTab('gifs')}
                className={`h-7 px-2.5 rounded-full text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition ${
                  effectiveTab === 'gifs'
                    ? 'bg-gradient-to-r from-[#FF6B00]/25 to-[#FF2E93]/25 border border-[#FF2E93]/60 text-white'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-[#FF85C0]" />
                <span>GIF</span>
              </button>
            </>
          )}
        </div>

        {onSwitchToKeyboard && (
          <button
            type="button"
            onClick={onSwitchToKeyboard}
            aria-label="Back to keyboard"
            className="h-7 px-2 rounded-full text-[10.5px] font-semibold text-white/75 hover:text-white flex items-center gap-1 cursor-pointer"
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span>ABC</span>
          </button>
        )}
      </div>

      {/* Body */}
      <div className={`${compact ? 'h-36' : 'h-48'} overflow-y-auto voomcut-scroll p-2.5`}>
        {effectiveTab === 'emoji' && (
          <div className="space-y-2">
            {/* Category strip */}
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
              {EMOJI_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setEmojiCategory(cat.id)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap cursor-pointer transition ${
                    emojiCategory === cat.id
                      ? 'bg-white/15 text-white'
                      : 'text-white/50 hover:text-white/80'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-8 gap-1">
              {activeEmojis.map((em, i) => (
                <button
                  key={`${emojiCategory}-${i}`}
                  type="button"
                  onClick={() => onSelectEmoji(em)}
                  aria-label={`Insert ${em}`}
                  className="h-9 rounded-lg hover:bg-white/10 active:scale-90 transition flex items-center justify-center text-xl cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
        )}

        {allowMedia && effectiveTab === 'stickers' && (
          <div className="grid grid-cols-3 gap-2">
            {STUDIO_STICKERS.map((sticker) => (
              <button
                key={sticker.id}
                type="button"
                onClick={() => onSelectSticker?.(sticker)}
                className={`rounded-xl bg-gradient-to-br ${sticker.gradient} p-2 flex flex-col items-center justify-center gap-0.5 border border-white/20 shadow-md ${sticker.glow} active:scale-95 transition cursor-pointer`}
              >
                <span className="text-2xl leading-none">{sticker.emoji}</span>
                <span className="text-[10px] font-black tracking-wide text-white">
                  {sticker.label}
                </span>
              </button>
            ))}
          </div>
        )}

        {allowMedia && effectiveTab === 'gifs' && (
          <div className="space-y-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.blur();
              }}
              className="flex items-center h-8 px-2.5 rounded-full bg-[#14141C] border border-white/10 focus-within:border-[#FF2E93] gap-1.5"
            >
              <Search className="w-3.5 h-3.5 text-white/45 shrink-0" />
              <input
                type="search"
                enterKeyHint="search"
                value={gifQuery}
                onChange={(e) => setGifQuery(e.target.value)}
                placeholder="Search GIF reactions..."
                className="flex-1 min-w-0 bg-transparent text-[11px] text-white placeholder-white/40 focus:outline-none"
              />
            </form>

            {filteredGifs.length === 0 ? (
              <p className="text-center text-[11px] text-white/45 py-4">
                No matching GIF reactions
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {filteredGifs.map((gif) => (
                  <button
                    key={gif.id}
                    type="button"
                    onClick={() => onSelectGif?.(gif)}
                    className="rounded-xl p-2.5 flex items-center gap-2 border border-white/15 hover:border-[#FF2E93]/70 active:scale-95 transition cursor-pointer text-left"
                    style={{
                      background: `linear-gradient(135deg, ${gif.accentA}30, ${gif.accentB}3D), #14141C`,
                    }}
                  >
                    <span
                      className={`text-2xl leading-none shrink-0 ${gif.motionClass}`}
                      style={{animationDuration: '1.4s'}}
                    >
                      {gif.emoji}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="text-[10.5px] font-black text-white truncate">
                          {gif.label}
                        </span>
                      </div>
                      <span className="text-[9px] text-white/70 block truncate">
                        {gif.tagline}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
