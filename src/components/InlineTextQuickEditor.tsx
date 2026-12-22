import {Check, Clock, Sliders, Type, X} from 'lucide-react';
import {useEffect, useRef} from 'react';
import {
  type CaptionPreset,
  DEFAULT_TEXT_STYLE,
  type TimelineClip,
} from '../types/editor';
import {formatShortTimecode} from '../utils/timecode';

interface InlineTextQuickEditorProps {
  clip: TimelineClip;
  playhead?: number;
  onUpdateClip: (
    clipId: string,
    updater: (clip: TimelineClip) => TimelineClip,
    commit?: boolean
  ) => void;
  onOpenFullStyle: () => void;
  onClose: () => void;
}

const QUICK_STYLES: {
  id: CaptionPreset;
  label: string;
  fontWeight: '400' | '600' | '700';
  outline: boolean;
  shadow: boolean;
}[] = [
  {id: 'none', label: 'Classic', fontWeight: '600', outline: false, shadow: true},
  {id: 'pop-bold', label: 'Pop Bold', fontWeight: '700', outline: true, shadow: true},
  {id: 'karaoke', label: 'Karaoke', fontWeight: '700', outline: true, shadow: false},
  {id: 'neon-glow', label: 'Neon', fontWeight: '700', outline: false, shadow: true},
  {id: 'minimal', label: 'Minimal', fontWeight: '400', outline: false, shadow: false},
];

const QUICK_COLORS = ['#FFFFFF', '#FF5CAA', '#FF2E93', '#FF1E8A', '#000000'];

