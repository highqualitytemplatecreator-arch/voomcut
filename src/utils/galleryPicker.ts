import {Camera, CameraResultType, CameraSource} from '@capacitor/camera';
import {Capacitor} from '@capacitor/core';
import {FilePicker} from '@capawesome/capacitor-file-picker';
import {
  type AspectRatio,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_TRANSFORM,
  type MediaAsset,
  type MediaKind,
  type TimelineClip,
  type TrackId,
  type VoomcutProject,
} from '../types/editor';
import {decodeAudioWaveform} from './audioEngine';
import {saveMediaBlob} from './db';
import {
  createBlankVideoProject,
  createPhotoStudioProject,
} from './templates';
import {getStockFileDuration} from './stockMediaLibrary';
import {generateId} from './timecode';
import {captureCrispVideoThumbnail} from './videoThumb';

export interface PickGalleryResult {
  files: File[];
  canceled: boolean;
  permissionDenied?: boolean;
  permissionMessage?: string;
}

export interface PickGalleryOptions {
  accept?: string;
  multiple?: boolean;
}

export interface MediaPermissionStatus {
  granted: boolean;
  status: 'granted' | 'denied' | 'prompt';
  message?: string;
}

export async function ensureMediaLibraryPermissions(): Promise<MediaPermissionStatus> {
  if (Capacitor.isNativePlatform()) {
    try {
      const current = await Camera.checkPermissions();
      const photosOk =
        current.photos === 'granted' || current.photos === 'limited';
      const cameraOk = current.camera === 'granted';

      if (!photosOk || !cameraOk) {
        const requested = await Camera.requestPermissions({
          permissions: ['photos', 'camera'],
        });
        const nextPhotosOk =
          requested.photos === 'granted' || requested.photos === 'limited';
        if (!nextPhotosOk) {
          return {
            granted: false,
            status: 'denied',
            message:
              'Photos & media access is denied. Enable Photos & Camera permissions for Voomcut in your device Settings.',
          };
        }
      }

      const fp = FilePicker as unknown as {
        checkPermissions?: () => Promise<Record<string, string>>;
        requestPermissions?: () => Promise<Record<string, string>>;
      };
      if (typeof fp.checkPermissions === 'function') {
        try {
          const fpPerm = await fp.checkPermissions();
          const fpValues = Object.values(fpPerm ?? {});
          if (
            fpValues.length > 0 &&
            fpValues.every((v) => v !== 'granted' && v !== 'limited') &&
            typeof fp.requestPermissions === 'function'
          ) {
            await fp.requestPermissions();
          }
        } catch {
          // Plugin permission query optional on older platforms
        }
      }

      return {granted: true, status: 'granted'};
    } catch {
      return {
        granted: true,
        status: 'prompt',
      };
    }
  }

  return {granted: true, status: 'granted'};
}

export async function ensureMicrophonePermission(): Promise<MediaPermissionStatus> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.permissions &&
    typeof navigator.permissions.query === 'function'
  ) {
    try {
      const res = await navigator.permissions.query({
        name: 'microphone' as PermissionName,
      });
      if (res.state === 'denied') {
        return {
          granted: false,
          status: 'denied',
          message:
            'Microphone access is blocked. Allow microphone access in browser or device settings to record voiceovers.',
        };
      }
    } catch {
      // Safari / WebView may not support permissions.query('microphone')
    }
  }

  if (
    typeof navigator !== 'undefined' &&
    navigator.mediaDevices &&
    typeof navigator.mediaDevices.getUserMedia === 'function'
  ) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      stream.getTracks().forEach((t) => t.stop());
      return {granted: true, status: 'granted'};
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Microphone permission was denied. Enable Microphone access for Voomcut in your device settings.'
          : 'Unable to access microphone on this device.';
      return {
        granted: false,
        status: 'denied',
        message: msg,
      };
    }
  }

  return {granted: true, status: 'granted'};
}

function isCancelError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? err.message.toLowerCase()
      : String(err ?? '').toLowerCase();
  return (
    msg.includes('cancel') ||
    msg.includes('aborted') ||
    msg.includes('dismissed') ||
    msg.includes('user did not')
  );
}

async function pickedUriToFile(
  uri: string,
  name: string,
  mimeType: string
): Promise<File | null> {
  try {
    const resolved =
      uri.startsWith('http://') ||
      uri.startsWith('https://') ||
      uri.startsWith('blob:') ||
      uri.startsWith('data:')
        ? uri
        : Capacitor.convertFileSrc(uri);
    const res = await fetch(resolved);
    if (!res.ok) return null;
    const blob = await res.blob();
    const finalType = mimeType || blob.type || 'application/octet-stream';
    return new File([blob], name, {
      type: finalType,
      lastModified: Date.now(),
    });
  } catch {
    return null;
  }
}

