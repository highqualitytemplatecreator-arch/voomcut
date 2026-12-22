import type {User} from '@supabase/supabase-js';
import {apiFetch} from '../lib/api';
import {initSupabaseClient} from '../lib/supabase';
import {
  type AnalyticsRegion,
  type AudioCheckResult,
  type CloudSpace,
  type CloudSpaceItem,
  type CreatorApplication,
  type CreatorNotification,
  type CreatorPrivacySettings,
  type CreatorProfile,
  type CreatorXpLog,
  DEFAULT_VOOMCUT_APP_SETTINGS,
  normalizeCreatorPrivacy,
  type NotificationCategory,
  type NotificationChannel,
  type PayoutRequest,
  type ProfileGender,
  type ProfileSocialLinks,
  type PublishedTemplate,
  type SupportMessage,
  type SupportTicket,
  type TemplateAdvancedOptions,
  type TemplateComment,
  type TemplateDailyEvent,
  type TemplateReport,
  type VoomcutAdBanner,
  type VoomcutAppSettings,
  type VoomcutPreferences,
  type VoomcutProject,
  type VoomcutTask,
} from '../types/editor';

import {sanitizeSocialLinks} from './socialLinks';

const STORAGE_BUCKET = 'voomcut-templates';
const TEMPLATE_MEDIA_BUCKET = 'template-media';

export function maskAccountForDisplay(rawAccount: string): string {
  const trimmed = rawAccount.trim();
  if (!trimmed) return 'Account';
  if (trimmed.includes('@')) {
    const [local, domain] = trimmed.split('@');
    const prefix = local.slice(0, Math.min(2, local.length));
    return `${prefix}***@${domain}`;
  }
  if (trimmed.length <= 4) return '****';
  return `•••• ${trimmed.slice(-4)}`;
}

export function detectAnalyticsRegion(): Exclude<AnalyticsRegion, 'All'> {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (
      tz.startsWith('America/') ||
      tz.startsWith('US/') ||
      tz.startsWith('Canada/')
    ) {
      return 'North America';
    }
    if (tz.startsWith('Europe/') || tz.startsWith('Atlantic/')) {
      return 'Europe';
    }
    return 'Asia-Pacific';
  } catch {
    return 'North America';
  }
}

function sanitizeSafeHttpUrl(rawUrl: unknown): string | undefined {
  if (typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length < 2) return null;
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch?.[1] || 'image/jpeg';
    const bstr = atob(parts[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    return new Blob([u8arr], {type: mime});
  } catch {
    return null;
  }
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName?: string
): Promise<{user: User | null; needsConfirmation: boolean; error?: string}> {
  const supabase = await initSupabaseClient();
  if (!supabase) {
    return {
      user: null,
      needsConfirmation: false,
      error:
        'Supabase key is not configured yet. Continuing in local workspace mode.',
    };
  }
  const {data, error} = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: {
        display_name: displayName?.trim() || email.split('@')[0] || 'Voomcut Creator',
      },
    },
  });
  if (error) {
    return {
      user: null,
      needsConfirmation: false,
      error: 'Unable to create your account right now. Check your details and try again.',
    };
  }
  return {
    user: data.user,
    needsConfirmation: Boolean(data.user && !data.session),
  };
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<{user: User | null; error?: string}> {
  const supabase = await initSupabaseClient();
  if (!supabase) {
    return {
      user: null,
      error:
        'Cloud sign-in is unavailable offline. Continuing in local workspace mode.',
    };
  }
  const {data, error} = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) {
    return {
      user: null,
      error: 'Invalid email or password. Please check your credentials and try again.',
    };
  }
  return {user: data.user};
}

export async function signOutUser(): Promise<void> {
  const supabase = await initSupabaseClient();
  if (!supabase) return;
  await supabase.auth.signOut().catch(() => {});
}

export async function updateUserPassword(
  newPassword: string
): Promise<{error?: string}> {
  const supabase = await initSupabaseClient();
  if (!supabase) {
    return {error: 'network unstable please try again later.'};
  }
  const {error} = await supabase.auth.updateUser({password: newPassword});
  if (error) {
    return {error: 'network unstable please try again later.'};
  }
  return {};
}

export async function updateUserEmail(
  newEmail: string
): Promise<{error?: string}> {
  const supabase = await initSupabaseClient();
  if (!supabase) {
    return {error: 'network unstable please try again later.'};
  }
  try {
    const {error} = await supabase.auth.updateUser({email: newEmail.trim()});
    if (error) {
      return {error: 'network unstable please try again later.'};
    }
    return {};
  } catch {
    return {error: 'network unstable please try again later.'};
  }
}

export async function sendPasswordResetEmail(
  email: string
): Promise<{error?: string}> {
  const supabase = await initSupabaseClient();
  if (!supabase) {
    return {error: 'network unstable please try again later.'};
  }
  try {
    const {error} = await supabase.auth.resetPasswordForEmail(email.trim());
    if (error) {
      return {error: 'network unstable please try again later.'};
    }
    return {};
  } catch {
    return {error: 'network unstable please try again later.'};
  }
}

export async function uploadProfileAvatarBlob(
  userId: string,
  blob: Blob,
  ext = 'jpg'
): Promise<string | null> {
  const safeId = (userId || 'guest').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  const path = `avatars/${safeId}-${Date.now()}.${ext}`;
  return uploadTemplateMediaBlob(path, blob, blob.type || 'image/jpeg');
}

export async function deleteCurrentAccount(): Promise<{
  deleted: boolean;
  error?: string;
}> {
  const supabase = await initSupabaseClient();
  if (!supabase) {
    return {deleted: true};
  }
  try {
    const {data} = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) {
      const resp = await apiFetch('/api/account/delete', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (!resp.ok) {
        const errBody = (await resp.json().catch(() => ({}))) as {
          error?: string;
        };
        return {
          deleted: false,
          error: errBody.error || 'Unable to delete cloud account.',
        };
      }
    }
    await supabase.auth.signOut().catch(() => {});
    return {deleted: true};
  } catch {
    return {deleted: false, error: 'Network error while deleting account.'};
  }
}

