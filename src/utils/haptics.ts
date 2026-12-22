import {Capacitor} from '@capacitor/core';
import {Haptics, ImpactStyle, NotificationType} from '@capacitor/haptics';

let lastSnapKey: string | null = null;
let lastPulseAt = 0;

/**
 * Triggers a medium haptic pulse when a timeline playhead, clip, or trim handle
 * snaps onto a clip edge, playhead, beat marker, or AI cut marker.
 * Deduplicates consecutive calls for the same snap target so holding at
 * a snapped edge never buzzes repeatedly.
 */
export function triggerSnapHaptic(snapKey?: string): void {
  const now = Date.now();
  if (snapKey && snapKey === lastSnapKey && now - lastPulseAt < 250) {
    return;
  }
  if (now - lastPulseAt < 45) {
    return;
  }
  lastSnapKey = snapKey ?? null;
  lastPulseAt = now;

  if (Capacitor.isNativePlatform()) {
    void Haptics.impact({style: ImpactStyle.Medium}).catch(() => {});
    return;
  }

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(10);
    } catch {
      // Ignore vibration permission errors on browsers requiring gesture policies
    }
  }
}

export function resetSnapHaptic(): void {
  lastSnapKey = null;
}

/**
 * Triggers a success notification haptic when a video, GIF, or PNG export completes.
 */
export function triggerExportSuccessHaptic(): void {
  if (Capacitor.isNativePlatform()) {
    void Haptics.notification({type: NotificationType.Success}).catch(() => {});
    return;
  }

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([14, 45, 22]);
    } catch {
      // Ignore vibration permission errors on browsers requiring gesture policies
    }
  }
}