function openWebFileInput(
  accept: string,
  multiple: boolean
): Promise<PickGalleryResult> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    input.style.top = '-9999px';
    input.style.opacity = '0';
    document.body.appendChild(input);

    let settled = false;
    let focusTimer: number | null = null;

    const cleanup = () => {
      window.removeEventListener('focus', onWindowFocus);
      if (focusTimer !== null) {
        window.clearTimeout(focusTimer);
      }
      input.removeEventListener('change', onChange);
      input.removeEventListener('cancel', onCancel);
      if (input.parentNode) {
        input.parentNode.removeChild(input);
      }
    };

    const finish = (result: PickGalleryResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const onChange = () => {
      const selected = input.files ? Array.from(input.files) : [];
      finish({files: selected, canceled: selected.length === 0});
    };

    const onCancel = () => {
      finish({files: [], canceled: true});
    };

    const onWindowFocus = () => {
      if (focusTimer !== null) window.clearTimeout(focusTimer);
      focusTimer = window.setTimeout(() => {
        const selected = input.files ? Array.from(input.files) : [];
        if (selected.length > 0) {
          finish({files: selected, canceled: false});
        } else {
          finish({files: [], canceled: true});
        }
      }, 1200);
    };

    input.addEventListener('change', onChange);
    input.addEventListener('cancel', onCancel);
    window.addEventListener('focus', onWindowFocus, {once: true});

    // Synchronous trigger inside the user click gesture
    input.click();
  });
}

/**
 * Triggers the native device media gallery on Capacitor builds
 * (`@capawesome/capacitor-file-picker` for video+photo multi-select and
 * `@capacitor/camera` `pickImages` / `Photos` gallery fallback) or an
 * immediate multi-select `<input type="file">` dialog on web browsers.
 */
export async function pickGalleryMedia(
  options: PickGalleryOptions = {}
): Promise<PickGalleryResult> {
  const accept = options.accept ?? 'video/*,image/*';
  const multiple = options.multiple ?? true;

  if (Capacitor.isNativePlatform()) {
    const perm = await ensureMediaLibraryPermissions();
    if (!perm.granted && perm.status === 'denied') {
      return {
        files: [],
        canceled: true,
        permissionDenied: true,
        permissionMessage: perm.message,
      };
    }

    const wantsVideo = accept.includes('video');
    const wantsAudio = accept.includes('audio');

    if (wantsVideo || wantsAudio) {
      try {
        const res = await FilePicker.pickMedia({
          limit: multiple ? 0 : 1,
          readData: false,
        });
        const files: File[] = [];
        for (const item of res.files ?? []) {
          if (item.blob) {
            files.push(
              new File([item.blob], item.name, {
                type: item.mimeType || item.blob.type,
              })
            );
          } else if (item.path) {
            const converted = await pickedUriToFile(
              item.path,
              item.name,
              item.mimeType
            );
            if (converted) files.push(converted);
          }
        }
        return {files, canceled: files.length === 0};
      } catch (err) {
        if (isCancelError(err)) {
          return {files: [], canceled: true};
        }
      }
    }

    // Fallback or photos-only path via @capacitor/camera gallery picker
    try {
      if (multiple) {
        const gallery = await Camera.pickImages({
          limit: 0,
          correctOrientation: true,
        });
        const files: File[] = [];
        for (let i = 0; i < (gallery.photos?.length ?? 0); i++) {
          const p = gallery.photos[i];
          const uri = p.webPath || p.path;
          if (!uri) continue;
          const ext = (p.format || 'jpg').toLowerCase();
          const f = await pickedUriToFile(
            uri,
            `gallery_${Date.now()}_${i + 1}.${ext}`,
            `image/${ext === 'jpg' ? 'jpeg' : ext}`
          );
          if (f) files.push(f);
        }
        return {files, canceled: files.length === 0};
      }

      const photo = await Camera.getPhoto({
        source: CameraSource.Photos,
        resultType: CameraResultType.Uri,
        correctOrientation: true,
      });
      const uri = photo.webPath || photo.path;
      if (!uri) return {files: [], canceled: true};
      const ext = (photo.format || 'jpg').toLowerCase();
      const file = await pickedUriToFile(
        uri,
        `gallery_${Date.now()}.${ext}`,
        `image/${ext === 'jpg' ? 'jpeg' : ext}`
      );
      return file ? {files: [file], canceled: false} : {files: [], canceled: true};
    } catch (err) {
      if (isCancelError(err)) {
        return {files: [], canceled: true};
      }
    }
  }

  return openWebFileInput(accept, multiple);
}

function detectMediaKind(file: File): MediaKind {
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('audio/')) return 'audio';
  if (file.type.startsWith('image/')) return 'image';
  const name = file.name.toLowerCase();
  if (/\.(mp4|mov|m4v|webm|mkv|avi|3gp|ogv)$/.test(name)) return 'video';
  if (/\.(mp3|wav|m4a|aac|ogg|flac|opus)$/.test(name)) return 'audio';
  return 'image';
}

function stripExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '').trim() || 'Untitled Cut';
}