export function mapProfileRow(
  row: Record<string, unknown>,
  fallbackEmail?: string
): CreatorProfile {
  const isCreator = Boolean(row.is_creator);
  const rawHandle =
    (typeof row.username === 'string' && row.username) ||
    (typeof row.handle === 'string' && row.handle) ||
    (fallbackEmail ? `@${fallbackEmail.split('@')[0]}` : '@voomcut.creator');
  const normalizedHandle = rawHandle.startsWith('@')
    ? rawHandle
    : `@${rawHandle}`;
  const appliedAt =
    typeof row.applied_at === 'number'
      ? row.applied_at
      : typeof row.applied_at === 'string' && row.applied_at
        ? Date.parse(row.applied_at) || undefined
        : undefined;
  const creatorStatus: CreatorProfile['creatorStatus'] = isCreator
    ? 'verified'
    : row.creator_status === 'applied' || Boolean(appliedAt)
      ? 'applied'
      : 'standard';
  const rawAccountStatus =
    typeof row.account_status === 'string'
      ? row.account_status.toLowerCase().trim()
      : 'active';
  const accountStatus: CreatorProfile['accountStatus'] =
    rawAccountStatus === 'suspended' ? 'suspended' : 'active';
  const moderationNote =
    typeof row.moderation_note === 'string' && row.moderation_note.trim()
      ? row.moderation_note.trim()
      : undefined;

  const rawPrefs =
    row.preferences && typeof row.preferences === 'object'
      ? (row.preferences as Record<string, unknown>)
      : null;
  const rawGender =
    typeof row.gender === 'string'
      ? row.gender
      : typeof rawPrefs?.gender === 'string'
        ? rawPrefs.gender
        : 'unspecified';
  const gender: ProfileGender =
    rawGender === 'male' || rawGender === 'female' ? rawGender : 'unspecified';
  const rawSocial = sanitizeSocialLinks(
    row.social_links ?? rawPrefs?.socialLinks
  );
  const rawPreliscoUrl =
    typeof row.prelisco_url === 'string' && row.prelisco_url.trim()
      ? row.prelisco_url.trim()
      : undefined;
  const socialLinks: ProfileSocialLinks | undefined = rawPreliscoUrl
    ? {
        ...(rawSocial ?? {}),
        prelisco: rawSocial?.prelisco ?? {
          handle: `@${rawPreliscoUrl.split('/').filter(Boolean).pop()?.replace(/^@+/, '') || 'prelisco'}`,
          url: rawPreliscoUrl,
          displayOnProfile:
            typeof row.display_prelisco === 'boolean'
              ? row.display_prelisco
              : true,
          linkedAt: Date.now(),
        },
      }
    : rawSocial;
  const cleanAvatarUrl =
    typeof row.avatar_url === 'string' &&
    row.avatar_url &&
    !row.avatar_url.startsWith('blob:')
      ? row.avatar_url
      : undefined;
  const rawCover =
    typeof row.cover_url === 'string' && row.cover_url
      ? row.cover_url
      : typeof rawPrefs?.coverUrl === 'string' && rawPrefs.coverUrl
        ? rawPrefs.coverUrl
        : '';
  const cleanCoverUrl =
    rawCover && !rawCover.startsWith('blob:') ? rawCover : undefined;

  return {
    id: String(row.id || ''),
    email: typeof row.email === 'string' ? row.email : fallbackEmail,
    displayName: String(
      row.display_name ||
        (typeof row.nickname === 'string' && row.nickname) ||
        (fallbackEmail ? fallbackEmail.split('@')[0] : 'Voomcut Creator')
    ),
    handle: normalizedHandle,
    bio: typeof row.bio === 'string' ? row.bio : '',
    gender,
    socialLinks,
    deactivated: Boolean(row.deactivated ?? rawPrefs?.deactivated),
    avatarUrl: cleanAvatarUrl,
    coverUrl: cleanCoverUrl,
    isPro: Boolean(row.is_pro),
    isCreator,
    creatorStatus,
    accountStatus,
    moderationNote,
    creatorLevel: Math.max(1, Number(row.creator_level) || 1),
    creatorXp: Math.max(0, Number(row.creator_xp) || 0),
    followingCount: Math.max(0, Number(row.following_count) || 0),
    followersCount: Math.max(0, Number(row.followers_count) || 0),
    likesCount: Math.max(0, Number(row.likes_count) || 0),
    views30d: Math.max(0, Number(row.views_30d) || 0),
    uses30d: Math.max(0, Number(row.uses_30d) || 0),
    rewardsUsd30d: Math.max(0, Number(row.rewards_30d_usd) || 0),
    specialty: typeof row.specialty === 'string' ? row.specialty : undefined,
    portfolioUrl:
      typeof row.portfolio_url === 'string' ? row.portfolio_url : undefined,
    appliedAt,
    lastSyncedAt: Date.now(),
  };
}

export async function fetchOrCreateCloudProfile(
  user: User
): Promise<{
  profile: CreatorProfile;
  remotePreferences?: Partial<VoomcutPreferences>;
} | null> {
  const supabase = await initSupabaseClient();
  if (!supabase) return null;

  try {
    const {data, error} = await supabase
      .from('voomcut_profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (error) {
      return null;
    }

    if (data) {
      const row = data as Record<string, unknown>;
      return {
        profile: mapProfileRow(row, user.email),
        remotePreferences:
          row.preferences && typeof row.preferences === 'object'
            ? (row.preferences as Partial<VoomcutPreferences>)
            : undefined,
      };
    }

    const defaultName =
      (user.user_metadata?.display_name as string | undefined) ||
      user.email?.split('@')[0] ||
      'Voomcut Creator';

    const freshRow = {
      id: user.id,
      display_name: defaultName,
      avatar_url: null,
      is_pro: false,
      is_creator: false,
      creator_level: 1,
      creator_xp: 0,
      followers_count: 0,
      views_30d: 0,
      uses_30d: 0,
      rewards_30d_usd: 0,
    };

    const {data: inserted} = await supabase
      .from('voomcut_profiles')
      .upsert(freshRow, {onConflict: 'id'})
      .select('*')
      .maybeSingle();

    if (inserted) {
      return {
        profile: mapProfileRow(inserted as Record<string, unknown>, user.email),
      };
    }
    return {profile: mapProfileRow(freshRow, user.email)};
  } catch {
    return null;
  }
}

export async function updateCloudProfile(
  userId: string,
  profile: CreatorProfile,
  preferences?: VoomcutPreferences
): Promise<boolean> {
  const supabase = await initSupabaseClient();
  if (!supabase) return false;
  const safeAvatarUrl =
    profile.avatarUrl && !profile.avatarUrl.startsWith('blob:')
      ? profile.avatarUrl
      : null;
  const safeCoverUrl =
    profile.coverUrl && !profile.coverUrl.startsWith('blob:')
      ? profile.coverUrl
      : null;
  const preliscoLink = profile.socialLinks?.prelisco;

  const basePayload = {
    id: userId,
    display_name: profile.displayName,
    avatar_url: safeAvatarUrl,
    is_pro: profile.isPro,
    is_creator: Boolean(profile.isCreator),
    creator_level: profile.creatorLevel,
    creator_xp: profile.creatorXp,
    followers_count: profile.followersCount,
    views_30d: profile.views30d,
    uses_30d: profile.uses30d,
    rewards_30d_usd: profile.rewardsUsd30d,
  };
  const mergedPreferences = preferences
    ? {
        ...preferences,
        gender: profile.gender ?? 'unspecified',
        socialLinks: profile.socialLinks ?? undefined,
        coverUrl: safeCoverUrl ?? undefined,
        deactivated: Boolean(profile.deactivated),
      }
    : undefined;
  const extendedPayload = {
    ...basePayload,
    username: profile.handle,
    handle: profile.handle,
    bio: profile.bio,
    gender: profile.gender ?? 'unspecified',
    cover_url: safeCoverUrl,
    prelisco_url: preliscoLink?.url ?? null,
    display_prelisco: Boolean(preliscoLink?.displayOnProfile ?? false),
    social_links: profile.socialLinks ?? {},
    deactivated: Boolean(profile.deactivated),
    creator_status: profile.creatorStatus,
    specialty: profile.specialty ?? null,
    portfolio_url: profile.portfolioUrl ?? null,
    applied_at: profile.appliedAt ?? null,
    following_count: profile.followingCount,
    likes_count: profile.likesCount,
    ...(mergedPreferences ? {preferences: mergedPreferences} : {}),
  };
  const midPayload = {
    ...basePayload,
    username: profile.handle,
    handle: profile.handle,
    bio: profile.bio,
    creator_status: profile.creatorStatus,
    specialty: profile.specialty ?? null,
    portfolio_url: profile.portfolioUrl ?? null,
    applied_at: profile.appliedAt ?? null,
    following_count: profile.followingCount,
    likes_count: profile.likesCount,
    ...(mergedPreferences ? {preferences: mergedPreferences} : {}),
  };

  try {
    const {error} = await supabase
      .from('voomcut_profiles')
      .upsert(extendedPayload, {onConflict: 'id'});
    if (!error) return true;

    // Fallback when dedicated cover_url/prelisco_url/gender/social_links columns aren't provisioned yet
    const {error: midError} = await supabase
      .from('voomcut_profiles')
      .upsert(midPayload, {onConflict: 'id'});
    if (!midError) return true;

    // Fallback to base columns if remote table schema omits optional columns
    const {error: baseError} = await supabase
      .from('voomcut_profiles')
      .upsert(basePayload, {onConflict: 'id'});
    return !baseError;
  } catch {
    return false;
  }
}

export interface PublicCreatorSnapshot {
  id: string;
  displayName: string;
  handle: string;
  bio: string;
  avatarUrl?: string;
  isPro: boolean;
  isCreator: boolean;
  creatorLevel: number;
  followingCount: number;
  followersCount: number;
  likesCount: number;
  socialLinks?: ProfileSocialLinks;
  privacy: CreatorPrivacySettings;
}

/**
 * Fetches ONLY public-facing profile fields and sanitized privacy flags for another creator.
 * Private fields (email, views_30d, uses_30d, rewards_30d_usd, creator_xp, blocked users,
 * favorites, likes history, following handles, drafts, inspiration notes) are never returned.
 */
