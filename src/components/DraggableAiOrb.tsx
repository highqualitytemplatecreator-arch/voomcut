import {useCallback, useEffect, useRef, useState} from 'react';
import {Sparkles} from 'lucide-react';

const STORAGE_KEY = 'voomcut_ai_orb_pos_v1';
const ORB_SIZE = 38;
const SAFE_EDGE_X = 10;
const SAFE_TOP = 56;
const SAFE_BOTTOM = 68;
const DRAG_THRESHOLD_PX = 8;

interface OrbPos {
  x: number;
  y: number;
}

function getDefaultPos(): OrbPos {
  if (typeof window === 'undefined') return {x: SAFE_EDGE_X, y: 520};
  return {
    x: SAFE_EDGE_X,
    y: Math.max(SAFE_TOP, window.innerHeight - SAFE_BOTTOM - ORB_SIZE),
  };
}

function clampPos(pos: OrbPos): OrbPos {
  if (typeof window === 'undefined') return pos;
  const maxX = Math.max(SAFE_EDGE_X, window.innerWidth - ORB_SIZE - SAFE_EDGE_X);
  const maxY = Math.max(SAFE_TOP, window.innerHeight - SAFE_BOTTOM - ORB_SIZE);
  return {
    x: Math.min(maxX, Math.max(SAFE_EDGE_X, pos.x)),
    y: Math.min(maxY, Math.max(SAFE_TOP, pos.y)),
  };
}

function snapToEdge(pos: OrbPos): OrbPos {
  const clamped = clampPos(pos);
  if (typeof window === 'undefined') return clamped;
  const midX = window.innerWidth / 2;
  const snappedX =
    clamped.x + ORB_SIZE / 2 < midX
      ? SAFE_EDGE_X
      : Math.max(SAFE_EDGE_X, window.innerWidth - ORB_SIZE - SAFE_EDGE_X);
  return {x: snappedX, y: clamped.y};
}

function loadSavedPos(): OrbPos {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultPos();
    const parsed = JSON.parse(raw) as Partial<OrbPos>;
    if (
      typeof parsed.x === 'number' &&
      Number.isFinite(parsed.x) &&
      typeof parsed.y === 'number' &&
      Number.isFinite(parsed.y)
    ) {
      return snapToEdge({x: parsed.x, y: parsed.y});
    }
  } catch {
    // ignore storage errors
  }
  return getDefaultPos();
}

interface DraggableAiOrbProps {
  onOpenAiStudio: () => void;
}

export function DraggableAiOrb({onOpenAiStudio}: DraggableAiOrbProps) {
  const [pos, setPos] = useState<OrbPos>(loadSavedPos);
  const [isDragging, setIsDragging] = useState(false);

  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startPosX: number;
    startPosY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    const handleResize = () => {
      setPos((prev) => snapToEdge(prev));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const persistPos = useCallback((next: OrbPos) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPosX: pos.x,
      startPosY: pos.y,
      moved: false,
    };
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore capture failure on unsupported browsers
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
      drag.moved = true;
    }
    if (drag.moved) {
      setPos(clampPos({x: drag.startPosX + dx, y: drag.startPosY + dy}));
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (cancelled) {
      setPos((prev) => snapToEdge(prev));
      return;
    }

    if (!drag.moved) {
      onOpenAiStudio();
      return;
    }

    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    const snapped = snapToEdge({
      x: drag.startPosX + dx,
      y: drag.startPosY + dy,
    });
    setPos(snapped);
    persistPos(snapped);
  };

  return (
    <button
      type="button"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishDrag(e, false)}
      onPointerCancel={(e) => finishDrag(e, true)}
      onClick={(e) => {
        // Click handled cleanly via pointer movement threshold so drags never open the sheet.
        e.preventDefault();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenAiStudio();
        }
      }}
      title="Open VoomCut AI (drag to reposition)"
      aria-label="Open VoomCut AI"
      style={{
        transform: `translate3d(${Math.round(pos.x)}px, ${Math.round(pos.y)}px, 0)`,
        width: ORB_SIZE,
        height: ORB_SIZE,
      }}
      className={`fixed top-0 left-0 z-30 rounded-full bg-gradient-to-br from-[#FF6B00] to-[#FF2E93] text-white shadow-xl shadow-[#FF2E93]/40 ring-2 ring-white/90 flex items-center justify-center touch-none select-none cursor-grab active:cursor-grabbing ${
        isDragging
          ? 'scale-105'
          : 'transition-transform duration-200 ease-out active:scale-95'
      }`}
    >
      <Sparkles className="w-4 h-4 pointer-events-none" />
    </button>
  );
}