/**
 * Persists selected gallery files into IndexedDB and builds a ready-to-edit
 * VoomcutProject with sequential clips placed on the timeline.
 */
export async function buildProjectFromMediaFiles(
  files: File[],
  options: {
    aspectRatio?: AspectRatio;
    mode?: 'video' | 'photo';
    name?: string;
    addDefaultEnding?: boolean;
  } = {}
): Promise<VoomcutProject> {
  const mode = options.mode ?? 'video';
  const aspectRatio = options.aspectRatio ?? (mode === 'photo' ? '4:5' : '9:16');
  const firstBaseName = files[0] ? stripExtension(files[0].name) : undefined;
  const projectName = options.name || firstBaseName;

  const baseProject =
    mode === 'photo'
      ? createPhotoStudioProject(aspectRatio, projectName)
      : createBlankVideoProject(
          aspectRatio,
          projectName,
          options.addDefaultEnding ?? false
        );

  const importedAssets: MediaAsset[] = [];
  const timelineClips: TimelineClip[] = [];
  const trackEndMap: Record<TrackId, number> = {
    main: 0,
    overlay: 0,
    audio: 0,
    text: 0,
    fx: 0,
  };

  for (const file of files) {
    const id = generateId('media');
    await saveMediaBlob(id, file);
    const objUrl = URL.createObjectURL(file);

    const kind: MediaKind = detectMediaKind(file);

    let duration = getStockFileDuration(file) ?? 5;
    let thumbnailUrl: string | undefined;
    let width: number | undefined;
    let height: number | undefined;

    try {
      if (kind === 'image') {
        const img = new Image();
        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            img.onload = null;
            img.onerror = null;
            resolve();
          };
          const timer = window.setTimeout(finish, 4500);
          img.onload = () => {
            width = img.naturalWidth || undefined;
            height = img.naturalHeight || undefined;
            try {
              const c = document.createElement('canvas');
              c.width = 160;
              c.height = 90;
              const ctx = c.getContext('2d');
              ctx?.drawImage(img, 0, 0, 160, 90);
              thumbnailUrl = c.toDataURL('image/jpeg', 0.72);
            } catch {
              // Ignore thumbnail errors
            }
            finish();
          };
          img.onerror = finish;
          img.src = objUrl;
        });
      } else if (kind === 'video') {
        const probed = await captureCrispVideoThumbnail(objUrl, {
          maxEdge: 280,
          quality: 0.78,
        });
        duration = probed.duration;
        width = probed.width ?? width;
        height = probed.height ?? height;
        thumbnailUrl = probed.thumbnailUrl ?? thumbnailUrl;
      } else {
        const audio = new Audio();
        audio.preload = 'metadata';
        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            audio.onloadedmetadata = null;
            audio.onerror = null;
            audio.removeAttribute('src');
            resolve();
          };
          const timer = window.setTimeout(finish, 4000);
          audio.onloadedmetadata = () => {
            duration = Math.max(
              0.5,
              Number.isFinite(audio.duration) ? audio.duration : 8
            );
            finish();
          };
          audio.onerror = finish;
          audio.src = objUrl;
        });
      }

      let waveformPeaks: number[] | undefined;
      let silentGaps: {start: number; end: number}[] | undefined;
      let beatTimes: number[] | undefined;
      if (kind === 'video' || kind === 'audio') {
        const decoded = await decodeAudioWaveform(objUrl);
        if (decoded.peaks.length > 0) {
          waveformPeaks = decoded.peaks;
          silentGaps = decoded.silentGaps;
          beatTimes = decoded.beatTimes;
        }
      }

      const roundedDuration = Math.round(duration * 100) / 100;
      const asset: MediaAsset = {
        id,
        name: file.name,
        kind,
        duration: roundedDuration,
        width,
        height,
        fileSizeBytes: file.size,
        mimeType: file.type,
        thumbnailUrl,
        waveformPeaks,
        silentGaps,
        beatTimes,
      };
      importedAssets.push(asset);

      const targetTrack: TrackId = kind === 'audio' ? 'audio' : 'main';
      const startTime = Math.round(trackEndMap[targetTrack] * 100) / 100;
      trackEndMap[targetTrack] = startTime + roundedDuration;

      timelineClips.push({
        id: generateId('clip'),
        track: targetTrack,
        type: kind,
        name: file.name,
        mediaId: id,
        startTime,
        duration: roundedDuration,
        sourceStart: 0,
        sourceDuration: roundedDuration,
        speed: 1,
        volume: 1,
        muted: false,
        transform: {...DEFAULT_TRANSFORM},
        adjustments: {...DEFAULT_ADJUSTMENTS},
        keyframes: [],
      });
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  }

  return {
    ...baseProject,
    thumbnailUrl: importedAssets.find((a) => a.thumbnailUrl)?.thumbnailUrl,
    mediaLibrary: importedAssets,
    clips: timelineClips,
  };
}
