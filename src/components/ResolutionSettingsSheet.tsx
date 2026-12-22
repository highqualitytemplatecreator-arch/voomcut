import {useState} from 'react';
import {Check, ChevronRight, ChevronUp, SlidersHorizontal, Sparkles} from 'lucide-react';
import type {
  AspectRatio,
  ExportBitrateMbps,
  ExportFormat,
  ExportFps,
  ExportResolution,
  WatermarkMode,
} from '../types/editor';
import {
  clampExportFps,
  estimateExportSizeMb,
  getCanvasDimensions,
} from '../utils/timecode';
import {getWatermarkLabel} from '../utils/watermark';

interface ResolutionSettingsSheetProps {
  format: ExportFormat;
  aiUltraHd: boolean;
  resolution: ExportResolution;
  fps: ExportFps;
  bitrateMbps: ExportBitrateMbps;
  watermarkMode: WatermarkMode;
  aspectRatio: AspectRatio;
  totalDuration: number;
  previewThumbUrl?: string | null;
  onChange: (patch: {
    exportFormat?: ExportFormat;
    aiUltraHd?: boolean;
    resolution?: ExportResolution;
    fps?: ExportFps;
    exportBitrateMbps?: ExportBitrateMbps;
    watermarkMode?: WatermarkMode;
  }) => void;
  onExport: () => void;
  onClose: () => void;
}

const RESOLUTION_STOPS: {value: ExportResolution; label: string; hint: string}[] = [
  {value: '480p', label: '480p', hint: 'Compact & fast share'},
  {value: '720p', label: '720p', hint: 'Standard HD clarity'},
  {value: '1080p', label: '1080p', hint: 'Crisp Full HD detail'},
  {value: '4k', label: '2K/4K', hint: 'Ultra HD sharpness'},
];

const FPS_STOPS: {value: ExportFps; label: string; hint: string}[] = [
  {value: 24, label: '24', hint: 'Film look cadence'},
  {value: 25, label: '25', hint: 'Broadcast standard'},
  {value: 30, label: '30', hint: 'Balanced motion'},
  {value: 50, label: '50', hint: 'Fluid motion'},
  {value: 60, label: '60', hint: 'Smoother playback'},
];

const BITRATE_STOPS: {value: ExportBitrateMbps; label: string; hint: string}[] = [
  {value: 5, label: '5', hint: 'Compact file size'},
  {value: 10, label: '10', hint: 'Recommended for this video'},
  {value: 20, label: '20', hint: 'High detail retention'},
  {value: 50, label: '50', hint: 'Pro studio clarity'},
  {value: 100, label: '100', hint: 'Maximum master bitrate'},
];

