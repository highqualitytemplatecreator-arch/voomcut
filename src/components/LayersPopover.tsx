import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Layers,
  Lock,
  Pencil,
  Shapes,
  Type,
  Unlock,
  X,
} from 'lucide-react';
import type {TimelineClip} from '../types/editor';

interface LayersPopoverProps {
  clips: TimelineClip[];
  playhead: number;
  selectedClipId: string | null;
  onSelectClip: (clipId: string) => void;
  onMoveLayerOrder: (clipId: string, direction: 'up' | 'down') => void;
  onToggleLock: (clipId: string) => void;
  onToggleHidden: (clipId: string) => void;
  onClose: () => void;
}

export function LayersPopover({
  clips,
  playhead,
  selectedClipId,
  onSelectClip,
  onMoveLayerOrder,
  onToggleLock,
  onToggleHidden,
  onClose,
}: LayersPopoverProps) {
  const trackOrder: Record<TimelineClip['track'], number> = {
    main: 0,
    overlay: 1,
    text: 2,
    audio: -1,
    fx: -1,
  };

  // Top-most layer first
  const visualLayers = clips
    .filter((c) => c.track !== 'audio' && c.track !== 'fx')
    .sort((a, b) => {
      const zA = a.zIndex ?? trackOrder[a.track] * 100;
      const zB = b.zIndex ?? trackOrder[b.track] * 100;
      if (zB !== zA) return zB - zA;
      return trackOrder[b.track] - trackOrder[a.track];
    });

  const getLayerIcon = (type: TimelineClip['type']) => {
    switch (type) {
      case 'text':
        return Type;
      case 'shape':
        return Shapes;
      case 'doodle':
        return Pencil;
      case 'video':
        return Film;
      default:
        return ImageIcon;
    }
  };

  return (
    <div className="w-72 sm:w-80 rounded-2xl bg-white border border-[#F9A8D4] shadow-2xl overflow-hidden">
      <div className="px-3.5 py-2.5 border-b border-[#FBCFE8] flex items-center justify-between bg-[#FFF5FA]">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#FF2E93]" />
          <span className="text-xs font-semibold text-[#831843]">
            Layers ({visualLayers.length})
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close layers"
          className="w-7 h-7 rounded-md flex items-center justify-center text-[#BE185D] hover:text-[#831843] hover:bg-[#FFE4F1] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="max-h-64 overflow-y-auto voomcut-scroll p-2 space-y-1.5">
        {visualLayers.length === 0 ? (
          <p className="text-xs text-[#BE185D] text-center py-6">
            No visual layers yet.
          </p>
        ) : (
          visualLayers.map((layer, index) => {
            const Icon = getLayerIcon(layer.type);
            const isSelected = layer.id === selectedClipId;
            const atPlayhead =
              playhead >= layer.startTime - 0.01 &&
              playhead <= layer.startTime + layer.duration + 0.01;

            return (
              <div
                key={layer.id}
                className={`rounded-xl px-2.5 py-2 border flex items-center gap-2 transition-colors ${
                  isSelected
                    ? 'bg-[#FFE4F1] border-[#FF2E93]'
                    : 'bg-[#FFF5FA] border-[#FBCFE8] hover:border-[#F9A8D4]'
                } ${layer.hidden ? 'opacity-50' : ''}`}
              >
                <button
                  type="button"
                  onClick={() => onSelectClip(layer.id)}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isSelected ? 'text-[#FF2E93]' : 'text-[#9D174D]'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-[#831843] truncate">
                      {layer.type === 'text'
                        ? layer.textStyle?.text || layer.name
                        : layer.name}
                    </p>
                    <p className="text-[10px] font-mono-tabular text-[#BE185D]">
                      {layer.track.toUpperCase()}
                      {atPlayhead ? ' · Active' : ' · Off-frame'}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => onMoveLayerOrder(layer.id, 'up')}
                    title="Bring Forward"
                    aria-label="Bring Forward"
                    className="w-7 h-7 rounded flex items-center justify-center text-[#9D174D] hover:text-[#831843] hover:bg-[#FFE4F1] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={index === visualLayers.length - 1}
                    onClick={() => onMoveLayerOrder(layer.id, 'down')}
                    title="Send Backward"
                    aria-label="Send Backward"
                    className="w-7 h-7 rounded flex items-center justify-center text-[#9D174D] hover:text-[#831843] hover:bg-[#FFE4F1] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleLock(layer.id)}
                    title={layer.locked ? 'Unlock Layer' : 'Lock Layer'}
                    aria-label={layer.locked ? 'Unlock Layer' : 'Lock Layer'}
                    className={`w-7 h-7 rounded flex items-center justify-center cursor-pointer ${
                      layer.locked
                        ? 'text-[#DB2777] bg-[#FFE4F1]'
                        : 'text-[#9D174D] hover:text-[#831843] hover:bg-[#FFE4F1]'
                    }`}
                  >
                    {layer.locked ? (
                      <Lock className="w-3.5 h-3.5" />
                    ) : (
                      <Unlock className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleHidden(layer.id)}
                    title={layer.hidden ? 'Show Layer' : 'Hide Layer'}
                    aria-label={layer.hidden ? 'Show Layer' : 'Hide Layer'}
                    className={`w-7 h-7 rounded flex items-center justify-center cursor-pointer ${
                      layer.hidden
                        ? 'text-[#FF2E93] bg-[#FFE4F1]'
                        : 'text-[#9D174D] hover:text-[#831843] hover:bg-[#FFE4F1]'
                    }`}
                  >
                    {layer.hidden ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
