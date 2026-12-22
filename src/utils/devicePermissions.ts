import {Camera} from '@capacitor/camera';
import {Capacitor} from '@capacitor/core';
import {FilePicker} from '@capawesome/capacitor-file-picker';

export type DevicePermState = 'granted' | 'prompt' | 'denied' | 'unsupported';

export interface DevicePermissionSnapshot {
  photosVideos: DevicePermState;
  microphone: DevicePermState;
  camera: DevicePermState;
  storagePersisted: boolean;
}

const STORAGE_PROMPTED_KEY = 'voomcut_device_perms_prompted_v1';

export function isPhoneOrInstalledApp(): boolean {
  if (typeof window === 'undefined') return false;
  if (Capacitor.isNativePlatform()) return true;
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as unknown as {standalone?: boolean}).standalone === true;
  if (standalone) return true;
  const ua = (window.navigator?.userAgent || '').toLowerCase();
  return /android|iphone|ipad|ipod|mobile/.test(ua);
}

export function hasPromptedDevicePermissions(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(STORAGE_PROMPTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markDevicePermissionsPrompted(prompted = true): void {
  if (typeof window === 'undefined') return;
  try {
    if (prompted) {
      window.localStorage.setItem(STORAGE_PROMPTED_KEY, '1');
    } else {
      window.localStorage.removeItem(STORAGE_PROMPTED_KEY);
    }
  } catch {
    // ignore storage failures
  }
}

async function queryBrowserPermission(
  name: 'microphone' | 'camera'
): Promise<DevicePermState> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.permissions ||
    typeof navigator.permissions.query !== 'function'
  ) {
    return navigator?.mediaDevices ? 'prompt' : 'unsupported';
  }
  try {
    const res = await navigator.permissions.query({
      name: name as PermissionName,
    });
    if (res.state === 'granted') return 'granted';
    if (res.state === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return navigator?.mediaDevices ? 'prompt' : 'unsupported';
  }
}

export async function getDevicePermissionSnapshot(): Promise<DevicePermissionSnapshot> {
  let photosVideos: DevicePermState = 'granted';
  let microphone: DevicePermState = 'prompt';
  let camera: DevicePermState = 'prompt';
  let storagePersisted = false;

  if (typeof navigator !== 'undefined' && navigator.storage?.persisted) {
    try {
      storagePersisted = await navigator.storage.persisted();
    } catch {
      storagePersisted = false;
    }
  }

  if (Capacitor.isNativePlatform()) {
    try {
      const camPerms = await Camera.checkPermissions();
      photosVideos =
        camPerms.photos === 'granted' || camPerms.photos === 'limited'
          ? 'granted'
          : camPerms.photos === 'denied'
            ? 'denied'
            : 'prompt';
      camera =
        camPerms.camera === 'granted'
          ? 'granted'
          : camPerms.camera === 'denied'
            ? 'denied'
            : 'prompt';
    } catch {
      photosVideos = 'prompt';
      camera = 'prompt';
    }
    microphone = await queryBrowserPermission('microphone');
  } else {
    // Web & PWA install: file picker works directly; storage.persist keeps project media cached cleanly
    photosVideos =
      typeof document !== 'undefined' && typeof HTMLInputElement !== 'undefined'
        ? 'granted'
        : 'prompt';
    microphone = await queryBrowserPermission('microphone');
    camera = await queryBrowserPermission('camera');
  }

  return {
    photosVideos,
    microphone,
    camera,
    storagePersisted,
  };
}

export async function requestAllDevicePermissions(): Promise<DevicePermissionSnapshot> {
  if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
    try {
      await navigator.storage.persist();
    } catch {
      // Optional on browsers without persistent storage API
    }
  }

  if (Capacitor.isNativePlatform()) {
    try {
      await Camera.requestPermissions({permissions: ['photos', 'camera']});
    } catch {
      // Ignore native plugin rejection
    }

    const fp = FilePicker as unknown as {
      requestPermissions?: () => Promise<Record<string, string>>;
    };
    if (typeof fp.requestPermissions === 'function') {
      try {
        await fp.requestPermissions();
      } catch {
        // Optional on older Android/iOS OS builds
      }
    }
  }

  // Request Microphone + Camera stream cleanly in WebView / Mobile Browser so future Record / Capture / Extract work with zero prompt friction
  if (
    typeof navigator !== 'undefined' &&
    navigator.mediaDevices &&
    typeof navigator.mediaDevices.getUserMedia === 'function'
  ) {
    try {
      const avStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: true,
      });
      avStream.getTracks().forEach((t) => t.stop());
    } catch {
      // Fallback: request audio-only so at least voiceover & audio capture are unlocked if user has no camera or declined camera
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
        });
        audioStream.getTracks().forEach((t) => t.stop());
      } catch {
        // User denied or device unavailable; snapshot reflects actual state
      }
    }
  }

  markDevicePermissionsPrompted(true);
  return getDevicePermissionSnapshot();
}

export async function requestSingleDevicePermission(
  target: 'photosVideos' | 'microphone' | 'camera'
): Promise<DevicePermissionSnapshot> {
  if (target === 'photosVideos') {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      try {
        await navigator.storage.persist();
      } catch {
        // ignore
      }
    }
    if (Capacitor.isNativePlatform()) {
      try {
        await Camera.requestPermissions({permissions: ['photos']});
      } catch {
        // ignore
      }
      const fp = FilePicker as unknown as {
        requestPermissions?: () => Promise<Record<string, string>>;
      };
      if (typeof fp.requestPermissions === 'function') {
        try {
          await fp.requestPermissions();
        } catch {
          // ignore
        }
      }
    }
  } else if (target === 'microphone') {
    if (navigator?.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({audio: true});
        stream.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore
      }
    }
  } else if (target === 'camera') {
    if (Capacitor.isNativePlatform()) {
      try {
        await Camera.requestPermissions({permissions: ['camera']});
      } catch {
        // ignore
      }
    }
    if (navigator?.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({video: true});
        stream.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore
      }
    }
  }

  return getDevicePermissionSnapshot();
}

export function shouldAutoPromptDevicePermissions(): boolean {
  if (typeof window === 'undefined') return false;
  if (hasPromptedDevicePermissions()) return false;
  return isPhoneOrInstalledApp();
}
