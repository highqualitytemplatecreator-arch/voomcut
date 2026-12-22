import {MONETIZATION_ENABLED} from '../config/features';
import {apiFetch} from '../lib/api';
import {initSupabaseClient} from '../lib/supabase';

export type BillingPlan = 'monthly' | 'annual';

export interface VoomcutRevenueCatBridge {
  purchasePro: (plan: BillingPlan) => Promise<{
    purchased: boolean;
    cancelled?: boolean;
    error?: string;
  }>;
  restorePurchases: () => Promise<{
    restored: boolean;
    error?: string;
  }>;
}

declare global {
  interface Window {
    __VOOMCUT_REVENUECAT__?: VoomcutRevenueCatBridge;
  }
}

export function isMobileBillingAvailable(): boolean {
  if (!MONETIZATION_ENABLED) return false;
  if (typeof window === 'undefined') return false;
  return Boolean(window.__VOOMCUT_REVENUECAT__);
}

export async function getSupabaseAccessToken(): Promise<string | null> {
  const supabase = await initSupabaseClient();
  if (!supabase) return null;
  try {
    const {data} = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

export interface BillingCheckoutResult {
  started: boolean;
  verifiedPro?: boolean;
  configured?: boolean;
  redirectUrl?: string;
  sessionId?: string;
  error?: string;
}

export interface BillingVerifyResult {
  verified: boolean;
  isPro: boolean;
  configured?: boolean;
  message?: string;
  error?: string;
}

export async function verifyProEntitlement(
  source: 'stripe' | 'revenuecat' | 'restore',
  sessionId?: string
): Promise<BillingVerifyResult> {
  if (!MONETIZATION_ENABLED) {
    return {
      verified: false,
      isPro: false,
      configured: false,
      message: 'All VoomCut features are currently free with no subscription required.',
    };
  }
  const token = await getSupabaseAccessToken();
  if (!token) {
    return {
      verified: false,
      isPro: false,
      error: 'Please sign in to your VoomCut account and try again.',
    };
  }

  try {
    const resp = await apiFetch('/api/billing/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({source, sessionId}),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      verified?: boolean;
      isPro?: boolean;
      configured?: boolean;
      message?: string;
      error?: string;
    };

    if (!resp.ok) {
      return {
        verified: false,
        isPro: false,
        configured: data.configured,
        error: 'Unable to verify right now. Please try again later.',
      };
    }

    return {
      verified: Boolean(data.verified),
      isPro: Boolean(data.isPro),
      configured: data.configured ?? true,
      message: data.message,
      error: data.error ? 'Unable to verify right now. Please try again later.' : undefined,
    };
  } catch {
    return {
      verified: false,
      isPro: false,
      error: 'Unable to connect right now. Please try again.',
    };
  }
}

export async function startProCheckout(
  plan: BillingPlan
): Promise<BillingCheckoutResult> {
  if (!MONETIZATION_ENABLED) {
    return {
      started: false,
      configured: false,
      error: 'All VoomCut tools are currently free to use.',
    };
  }
  const token = await getSupabaseAccessToken();
  if (!token) {
    return {
      started: false,
      error: 'Please sign in first to continue.',
    };
  }

  // 1. Prefer native Capacitor RevenueCat bridge when present inside iOS/Android shell
  if (typeof window !== 'undefined' && window.__VOOMCUT_REVENUECAT__) {
    try {
      const nativeRes = await window.__VOOMCUT_REVENUECAT__.purchasePro(plan);
      if (nativeRes.cancelled) {
        return {started: false, error: 'Purchase was cancelled.'};
      }
      if (!nativeRes.purchased) {
        return {
          started: false,
          error: 'Could not complete right now. Please try again.',
        };
      }
      const verified = await verifyProEntitlement('revenuecat');
      return {
        started: true,
        verifiedPro: verified.verified && verified.isPro,
        configured: verified.configured,
        error: verified.error,
      };
    } catch {
      return {
        started: false,
        error: 'Something went wrong. Please try again.',
      };
    }
  }

  // 2. Web Stripe Checkout fallback via server endpoint
  const returnUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : undefined;

  try {
    const resp = await apiFetch('/api/billing/checkout', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({plan, returnUrl}),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      configured?: boolean;
      url?: string;
      sessionId?: string;
      error?: string;
    };

    if (!resp.ok || !data.url) {
      return {
        started: false,
        configured: data.configured ?? false,
        error: 'Checkout is unavailable right now. Please try again later.',
      };
    }

    return {
      started: true,
      configured: true,
      redirectUrl: data.url,
      sessionId: data.sessionId,
    };
  } catch {
    return {
      started: false,
      error: 'Unable to connect right now. Please try again.',
    };
  }
}

export async function restoreMobileOrCloudPurchases(): Promise<BillingVerifyResult> {
  if (!MONETIZATION_ENABLED) {
    return {
      verified: false,
      isPro: false,
      configured: false,
      message: 'All VoomCut features are currently free with no subscription required.',
    };
  }
  if (typeof window !== 'undefined' && window.__VOOMCUT_REVENUECAT__) {
    try {
      const nativeRestore =
        await window.__VOOMCUT_REVENUECAT__.restorePurchases();
      if (!nativeRestore.restored) {
        return {
          verified: false,
          isPro: false,
          error: 'No active subscription found to restore.',
        };
      }
      return verifyProEntitlement('revenuecat');
    } catch {
      return {
        verified: false,
        isPro: false,
        error: 'Unable to restore right now. Please try again.',
      };
    }
  }
  return verifyProEntitlement('restore');
}