function SteppedSliderRow<T extends string | number>({
  title,
  hint,
  stops,
  activeIndex,
  onSelectIndex,
}: {
  title: string;
  hint: string;
  stops: readonly {value: T; label: string}[];
  activeIndex: number;
  onSelectIndex: (idx: number) => void;
}) {
  const maxIdx = Math.max(1, stops.length - 1);
  const clampedIdx = Math.max(0, Math.min(maxIdx, activeIndex));
  const fillPct = (clampedIdx / maxIdx) * 100;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-medium text-white">{title}</span>
        <span className="text-[11px] text-white/55 truncate">{hint}</span>
      </div>

      <div className="relative pt-1 pb-0.5">
        {/* Track Background & Active Gradient Fill */}
        <div className="relative h-5 flex items-center">
          <div className="w-full h-[3px] rounded-full bg-white/20 relative overflow-hidden">
            <div
              className="h-full voomcut-gradient transition-all duration-150"
              style={{width: `${fillPct}%`}}
            />
          </div>

          {/* Step Dots */}
          <div className="absolute inset-x-0 flex items-center justify-between pointer-events-none">
            {stops.map((s, idx) => {
              const reached = idx <= clampedIdx;
              const active = idx === clampedIdx;
              return (
                <span
                  key={String(s.value)}
                  className={`rounded-full transition-all ${
                    active
                      ? 'w-4 h-4 bg-[#FF2E93] ring-2 ring-[#FF2E93]/40 shadow-md shadow-[#FF2E93]/40'
                      : reached
                        ? 'w-2 h-2 bg-[#FF2E93]'
                        : 'w-2 h-2 bg-white/30'
                  }`}
                />
              );
            })}
          </div>

          {/* Interactive Range Input Overlay */}
          <input
            type="range"
            min={0}
            max={maxIdx}
            step={1}
            value={clampedIdx}
            aria-label={title}
            onChange={(e) => onSelectIndex(Number(e.target.value))}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
          />
        </div>

        {/* Clickable Stop Labels */}
        <div className="flex items-center justify-between mt-1">
          {stops.map((s, idx) => {
            const active = idx === clampedIdx;
            return (
              <button
                key={String(s.value)}
                type="button"
                onClick={() => onSelectIndex(idx)}
                className={`text-[11px] font-mono-tabular px-1 py-0.5 rounded cursor-pointer transition-colors ${
                  active
                    ? 'text-white font-semibold'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ResolutionSettingsSheet({
  format,
  aiUltraHd,
  resolution,
  fps,
  bitrateMbps,
  watermarkMode,
  aspectRatio,
  totalDuration,
  previewThumbUrl,
  onChange,
  onExport,
  onClose,
}: ResolutionSettingsSheetProps) {
  const [showExamplePreview, setShowExamplePreview] = useState(false);
  const [exampleSplitPct, setExampleSplitPct] = useState(52);
  const [showWatermarkChoices, setShowWatermarkChoices] = useState(false);
  const [customFpsDraft, setCustomFpsDraft] = useState(String(fps));

  const resIndex =
    resolution === '2k' || resolution === '4k'
      ? 3
      : Math.max(
          0,
          RESOLUTION_STOPS.findIndex((s) => s.value === resolution)
        );
  const exactFpsIdx = FPS_STOPS.findIndex((s) => s.value === fps);
  const fpsIndex =
    exactFpsIdx >= 0
      ? exactFpsIdx
      : FPS_STOPS.reduce(
          (bestIdx, s, idx) =>
            Math.abs(s.value - fps) < Math.abs(FPS_STOPS[bestIdx].value - fps)
              ? idx
              : bestIdx,
          2
        );
  const isCustomFps = exactFpsIdx < 0;
  const bitrateIndex = Math.max(
    0,
    BITRATE_STOPS.findIndex((s) => s.value === bitrateMbps)
  );

  const dims = getCanvasDimensions(aspectRatio, resolution);
  const estimatedMb = estimateExportSizeMb({
    durationSec: totalDuration,
    format,
    resolution,
    fps,
    bitrateMbps,
    aiUltraHd,
    watermarkMode,
  });

  const activePillLabel = aiUltraHd
    ? 'AI UHD'
    : resolution === '4k'
      ? '2K/4K'
      : resolution === '2k'
        ? '2K'
        : resolution;

  const recommendedBitrate: ExportBitrateMbps =
    resolution === '4k' || resolution === '2k'
      ? 20
      : resolution === '1080p'
        ? 10
        : 5;

  const bitrateHint =
    bitrateMbps === recommendedBitrate
      ? 'Recommended for this video'
      : BITRATE_STOPS[bitrateIndex]?.hint || 'Balanced bitrate';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex flex-col justify-start pt-[env(safe-area-inset-top,0px)]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Export resolution and AI UHD settings"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl mx-auto bg-[#09090D] border-b border-x border-white/15 rounded-b-2xl shadow-2xl overflow-hidden"
      >
        {/* Top Row: video / GIF Tabs on Left, Active Pill + Export on Right */}
        <div className="h-12 px-3 sm:px-4 border-b border-white/15 flex items-center justify-between gap-2 bg-[#0D0D12]">
          <div className="flex items-center gap-4">
            {(['video', 'gif'] as const).map((tab) => {
              const active = format === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => onChange({exportFormat: tab})}
                  className={`relative h-12 px-1 text-[13px] font-semibold cursor-pointer transition-colors ${
                    active ? 'text-white' : 'text-white/55 hover:text-white'
                  }`}
                >
                  <span>{tab === 'video' ? 'video' : 'GIF'}</span>
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full voomcut-gradient" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onExport();
              }}
              title="Open Precision Export Settings"
              className="h-8 px-2.5 rounded-full bg-[#14141C] border border-white/15 hover:border-[#FF2E93]/65 text-[11px] font-medium text-white/75 hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <SlidersHorizontal className="w-3 h-3 text-[#FF2E93]" />
              <span className="hidden sm:inline">Precision</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-full bg-[#FF2E93]/20 border border-[#FF2E93]/55 text-[11px] font-semibold font-mono-tabular text-white flex items-center gap-1 cursor-pointer hover:bg-[#FF2E93]/30"
            >
              <span>
                {activePillLabel}
                {isCustomFps ? ` · ${fps}fps` : ''}
              </span>
              <ChevronUp className="w-3.5 h-3.5 text-[#FF5CAA]" />
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onExport();
              }}
              className="h-8 px-4 rounded-full voomcut-gradient text-white text-xs font-semibold shadow-md shadow-[#FF2E93]/25 hover:opacity-95 active:scale-[0.98] cursor-pointer"
            >
              Export
            </button>
          </div>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="px-4 py-3.5 space-y-4 max-h-[70vh] overflow-y-auto voomcut-scroll">
          {format === 'video' ? (
            <>
              {/* AI Ultra HD Row */}
              <div className="space-y-2.5 pb-3 border-b border-white/15">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[13px] font-semibold text-white inline-flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#FF2E93]" />
                        <span>AI ultra HD</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowExamplePreview((v) => !v)}
                        className="text-[11px] font-medium text-[#FF85C0] hover:text-[#FF2E93] underline underline-offset-2 cursor-pointer"
                      >
                        {showExamplePreview ? 'Hide example' : 'Example'}
                      </button>
                    </div>
                    <p className="text-[11px] leading-snug text-white/60">
                      Make your video clearer and smoother with AI enhancement and frame interpolation.
                    </p>
                  </div>

                  {/* Sleek Toggle Switch */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={aiUltraHd}
                    aria-label="Toggle AI ultra HD"
                    onClick={() => {
                      const next = !aiUltraHd;
                      onChange({
                        aiUltraHd: next,
                        ...(next && (resolution === '480p' || resolution === '720p')
                          ? {resolution: '4k'}
                          : {}),
                      });
                    }}
                    className={`relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer ${
                      aiUltraHd ? 'voomcut-gradient' : 'bg-white/20'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                        aiUltraHd ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Interactive Before / After Example Card */}
                {showExamplePreview && (
                  <div className="rounded-xl bg-[#14141C] border border-white/15 p-2.5 space-y-2">
                    <div className="relative h-24 rounded-lg overflow-hidden bg-black">
                      {previewThumbUrl ? (
                        <img
                          src={previewThumbUrl}
                          alt="Standard preview"
                          className="absolute inset-0 w-full h-full object-cover blur-[1.4px] contrast-90 saturate-90"
                        />
                      ) : (
                        <div className="absolute inset-0 bg-gradient-to-br from-[#14141C] to-black" />
                      )}
                      <div
                        className="absolute inset-0 overflow-hidden"
                        style={{clipPath: `inset(0 ${100 - exampleSplitPct}% 0 0)`}}
                      >
                        {previewThumbUrl ? (
                          <img
                            src={previewThumbUrl}
                            alt="Voomcut AI Ultra HD preview"
                            className="w-full h-full object-cover contrast-115 saturate-110 brightness-105"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-[#FF5CAA]/30 to-[#FF2E93]/30" />
                        )}
                      </div>
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-white shadow"
                        style={{left: `${exampleSplitPct}%`}}
                      />
                      <span className="absolute top-1.5 left-2 px-1.5 py-0.5 rounded bg-black/80 text-[9px] font-semibold text-white">
                        Voomcut AI UHD
                      </span>
                      <span className="absolute top-1.5 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[9px] text-white/75">
                        Standard
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={90}
                      value={exampleSplitPct}
                      onChange={(e) => setExampleSplitPct(Number(e.target.value))}
                      aria-label="Compare AI Ultra HD enhancement"
                      className="w-full h-1 accent-[#FF2E93] cursor-pointer"
                    />
                  </div>
                )}
              </div>

              {/* Resolution Stepped Slider */}
              <SteppedSliderRow
                title="Resolution"
                hint={`${dims.width}×${dims.height} · ${RESOLUTION_STOPS[resIndex].hint}`}
                stops={RESOLUTION_STOPS}
                activeIndex={resIndex}
                onSelectIndex={(idx) =>
                  onChange({resolution: RESOLUTION_STOPS[idx].value})
                }
              />

              {/* Frame Rate Stepped Slider + Custom FPS */}
              <div className="space-y-2">
                <SteppedSliderRow
                  title="Frame rate"
                  hint={
                    isCustomFps
                      ? `Custom ${fps} fps precision cadence`
                      : FPS_STOPS[fpsIndex]?.hint ?? 'Smoother playback'
                  }
                  stops={FPS_STOPS}
                  activeIndex={fpsIndex}
                  onSelectIndex={(idx) => {
                    const nextFps = FPS_STOPS[idx].value;
                    setCustomFpsDraft(String(nextFps));
                    onChange({fps: nextFps});
                  }}
                />
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] text-white/55">Custom frame rate (15–120 fps)</span>
                  <div className="flex items-center gap-1.5">
                    {[48, 90, 120].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setCustomFpsDraft(String(preset));
                          onChange({fps: preset});
                        }}
                        className={`h-6 px-2 rounded-md text-[10.5px] font-mono-tabular border cursor-pointer transition-colors ${
                          fps === preset
                            ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                            : 'bg-[#14141C] border-white/15 text-white/70 hover:text-white'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={15}
                      max={120}
                      step="any"
                      value={customFpsDraft}
                      aria-label="Custom frame rate FPS"
                      onChange={(e) => {
                        setCustomFpsDraft(e.target.value);
                        const parsed = Number(e.target.value);
                        if (Number.isFinite(parsed) && parsed >= 15 && parsed <= 120) {
                          onChange({fps: clampExportFps(parsed)});
                        }
                      }}
                      onBlur={() => {
                        const clamped = clampExportFps(Number(customFpsDraft) || fps);
                        setCustomFpsDraft(String(clamped));
                        onChange({fps: clamped});
                      }}
                      className="w-16 h-6 px-2 rounded-md bg-[#14141C] border border-white/15 focus:border-[#FF2E93] text-[11px] font-mono-tabular text-white text-center focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Bitrate (Mbps) Stepped Slider */}
              <SteppedSliderRow
                title="Bitrate (Mbps)"
                hint={bitrateHint}
                stops={BITRATE_STOPS}
                activeIndex={bitrateIndex}
                onSelectIndex={(idx) =>
                  onChange({exportBitrateMbps: BITRATE_STOPS[idx].value})
                }
              />
            </>
          ) : (
            /* Compact GIF Mode Options */
            <div className="space-y-3 py-1">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-medium text-white">GIF resolution</span>
                <span className="text-[11px] text-white/55">Optimized looping palette</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    {res: '480p', label: 'Crisp Loop (480p)'},
                    {res: '720p', label: 'Standard (360p/HD)'},
                  ] as const
                ).map((opt) => {
                  const active =
                    (opt.res === '480p' && resolution === '480p') ||
                    (opt.res === '720p' && resolution !== '480p');
                  return (
                    <button
                      key={opt.res}
                      type="button"
                      onClick={() => onChange({resolution: opt.res})}
                      className={`h-9 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white font-semibold'
                          : 'bg-[#14141C] border-white/15 text-white/70 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Watermark Row + Inline Voomcut Watermark Mode Picker */}
          <div className="pt-2.5 border-t border-white/15 space-y-2.5">
            <button
              type="button"
              onClick={() => setShowWatermarkChoices((v) => !v)}
              className="w-full flex items-center justify-between text-left cursor-pointer group"
            >
              <span className="text-[12.5px] font-medium text-white">Watermark</span>
              <span className="inline-flex items-center gap-1.5 text-[12px] text-white/75 group-hover:text-white">
                {watermarkMode !== 'none' && (
                  <span className="w-4 h-4 rounded voomcut-gradient inline-flex items-center justify-center shadow-sm">
                    <span className="w-0 h-0 border-l-[5px] border-l-white border-y-[3px] border-y-transparent ml-[1px]" />
                  </span>
                )}
                <span>{getWatermarkLabel(watermarkMode)}</span>
                <ChevronRight
                  className={`w-3.5 h-3.5 text-white/55 transition-transform ${
                    showWatermarkChoices ? 'rotate-90' : ''
                  }`}
                />
              </span>
            </button>

            {showWatermarkChoices && (
              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                {(
                  [
                    {id: 'voomcut', title: 'Voomcut Stamp', desc: 'Corner badge overlay'},
                    {id: 'outro', title: 'Ending Card', desc: '2s outro frame card'},
                    {id: 'both', title: 'Stamp + Ending', desc: 'Corner badge & outro'},
                    {id: 'none', title: 'None', desc: 'Clean watermark-free'},
                  ] as const
                ).map((opt) => {
                  const active = watermarkMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChange({watermarkMode: opt.id})}
                      className={`p-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                          : 'bg-[#14141C] border-white/15 text-white/75 hover:text-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold truncate">
                          {opt.title}
                        </div>
                        <div className="text-[9.5px] text-white/55 truncate">
                          {opt.desc}
                        </div>
                      </div>
                      {active && (
                        <Check className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Estimated File Size Readout */}
          <div className="pt-1 flex items-center justify-between text-[11.5px] text-white/60">
            <span>Estimated file size</span>
            <span className="font-mono-tabular font-semibold text-white">
              {estimatedMb.toFixed(1)} MB
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
