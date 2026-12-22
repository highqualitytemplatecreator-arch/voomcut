import {useEffect, useState} from 'react';

export interface VisualViewportState {
  height: number;
  offsetTop: number;
  keyboardOpen: boolean;
}

/**
 * Tracks the visible viewport above the mobile soft keyboard (iOS Safari / Android Chrome).
 * Returns null when inactive or unsupported so callers can fall back to standard dvh CSS.
 */
export function useVisualViewport(active = true): VisualViewportState | null {
  const [state, setState] = useState<VisualViewportState | null>(null);

  useEffect(() => {
    if (!active || typeof window === 'undefined') {
      setState(null);
      return;
    }

    const vv = window.visualViewport;
    if (!vv) {
      setState(null);
      return;
    }

    let rafId = 0;
    const update = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const innerH = window.innerHeight || vv.height;
        const delta = Math.max(0, innerH - vv.height - vv.offsetTop);
        const keyboardOpen = delta > 80 || innerH - vv.height > 120;
        setState({
          height: Math.round(vv.height),
          offsetTop: Math.max(0, Math.round(vv.offsetTop)),
          keyboardOpen,
        });
      });
    };

    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    window.addEventListener('orientationchange', update);

    return () => {
      cancelAnimationFrame(rafId);
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      window.removeEventListener('orientationchange', update);
    };
  }, [active]);

  return state;
}
