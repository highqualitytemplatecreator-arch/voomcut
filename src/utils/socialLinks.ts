import type {
  ProfileGender,
  ProfileSocialLinks,
  SocialLinkEntry,
  SocialPlatformId,
} from '../types/editor';

export interface SocialPlatformMeta {
  id: SocialPlatformId;
  label: string;
  placeholder: string;
  helper: string;
}

export const SOCIAL_PLATFORM_ORDER: readonly SocialPlatformId[] = [
  'prelisco',
  'tiktok',
  'instagram',
  'youtube',
  'whatsapp',
  'facebook',
];

export const SOCIAL_PLATFORM_META: Record<SocialPlatformId, SocialPlatformMeta> = {
  prelisco: {
    id: 'prelisco',
    label: 'Prelisco',
    placeholder: 'https://prelisco.ai.studio/@username or @username',
    helper: 'Paste your Prelisco profile link or username',
  },
  tiktok: {
    id: 'tiktok',
    label: 'TikTok',
    placeholder: '@username or tiktok.com/@username',
    helper: 'Enter your TikTok handle or full profile URL',
  },
  instagram: {
    id: 'instagram',
    label: 'Instagram',
    placeholder: '@username or instagram.com/username',
    helper: 'Enter your Instagram handle or full profile URL',
  },
  stories: {
    id: 'stories',
    label: 'Stories',
    placeholder: '@username or instagram.com/username',
    helper: 'Share directly to Instagram Stories',
  },
  youtube: {
    id: 'youtube',
    label: 'YouTube',
    placeholder: '@channel or youtube.com/@channel',
    helper: 'Enter your YouTube channel handle or link',
  },
  whatsapp: {
    id: 'whatsapp',
    label: 'WhatsApp',
    placeholder: 'wa.me/1234567890 or phone number',
    helper: 'Enter your WhatsApp link or phone number with country code',
  },
  facebook: {
    id: 'facebook',
    label: 'Facebook',
    placeholder: 'facebook.com/username or username',
    helper: 'Paste your Facebook profile link or username',
  },
  google: {
    id: 'google',
    label: 'Google',
    placeholder: 'name@gmail.com or profile URL',
    helper: 'Connect your Google identity or channel link',
  },
};

