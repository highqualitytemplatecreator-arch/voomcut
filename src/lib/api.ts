import {Capacitor} from '@capacitor/core';

let cachedBaseUrl: string | null = null;

/**
 * Resolves the optional VITE_API_BASE_URL environment variable for hosted backend calls.
 * Ensures Capacitor native builds route `/api/*` requests to the deployed HTTPS backend
 * instead of failing against local `capacitor://` or `file://` asset origins.
 */
export function getApiBaseUrl(): string {
  if (cachedBaseUrl !== null) return cachedBaseUrl;

  const raw = (import.meta.env.VITE_API_BASE_URL ?? '').trim();
  if (!raw) {
    cachedBaseUrl = '';
    return cachedBaseUrl;
  }

  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      cachedBaseUrl = parsed.toString().replace(/\/+$/, '');
      return cachedBaseUrl;
    }
  } catch {
    // Ignore invalid URL and fall back to relative paths
  }

  cachedBaseUrl = '';
  return cachedBaseUrl;
}

export function resolveApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  if (!base) {
    return normalizedPath;
  }
  return `${base}${normalizedPath}`;
}

export function isHostedApiConfigured(): boolean {
  return Boolean(getApiBaseUrl());
}

export async function apiFetch(
  path: string,
  init?: RequestInit
): Promise<Response> {
  const base = getApiBaseUrl();
  if (!base && Capacitor.isNativePlatform()) {
    throw new Error(
      'Hosted backend URL (VITE_API_BASE_URL) is not configured for mobile builds.'
    );
  }
  return fetch(resolveApiUrl(path), init);
}