export async function fetchPublicCreatorSnapshot(
  creatorId?: string,
  handle?: string
): Promise<PublicCreatorSnapshot | null> {
  const supabase = await initSupabaseClient();
  if (!supabase) return null;
  const cleanHandle = (handle || '').replace(/^@+/, '').trim().toLowerCase();
  if (!creatorId && !cleanHandle) return null;

  try {
    let query = supabase
      .from('voomcut_profiles')
      .select(
        'id, display_name, handle, username, bio, avatar_url, social_links, is_pro, is_creator, creator_level, followers_count, following_count, likes_count, preferences'
      )
      .limit(1);

    if (creatorId) {
      query = query.eq('id', creatorId);
    } else {
      query = query.or(
        `handle.ilike.@${cleanHandle},handle.ilike.${cleanHandle},username.ilike.@${cleanHandle},username.ilike.${cleanHandle}`
      );
    }

    const {data, error} = await query.maybeSingle();
    if (error || !data) return null;

    const row = data as Record<string, unknown>;
    const rawPrefs =
      row.preferences && typeof row.preferences === 'object'
        ? (row.preferences as Record<string, unknown>)
        : null;
    const rawPrivacy =
      rawPrefs?.privacy && typeof rawPrefs.privacy === 'object'
        ? (rawPrefs.privacy as Partial<CreatorPrivacySettings>)
        : null;
    const privacy = normalizeCreatorPrivacy(rawPrivacy);
    const rawLinks = sanitizeSocialLinks(
      row.social_links ?? rawPrefs?.socialLinks
    );
    const publicLinks: ProfileSocialLinks | undefined = rawLinks
      ? (Object.fromEntries(
          Object.entries(rawLinks).filter(([, v]) => Boolean(v?.displayOnProfile))
        ) as ProfileSocialLinks)
      : undefined;

    const rawHandle =
      (typeof row.handle === 'string' && row.handle.trim()) ||
      (typeof row.username === 'string' && row.username.trim()) ||
      cleanHandle ||
      'voomcut.creator';

    return {
      id: String(row.id || creatorId || ''),
      displayName: String(row.display_name || rawHandle.replace(/^@+/, '')),
      handle: rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`,
      bio: typeof row.bio === 'string' ? row.bio : '',
      avatarUrl:
        typeof row.avatar_url === 'string' && row.avatar_url
          ? row.avatar_url
          : undefined,
      isPro: Boolean(row.is_pro),
      isCreator: Boolean(row.is_creator),
      creatorLevel: Math.max(1, Number(row.creator_level) || 1),
      followingCount: privacy.showFollowingList
        ? Math.max(0, Number(row.following_count) || 0)
        : 0,
      followersCount: Math.max(0, Number(row.followers_count) || 0),
      likesCount: privacy.showLikesOnProfile
        ? Math.max(0, Number(row.likes_count) || 0)
        : 0,
      socialLinks:
        publicLinks && Object.keys(publicLinks).length > 0
          ? publicLinks
          : undefined,
      privacy,
    };
  } catch {
    return null;
  }
}

export async function submitCreatorApplication(
  userId: string | null,
  application: CreatorApplication
): Promise<{synced: boolean; error?: string}> {
  const supabase = await initSupabaseClient();
  if (!supabase) return {synced: false};
  const nextStatus =
    application.status === 'approved' ? 'approved' : 'pending';
  try {
    const {error} = await supabase.from('voomcut_creator_applications').insert({
      id: application.id || `capp_${Date.now()}`,
      user_id: userId,
      display_name: application.displayName.trim(),
      handle: application.handle.trim(),
      specialty: application.specialty,
      portfolio_url: application.portfolioUrl?.trim() || null,
      bio: application.bio.trim(),
      status: nextStatus,
      created_at: application.createdAt,
    });
    if (error) {
      return {synced: false, error: error.message};
    }

    // Explicitly keep is_creator = false on profile until manual approval
    if (userId && nextStatus === 'pending') {
      await supabase
        .from('voomcut_profiles')
        .update({
          is_creator: false,
          creator_status: 'applied',
          specialty: application.specialty,
          portfolio_url: application.portfolioUrl?.trim() || null,
          applied_at: application.createdAt,
        })
        .eq('id', userId)
        .eq('is_creator', false);
    }

    return {synced: true};
  } catch {
    return {synced: false};
  }
}

export async function uploadFileToVoomcutBucket(
  path: string,
  blob: Blob,
  contentType = 'image/jpeg'
): Promise<string | null> {
  const supabase = await initSupabaseClient();
  if (!supabase) return null;
  try {
    const {error} = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(path, blob, {upsert: true, contentType});
    if (error) return null;
    const {data} = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
    return data?.publicUrl || null;
  } catch {
    return null;
  }
}

export async function uploadTemplateMediaBlob(
  path: string,
  blob: Blob,
  contentType?: string
): Promise<string | null> {
  const supabase = await initSupabaseClient();
  if (!supabase) return null;
  const resolvedType = contentType || blob.type || 'application/octet-stream';
  try {
    const primary = await supabase.storage
      .from(TEMPLATE_MEDIA_BUCKET)
      .upload(path, blob, {upsert: true, contentType: resolvedType});
    if (!primary.error) {
      const {data} = supabase.storage
        .from(TEMPLATE_MEDIA_BUCKET)
        .getPublicUrl(path);
      if (data?.publicUrl) return data.publicUrl;
    }
    const fallback = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(path, blob, {upsert: true, contentType: resolvedType});
    if (!fallback.error) {
      const {data} = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
      if (data?.publicUrl) return data.publicUrl;
    }
    return null;
  } catch {
    return null;
  }
}

const SHARED_EXPORTS_BUCKET = 'shared_exports';

export interface SharedExportUploadParams {
  blob: Blob;
  ext: string;
  templateId: string;
  templateTitle: string;
  creatorHandle: string;
  durationSec: number;
  aspectRatio: string;
}

/**
 * Uploads a rendered VoomCut video to a public Supabase Storage path so Prelisco
 * can load it immediately via Studio Preview deep-link parameters.
 * Falls back cleanly across buckets and never throws raw Supabase errors.
 */
export async function uploadSharedExportForPrelisco(
  params: SharedExportUploadParams
): Promise<string | null> {
  const supabase = await initSupabaseClient();
  if (!supabase) return null;

  const safeTplId = (params.templateId || 'template')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .slice(0, 36);
  const safeExt = (params.ext || 'mp4')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
  const rand = Math.random().toString(36).slice(2, 8);
  const objectPath = `shared_exports/${Date.now()}-${safeTplId}-${rand}.${safeExt}`;
  const contentType =
    params.blob.type || (safeExt === 'webm' ? 'video/webm' : 'video/mp4');

  const bucketCandidates = [
    {bucket: SHARED_EXPORTS_BUCKET, path: `${Date.now()}-${safeTplId}-${rand}.${safeExt}`},
    {bucket: TEMPLATE_MEDIA_BUCKET, path: objectPath},
    {bucket: STORAGE_BUCKET, path: objectPath},
  ];

  const withTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T | null> =>
    new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), ms);
      promise
        .then((val) => {
          clearTimeout(timer);
          resolve(val);
        })
        .catch(() => {
          clearTimeout(timer);
          resolve(null);
        });
    });

  let publicUrl: string | null = null;
  const startedAt = Date.now();

  for (const candidate of bucketCandidates) {
    // Keep total upload attempt well under 7s so export handoff never stalls
    const remainingMs = 7000 - (Date.now() - startedAt);
    if (remainingMs < 800) break;
    try {
      const uploadRes = await withTimeout(
        supabase.storage.from(candidate.bucket).upload(candidate.path, params.blob, {
          upsert: true,
          contentType,
          cacheControl: '3600',
        }),
        Math.min(3500, remainingMs)
      );
      if (uploadRes && !uploadRes.error) {
        const {data} = supabase.storage
          .from(candidate.bucket)
          .getPublicUrl(candidate.path);
        if (data?.publicUrl) {
          publicUrl = data.publicUrl;
          break;
        }
      }
    } catch {
      // Try next bucket candidate silently
    }
  }

  if (!publicUrl) return null;

  // Fire-and-forget handoff record in shared_exports table so it never blocks navigation
  void Promise.resolve(
    supabase.from('shared_exports').insert({
      video_url: publicUrl,
      template_id: params.templateId,
      template_title: params.templateTitle,
      creator_handle: params.creatorHandle,
      duration_sec: Math.round(params.durationSec),
      aspect_ratio: params.aspectRatio,
      source: 'voomcut',
      created_at: new Date().toISOString(),
    })
  ).catch(() => {
    // Table is optional — publicUrl is already ready for Prelisco
  });

  return publicUrl;
}

export async function fetchCloudProjects(
  userId: string
): Promise<VoomcutProject[]> {
  const supabase = await initSupabaseClient();
  if (!supabase) return [];
  try {
    const {data, error} = await supabase
      .from('voomcut_projects')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', {ascending: false});

    if (error || !Array.isArray(data)) return [];
    return data.map((row: Record<string, unknown>) => {
      const payload =
        (row.project_data as Partial<VoomcutProject> | undefined) ?? {};
      return {
        id: String(row.id || payload.id || ''),
        name: String(row.name || payload.name || 'Untitled Project'),
        mode: row.mode === 'photo' || payload.mode === 'photo' ? 'photo' : 'video',
        aspectRatio: (row.aspect_ratio ||
          payload.aspectRatio ||
          '16:9') as VoomcutProject['aspectRatio'],
        resolution: (row.resolution ||
          payload.resolution ||
          '1080p') as VoomcutProject['resolution'],
        fps: (Number(row.fps || payload.fps) || 60) as VoomcutProject['fps'],
        clips: Array.isArray(row.clips)
          ? (row.clips as VoomcutProject['clips'])
          : Array.isArray(payload.clips)
            ? payload.clips
            : [],
        mediaLibrary: Array.isArray(row.media_library)
          ? (row.media_library as VoomcutProject['mediaLibrary'])
          : Array.isArray(payload.mediaLibrary)
            ? payload.mediaLibrary
            : [],
        canvasFrame:
          (row.canvas_frame as VoomcutProject['canvasFrame']) ??
          payload.canvasFrame,
        trackSettings:
          (row.track_settings as VoomcutProject['trackSettings']) ??
          payload.trackSettings,
        thumbnailUrl:
          typeof row.thumbnail_url === 'string'
            ? row.thumbnail_url
            : payload.thumbnailUrl,
        updatedAt:
          typeof row.updated_at === 'number'
            ? row.updated_at
            : Date.parse(String(row.updated_at || '')) || Date.now(),
      };
    });
  } catch {
    return [];
  }
}

export async function upsertCloudProject(
  userId: string,
  project: VoomcutProject
): Promise<boolean> {
  const supabase = await initSupabaseClient();
  if (!supabase) return false;
  try {
    const {error} = await supabase.from('voomcut_projects').upsert(
      {
        id: project.id,
        user_id: userId,
        name: project.name,
        mode: project.mode,
        aspect_ratio: project.aspectRatio,
        resolution: project.resolution,
        fps: project.fps,
        clips: project.clips,
        media_library: project.mediaLibrary,
        canvas_frame: project.canvasFrame ?? null,
        track_settings: project.trackSettings ?? null,
        thumbnail_url:
          project.thumbnailUrl && !project.thumbnailUrl.startsWith('blob:')
            ? project.thumbnailUrl
            : null,
        updated_at: project.updatedAt,
      },
      {onConflict: 'id'}
    );
    return !error;
  } catch {
    return false;
  }
}

export async function deleteCloudProject(
  userId: string,
  projectId: string
): Promise<boolean> {
  const supabase = await initSupabaseClient();
  if (!supabase) return false;
  try {
    const {error} = await supabase
      .from('voomcut_projects')
      .delete()
      .eq('id', projectId)
      .eq('user_id', userId);
    return !error;
  } catch {
    return false;
  }
}

export async function fetchCloudTemplates(): Promise<PublishedTemplate[]> {
  const supabase = await initSupabaseClient();
  if (!supabase) return [];
  try {
    const {data, error} = await supabase
      .from('voomcut_templates')
      .select('*')
      .order('published_at', {ascending: false});
    if (error || !Array.isArray(data)) return [];

    return data.map((row: Record<string, unknown>) => {
      const snapshot = (row.project_snapshot ?? {}) as VoomcutProject & {
        templateMeta?: {
          hashtags?: string[];
          taskId?: string;
          clipCount?: number;
          clip_count?: number;
          editableClipIds?: string[];
          lockedClipIds?: string[];
          audioInfo?: {tracksCount: number; trackNames: string[]};
          creatorName?: string;
          creatorHandle?: string;
          creatorAvatarUrl?: string;
          creatorPreliscoUrl?: string;
          creatorVoomcutId?: string;
          thumbnailUrl?: string;
          previewVideoUrl?: string;
          advancedOptions?: TemplateAdvancedOptions;
          audioCheck?: AudioCheckResult;
        };
      };
      const snapMeta = snapshot.templateMeta;
      const mediaLib = Array.isArray(snapshot.mediaLibrary)
        ? snapshot.mediaLibrary
        : [];
      const fallbackVideoUrl = mediaLib
        .filter((m) => m.kind === 'video')
        .map((m) => sanitizeSafeHttpUrl(m.presetUrl))
        .find((u): u is string => Boolean(u));
      const fallbackImageUrl = mediaLib
        .filter((m) => m.kind === 'image')
        .map((m) => sanitizeSafeHttpUrl(m.presetUrl) ?? sanitizeSafeHttpUrl(m.thumbnailUrl))
        .find((u): u is string => Boolean(u));
      const resolvedThumb =
        sanitizeSafeHttpUrl(row.thumbnail_url) ??
        sanitizeSafeHttpUrl(snapMeta?.thumbnailUrl) ??
        (typeof row.thumbnail_url === 'string' && row.thumbnail_url.startsWith('data:image/')
          ? row.thumbnail_url
          : undefined) ??
        fallbackImageUrl;
      const rawClipCount =
        Number(row.clip_count) ||
        Number(snapMeta?.clipCount) ||
        Number(snapMeta?.clip_count) ||
        0;
      const derivedClipCount =
        Number.isFinite(rawClipCount) && rawClipCount >= 1
          ? Math.round(rawClipCount)
          : undefined;
      return {
        id: String(row.id || ''),
        title: String(row.title || 'Untitled Template'),
        description:
          typeof row.description === 'string' ? row.description : undefined,
        category:
          typeof row.category === 'string'
            ? (row.category as PublishedTemplate['category'])
            : 'Reels',
        hashtags: Array.isArray(row.hashtags)
          ? (row.hashtags as string[])
          : Array.isArray(snapMeta?.hashtags)
            ? snapMeta.hashtags
            : undefined,
        taskId:
          typeof row.task_id === 'string'
            ? row.task_id
            : snapMeta?.taskId,
        clipCount: derivedClipCount,
        editableClipIds: Array.isArray(row.editable_clip_ids)
          ? (row.editable_clip_ids as string[])
          : Array.isArray(snapMeta?.editableClipIds)
            ? snapMeta.editableClipIds
            : undefined,
        lockedClipIds: Array.isArray(snapMeta?.lockedClipIds)
          ? snapMeta.lockedClipIds
          : undefined,
        audioInfo: snapMeta?.audioInfo,
        aspectRatio: String(
          row.aspect_ratio || snapshot.aspectRatio || '9:16'
        ) as PublishedTemplate['aspectRatio'],
        mode: row.mode === 'photo' ? 'photo' : 'video',
        duration: Number(row.duration) || 0,
        thumbnailUrl: resolvedThumb,
        previewVideoUrl:
          sanitizeSafeHttpUrl(row.preview_video_url) ??
          sanitizeSafeHttpUrl(snapMeta?.previewVideoUrl) ??
          fallbackVideoUrl,
        creatorName:
          typeof row.creator_name === 'string' && row.creator_name.trim()
            ? row.creator_name
            : snapMeta?.creatorName || 'VoomCut Creator',
        creatorId:
          typeof row.creator_id === 'string'
            ? row.creator_id
            : typeof row.user_id === 'string'
              ? row.user_id
              : undefined,
        creatorHandle:
          typeof row.creator_handle === 'string' && row.creator_handle.trim()
            ? row.creator_handle
            : snapMeta?.creatorHandle,
        creatorAvatarUrl:
          typeof row.creator_avatar_url === 'string' && row.creator_avatar_url.trim()
            ? row.creator_avatar_url
            : snapMeta?.creatorAvatarUrl,
        creatorPreliscoUrl:
          sanitizeSafeHttpUrl(row.creator_prelisco_url) ??
          sanitizeSafeHttpUrl(snapMeta?.creatorPreliscoUrl),
        creatorVoomcutId:
          typeof row.creator_voomcut_id === 'string' && row.creator_voomcut_id.trim()
            ? row.creator_voomcut_id.trim()
            : snapMeta?.creatorVoomcutId,
        viewsCount: Math.max(0, Number(row.views_count) || 0),
        usesCount: Math.max(0, Number(row.uses_count) || 0),
        likesCount: Math.max(0, Number(row.likes_count) || 0),
        bookmarksCount: Math.max(0, Number(row.bookmarks_count) || 0),
        commentsCount: Math.max(0, Number(row.comments_count) || 0),
        advancedOptions: snapMeta?.advancedOptions,
        audioCheck: snapMeta?.audioCheck,
        projectSnapshot: snapshot,
        publishedAt:
          typeof row.published_at === 'number'
            ? row.published_at
            : Date.parse(String(row.created_at || '')) || Date.now(),
        source: 'supabase',
      };
    });
  } catch {
    return [];
  }
}

export async function publishCloudTemplate(
  userId: string | null,
  template: PublishedTemplate
): Promise<{
  synced: boolean;
  thumbnailUrl?: string;
  previewVideoUrl?: string;
  creatorAvatarUrl?: string;
}> {
  const supabase = await initSupabaseClient();
  if (!supabase) return {synced: false};

  let finalThumb = template.thumbnailUrl;
  const folder = userId ? `users/${userId}` : 'public';
  if (finalThumb && finalThumb.startsWith('data:image/')) {
    const blob = dataUrlToBlob(finalThumb);
    if (blob) {
      const uploadedUrl = await uploadTemplateMediaBlob(
        `${folder}/${template.id}/cover.jpg`,
        blob,
        blob.type || 'image/jpeg'
      );
      if (uploadedUrl) {
        finalThumb = uploadedUrl;
      }
    }
  }

  let finalAvatar = template.creatorAvatarUrl;
  if (finalAvatar && finalAvatar.startsWith('data:image/')) {
    const blob = dataUrlToBlob(finalAvatar);
    if (blob) {
      const uploadedAvatar = await uploadTemplateMediaBlob(
        `${folder}/${template.id}/avatar.jpg`,
        blob,
        blob.type || 'image/jpeg'
      );
      if (uploadedAvatar) {
        finalAvatar = uploadedAvatar;
      }
    }
  }

  const derivedPreviewVideo =
    template.previewVideoUrl ??
    template.projectSnapshot?.mediaLibrary?.find(
      (m) => m.kind === 'video' && sanitizeSafeHttpUrl(m.presetUrl)
    )?.presetUrl;

  const enrichedSnapshot = {
    ...template.projectSnapshot,
    templateMeta: {
      hashtags: template.hashtags,
      taskId: template.taskId,
      editableClipIds: template.editableClipIds,
      lockedClipIds: template.lockedClipIds,
      audioInfo: template.audioInfo,
      creatorName: template.creatorName,
      creatorHandle: template.creatorHandle,
      creatorAvatarUrl: finalAvatar,
      creatorPreliscoUrl: sanitizeSafeHttpUrl(template.creatorPreliscoUrl),
      creatorVoomcutId: template.creatorVoomcutId,
      clipCount:
        typeof template.clipCount === 'number' && template.clipCount >= 1
          ? Math.round(template.clipCount)
          : undefined,
      thumbnailUrl:
        finalThumb && !finalThumb.startsWith('blob:') ? finalThumb : undefined,
      previewVideoUrl: derivedPreviewVideo,
      advancedOptions: template.advancedOptions,
      audioCheck: template.audioCheck,
    },
  };

  const basePayload: Record<string, unknown> = {
    id: template.id,
    user_id: userId,
    title: template.title,
    description: template.description ?? null,
    category: template.category ?? 'Reels',
    aspect_ratio: template.aspectRatio,
    mode: template.mode,
    duration: template.duration,
    thumbnail_url:
      finalThumb && !finalThumb.startsWith('blob:') ? finalThumb : null,
    creator_name: template.creatorName ?? 'VoomCut Creator',
    views_count: template.viewsCount,
    uses_count: template.usesCount,
    likes_count: template.likesCount ?? 0,
    bookmarks_count: template.bookmarksCount ?? 0,
    comments_count: template.commentsCount ?? 0,
    project_snapshot: enrichedSnapshot,
    published_at: template.publishedAt,
  };

  try {
    let res = await supabase.from('voomcut_templates').upsert(
      typeof template.clipCount === 'number' && template.clipCount >= 1
        ? {...basePayload, clip_count: Math.round(template.clipCount)}
        : basePayload,
      {onConflict: 'id'}
    );
    // Fallback cleanly if `clip_count` column isn't added in Supabase yet (meta still lives inside project_snapshot)
    if (res.error) {
      res = await supabase
        .from('voomcut_templates')
        .upsert(basePayload, {onConflict: 'id'});
    }
    return {
      synced: !res.error,
      thumbnailUrl: finalThumb,
      previewVideoUrl: derivedPreviewVideo,
      creatorAvatarUrl: finalAvatar,
    };
  } catch {
    return {
      synced: false,
      thumbnailUrl: finalThumb,
      previewVideoUrl: derivedPreviewVideo,
      creatorAvatarUrl: finalAvatar,
    };
  }
}

export async function updateCloudTemplateMetric(
  templateId: string,
  field:
    | 'views_count'
    | 'uses_count'
    | 'likes_count'
    | 'bookmarks_count'
    | 'comments_count',
  newValue: number
): Promise<void> {
  const supabase = await initSupabaseClient();
  if (!supabase) return;
  try {
    await supabase
      .from('voomcut_templates')
      .update({[field]: Math.max(0, Math.floor(newValue))})
      .eq('id', templateId);
  } catch {
    // Offline fallback handled locally
  }
}

export async function deleteCloudTemplate(templateId: string): Promise<void> {
  const supabase = await initSupabaseClient();
  if (!supabase) return;
  try {
    await supabase.from('voomcut_templates').delete().eq('id', templateId);
  } catch {
    // Ignore
  }
}

export async function fetchActiveAds(): Promise<VoomcutAdBanner[]> {
  const supabase = await initSupabaseClient();
  if (!supabase) return [];
  try {
    const {data, error} = await supabase
      .from('voomcut_ads')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', {ascending: true});

    if (error || !Array.isArray(data)) return [];

    return data
      .filter((row: Record<string, unknown>) => row.is_active === true)
      .map((row: Record<string, unknown>, idx: number) => {
        const mediaUrl = sanitizeSafeHttpUrl(row.media_url || row.image_url);
        const ctaUrl = sanitizeSafeHttpUrl(
          row.cta_url || row.link_url || row.target_url
        );
        return {
          id: String(row.id || `ad-${idx}`),
          badge: String(row.badge || 'Voomcut AI'),
          headline: String(
            row.headline || row.title || 'Voomcut AI Creator Suite'
          ),
          description: String(
            row.description ||
              row.subtitle ||
              row.body ||
              'Edit faster with Voomcut AI.'
          ),
          ctaLabel: String(row.cta_label || row.action_label || 'Try AI Tool'),
          ctaUrl,
          placement:
            typeof row.placement === 'string' ? row.placement : undefined,
          mediaUrl,
          mediaType:
            row.media_type === 'video'
              ? 'video'
              : mediaUrl
                ? 'image'
                : 'banner',
          sortOrder: Number(row.sort_order) || idx,
        };
      });
  } catch {
    return [];
  }
}

export async function fetchCreationTasks(): Promise<VoomcutTask[]> {
  const supabase = await initSupabaseClient();
  if (!supabase) return [];
  try {
    const {data, error} = await supabase
      .from('voomcut_tasks')
      .select('*')
      .order('created_at', {ascending: false});

    if (error || !Array.isArray(data)) return [];
    return data.map((row: Record<string, unknown>, idx: number) => {
      const rawCat = String(row.category || 'Monetized');
      const category: VoomcutTask['category'] =
        rawCat === 'Free' || rawCat === 'AI effects' ? rawCat : 'Monetized';
      return {
        id: String(row.id || `task-${idx}`),
        title: String(row.title || 'Creator Challenge'),
        description:
          typeof row.description === 'string' ? row.description : undefined,
        category,
        status: row.status === 'Completed' ? 'Completed' : 'Ongoing',
        rewardUsd: Math.max(0, Number(row.reward_usd) || 0),
        thumbnailUrl:
          typeof row.thumbnail_url === 'string' && row.thumbnail_url
            ? row.thumbnail_url
            : undefined,
        aspectRatio:
          typeof row.aspect_ratio === 'string'
            ? (row.aspect_ratio as VoomcutTask['aspectRatio'])
            : '9:16',
      };
    });
  } catch {
    return [];
  }
}

export async function fetchCloudNotifications(
  userId: string | null
): Promise<CreatorNotification[]> {
  const supabase = await initSupabaseClient();
  if (!supabase) return [];
  try {
    let query = supabase
      .from('voomcut_notifications')
      .select('*')
      .order('created_at', {ascending: false})
      .limit(50);

    if (userId) {
      query = query.or(`user_id.eq.${userId},user_id.is.null`);
    } else {
      query = query.is('user_id', null);
    }

    const {data, error} = await query;
    if (error || !Array.isArray(data)) return [];

    return data.map((row: Record<string, unknown>, idx: number) => {
      const rawCategory = String(row.category || 'Account');
      const category: NotificationCategory =
        rawCategory === 'Growth' ||
        rawCategory === 'Rewards' ||
        rawCategory === 'Campaigns'
          ? rawCategory
          : 'Account';
      const channel: NotificationChannel =
        row.channel === 'interactions' ? 'interactions' : 'messages';
      return {
        id: String(row.id || `notif-cloud-${idx}`),
        title: String(row.title || 'Voomcut Update'),
        body: String(row.body || row.message || ''),
        category,
        channel,
        createdAt:
          typeof row.created_at === 'number'
            ? row.created_at
            : Date.parse(String(row.created_at || '')) || Date.now(),
        read: Boolean(row.read ?? row.is_read),
        ctaUrl: sanitizeSafeHttpUrl(row.cta_url || row.link_url),
        learnMoreLabel:
          typeof row.learn_more_label === 'string'
            ? row.learn_more_label
            : 'Learn more',
        targetScreen:
          row.target_screen === 'tasks' ||
          row.target_screen === 'templates' ||
          row.target_screen === 'profile' ||
          row.target_screen === 'settings' ||
          row.target_screen === 'rewards'
            ? row.target_screen
            : undefined,
      };
    });
  } catch {
    return [];
  }
}

export function mapBroadcastRow(
  row: Record<string, unknown>,
  idx = 0
): CreatorNotification {
  const rawCat = String(row.category || row.type || 'Campaigns');
  const category: NotificationCategory =
    rawCat === 'Growth' || rawCat === 'Rewards' || rawCat === 'Account'
      ? rawCat
      : 'Campaigns';
  const rawTime = row.published_at ?? row.created_at;
  const createdAt =
    typeof rawTime === 'number'
      ? rawTime
      : Date.parse(String(rawTime || '')) || Date.now();
  const ctaUrl = sanitizeSafeHttpUrl(row.cta_url || row.link_url);
  const targetScreen =
    row.target_screen === 'tasks' ||
    row.target_screen === 'templates' ||
    row.target_screen === 'profile' ||
    row.target_screen === 'settings' ||
    row.target_screen === 'rewards'
      ? row.target_screen
      : undefined;
  return {
    id: `broadcast_${String(row.id || idx)}`,
    title: String(row.title || row.headline || 'Voomcut Announcement'),
    body: String(row.body || row.message || row.content || ''),
    category,
    channel: 'messages',
    createdAt,
    read: false,
    isAnnouncement: true,
    ctaUrl,
    learnMoreLabel:
      typeof row.learn_more_label === 'string'
        ? row.learn_more_label
        : typeof row.cta_label === 'string'
          ? row.cta_label
          : targetScreen || ctaUrl
            ? 'Learn more'
            : undefined,
    targetScreen,
  };
}

export async function fetchBroadcastAnnouncements(): Promise<
  CreatorNotification[]
> {
  const supabase = await initSupabaseClient();
  if (!supabase) return [];
  try {
    const {data, error} = await supabase
      .from('voomcut_broadcasts')
      .select('*')
      .order('created_at', {ascending: false})
      .limit(30);

    if (error || !Array.isArray(data)) return [];

    return data
      .filter((row: Record<string, unknown>) => row.is_active !== false)
      .map((row: Record<string, unknown>, idx: number) =>
        mapBroadcastRow(row, idx)
      );
  } catch {
    return [];
  }
}

export async function markCloudNotificationsRead(
  userId: string
): Promise<void> {
  const supabase = await initSupabaseClient();
  if (!supabase) return;
  try {
    await supabase
      .from('voomcut_notifications')
      .update({read: true})
      .eq('user_id', userId);
  } catch {
    // Local fallback handles read state
  }
}

export async function submitSupportTicket(
  userId: string | null,
  subject: string,
  message: string,
  email?: string
): Promise<SupportTicket> {
  const ticket: SupportTicket = {
    id: `sup_${Date.now()}`,
    subject: subject.trim(),
    message: message.trim(),
    email: email?.trim() || undefined,
    createdAt: Date.now(),
    syncedToCloud: false,
  };
  const supabase = await initSupabaseClient();
  if (supabase) {
    try {
      const {error} = await supabase.from('voomcut_support_tickets').insert({
        id: ticket.id,
        user_id: userId,
        subject: ticket.subject,
        message: ticket.message,
        email: ticket.email ?? null,
        created_at: ticket.createdAt,
      });
      if (!error) {
        ticket.syncedToCloud = true;
      }
    } catch {
      // Stored locally below
    }
  }
  return ticket;
}

export async function submitTemplateReport(
  userId: string | null,
  report: TemplateReport
): Promise<boolean> {
  const supabase = await initSupabaseClient();
  if (!supabase) return false;
  try {
    const {error} = await supabase.from('voomcut_template_reports').insert({
      id: report.id,
      template_id: report.templateId,
      reporter_user_id: userId,
      reason: report.reason,
      details: report.details?.trim().slice(0, 500) || null,
      created_at: report.createdAt,
    });
    return !error;
  } catch {
    return false;
  }
}

export function mapAppSettingsRow(
  row: Record<string, unknown>
): VoomcutAppSettings {
  const monthlyRaw = Number(
    row.pro_monthly_price_usd ??
      row.pro_price_monthly_usd ??
      row.pro_price_usd
  );
  const annualRaw = Number(
    row.pro_annual_price_usd ?? row.pro_price_annual_usd
  );
  const creatorAppsRaw =
    row.creator_applications_enabled ??
    row.allow_creator_applications ??
    row.creator_apps_enabled;
  const aiToolsRaw = row.ai_tools_enabled ?? row.allow_ai_tools;

  return {
    id: String(row.id || 'global'),
    maintenanceMode: Boolean(row.maintenance_mode),
    maintenanceMessage:
      typeof row.maintenance_message === 'string' &&
      row.maintenance_message.trim()
        ? row.maintenance_message.trim()
        : undefined,
    creatorApplicationsEnabled:
      creatorAppsRaw !== undefined ? Boolean(creatorAppsRaw) : true,
    aiToolsEnabled: aiToolsRaw !== undefined ? Boolean(aiToolsRaw) : true,
    proMonthlyPriceUsd:
      Number.isFinite(monthlyRaw) && monthlyRaw > 0
        ? monthlyRaw
        : DEFAULT_VOOMCUT_APP_SETTINGS.proMonthlyPriceUsd,
    proAnnualPriceUsd:
      Number.isFinite(annualRaw) && annualRaw > 0
        ? annualRaw
        : DEFAULT_VOOMCUT_APP_SETTINGS.proAnnualPriceUsd,
    updatedAt: Date.now(),
  };
}

export async function fetchAppSettings(): Promise<VoomcutAppSettings> {
  const supabase = await initSupabaseClient();
  if (!supabase) return {...DEFAULT_VOOMCUT_APP_SETTINGS};
  try {
    const {data, error} = await supabase
      .from('voomcut_app_settings')
      .select('*')
      .eq('id', 'global')
      .maybeSingle();

    if (error || !data) return {...DEFAULT_VOOMCUT_APP_SETTINGS};
    return mapAppSettingsRow(data as Record<string, unknown>);
  } catch {
    return {...DEFAULT_VOOMCUT_APP_SETTINGS};
  }
}

export function mapSupportMessageRow(
  row: Record<string, unknown>,
  idx = 0
): SupportMessage {
  const rawRole = String(row.sender_role ?? row.role ?? '').toLowerCase();
  const isAdmin =
    rawRole === 'admin' ||
    rawRole === 'support' ||
    row.is_admin === true ||
    row.from_admin === true;
  const rawTime = row.created_at;
  const createdAt =
    typeof rawTime === 'number'
      ? rawTime
      : Date.parse(String(rawTime || '')) || Date.now();
  return {
    id: String(row.id || `msg_${idx}_${createdAt}`),
    userId: typeof row.user_id === 'string' ? row.user_id : null,
    senderRole: isAdmin ? 'admin' : 'user',
    body: String(row.message ?? row.body ?? row.content ?? ''),
    createdAt,
  };
}

export async function fetchSupportMessages(
  userId: string
): Promise<SupportMessage[]> {
  const supabase = await initSupabaseClient();
  if (!supabase) return [];
  try {
    const {data, error} = await supabase
      .from('voomcut_messages')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', {ascending: true})
      .limit(100);

    if (error || !Array.isArray(data)) return [];
    return data
      .map((row, idx) =>
        mapSupportMessageRow(row as Record<string, unknown>, idx)
      )
      .filter((m) => m.body.trim().length > 0);
  } catch {
    return [];
  }
}

export async function sendSupportMessage(
  userId: string,
  body: string
): Promise<{message: SupportMessage | null; error?: string}> {
  const trimmed = body.trim().slice(0, 1000);
  if (!trimmed) {
    return {message: null, error: 'Enter a message first.'};
  }
  const supabase = await initSupabaseClient();
  if (!supabase) {
    return {message: null, error: 'Cloud messaging is not configured.'};
  }

  try {
    const primary = await supabase
      .from('voomcut_messages')
      .insert({
        user_id: userId,
        sender_role: 'user',
        message: trimmed,
      })
      .select('*')
      .maybeSingle();

    if (!primary.error) {
      return {
        message: primary.data
          ? mapSupportMessageRow(primary.data as Record<string, unknown>)
          : {
              id: `msg_${Date.now()}`,
              userId,
              senderRole: 'user',
              body: trimmed,
              createdAt: Date.now(),
            },
      };
    }

    // Fallback if schema uses `body` column instead of `message`
    if (primary.error.message.toLowerCase().includes('message')) {
      const secondary = await supabase
        .from('voomcut_messages')
        .insert({
          user_id: userId,
          sender_role: 'user',
          body: trimmed,
        })
        .select('*')
        .maybeSingle();

      if (!secondary.error) {
        return {
          message: secondary.data
            ? mapSupportMessageRow(secondary.data as Record<string, unknown>)
            : {
                id: `msg_${Date.now()}`,
                userId,
                senderRole: 'user',
                body: trimmed,
                createdAt: Date.now(),
              },
        };
      }
      return {
        message: null,
        error: 'Unable to send message right now. Please try again shortly.',
      };
    }

    return {
      message: null,
      error: 'Unable to send message right now. Please try again shortly.',
    };
  } catch {
    return {
      message: null,
      error: 'Unable to send message right now. Please try again shortly.',
    };
  }
}

export async function subscribeGlobalAppSettings(
  onUpdate: (settings: VoomcutAppSettings) => void
): Promise<() => void> {
  const supabase = await initSupabaseClient();
  if (!supabase) return () => {};

  const channel = supabase
    .channel('voomcut-global-settings')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'voomcut_app_settings',
        filter: 'id=eq.global',
      },
      (payload) => {
        if (payload.new && typeof payload.new === 'object') {
          onUpdate(mapAppSettingsRow(payload.new as Record<string, unknown>));
        }
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

export async function subscribeUserProfileRealtime(
  userId: string,
  email: string | undefined,
  onUpdate: (
    profile: CreatorProfile,
    remotePreferences?: Partial<VoomcutPreferences>
  ) => void
): Promise<() => void> {
  const supabase = await initSupabaseClient();
  if (!supabase) return () => {};

  const channel = supabase
    .channel(`voomcut-profile-${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'voomcut_profiles',
        filter: `id=eq.${userId}`,
      },
      (payload) => {
        if (payload.new && typeof payload.new === 'object') {
          const row = payload.new as Record<string, unknown>;
          const mapped = mapProfileRow(row, email);
          const remotePrefs =
            row.preferences && typeof row.preferences === 'object'
              ? (row.preferences as Partial<VoomcutPreferences>)
              : undefined;
          onUpdate(mapped, remotePrefs);
        }
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

export async function subscribeSupportAndBroadcastsRealtime(
  userId: string | null,
  handlers: {
    onMessage?: (msg: SupportMessage) => void;
    onBroadcast?: (notif: CreatorNotification) => void;
  }
): Promise<() => void> {
  const supabase = await initSupabaseClient();
  if (!supabase) return () => {};

  const channelName = userId
    ? `voomcut-comms-${userId}`
    : 'voomcut-comms-guest';
  let channel = supabase.channel(channelName).on(
    'postgres_changes',
    {
      event: '*',
      schema: 'public',
      table: 'voomcut_broadcasts',
    },
    (payload) => {
      if (
        payload.new &&
        typeof payload.new === 'object' &&
        (payload.new as Record<string, unknown>).is_active !== false
      ) {
        handlers.onBroadcast?.(
          mapBroadcastRow(payload.new as Record<string, unknown>)
        );
      }
    }
  );

  if (userId) {
    channel = channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'voomcut_messages',
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        if (payload.new && typeof payload.new === 'object') {
          const mapped = mapSupportMessageRow(
            payload.new as Record<string, unknown>
          );
          if (mapped.body.trim()) {
            handlers.onMessage?.(mapped);
          }
        }
      }
    );
  }

  channel.subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

// ---------- Cloud Comments (`template_comments`) ----------

export async function fetchCloudTemplateComments(
  templateId?: string
): Promise<Record<string, TemplateComment[]>> {
  const supabase = await initSupabaseClient();
  if (!supabase) return {};
  try {
    let query = supabase
      .from('template_comments')
      .select('*')
      .order('created_at', {ascending: false})
      .limit(200);
    if (templateId) {
      query = query.eq('template_id', templateId);
    }
    const {data, error} = await query;
    if (error || !Array.isArray(data)) return {};

    const grouped: Record<string, TemplateComment[]> = {};
    for (const row of data as Record<string, unknown>[]) {
      const tid = typeof row.template_id === 'string' ? row.template_id : '';
      if (!tid) continue;
      const item: TemplateComment = {
        id: String(row.id || `cmt_${Date.now()}`),
        authorName: String(row.author_name || 'Voomcut Creator'),
        authorHandle: String(row.author_handle || '@voomcut.creator'),
        authorAvatarUrl: sanitizeSafeHttpUrl(row.author_avatar_url),
        text: String(row.text ?? row.body ?? ''),
        createdAt:
          typeof row.created_at === 'number'
            ? row.created_at
            : Date.parse(String(row.created_at || '')) || Date.now(),
      };
      if (!item.text.trim()) continue;
      if (!grouped[tid]) grouped[tid] = [];
      grouped[tid].push(item);
    }
    return grouped;
  } catch {
    return {};
  }
}

export async function insertCloudTemplateComment(
  templateId: string,
  userId: string | null,
  comment: TemplateComment,
  nextCommentsCount?: number
): Promise<boolean> {
  const supabase = await initSupabaseClient();
  if (!supabase) return false;
  try {
    const {error} = await supabase.from('template_comments').insert({
      id: comment.id,
      template_id: templateId,
      user_id: userId,
      author_name: comment.authorName,
      author_handle: comment.authorHandle,
      author_avatar_url: comment.authorAvatarUrl ?? null,
      text: comment.text,
      created_at: comment.createdAt,
    });
    if (!error && typeof nextCommentsCount === 'number') {
      void updateCloudTemplateMetric(
        templateId,
        'comments_count',
        nextCommentsCount
      );
    }
    return !error;
  } catch {
    return false;
  }
}

// ---------- Cloud Creator Follows (`creator_follows`) ----------

export async function fetchCloudCreatorFollows(
  userId: string
): Promise<string[]> {
  const supabase = await initSupabaseClient();
  if (!supabase) return [];
  try {
    const {data, error} = await supabase
      .from('creator_follows')
      .select('creator_handle')
      .eq('follower_id', userId);
    if (error || !Array.isArray(data)) return [];
    return data
      .map((r: Record<string, unknown>) =>
        typeof r.creator_handle === 'string' ? r.creator_handle.trim() : ''
      )
      .filter(Boolean);
  } catch {
    return [];
  }
}

export async function syncCloudCreatorFollow(
  userId: string,
  creatorHandle: string,
  follow: boolean
): Promise<boolean> {
  const supabase = await initSupabaseClient();
  if (!supabase) return false;
  const cleanHandle = creatorHandle.trim().slice(0, 80);
  if (!cleanHandle) return false;
  try {
    if (follow) {
      const {error} = await supabase.from('creator_follows').upsert(
        {
          follower_id: userId,
          creator_handle: cleanHandle,
          created_at: Date.now(),
        },
        {onConflict: 'follower_id,creator_handle'}
      );
      return !error;
    }
    const {error} = await supabase
      .from('creator_follows')
      .delete()
      .eq('follower_id', userId)
      .eq('creator_handle', cleanHandle);
    return !error;
  } catch {
    return false;
  }
}

// ---------- Cloud Creator XP Logs (`creator_xp_logs`) ----------

export async function fetchCloudCreatorXpLogs(
  userId: string
): Promise<CreatorXpLog[]> {
  const supabase = await initSupabaseClient();
  if (!supabase) return [];
  try {
    const {data, error} = await supabase
      .from('creator_xp_logs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', {ascending: false})
      .limit(100);
    if (error || !Array.isArray(data)) return [];
    return data.map((row: Record<string, unknown>) => ({
      id: String(row.id || `xp_${Date.now()}`),
      userId: typeof row.user_id === 'string' ? row.user_id : userId,
      amount: Math.max(0, Number(row.amount) || 0),
      source: String(row.source || 'template_publish') as CreatorXpLog['source'],
      referenceId:
        typeof row.reference_id === 'string' ? row.reference_id : undefined,
      label: String(row.label || 'Creator Activity'),
      createdAt:
        typeof row.created_at === 'number'
          ? row.created_at
          : Date.parse(String(row.created_at || '')) || Date.now(),
    }));
  } catch {
    return [];
  }
}

export async function insertCloudCreatorXpLog(
  log: CreatorXpLog
): Promise<boolean> {
  const supabase = await initSupabaseClient();
  if (!supabase || !log.userId) return false;
  try {
    const {error} = await supabase.from('creator_xp_logs').insert({
      id: log.id,
      user_id: log.userId,
      amount: log.amount,
      source: log.source,
      reference_id: log.referenceId ?? null,
      label: log.label,
      created_at: log.createdAt,
    });
    return !error;
  } catch {
    return false;
  }
}

// ---------- Cloud Daily Analytics Events (`template_daily_events`) ----------

export async function insertTemplateDailyEvent(
  event: TemplateDailyEvent
): Promise<boolean> {
  const supabase = await initSupabaseClient();
  if (!supabase) return false;
  try {
    const {error} = await supabase.from('template_daily_events').insert({
      id: event.id,
      template_id: event.templateId,
      creator_id: event.creatorId ?? null,
      event_type: event.eventType,
      event_date: event.eventDate,
      region: event.region,
      created_at: event.createdAt,
    });
    return !error;
  } catch {
    return false;
  }
}

export async function fetchTemplateDailyEvents(
  templateIds: string[],
  daysBack = 30
): Promise<TemplateDailyEvent[]> {
  const supabase = await initSupabaseClient();
  if (!supabase || templateIds.length === 0) return [];
  try {
    const cutoffDate = new Date(Date.now() - daysBack * 86400000)
      .toISOString()
      .slice(0, 10);
    const {data, error} = await supabase
      .from('template_daily_events')
      .select('*')
      .in('template_id', templateIds.slice(0, 50))
      .gte('event_date', cutoffDate)
      .order('created_at', {ascending: false})
      .limit(1000);

    if (error || !Array.isArray(data)) return [];
    return data.map((row: Record<string, unknown>) => ({
      id: String(row.id || `evt_${Date.now()}`),
      templateId: String(row.template_id || ''),
      creatorId: typeof row.creator_id === 'string' ? row.creator_id : null,
      eventType: String(
        row.event_type || 'view'
      ) as TemplateDailyEvent['eventType'],
      eventDate: String(
        row.event_date || new Date().toISOString().slice(0, 10)
      ),
      region:
        row.region === 'Europe' || row.region === 'Asia-Pacific'
          ? row.region
          : 'North America',
      createdAt:
        typeof row.created_at === 'number'
          ? row.created_at
          : Date.parse(String(row.created_at || '')) || Date.now(),
    }));
  } catch {
    return [];
  }
}

// ---------- Cloud Payout Requests (`payout_requests`) ----------

export async function fetchCloudPayoutRequests(
  userId: string
): Promise<PayoutRequest[]> {
  const supabase = await initSupabaseClient();
  if (!supabase) return [];
  try {
    const {data, error} = await supabase
      .from('payout_requests')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', {ascending: false})
      .limit(50);

    if (error || !Array.isArray(data)) return [];
    return data.map((row: Record<string, unknown>) => ({
      id: String(row.id || `pay_${Date.now()}`),
      userId: typeof row.user_id === 'string' ? row.user_id : userId,
      amountUsd: Math.max(0, Number(row.amount_usd) || 0),
      method: (typeof row.method === 'string'
        ? row.method
        : 'PayPal') as PayoutRequest['method'],
      accountSummary: String(row.account_summary || 'Account'),
      note: typeof row.note === 'string' ? row.note : undefined,
      status:
        row.status === 'Paid' || row.status === 'Processing'
          ? row.status
          : 'Pending',
      createdAt:
        typeof row.created_at === 'number'
          ? row.created_at
          : Date.parse(String(row.created_at || '')) || Date.now(),
      syncedToCloud: true,
    }));
  } catch {
    return [];
  }
}

export async function submitCloudPayoutRequest(
  request: PayoutRequest
): Promise<{synced: boolean; error?: string}> {
  const supabase = await initSupabaseClient();
  if (!supabase || !request.userId) {
    return {synced: false};
  }
  try {
    const {error} = await supabase.from('payout_requests').insert({
      id: request.id,
      user_id: request.userId,
      amount_usd: request.amountUsd,
      method: request.method,
      account_summary: request.accountSummary,
      note: request.note ?? null,
      status: request.status,
      created_at: request.createdAt,
    });
    if (error) {
      return {
        synced: false,
        error: 'Saved locally. Cloud sync will retry when available.',
      };
    }
    return {synced: true};
  } catch {
    return {
      synced: false,
      error: 'Saved locally. Cloud sync will retry when available.',
    };
  }
}

// ---------- Cloud Spaces (`voomcut_spaces`) ----------

export async function fetchCloudSpaces(
  userId: string,
  userHandle?: string
): Promise<CloudSpace[]> {
  const supabase = await initSupabaseClient();
  if (!supabase) return [];
  try {
    const cleanHandle = userHandle?.trim();
    let query = supabase
      .from('voomcut_spaces')
      .select('*')
      .order('updated_at', {ascending: false})
      .limit(60);

    if (cleanHandle) {
      query = query.or(
        `owner_id.eq.${userId},member_handles.cs.{"${cleanHandle.replace(/"/g, '')}"}`
      );
    } else {
      query = query.eq('owner_id', userId);
    }

    const {data, error} = await query;
    if (error || !Array.isArray(data)) return [];
    return data.map((row: Record<string, unknown>) => ({
      id: String(row.id || `spc_${Date.now()}`),
      ownerId: typeof row.owner_id === 'string' ? row.owner_id : userId,
      name: String(row.name || 'My Space'),
      kind: row.kind === 'shared' ? 'shared' : 'personal',
      description:
        typeof row.description === 'string' ? row.description : undefined,
      memberHandles: Array.isArray(row.member_handles)
        ? (row.member_handles as string[])
        : [],
      inviteCode: String(row.invite_code || 'VC-SPACE'),
      items: Array.isArray(row.items) ? (row.items as CloudSpaceItem[]) : [],
      createdAt:
        typeof row.created_at === 'number'
          ? row.created_at
          : Date.parse(String(row.created_at || '')) || Date.now(),
      updatedAt:
        typeof row.updated_at === 'number'
          ? row.updated_at
          : Date.parse(String(row.updated_at || '')) || Date.now(),
      syncedToCloud: true,
    }));
  } catch {
    return [];
  }
}

export async function upsertCloudSpace(
  userId: string,
  space: CloudSpace
): Promise<boolean> {
  const supabase = await initSupabaseClient();
  if (!supabase) return false;
  try {
    const {error} = await supabase.from('voomcut_spaces').upsert(
      {
        id: space.id,
        owner_id: space.ownerId ?? userId,
        name: space.name,
        kind: space.kind,
        description: space.description ?? null,
        member_handles: space.memberHandles,
        invite_code: space.inviteCode,
        items: space.items,
        created_at: space.createdAt,
        updated_at: space.updatedAt,
      },
      {onConflict: 'id'}
    );
    return !error;
  } catch {
    return false;
  }
}

export async function deleteCloudSpace(
  userId: string,
  spaceId: string
): Promise<boolean> {
  const supabase = await initSupabaseClient();
  if (!supabase) return false;
  try {
    const {error} = await supabase
      .from('voomcut_spaces')
      .delete()
      .eq('id', spaceId)
      .eq('owner_id', userId);
    return !error;
  } catch {
    return false;
  }
}