export function maskEmail(email?: string): string {
  if (!email || !email.includes('@')) return 'Not added';
  const [local, domain] = email.trim().split('@');
  if (!local || !domain) return email;
  if (local.length <= 2) {
    return `${local[0] || '*'}***@${domain}`;
  }
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

export function formatGenderLabel(gender?: ProfileGender): string {
  switch (gender) {
    case 'male':
      return 'Male';
    case 'female':
      return 'Female';
    default:
      return "Don't display";
  }
}

export function isSafeExternalUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeSocialInput(
  platform: SocialPlatformId,
  rawInput: string
): {handle: string; url: string} | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const ensureHttps = (val: string) =>
    /^https?:\/\//i.test(val) ? val : `https://${val}`;

  if (platform === 'prelisco') {
    if (trimmed.includes('prelisco.ai.studio')) {
      const fullUrl = ensureHttps(trimmed);
      try {
        const u = new URL(fullUrl);
        const seg = u.pathname.replace(/^\/+/, '').split('/')[0] || '';
        const cleanUser = seg.replace(/^@+/, '') || 'creator';
        return {
          handle: `@${cleanUser}`,
          url: `https://prelisco.ai.studio/@${encodeURIComponent(cleanUser)}`,
        };
      } catch {
        return null;
      }
    }
    const cleanUser = trimmed.replace(/^@+/, '').replace(/\s+/g, '');
    if (!cleanUser) return null;
    return {
      handle: `@${cleanUser}`,
      url: `https://prelisco.ai.studio/@${encodeURIComponent(cleanUser)}`,
    };
  }

  if (platform === 'tiktok') {
    if (/tiktok\.com/i.test(trimmed)) {
      const fullUrl = ensureHttps(trimmed);
      try {
        const u = new URL(fullUrl);
        const seg = u.pathname.replace(/^\/+/, '').split('/')[0] || '';
        const clean = seg.replace(/^@+/, '') || 'creator';
        return {handle: `@${clean}`, url: fullUrl};
      } catch {
        return null;
      }
    }
    const clean = trimmed.replace(/^@+/, '').replace(/\s+/g, '');
    if (!clean) return null;
    return {
      handle: `@${clean}`,
      url: `https://www.tiktok.com/@${encodeURIComponent(clean)}`,
    };
  }

  if (platform === 'youtube') {
    if (/youtube\.com|youtu\.be/i.test(trimmed)) {
      const fullUrl = ensureHttps(trimmed);
      try {
        const u = new URL(fullUrl);
        const seg = u.pathname.replace(/^\/+/, '').split('/').pop() || '';
        const clean = seg.replace(/^@+/, '') || 'channel';
        return {handle: `@${clean}`, url: fullUrl};
      } catch {
        return null;
      }
    }
    const clean = trimmed.replace(/^@+/, '').replace(/\s+/g, '');
    if (!clean) return null;
    return {
      handle: `@${clean}`,
      url: `https://www.youtube.com/@${encodeURIComponent(clean)}`,
    };
  }

  if (platform === 'facebook') {
    if (/facebook\.com|fb\.com/i.test(trimmed)) {
      const fullUrl = ensureHttps(trimmed);
      try {
        const u = new URL(fullUrl);
        const seg = u.pathname.replace(/^\/+/, '').split('/')[0] || 'profile';
        return {handle: seg.replace(/^@+/, ''), url: fullUrl};
      } catch {
        return null;
      }
    }
    const clean = trimmed.replace(/^@+/, '').replace(/\s+/g, '');
    if (!clean) return null;
    return {
      handle: clean,
      url: `https://www.facebook.com/${encodeURIComponent(clean)}`,
    };
  }

  if (platform === 'instagram' || platform === 'stories') {
    if (/instagram\.com/i.test(trimmed)) {
      const fullUrl = ensureHttps(trimmed);
      try {
        const u = new URL(fullUrl);
        const seg = u.pathname.replace(/^\/+/, '').split('/')[0] || '';
        const clean = seg.replace(/^@+/, '') || 'creator';
        return {handle: `@${clean}`, url: fullUrl};
      } catch {
        return null;
      }
    }
    const clean = trimmed.replace(/^@+/, '').replace(/\s+/g, '');
    if (!clean) return null;
    return {
      handle: `@${clean}`,
      url: `https://www.instagram.com/${encodeURIComponent(clean)}/`,
    };
  }

  if (platform === 'whatsapp') {
    if (/wa\.me|whatsapp\.com/i.test(trimmed)) {
      const fullUrl = ensureHttps(trimmed);
      if (!isSafeExternalUrl(fullUrl)) return null;
      return {handle: 'WhatsApp', url: fullUrl};
    }
    const digits = trimmed.replace(/[^\d]/g, '');
    if (digits.length < 7) return null;
    return {
      handle: `+${digits}`,
      url: `https://wa.me/${digits}`,
    };
  }

  // Google
  if (trimmed.includes('@') && !trimmed.includes('/') && !trimmed.includes(' ')) {
    return {
      handle: trimmed,
      url: `mailto:${trimmed}`,
    };
  }
  const fullUrl = ensureHttps(trimmed);
  if (!isSafeExternalUrl(fullUrl)) return null;
  try {
    const u = new URL(fullUrl);
    const label = u.hostname.replace(/^www\./, '');
    return {handle: label, url: fullUrl};
  } catch {
    return null;
  }
}

