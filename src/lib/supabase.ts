import {createClient, type SupabaseClient} from '@supabase/supabase-js';
import {resolveApiUrl} from './api';

export const DEFAULT_SUPABASE_URL = 'https://umpxwgtlvvoqzmjivigo.supabase.co';

let clientInstance: SupabaseClient | null = null;
let initPromise: Promise<SupabaseClient | null> | null = null;
let resolvedConfigured = false;

function isUsableKey(key: string | undefined): key is string {
  return Boolean(
    key &&
      key.trim() !== '' &&
      key.trim() !== 'YOUR_SUPABASE_ANON_KEY' &&
      key.trim().length >= 20
  );
}

export function getSupabaseClient(): SupabaseClient | null {
  if (clientInstance) return clientInstance;

  const envUrl = (
    import.meta.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL
  ).trim();
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

  if (envUrl && isUsableKey(envKey)) {
    clientInstance = createClient(envUrl, envKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
    resolvedConfigured = true;
    return clientInstance;
  }

  return null;
}

export async function initSupabaseClient(): Promise<SupabaseClient | null> {
  const immediate = getSupabaseClient();
  if (immediate) return immediate;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const resp = await fetch(resolveApiUrl('/api/supabase/client-config'));
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        url?: string;
        anonKey?: string;
        configured?: boolean;
      };
      if (data.configured && data.url && isUsableKey(data.anonKey)) {
        clientInstance = createClient(data.url, data.anonKey, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
          },
        });
        resolvedConfigured = true;
        return clientInstance;
      }
    } catch {
      // Offline or unconfigured; guest/local IndexedDB mode handles all operations
    }
    return null;
  })();

  return initPromise;
}

export function isSupabaseConfigured(): boolean {
  return resolvedConfigured || Boolean(getSupabaseClient());
}