export function InlineTextQuickEditor({
  clip,
  playhead,
  onUpdateClip,
  onOpenFullStyle,
  onClose,
}: InlineTextQuickEditorProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const ts = clip.textStyle ?? DEFAULT_TEXT_STYLE;

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [clip.id]);

  const updateTextStyle = (
    patch: Partial<NonNullable<TimelineClip['textStyle']>>,
    commit = false
  ) => {
    onUpdateClip(
      clip.id,
      (c) => {
        const nextStyle = {...(c.textStyle ?? DEFAULT_TEXT_STYLE), ...patch};
        return {
          ...c,
          name:
            typeof patch.text === 'string' && patch.text.trim()
              ? patch.text.trim().slice(0, 28)
              : c.name,
          textStyle: nextStyle,
        };
      },
      commit
    );
  };

  const nudgeTiming = (field: 'startTime' | 'duration', delta: number) => {
    onUpdateClip(
      clip.id,
      (c) => {
        if (field === 'startTime') {
          return {
            ...c,
            startTime: Math.max(0, Math.round((c.startTime + delta) * 100) / 100),
          };
        }
        return {
          ...c,
          duration: Math.max(
            0.3,
            Math.min(120, Math.round((c.duration + delta) * 100) / 100)
          ),
        };
      },
      true
    );
  };

  const activePreset = ts.captionPreset ?? 'none';

  return (
    <div
      className="bg-[#0D0D12] border-t border-white/15 px-2.5 py-2 space-y-1.5 shrink-0 z-30 shadow-[0_-8px_24px_rgba(0,0,0,0.55)]"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      {/* Row 1: Inline Text Input + Done */}
      <div className="flex items-center gap-1.5">
        <div className="w-7 h-8 rounded-lg bg-[#16161E] border border-white/15 flex items-center justify-center shrink-0">
          <Type className="w-3.5 h-3.5 text-[#FF2E93]" />
        </div>
        <input
          ref={inputRef}
          type="text"
          value={ts.text}
          onChange={(e) => updateTextStyle({text: e.target.value}, false)}
          onBlur={() => onUpdateClip(clip.id, (c) => c, true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              onUpdateClip(clip.id, (c) => c, true);
              onClose();
            }
          }}
          placeholder="Type caption or title..."
          aria-label="Edit text wording"
          className="flex-1 min-w-0 h-8 rounded-lg bg-[#16161E] border border-white/20 focus:border-[#FF2E93] px-2.5 text-xs font-medium text-white placeholder-white/40 focus:outline-none"
        />
        <button
          type="button"
          onClick={onOpenFullStyle}
          title="Full font & animation styles"
          className="h-8 px-2.5 rounded-lg bg-[#16161E] border border-white/15 hover:border-[#FF2E93] text-[11px] font-medium text-white flex items-center gap-1 cursor-pointer shrink-0"
        >
          <Sliders className="w-3 h-3 text-[#FF2E93]" />
          <span className="hidden sm:inline">Style</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onUpdateClip(clip.id, (c) => c, true);
            onClose();
          }}
          aria-label="Done editing text"
          className="h-8 px-2.5 rounded-lg voomcut-gradient text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Done</span>
        </button>
      </div>

      {/* Row 2: Quick Style Presets + Color Swatches + In/Duration Timing Nudges */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1 shrink-0">
          {QUICK_STYLES.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() =>
                updateTextStyle(
                  {
                    captionPreset: st.id,
                    fontWeight: st.fontWeight,
                    outline: st.outline,
                    shadow: st.shadow,
                  },
                  true
                )
              }
              className={`h-7 px-2 rounded-md text-[10.5px] font-medium border whitespace-nowrap cursor-pointer ${
                activePreset === st.id
                  ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                  : 'bg-[#16161E] border-white/15 text-white/70 hover:text-white'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        <span className="w-px h-4 bg-white/15 shrink-0" />

        <div className="flex items-center gap-1 shrink-0">
          {QUICK_COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => updateTextStyle({color: hex}, true)}
              aria-label={`Text color ${hex}`}
              className={`w-5 h-5 rounded-full border-2 cursor-pointer transition-transform ${
                ts.color.toUpperCase() === hex
                  ? 'border-[#FF2E93] scale-110 ring-2 ring-white/40'
                  : 'border-white/25'
              }`}
              style={{backgroundColor: hex}}
            />
          ))}
        </div>

        <span className="w-px h-4 bg-white/15 shrink-0" />

        <div className="flex items-center gap-1 shrink-0 text-[10.5px] font-mono-tabular text-white/75">
          <Clock className="w-3 h-3 text-[#FF2E93]" />
          <span>In {formatShortTimecode(clip.startTime)}</span>
          <button
            type="button"
            onClick={() => nudgeTiming('startTime', -0.2)}
            className="h-6 px-1.5 rounded bg-[#16161E] border border-white/15 hover:border-[#FF2E93] text-white cursor-pointer"
          >
            -0.2
          </button>
          <button
            type="button"
            onClick={() => nudgeTiming('startTime', 0.2)}
            className="h-6 px-1.5 rounded bg-[#16161E] border border-white/15 hover:border-[#FF2E93] text-white cursor-pointer"
          >
            +0.2
          </button>
          {typeof playhead === 'number' && (
            <button
              type="button"
              onClick={() =>
                onUpdateClip(
                  clip.id,
                  (c) => ({
                    ...c,
                    startTime: Math.max(0, Math.round(playhead * 100) / 100),
                  }),
                  true
                )
              }
              title="Move start to current playhead"
              className="h-6 px-1.5 rounded bg-[#FF2E93]/20 border border-[#FF2E93]/60 hover:border-[#FF2E93] text-[#FF85C0] whitespace-nowrap cursor-pointer"
            >
              @ Playhead
            </button>
          )}
          <span className="pl-1">Dur {clip.duration.toFixed(1)}s</span>
          <button
            type="button"
            onClick={() => nudgeTiming('duration', -0.2)}
            className="h-6 px-1.5 rounded bg-[#16161E] border border-white/15 hover:border-[#FF2E93] text-white cursor-pointer"
          >
            -0.2
          </button>
          <button
            type="button"
            onClick={() => nudgeTiming('duration', 0.2)}
            className="h-6 px-1.5 rounded bg-[#16161E] border border-white/15 hover:border-[#FF2E93] text-white cursor-pointer"
          >
            +0.2
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss quick text bar"
          className="ml-auto w-7 h-7 rounded-md flex items-center justify-center text-white/60 hover:text-white cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
