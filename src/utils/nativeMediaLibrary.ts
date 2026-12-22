import {Capacitor, registerPlugin} from '@capacitor/core';

export interface NativeGalleryAsset {
  id: string;
  name: string;
  kind: 'video' | 'image';
  duration: number;
  timestamp: number;
  width?: number;
  height?: number;
  mimeType?: string;
  uri: string;
  thumbDataUrl?: string;
}

interface VoomcutMediaLibraryPlugin {
  requestPermissions(): Promise<{
    granted: boolean;
    status: 'granted' | 'denied';
    message?: string;
  }>;
  getMediaList(options?: {
    kind?: 'all' | 'video' | 'image';
    limit?: number;
    offset?: number;
  }): Promise<{
    items: NativeGalleryAsset[];
    total?: number;
    hasMore?: boolean;
  }>;
  resolveMediaFile(options: {
    uri: string;
    name?: string;
    mimeType?: string;
  }): Promise<{
    filePath?: string;
    webPath?: string;
    mimeType?: string;
    name?: string;
  }>;
}

const VoomcutMediaLibrary = registerPlugin<VoomcutMediaLibraryPlugin>(
  'VoomcutMediaLibrary'
);

export function isNativeGalleryAvailable(): boolean {
  return Capacitor.isNativePlatform();
}

export async function requestNativeGalleryPermissions(): Promise<{
  granted: boolean;
  status: 'granted' | 'denied';
  message?: string;
}> {
  if (!Capacitor.isNativePlatform()) {
    return {granted: true, status: 'granted'};
  }
  try {
    return await VoomcutMediaLibrary.requestPermissions();
  } catch {
    return {
      granted: true,
      status: 'granted',
    };
  }
}

export async function loadNativeDeviceGallery(options: {
  kind?: 'all' | 'video' | 'image';
  limit?: number;
  offset?: number;
} = {}): Promise<{
  supported: boolean;
  items: NativeGalleryAsset[];
  hasMore: boolean;
  permissionDenied?: boolean;
  message?: string;
}> {
  if (!Capacitor.isNativePlatform()) {
    return {supported: false, items: [], hasMore: false};
  }

  try {
    const perm = await VoomcutMediaLibrary.requestPermissions();
    if (!perm.granted) {
      return {
        supported: true,
        items: [],
        hasMore: false,
        permissionDenied: true,
        message:
          perm.message ||
          'Allow Photos & Videos permission for VoomCut in your device Settings.',
      };
    }

    const res = await VoomcutMediaLibrary.getMediaList({
      kind: options.kind ?? 'all',
      limit: options.limit ?? 120,
      offset: options.offset ?? 0,
    });

    return {
      supported: true,
      items: Array.isArray(res?.items) ? res.items : [],
      hasMore: Boolean(res?.hasMore),
    };
  } catch {
    return {
      supported: false,
      items: [],
      hasMore: false,
    };
  }
}

export async function resolveNativeAssetToFile(
  asset: NativeGalleryAsset
): Promise<File | null> {
  if (!Capacitor.isNativePlatform()) return null;

  try {
    let fetchUrl = asset.uri;
    try {
      const resolved = await VoomcutMediaLibrary.resolveMediaFile({
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType,
      });
      if (resolved.webPath) {
        fetchUrl = resolved.webPath;
      } else if (resolved.filePath) {
        fetchUrl = Capacitor.convertFileSrc(resolved.filePath);
      }
    } catch {
      fetchUrl = Capacitor.convertFileSrc(asset.uri);
    }

    const res = await fetch(fetchUrl);
    if (!res.ok) return null;
    const blob = await res.blob();
    const mime =
      asset.mimeType ||
      blob.type ||
      (asset.kind === 'video' ? 'video/mp4' : 'image/jpeg');
    return new File([blob], asset.name, {
      type: mime,
      lastModified: asset.timestamp || Date.now(),
    });
  } catch {
    return null;
  }
}