export function sanitizeSocialLinks(raw: unknown): ProfileSocialLinks | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const out: ProfileSocialLinks = {};
  let hasAny = false;

  for (const id of SOCIAL_PLATFORM_ORDER) {
    const entry = obj[id];
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Partial<SocialLinkEntry>;
    const url = typeof e.url === 'string' ? e.url.trim() : '';
    const handle = typeof e.handle === 'string' ? e.handle.trim() : '';
    if (!url && !handle) continue;
    out[id] = {
      handle: handle || url,
      url,
      displayOnProfile: Boolean(e.displayOnProfile),
      linkedAt: typeof e.linkedAt === 'number' ? e.linkedAt : undefined,
    };
    hasAny = true;
  }

  return hasAny ? out : undefined;
}

export interface VisibleSocialBadge {
  platform: SocialPlatformId;
  label: string;
  handle: string;
  url: string;
}

export function getVisibleSocialLinks(
  links?: ProfileSocialLinks
): VisibleSocialBadge[] {
  if (!links) return [];
  const badges: VisibleSocialBadge[] = [];
  for (const id of SOCIAL_PLATFORM_ORDER) {
    const entry = links[id];
    if (!entry || !entry.displayOnProfile || !entry.url) continue;
    if (!isSafeExternalUrl(entry.url) && !entry.url.startsWith('mailto:')) {
      continue;
    }
    badges.push({
      platform: id,
      label: SOCIAL_PLATFORM_META[id].label,
      handle: entry.handle || SOCIAL_PLATFORM_META[id].label,
      url: entry.url,
    });
  }
  return badges;
}

export function getActiveSocialLinks(
  links?: ProfileSocialLinks
): VisibleSocialBadge[] {
  return getVisibleSocialLinks(links);
}

/**
 * Returns active share-row targets in clean display order.
 * Automatically surfaces "Stories" right beside Instagram when Instagram is active.
 */
export function getShareRowSocialTargets(
  links?: ProfileSocialLinks
): VisibleSocialBadge[] {
  const active = getVisibleSocialLinks(links);
  const targets: VisibleSocialBadge[] = [];
  for (const item of active) {
    targets.push(item);
    if (item.platform === 'instagram') {
      targets.push({
        platform: 'stories',
        label: 'Stories',
        handle: item.handle,
        url: item.url,
      });
    }
  }
  return targets;
}

export const PRELISCO_BASE_URL = 'https://prelisco.ai.studio';

export function getCreatorPreliscoUrl(
  profile?: {socialLinks?: ProfileSocialLinks} | null
): string | undefined {
  const raw = profile?.socialLinks?.prelisco?.url?.trim();
  if (raw && isSafeExternalUrl(raw)) return raw;
  const handle = profile?.socialLinks?.prelisco?.handle?.trim();
  if (handle) {
    return normalizeSocialInput('prelisco', handle)?.url;
  }
  return undefined;
}

export function buildPreliscoHandoffUrl(params: {
  templateId: string;
  templateTitle: string;
  creatorHandle?: string;
  creatorPreliscoUrl?: string;
  creatorVoomcutId?: string;
  videoUrl?: string | null;
}): string {
  const handoffParams = new URLSearchParams({
    route: 'studio-preview',
    source: 'voomcut',
    attribution: 'VoomCut · Try this template',
    templateId: params.templateId || '',
    templateTitle: params.templateTitle || 'VoomCut Edit',
  });
  if (params.creatorHandle?.trim()) {
    handoffParams.set('creatorHandle', params.creatorHandle.trim());
  }
  if (params.creatorVoomcutId?.trim()) {
    handoffParams.set('creatorVoomcutId', params.creatorVoomcutId.trim());
  }
  if (params.creatorPreliscoUrl?.trim() && isSafeExternalUrl(params.creatorPreliscoUrl.trim())) {
    const cleanPrelisco = params.creatorPreliscoUrl.trim();
    handoffParams.set('creatorPreliscoUrl', cleanPrelisco);
    handoffParams.set('preliscoUrl', cleanPrelisco);
  }
  if (params.videoUrl?.trim() && isSafeExternalUrl(params.videoUrl.trim())) {
    handoffParams.set('videoUrl', params.videoUrl.trim());
  }
  return `${PRELISCO_BASE_URL}/?${handoffParams.toString()}`;
}

