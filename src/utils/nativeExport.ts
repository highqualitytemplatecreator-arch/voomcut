import {Capacitor} from '@capacitor/core';
import {Directory, Filesystem} from '@capacitor/filesystem';
import {Share} from '@capacitor/share';
import type {
  AspectRatio,
  ExportFps,
  ExportResolution,
  TimelineClip,
} from '../types/editor';

export interface NativeVideoExportRequest {
  projectName: string;
  aspectRatio: AspectRatio;
  resolution: ExportResolution;
  fps: ExportFps;
  clips: TimelineClip[];
  totalDuration: number;
  onProgress?: (pct: number) => void;
}

export interface NativeVideoExportResult {
  uri?: string;
  filename: string;
  engineLabel: string;
}

export type NativeVideoExportHandler = (
  request: NativeVideoExportRequest
) => Promise<NativeVideoExportResult | null>;

let registeredNativeExporter: NativeVideoExportHandler | null = null;

/**
 * Registers a native Capacitor plugin exporter (AVFoundation on iOS / MediaCodec-FFmpeg on Android).
 */
export function registerNativeVideoExportHook(
  handler: NativeVideoExportHandler | null
): void {
  registeredNativeExporter = handler;
}

function getGlobalNativeHook(): NativeVideoExportHandler | null {
  if (registeredNativeExporter) return registeredNativeExporter;
  if (typeof window !== 'undefined') {
    const winHook = (
      window as unknown as {
        __VOOMCUT_NATIVE_EXPORT__?: NativeVideoExportHandler;
      }
    ).__VOOMCUT_NATIVE_EXPORT__;
    if (typeof winHook === 'function') return winHook;
  }
  return null;
}

export function hasNativeVideoExporter(): boolean {
  return Capacitor.isNativePlatform() && Boolean(getGlobalNativeHook());
}

export async function runNativeVideoExport(
  request: NativeVideoExportRequest
): Promise<NativeVideoExportResult | null> {
  const hook = getGlobalNativeHook();
  if (!hook) return null;
  return hook(request);
}

function blobToBase64Data(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function saveAndShareExport(
  blob: Blob,
  filename: string
): Promise<'shared' | 'downloaded'> {
  if (Capacitor.isNativePlatform()) {
    try {
      const base64Data = await blobToBase64Data(blob);
      const written = await Filesystem.writeFile({
        path: filename,
        data: base64Data,
        directory: Directory.Cache,
      });

      await Share.share({
        title: filename,
        text: 'Exported with Voomcut Studio',
        url: written.uri,
        dialogTitle: 'Save or Share Voomcut Export',
      });
      return 'shared';
    } catch (err) {
      console.warn('[Voomcut Native Export fallback]', err);
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
