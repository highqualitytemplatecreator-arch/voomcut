import {isSupabaseConfigured} from '../lib/supabase';
import {
  type AnalyticsRegion,
  type AudioCheckResult,
  type CloudSpace,
  type CloudSpaceItem,
  type CreatorNotification,
  type CreatorProfile,
  type CreatorXpLog,
  type CreatorXpSource,
  DEFAULT_VOOMCUT_PREFERENCES,
  normalizeCreatorPrivacy,
  type NotificationCategory,
  type NotificationChannel,
  type PayoutMethod,
  type PayoutRequest,
  type PublishedTemplate,
  type SupportTicket,
  type TemplateAdvancedOptions,
  type TemplateCategory,
  type TemplateComment,
  type TemplateDailyEvent,
  type TemplateDailyEventType,
  type TemplateReport,
  type VoomcutPreferences,
  type VoomcutProject,
} from '../types/editor';
import {
  deleteCloudProject,
  deleteCloudSpace,
  deleteCloudTemplate,
  detectAnalyticsRegion,
  fetchCloudCreatorXpLogs,
  fetchCloudPayoutRequests,
  fetchCloudProjects,
  fetchCloudSpaces,
  fetchCloudTemplateComments,
  fetchCloudTemplates,
  fetchTemplateDailyEvents,
  insertCloudCreatorXpLog,
  insertCloudTemplateComment,
  insertTemplateDailyEvent,
  maskAccountForDisplay,
  publishCloudTemplate,
  submitCloudPayoutRequest,
  syncCloudCreatorFollow,
  updateCloudProfile,
  updateCloudTemplateMetric,
  uploadTemplateMediaBlob,
  upsertCloudProject,
  upsertCloudSpace,
} from './supabaseData';
import {generateId, getProjectDuration} from './timecode';

const DB_NAME = 'voomcut_studio_db';
const DB_VERSION = 2;
const STORE_PROJECTS = 'projects';
const STORE_MEDIA = 'media_blobs';
const STORE_TEMPLATES = 'templates';
const CLEANED_LEGACY_SEEDS_KEY = 'voomcut_cleaned_seeds_v1';
const FALLBACK_PROJECTS_KEY = 'voomcut_projects_fallback';
const FALLBACK_TEMPLATES_KEY = 'voomcut_templates_fallback';
const CREATOR_PROFILE_KEY = 'voomcut_creator_profile_v1';
const CREATOR_NOTIFS_KEY = 'voomcut_creator_notifs_v1';
const PREFERENCES_KEY = 'voomcut_preferences_v1';
const SUPPORT_TICKETS_KEY = 'voomcut_support_tickets_v1';
const TEMPLATE_REPORTS_KEY = 'voomcut_template_reports_v1';
const CREATOR_XP_LOGS_KEY = 'voomcut_creator_xp_logs_v1';
const DAILY_EVENTS_KEY = 'voomcut_daily_events_v1';
const PAYOUT_REQUESTS_KEY = 'voomcut_payout_requests_v1';
const CLOUD_SPACES_KEY = 'voomcut_spaces_v1';
const CACHE_KEY_PREFIX = 'voomcut_cache_';
const PENDING_SYNC_QUEUE_KEY = 'voomcut_pending_sync_v1';

interface PendingSyncQueue {
  profile?: {userId: string; profile: CreatorProfile; updatedAt: number};
  projects: Record<string, {userId: string; project: VoomcutProject}>;
  comments: Array<{
    templateId: string;
    userId: string | null;
    comment: TemplateComment;
    nextCommentsCount?: number;
  }>;
}

function readPendingQueue(): PendingSyncQueue {
  if (typeof window === 'undefined') return {projects: {}, comments: []};
  try {
    const raw = window.localStorage.getItem(PENDING_SYNC_QUEUE_KEY);
    if (!raw) return {projects: {}, comments: []};
    const parsed = JSON.parse(raw) as Partial<PendingSyncQueue>;
    return {
      profile: parsed.profile,
      projects:
        parsed.projects && typeof parsed.projects === 'object'
          ? parsed.projects
          : {},
      comments: Array.isArray(parsed.comments) ? parsed.comments : [],
    };
  } catch {
    return {projects: {}, comments: []};
  }
}

function writePendingQueue(queue: PendingSyncQueue): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PENDING_SYNC_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // Ignore storage quota errors
  }
}

export function profileSnapshotKeyForUser(userId: string): string {
  return `${CREATOR_PROFILE_KEY}_${userId}`;
}

export function loadProfileSnapshotForUser(
  userId?: string | null
): CreatorProfile | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = window.localStorage.getItem(profileSnapshotKeyForUser(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CreatorProfile>;
    if (!parsed || typeof parsed !== 'object') return null;
    const cleanAvatar =
      parsed.avatarUrl && !parsed.avatarUrl.startsWith('blob:')
        ? parsed.avatarUrl
        : undefined;
    const cleanCover =
      parsed.coverUrl && !parsed.coverUrl.startsWith('blob:')
        ? parsed.coverUrl
        : undefined;
    return {
      ...loadCreatorProfile(),
      ...parsed,
      id: userId,
      avatarUrl: cleanAvatar,
      coverUrl: cleanCover,
    };
  } catch {
    return null;
  }
}

export function mergeNonEmptyProfile(
  local: CreatorProfile | null,
  remote: CreatorProfile
): CreatorProfile {
  if (!local) return remote;
  const pick = <T,>(rem: T | undefined, loc: T | undefined): T | undefined => {
    if (typeof rem === 'string') return (rem.trim() ? rem : loc) as T | undefined;
    return rem !== undefined && rem !== null ? rem : loc;
  };
  return {
    ...local,
    ...remote,
    displayName:
      remote.displayName?.trim() &&
      remote.displayName !== 'Voomcut Creator' &&
      remote.displayName !== 'Guest Creator'
        ? remote.displayName
        : local.displayName?.trim() || remote.displayName,
    handle:
      remote.handle?.trim() && remote.handle !== '@voomcut.creator'
        ? remote.handle
        : local.handle?.trim() || remote.handle,
    bio: pick(remote.bio, local.bio) ?? '',
    gender:
      remote.gender && remote.gender !== 'unspecified'
        ? remote.gender
        : local.gender ?? remote.gender,
    avatarUrl: pick(
      remote.avatarUrl?.startsWith('blob:') ? undefined : remote.avatarUrl,
      local.avatarUrl?.startsWith('blob:') ? undefined : local.avatarUrl
    ),
    coverUrl: pick(
      remote.coverUrl?.startsWith('blob:') ? undefined : remote.coverUrl,
      local.coverUrl?.startsWith('blob:') ? undefined : local.coverUrl
    ),
    socialLinks:
      remote.socialLinks && Object.keys(remote.socialLinks).length > 0
        ? {...(local.socialLinks ?? {}), ...remote.socialLinks}
        : local.socialLinks,
  };
}

export async function flushPendingSyncQueue(
  userId?: string | null
): Promise<void> {
  if (typeof window === 'undefined' || !userId || !isSupabaseConfigured()) {
    return;
  }
  const queue = readPendingQueue();
  let changed = false;

  if (queue.profile && queue.profile.userId === userId) {
    const ok = await updateCloudProfile(
      userId,
      queue.profile.profile,
      loadVoomcutPreferences()
    );
    if (ok) {
      delete queue.profile;
      changed = true;
    }
  }

  for (const [id, entry] of Object.entries(queue.projects)) {
    if (entry.userId !== userId) continue;
    const ok = await upsertCloudProject(userId, entry.project);
    if (ok) {
      delete queue.projects[id];
      changed = true;
    }
  }

  if (queue.comments.length > 0) {
    const remaining: PendingSyncQueue['comments'] = [];
    for (const item of queue.comments) {
      const ok = await insertCloudTemplateComment(
        item.templateId,
        item.userId ?? userId,
        item.comment,
        item.nextCommentsCount
      );
      if (!ok) {
        remaining.push(item);
      } else {
        changed = true;
      }
    }
    queue.comments = remaining;
  }

  if (changed) {
    writePendingQueue(queue);
  }
}

const LEGACY_SEED_MEDIA_IDS = new Set([
  'sample_coastal',
  'sample_tokyo',
  'sample_portrait',
]);
const LEGACY_SEED_NAMES = new Set([
  'Coastal Sunset Cut',
  'Tokyo Night Reels',
  'Studio Portrait Retouch',
]);

function isLegacySampleProject(project: VoomcutProject): boolean {
  if (!LEGACY_SEED_NAMES.has(project.name)) return false;
  if (project.mediaLibrary.length === 0) return false;
  return project.mediaLibrary.every((m) => LEGACY_SEED_MEDIA_IDS.has(m.id));
}

function normalizeTemplate(raw: PublishedTemplate): PublishedTemplate {
  const snapMeta = (
    raw.projectSnapshot as
      | (VoomcutProject & {
          templateMeta?: {
            hashtags?: string[];
            taskId?: string;
            editableClipIds?: string[];
            creatorHandle?: string;
            creatorName?: string;
            creatorAvatarUrl?: string;
            thumbnailUrl?: string;
            previewVideoUrl?: string;
            advancedOptions?: TemplateAdvancedOptions;
            audioCheck?: AudioCheckResult;
          };
        })
      | undefined
  )?.templateMeta;
  const fallbackMediaVideo = raw.projectSnapshot?.mediaLibrary?.find(
    (m) =>
      m.kind === 'video' &&
      m.presetUrl &&
      (m.presetUrl.startsWith('https://') || m.presetUrl.startsWith('http://'))
  )?.presetUrl;
  const fallbackMediaImage = raw.projectSnapshot?.mediaLibrary?.find(
    (m) =>
      m.kind === 'image' &&
      m.presetUrl &&
      (m.presetUrl.startsWith('https://') || m.presetUrl.startsWith('http://'))
  )?.presetUrl;
  return {
    ...raw,
    viewsCount: Number(raw.viewsCount) || 0,
    usesCount: Number(raw.usesCount) || 0,
    likesCount: Number(raw.likesCount) || 0,
    bookmarksCount: Number(raw.bookmarksCount) || 0,
    commentsCount: Number(raw.commentsCount) || 0,
    creatorName: raw.creatorName || snapMeta?.creatorName,
    creatorHandle: raw.creatorHandle || snapMeta?.creatorHandle,
    creatorAvatarUrl: raw.creatorAvatarUrl || snapMeta?.creatorAvatarUrl,
    thumbnailUrl: raw.thumbnailUrl || snapMeta?.thumbnailUrl || fallbackMediaImage,
    previewVideoUrl:
      raw.previewVideoUrl || snapMeta?.previewVideoUrl || fallbackMediaVideo,
    advancedOptions: raw.advancedOptions || snapMeta?.advancedOptions,
    audioCheck: raw.audioCheck || snapMeta?.audioCheck,
    category: raw.category ?? (raw.mode === 'photo' ? 'Photo' : 'Reels'),
    hashtags: Array.isArray(raw.hashtags)
      ? raw.hashtags
      : Array.isArray(snapMeta?.hashtags)
        ? snapMeta.hashtags
        : undefined,
    taskId: raw.taskId || snapMeta?.taskId,
    editableClipIds: Array.isArray(raw.editableClipIds)
      ? raw.editableClipIds
      : Array.isArray(snapMeta?.editableClipIds)
        ? snapMeta.editableClipIds
        : undefined,
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORE_TEMPLATES)) {
        db.createObjectStore(STORE_TEMPLATES, {keyPath: 'id'});
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function listLocalProjects(): Promise<VoomcutProject[]> {
  try {
    const db = await openDatabase();
    let projects = await new Promise<VoomcutProject[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result as VoomcutProject[]);
      req.onerror = () => reject(req.error);
    });

    if (
      typeof localStorage !== 'undefined' &&
      !localStorage.getItem(CLEANED_LEGACY_SEEDS_KEY)
    ) {
      const legacySeeds = projects.filter(isLegacySampleProject);
      for (const seed of legacySeeds) {
        await deleteLocalProject(seed.id);
      }
      projects = projects.filter((p) => !isLegacySampleProject(p));
      localStorage.setItem(CLEANED_LEGACY_SEEDS_KEY, '1');
    }

    return projects.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    try {
      const fallback = localStorage.getItem(FALLBACK_PROJECTS_KEY);
      if (fallback) {
        const parsed = JSON.parse(fallback) as VoomcutProject[];
        return parsed
          .filter((p) => !isLegacySampleProject(p))
          .sort((a, b) => b.updatedAt - a.updatedAt);
      }
    } catch {
      // Ignore parse errors
    }
    return [];
  }
}

async function putLocalProject(project: VoomcutProject): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).put(project);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const current = await listLocalProjects();
    const filtered = current.filter((p) => p.id !== project.id);
    localStorage.setItem(
      FALLBACK_PROJECTS_KEY,
      JSON.stringify([project, ...filtered])
    );
  }
}

async function deleteLocalProject(projectId: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).delete(projectId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const current = await listLocalProjects();
    const filtered = current.filter((p) => p.id !== projectId);
    localStorage.setItem(FALLBACK_PROJECTS_KEY, JSON.stringify(filtered));
  }
}

export async function listProjects(
  userId?: string | null
): Promise<VoomcutProject[]> {
  const local = await listLocalProjects();
  if (!userId) return local;

  const cloud = await fetchCloudProjects(userId);
  if (cloud.length === 0) return local;

  const merged = new Map<string, VoomcutProject>();
  for (const p of local) {
    merged.set(p.id, p);
  }
  for (const c of cloud) {
    const existing = merged.get(c.id);
    if (!existing || c.updatedAt >= existing.updatedAt) {
      merged.set(c.id, c);
      await putLocalProject(c);
    }
  }
  return Array.from(merged.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

function canAutoUpload(prefs: VoomcutPreferences): boolean {
  if (!prefs.autoUploadCloud) return false;
  if (!prefs.syncWifiOnly) return true;
  if (typeof navigator !== 'undefined') {
    const conn = (navigator as Navigator & {connection?: {type?: string}})
      .connection;
    if (conn?.type && conn.type === 'cellular') {
      return false;
    }
  }
  return true;
}

export async function saveProject(
  project: VoomcutProject,
  userId?: string | null,
  options?: {preserveUpdatedAt?: boolean}
): Promise<void> {
  const safeThumb =
    project.thumbnailUrl && !project.thumbnailUrl.startsWith('blob:')
      ? project.thumbnailUrl
      : undefined;
  const updated: VoomcutProject = options?.preserveUpdatedAt
    ? {...project, thumbnailUrl: safeThumb}
    : {...project, thumbnailUrl: safeThumb, updatedAt: Date.now()};
  await putLocalProject(updated);
  if (userId && canAutoUpload(loadVoomcutPreferences())) {
    const synced = await upsertCloudProject(userId, updated);
    if (!synced) {
      const q = readPendingQueue();
      q.projects[updated.id] = {userId, project: updated};
      writePendingQueue(q);
    }
  }
}

export async function deleteProject(
  projectId: string,
  userId?: string | null
): Promise<void> {
  await deleteLocalProject(projectId);
  if (userId) {
    void deleteCloudProject(userId, projectId);
  }
}

export async function duplicateProject(
  project: VoomcutProject,
  userId?: string | null
): Promise<VoomcutProject> {
  const copy: VoomcutProject = {
    ...structuredClone(project),
    id: generateId('proj'),
    name: `${project.name} (Copy)`,
    updatedAt: Date.now(),
  };
  await saveProject(copy, userId);
  return copy;
}

async function listLocalTemplates(): Promise<PublishedTemplate[]> {
  try {
    const db = await openDatabase();
    const items = await new Promise<PublishedTemplate[]>((resolve, reject) => {
      const tx = db.transaction(STORE_TEMPLATES, 'readonly');
      const req = tx.objectStore(STORE_TEMPLATES).getAll();
      req.onsuccess = () => resolve(req.result as PublishedTemplate[]);
      req.onerror = () => reject(req.error);
    });
    return items.map(normalizeTemplate);
  } catch {
    try {
      const fallback = localStorage.getItem(FALLBACK_TEMPLATES_KEY);
      if (fallback) {
        return (JSON.parse(fallback) as PublishedTemplate[]).map(
          normalizeTemplate
        );
      }
    } catch {
      // Ignore parse errors
    }
    return [];
  }
}

async function putLocalTemplate(template: PublishedTemplate): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_TEMPLATES, 'readwrite');
      tx.objectStore(STORE_TEMPLATES).put(template);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const current = await listLocalTemplates();
    const filtered = current.filter((t) => t.id !== template.id);
    localStorage.setItem(
      FALLBACK_TEMPLATES_KEY,
      JSON.stringify([template, ...filtered])
    );
  }
}

export async function listTemplates(): Promise<{
  templates: PublishedTemplate[];
  supabaseConfigured: boolean;
}> {
  const localItems = await listLocalTemplates();
  const remoteItems = await fetchCloudTemplates();
  const configured = isSupabaseConfigured();

  const byId = new Map<string, PublishedTemplate>();
  for (const t of localItems) {
    byId.set(t.id, t);
  }
  for (const t of remoteItems) {
    if (t.id) {
      byId.set(t.id, t);
    }
  }

  const merged = Array.from(byId.values()).sort(
    (a, b) => b.publishedAt - a.publishedAt
  );
  return {templates: merged, supabaseConfigured: configured};
}

function inlineDataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length < 2) return null;
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch?.[1] || 'application/octet-stream';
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

function guessMediaExtension(kind: string, mimeType?: string): string {
  const mime = (mimeType || '').toLowerCase();
  if (mime.includes('png')) return 'png';
  if (mime.includes('webp')) return 'webp';
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg';
  if (mime.includes('webm')) return 'webm';
  if (mime.includes('mp4')) return 'mp4';
  if (mime.includes('wav')) return 'wav';
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3';
  if (kind === 'video') return 'mp4';
  if (kind === 'audio') return 'mp3';
  return 'jpg';
}

export async function publishProjectAsTemplate(
  project: VoomcutProject,
  meta?: {
    title?: string;
    description?: string;
    category?: Exclude<TemplateCategory, 'All'>;
    creatorName?: string;
    creatorHandle?: string;
    creatorAvatarUrl?: string;
    creatorPreliscoUrl?: string;
    creatorVoomcutId?: string;
    userId?: string | null;
    hashtags?: string[];
    taskId?: string;
    thumbnailUrl?: string;
    editableClipIds?: string[];
    lockedClipIds?: string[];
    advancedOptions?: TemplateAdvancedOptions;
    audioCheck?: AudioCheckResult;
  }
): Promise<{template: PublishedTemplate; syncedToCloud: boolean}> {
  const rawSnapshot = structuredClone(project);
  const tplId = generateId('tpl');
  const folder = meta?.userId ? `users/${meta.userId}` : 'public';
  let previewVideoUrl: string | undefined;

  // Upload media blobs cleanly to `template-media` so any user on any device can play & edit the template.
  const sanitizedMedia = await Promise.all(
    rawSnapshot.mediaLibrary.map(async (asset) => {
      let resolvedUrl: string | undefined =
        asset.presetUrl &&
        !asset.presetUrl.startsWith('blob:') &&
        !asset.presetUrl.startsWith('data:')
          ? asset.presetUrl
          : undefined;

      if (!resolvedUrl && isSupabaseConfigured()) {
        let blob: Blob | null = await getMediaBlob(asset.id);
        if (!blob && asset.presetUrl?.startsWith('data:')) {
          blob = inlineDataUrlToBlob(asset.presetUrl);
        }
        // Upload up to 25MB per media asset so mobile connections remain fast & responsive.
        if (blob && blob.size > 0 && blob.size <= 25 * 1024 * 1024) {
          const ext = guessMediaExtension(
            asset.kind,
            asset.mimeType || blob.type
          );
          const uploadedUrl = await Promise.race([
            uploadTemplateMediaBlob(
              `${folder}/${tplId}/${asset.id}.${ext}`,
              blob,
              asset.mimeType || blob.type || undefined
            ).catch(() => null),
            new Promise<null>((resolve) => {
              globalThis.setTimeout(() => resolve(null), 6000);
            }),
          ]);
          if (uploadedUrl) {
            resolvedUrl = uploadedUrl;
          }
        }
      }

      if (asset.kind === 'video' && resolvedUrl && !previewVideoUrl) {
        previewVideoUrl = resolvedUrl;
      }

      return {
        id: asset.id,
        name: asset.name,
        kind: asset.kind,
        duration: asset.duration,
        width: asset.width,
        height: asset.height,
        mimeType: asset.mimeType,
        presetUrl: resolvedUrl,
      };
    })
  );

  const cleanHashtags = Array.isArray(meta?.hashtags)
    ? meta.hashtags
        .map((h) => h.trim().replace(/^#+/, ''))
        .filter(Boolean)
        .slice(0, 12)
    : undefined;
  const editableIds = Array.isArray(meta?.editableClipIds)
    ? meta.editableClipIds
    : rawSnapshot.clips.filter((c) => c.templateEditable !== false).map((c) => c.id);
  const editableSet = new Set(editableIds);
  const lockedIds = Array.isArray(meta?.lockedClipIds)
    ? meta.lockedClipIds
    : rawSnapshot.clips.filter((c) => !editableSet.has(c.id)).map((c) => c.id);
  const audioTracks = rawSnapshot.clips.filter(
    (c) =>
      c.type === 'audio' ||
      (c.type === 'video' && !c.muted && c.volume > 0)
  );
  const audioInfo = {
    tracksCount: audioTracks.length,
    trackNames: audioTracks
      .map((c) => c.name?.trim())
      .filter((n): n is string => Boolean(n))
      .slice(0, 6),
  };

  const coverThumb =
    meta?.thumbnailUrl ||
    project.thumbnailUrl ||
    sanitizedMedia.find((m) => m.kind === 'image' && m.presetUrl)?.presetUrl ||
    project.mediaLibrary.find((m) => m.thumbnailUrl || m.presetUrl)
      ?.thumbnailUrl ||
    project.mediaLibrary.find((m) => m.presetUrl)?.presetUrl;

  const cleanCreatorName = meta?.creatorName?.trim() || 'VoomCut Creator';
  const cleanCreatorHandle = meta?.creatorHandle?.trim()
    ? meta.creatorHandle.trim().startsWith('@')
      ? meta.creatorHandle.trim()
      : `@${meta.creatorHandle.trim()}`
    : undefined;

  const exactClipCount = (() => {
    const mainVisual = rawSnapshot.clips.filter(
      (c) => c.track === 'main' && (c.type === 'video' || c.type === 'image')
    );
    const pool =
      mainVisual.length > 0
        ? mainVisual
        : rawSnapshot.clips.filter((c) => c.type === 'video' || c.type === 'image');
    const lockedSet = new Set(lockedIds);
    const unlocked = pool.filter(
      (c) =>
        !lockedSet.has(c.id) &&
        editableSet.has(c.id) &&
        c.templateEditable !== false
    );
    if (unlocked.length > 0) return unlocked.length;
    if (pool.length > 0) return pool.length;
    return Math.max(1, editableIds.length || 1);
  })();

  const snapshot: VoomcutProject & {
    templateMeta?: {
      hashtags?: string[];
      taskId?: string;
      clipCount?: number;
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
  } = {
    ...rawSnapshot,
    mediaLibrary: sanitizedMedia,
    thumbnailUrl: undefined,
    templateMeta: {
      hashtags: cleanHashtags,
      taskId: meta?.taskId || undefined,
      clipCount: exactClipCount,
      editableClipIds: editableIds,
      lockedClipIds: lockedIds,
      audioInfo,
      creatorName: cleanCreatorName,
      creatorHandle: cleanCreatorHandle,
      creatorAvatarUrl: meta?.creatorAvatarUrl,
      creatorPreliscoUrl: meta?.creatorPreliscoUrl?.trim() || undefined,
      creatorVoomcutId:
        meta?.creatorVoomcutId?.trim() || cleanCreatorHandle || undefined,
      thumbnailUrl:
        coverThumb && !coverThumb.startsWith('blob:') ? coverThumb : undefined,
      previewVideoUrl,
      advancedOptions: meta?.advancedOptions,
      audioCheck: meta?.audioCheck,
    },
  };

  const template: PublishedTemplate = {
    id: tplId,
    title: (meta?.title || project.name).trim() || 'Untitled Template',
    description: meta?.description?.trim() || undefined,
    category:
      meta?.category ?? (project.mode === 'photo' ? 'Photo' : 'Reels'),
    hashtags: cleanHashtags,
    taskId: meta?.taskId || undefined,
    clipCount: exactClipCount,
    editableClipIds: editableIds,
    lockedClipIds: lockedIds,
    audioInfo,
    aspectRatio: project.aspectRatio,
    mode: project.mode,
    duration: getProjectDuration(project.clips),
    thumbnailUrl: coverThumb,
    previewVideoUrl,
    creatorName: cleanCreatorName,
    creatorId: meta?.userId ?? null,
    creatorHandle: cleanCreatorHandle,
    creatorAvatarUrl: meta?.creatorAvatarUrl,
    creatorPreliscoUrl: meta?.creatorPreliscoUrl?.trim() || undefined,
    creatorVoomcutId:
      meta?.creatorVoomcutId?.trim() || cleanCreatorHandle || undefined,
    viewsCount: 0,
    usesCount: 0,
    likesCount: 0,
    bookmarksCount: 0,
    commentsCount: 0,
    advancedOptions: meta?.advancedOptions,
    audioCheck: meta?.audioCheck,
    projectSnapshot: snapshot,
    publishedAt: Date.now(),
    source: 'local',
  };

  await putLocalTemplate(template);

  // Sync to Supabase with a clean 7s cap so publishing never stalls or drops the local template.
  const cloudPromise = publishCloudTemplate(
    meta?.userId ?? null,
    template
  ).then(async (res) => {
    if (res.thumbnailUrl) template.thumbnailUrl = res.thumbnailUrl;
    if (res.previewVideoUrl) template.previewVideoUrl = res.previewVideoUrl;
    if (res.creatorAvatarUrl) template.creatorAvatarUrl = res.creatorAvatarUrl;
    if (res.synced) {
      template.source = 'supabase';
      await putLocalTemplate(template);
    }
    return res;
  });

  const cloudResult = await Promise.race([
    cloudPromise,
    new Promise<{
      synced: boolean;
      thumbnailUrl?: string;
      previewVideoUrl?: string;
      creatorAvatarUrl?: string;
    }>((resolve) => {
      globalThis.setTimeout(() => resolve({synced: false}), 7000);
    }),
  ]);

  return {template, syncedToCloud: cloudResult.synced};
}

export async function incrementTemplateMetric(
  template: PublishedTemplate,
  field:
    | 'viewsCount'
    | 'usesCount'
    | 'likesCount'
    | 'bookmarksCount'
    | 'commentsCount',
  delta = 1
): Promise<PublishedTemplate> {
  const nextVal = Math.max(0, (Number(template[field]) || 0) + delta);
  const updated: PublishedTemplate = {
    ...template,
    [field]: nextVal,
  };
  await putLocalTemplate(updated);
  const columnMap = {
    viewsCount: 'views_count',
    usesCount: 'uses_count',
    likesCount: 'likes_count',
    bookmarksCount: 'bookmarks_count',
    commentsCount: 'comments_count',
  } as const;
  void updateCloudTemplateMetric(template.id, columnMap[field], nextVal);
  return updated;
}

export async function deletePublishedTemplate(templateId: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_TEMPLATES, 'readwrite');
      tx.objectStore(STORE_TEMPLATES).delete(templateId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const current = await listLocalTemplates();
    const filtered = current.filter((t) => t.id !== templateId);
    localStorage.setItem(FALLBACK_TEMPLATES_KEY, JSON.stringify(filtered));
  }
  void deleteCloudTemplate(templateId);
}

export function loadCreatorProfile(): CreatorProfile {
  const fallback: CreatorProfile = {
    id: 'creator_guest',
    displayName: 'Guest Creator',
    handle: '@guest.voomcut',
    bio: 'Video & photo editor in Voomcut.',
    isPro: false,
    isCreator: false,
    creatorStatus: 'standard',
    creatorLevel: 1,
    creatorXp: 0,
    followingCount: 0,
    followersCount: 0,
    likesCount: 0,
    views30d: 0,
    uses30d: 0,
    rewardsUsd30d: 0,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(CREATOR_PROFILE_KEY);
    if (!raw) {
      window.localStorage.setItem(CREATOR_PROFILE_KEY, JSON.stringify(fallback));
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<CreatorProfile>;
    const isCreator = Boolean(parsed.isCreator);
    const creatorStatus: CreatorProfile['creatorStatus'] = isCreator
      ? 'verified'
      : parsed.creatorStatus === 'applied' || Boolean(parsed.appliedAt)
        ? 'applied'
        : 'standard';
    return {
      ...fallback,
      ...parsed,
      isCreator,
      creatorStatus,
      creatorLevel: Math.max(1, Number(parsed.creatorLevel) || 1),
      creatorXp: Math.max(0, Number(parsed.creatorXp) || 0),
      followingCount: Math.max(0, Number(parsed.followingCount) || 0),
      followersCount: Math.max(0, Number(parsed.followersCount) || 0),
      likesCount: Math.max(0, Number(parsed.likesCount) || 0),
      views30d: Math.max(0, Number(parsed.views30d) || 0),
      uses30d: Math.max(0, Number(parsed.uses30d) || 0),
      rewardsUsd30d: Math.max(0, Number(parsed.rewardsUsd30d) || 0),
    };
  } catch {
    return fallback;
  }
}

export async function saveCreatorProfile(
  profile: CreatorProfile,
  userId?: string | null
): Promise<{profile: CreatorProfile; syncedToCloud: boolean}> {
  const cleanProfile: CreatorProfile = {
    ...profile,
    avatarUrl:
      profile.avatarUrl && !profile.avatarUrl.startsWith('blob:')
        ? profile.avatarUrl
        : undefined,
    coverUrl:
      profile.coverUrl && !profile.coverUrl.startsWith('blob:')
        ? profile.coverUrl
        : undefined,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        CREATOR_PROFILE_KEY,
        JSON.stringify(cleanProfile)
      );
      if (userId) {
        window.localStorage.setItem(
          profileSnapshotKeyForUser(userId),
          JSON.stringify(cleanProfile)
        );
      }
    } catch {
      // Ignore quota errors
    }
  }
  let syncedToCloud = false;
  let finalProfile = cleanProfile;
  if (userId) {
    syncedToCloud = await updateCloudProfile(
      userId,
      cleanProfile,
      loadVoomcutPreferences()
    );
    if (syncedToCloud && typeof window !== 'undefined') {
      finalProfile = {...cleanProfile, lastSyncedAt: Date.now()};
      try {
        window.localStorage.setItem(
          CREATOR_PROFILE_KEY,
          JSON.stringify(finalProfile)
        );
        window.localStorage.setItem(
          profileSnapshotKeyForUser(userId),
          JSON.stringify(finalProfile)
        );
      } catch {
        // Ignore
      }
      const q = readPendingQueue();
      if (q.profile?.userId === userId) {
        delete q.profile;
        writePendingQueue(q);
      }
    } else if (!syncedToCloud) {
      const q = readPendingQueue();
      q.profile = {userId, profile: cleanProfile, updatedAt: Date.now()};
      writePendingQueue(q);
    }
  }
  return {profile: finalProfile, syncedToCloud};
}

export function loadVoomcutPreferences(): VoomcutPreferences {
  if (typeof window === 'undefined') return {...DEFAULT_VOOMCUT_PREFERENCES};
  try {
    const raw = window.localStorage.getItem(PREFERENCES_KEY);
    if (!raw) return {...DEFAULT_VOOMCUT_PREFERENCES};
    const parsed = JSON.parse(raw) as Partial<VoomcutPreferences>;
    return {
      ...DEFAULT_VOOMCUT_PREFERENCES,
      ...parsed,
      blockedUsers: Array.isArray(parsed.blockedUsers)
        ? parsed.blockedUsers
        : [],
      favoriteTemplateIds: Array.isArray(parsed.favoriteTemplateIds)
        ? parsed.favoriteTemplateIds
        : [],
      likedTemplateIds: Array.isArray(parsed.likedTemplateIds)
        ? parsed.likedTemplateIds
        : [],
      followedCreators: Array.isArray(parsed.followedCreators)
        ? parsed.followedCreators
        : [],
      templateComments:
        parsed.templateComments && typeof parsed.templateComments === 'object'
          ? parsed.templateComments
          : {},
      purchasedItemIds: Array.isArray(parsed.purchasedItemIds)
        ? parsed.purchasedItemIds
        : [],
      viewHistory: Array.isArray(parsed.viewHistory) ? parsed.viewHistory : [],
      inspirationNotes: Array.isArray(parsed.inspirationNotes)
        ? parsed.inspirationNotes
        : [],
      privacy: normalizeCreatorPrivacy(parsed.privacy),
    };
  } catch {
    return {...DEFAULT_VOOMCUT_PREFERENCES};
  }
}

export async function saveVoomcutPreferences(
  prefs: VoomcutPreferences,
  userId?: string | null,
  profile?: CreatorProfile
): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PREFERENCES_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore quota errors
    }
  }
  if (userId && profile) {
    void updateCloudProfile(userId, profile, prefs);
  }
}

export function saveLocalSupportTicket(ticket: SupportTicket): SupportTicket[] {
  if (typeof window === 'undefined') return [ticket];
  try {
    const raw = window.localStorage.getItem(SUPPORT_TICKETS_KEY);
    const prev = raw ? (JSON.parse(raw) as SupportTicket[]) : [];
    const next = [ticket, ...prev].slice(0, 20);
    window.localStorage.setItem(SUPPORT_TICKETS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [ticket];
  }
}

export function loadLocalSupportTickets(): SupportTicket[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SUPPORT_TICKETS_KEY);
    return raw ? (JSON.parse(raw) as SupportTicket[]) : [];
  } catch {
    return [];
  }
}

function normalizeNotification(
  raw: Partial<CreatorNotification>
): CreatorNotification {
  return {
    id: raw.id || generateId('notif'),
    title: raw.title || 'Voomcut Notification',
    body: raw.body || '',
    category: raw.category ?? 'Account',
    channel: raw.channel ?? 'messages',
    createdAt: raw.createdAt ?? Date.now(),
    read: Boolean(raw.read),
    learnMoreLabel: raw.learnMoreLabel,
    targetScreen: raw.targetScreen,
  };
}

export function loadCreatorNotifications(): CreatorNotification[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CREATOR_NOTIFS_KEY);
    if (!raw) return [];
    return (JSON.parse(raw) as Partial<CreatorNotification>[]).map(
      normalizeNotification
    );
  } catch {
    return [];
  }
}

export function addCreatorNotification(
  title: string,
  body: string,
  category: NotificationCategory = 'Account',
  channel: NotificationChannel = 'messages',
  targetScreen?: CreatorNotification['targetScreen']
): CreatorNotification[] {
  const existing = loadCreatorNotifications();
  const next: CreatorNotification[] = [
    {
      id: generateId('notif'),
      title,
      body,
      category,
      channel,
      createdAt: Date.now(),
      read: false,
      learnMoreLabel: targetScreen ? 'Open details' : undefined,
      targetScreen,
    },
    ...existing,
  ].slice(0, 40);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CREATOR_NOTIFS_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  }
  return next;
}

const READ_NOTIFS_KEY = 'voomcut_read_notif_ids_v1';

export function loadReadNotificationIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(READ_NOTIFS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function markNotificationIdsRead(ids: string[]): Set<string> {
  const merged = new Set([...loadReadNotificationIds(), ...ids]);
  const arr = Array.from(merged).slice(-200);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(READ_NOTIFS_KEY, JSON.stringify(arr));
    } catch {
      // Ignore
    }
  }
  return new Set(arr);
}

export function markAllCreatorNotificationsRead(
  extraIds: string[] = []
): CreatorNotification[] {
  const next = loadCreatorNotifications().map((n) => ({...n, read: true}));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CREATOR_NOTIFS_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  }
  markNotificationIdsRead([...next.map((n) => n.id), ...extraIds]);
  return next;
}

export async function saveMediaBlob(id: string, blob: Blob): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      tx.objectStore(STORE_MEDIA).put({id, blob});
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // In-memory cache still works for current session if IndexedDB is blocked
  }
}

export async function getMediaBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openDatabase();
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readonly');
      const req = tx.objectStore(STORE_MEDIA).get(id);
      req.onsuccess = () => {
        const record = req.result as {id: string; blob: Blob} | undefined;
        resolve(record?.blob ?? null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveProxyBlob(mediaId: string, blob: Blob): Promise<void> {
  await saveMediaBlob(`proxy_${mediaId}`, blob);
}

export async function getProxyBlob(mediaId: string): Promise<Blob | null> {
  return getMediaBlob(`proxy_${mediaId}`);
}

export function loadLocalTemplateReports(): TemplateReport[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(TEMPLATE_REPORTS_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as TemplateReport[];
  } catch {
    return [];
  }
}

export function saveLocalTemplateReport(
  report: TemplateReport
): TemplateReport[] {
  const next = [
    report,
    ...loadLocalTemplateReports().filter((r) => r.id !== report.id),
  ].slice(0, 50);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(TEMPLATE_REPORTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  }
  return next;
}

export async function calculateLocalCacheBytes(): Promise<number> {
  let bytes = 0;

  if (typeof window !== 'undefined') {
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(CACHE_KEY_PREFIX)) {
          const v = window.localStorage.getItem(k) || '';
          bytes += (k.length + v.length) * 2;
        }
      }
    } catch {
      // Ignore
    }
  }

  try {
    const activeProjects = await listLocalProjects();
    const activeMediaIds = new Set<string>();
    for (const proj of activeProjects) {
      for (const m of proj.mediaLibrary) {
        activeMediaIds.add(m.id);
      }
      if (proj.thumbnailUrl && proj.thumbnailUrl.startsWith('data:')) {
        bytes += proj.thumbnailUrl.length;
      }
    }

    const db = await openDatabase();
    const mediaRecords = await new Promise<{id: string; blob: Blob}[]>(
      (resolve, reject) => {
        const tx = db.transaction(STORE_MEDIA, 'readonly');
        const req = tx.objectStore(STORE_MEDIA).getAll();
        req.onsuccess = () =>
          resolve((req.result as {id: string; blob: Blob}[]) ?? []);
        req.onerror = () => reject(req.error);
      }
    );
    for (const rec of mediaRecords) {
      const baseId = rec.id.startsWith('proxy_') ? rec.id.slice(6) : rec.id;
      if (
        (rec.id.startsWith('proxy_') || !activeMediaIds.has(baseId)) &&
        rec.blob instanceof Blob
      ) {
        bytes += rec.blob.size;
      }
    }
  } catch {
    // IndexedDB unavailable
  }

  return bytes;
}

export async function clearLocalCache(): Promise<number> {
  if (typeof window !== 'undefined') {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(CACHE_KEY_PREFIX)) {
          toRemove.push(k);
        }
      }
      for (const k of toRemove) {
        window.localStorage.removeItem(k);
      }
    } catch {
      // Ignore
    }
  }

  try {
    const activeProjects = await listLocalProjects();
    const activeMediaIds = new Set<string>();
    for (const proj of activeProjects) {
      for (const m of proj.mediaLibrary) {
        activeMediaIds.add(m.id);
      }
      if (proj.thumbnailUrl && proj.thumbnailUrl.startsWith('data:')) {
        await putLocalProject({...proj, thumbnailUrl: undefined});
      }
    }

    const db = await openDatabase();
    const mediaRecords = await new Promise<{id: string; blob: Blob}[]>(
      (resolve, reject) => {
        const tx = db.transaction(STORE_MEDIA, 'readonly');
        const req = tx.objectStore(STORE_MEDIA).getAll();
        req.onsuccess = () =>
          resolve((req.result as {id: string; blob: Blob}[]) ?? []);
        req.onerror = () => reject(req.error);
      }
    );
    const orphanIds = mediaRecords
      .filter((r) => {
        const baseId = r.id.startsWith('proxy_') ? r.id.slice(6) : r.id;
        return r.id.startsWith('proxy_') || !activeMediaIds.has(baseId);
      })
      .map((r) => r.id);

    if (orphanIds.length > 0) {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_MEDIA, 'readwrite');
        const store = tx.objectStore(STORE_MEDIA);
        for (const id of orphanIds) {
          store.delete(id);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }
  } catch {
    // Ignore
  }

  if (typeof caches !== 'undefined') {
    try {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.includes('runtime') || k.includes('cache'))
          .map((k) => caches.delete(k))
      );
    } catch {
      // Ignore
    }
  }

  return calculateLocalCacheBytes();
}

export async function clearAllLocalWorkspaceData(): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(FALLBACK_PROJECTS_KEY);
      window.localStorage.removeItem(FALLBACK_TEMPLATES_KEY);
      window.localStorage.removeItem(CREATOR_PROFILE_KEY);
      window.localStorage.removeItem(CREATOR_NOTIFS_KEY);
      window.localStorage.removeItem(READ_NOTIFS_KEY);
      window.localStorage.removeItem(PREFERENCES_KEY);
      window.localStorage.removeItem(SUPPORT_TICKETS_KEY);
      window.localStorage.removeItem(CREATOR_XP_LOGS_KEY);
      window.localStorage.removeItem(DAILY_EVENTS_KEY);
      window.localStorage.removeItem(PAYOUT_REQUESTS_KEY);
    } catch {
      // Ignore
    }
  }
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        [STORE_PROJECTS, STORE_MEDIA, STORE_TEMPLATES],
        'readwrite'
      );
      tx.objectStore(STORE_PROJECTS).clear();
      tx.objectStore(STORE_MEDIA).clear();
      tx.objectStore(STORE_TEMPLATES).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

// ---------- Cloud + Local Sync for Comments, Follows, XP, Daily Analytics & Payouts ----------

export async function loadMergedTemplateComments(
  templateId?: string
): Promise<Record<string, TemplateComment[]>> {
  const localPrefs = loadVoomcutPreferences();
  const localMap = localPrefs.templateComments ?? {};
  const cloudMap = await fetchCloudTemplateComments(templateId);

  const merged: Record<string, TemplateComment[]> = {...localMap};
  for (const [tid, remoteList] of Object.entries(cloudMap)) {
    const seen = new Set<string>();
    const combined: TemplateComment[] = [];
    for (const c of [...remoteList, ...(merged[tid] ?? [])]) {
      if (!c.id || seen.has(c.id)) continue;
      seen.add(c.id);
      combined.push(c);
    }
    combined.sort((a, b) => b.createdAt - a.createdAt);
    merged[tid] = combined.slice(0, 80);
  }
  return merged;
}

export async function addMergedTemplateComment(
  templateId: string,
  userId: string | null | undefined,
  comment: TemplateComment,
  nextCommentsCount?: number
): Promise<boolean> {
  const synced = await insertCloudTemplateComment(
    templateId,
    userId ?? null,
    comment,
    nextCommentsCount
  );
  if (!synced) {
    const q = readPendingQueue();
    q.comments.push({
      templateId,
      userId: userId ?? null,
      comment,
      nextCommentsCount,
    });
    q.comments = q.comments.slice(-50);
    writePendingQueue(q);
  }
  return synced;
}

export async function syncFollowCreator(
  userId: string | null | undefined,
  creatorHandle: string,
  follow: boolean
): Promise<void> {
  if (!userId) return;
  await syncCloudCreatorFollow(userId, creatorHandle, follow);
}

function readLocalXpLogs(): CreatorXpLog[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CREATOR_XP_LOGS_KEY);
    return raw ? (JSON.parse(raw) as CreatorXpLog[]) : [];
  } catch {
    return [];
  }
}

function writeLocalXpLogs(logs: CreatorXpLog[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      CREATOR_XP_LOGS_KEY,
      JSON.stringify(logs.slice(0, 120))
    );
  } catch {
    // Ignore
  }
}

export async function listCreatorXpLogs(
  userId?: string | null
): Promise<CreatorXpLog[]> {
  const targetUser = userId ?? null;
  const local = readLocalXpLogs().filter(
    (l) => (l.userId ?? null) === targetUser
  );
  if (!userId) return local;
  const remote = await fetchCloudCreatorXpLogs(userId);
  if (remote.length === 0) return local;
  const byId = new Map<string, CreatorXpLog>();
  for (const item of [...remote, ...local]) {
    if (item.id && !byId.has(item.id)) {
      byId.set(item.id, item);
    }
  }
  const merged = Array.from(byId.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 120);
  writeLocalXpLogs([
    ...merged,
    ...readLocalXpLogs().filter((l) => (l.userId ?? null) !== userId),
  ]);
  return merged;
}

export async function recordCreatorXpEvent(input: {
  userId?: string | null;
  amount: number;
  source: CreatorXpSource;
  referenceId?: string;
  label: string;
}): Promise<CreatorXpLog[]> {
  const entry: CreatorXpLog = {
    id: generateId('xp'),
    userId: input.userId ?? null,
    amount: Math.max(1, Math.round(input.amount)),
    source: input.source,
    referenceId: input.referenceId,
    label: input.label,
    createdAt: Date.now(),
  };
  const next = [entry, ...readLocalXpLogs()].slice(0, 120);
  writeLocalXpLogs(next);
  if (input.userId) {
    void insertCloudCreatorXpLog(entry);
  }
  return next;
}

function readLocalDailyEvents(): TemplateDailyEvent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DAILY_EVENTS_KEY);
    return raw ? (JSON.parse(raw) as TemplateDailyEvent[]) : [];
  } catch {
    return [];
  }
}

function writeLocalDailyEvents(events: TemplateDailyEvent[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      DAILY_EVENTS_KEY,
      JSON.stringify(events.slice(0, 1200))
    );
  } catch {
    // Ignore
  }
}

export async function recordTemplateDailyEvent(input: {
  templateId: string;
  creatorId?: string | null;
  eventType: TemplateDailyEventType;
  region?: Exclude<AnalyticsRegion, 'All'>;
}): Promise<void> {
  const event: TemplateDailyEvent = {
    id: generateId('evt'),
    templateId: input.templateId,
    creatorId: input.creatorId ?? null,
    eventType: input.eventType,
    eventDate: new Date().toISOString().slice(0, 10),
    region: input.region ?? detectAnalyticsRegion(),
    createdAt: Date.now(),
  };
  const next = [event, ...readLocalDailyEvents()].slice(0, 1200);
  writeLocalDailyEvents(next);
  void insertTemplateDailyEvent(event);
}

export async function listTemplateDailyEvents(
  templateIds: string[],
  daysBack = 30
): Promise<TemplateDailyEvent[]> {
  const cutoffDate = new Date(Date.now() - daysBack * 86400000)
    .toISOString()
    .slice(0, 10);
  const idSet = new Set(templateIds);
  const local = readLocalDailyEvents().filter(
    (e) =>
      e.eventDate >= cutoffDate &&
      (idSet.size === 0 || idSet.has(e.templateId) || e.templateId === 'studio_export')
  );
  const remote = await fetchTemplateDailyEvents(templateIds, daysBack);
  if (remote.length === 0) return local;
  const byId = new Map<string, TemplateDailyEvent>();
  for (const e of [...remote, ...local]) {
    if (e.id && !byId.has(e.id)) {
      byId.set(e.id, e);
    }
  }
  return Array.from(byId.values()).sort((a, b) => b.createdAt - a.createdAt);
}

function readLocalPayoutRequests(): PayoutRequest[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PAYOUT_REQUESTS_KEY);
    return raw ? (JSON.parse(raw) as PayoutRequest[]) : [];
  } catch {
    return [];
  }
}

function writeLocalPayoutRequests(items: PayoutRequest[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      PAYOUT_REQUESTS_KEY,
      JSON.stringify(items.slice(0, 50))
    );
  } catch {
    // Ignore
  }
}

export async function listPayoutRequests(
  userId?: string | null
): Promise<PayoutRequest[]> {
  const local = readLocalPayoutRequests();
  if (!userId) return local;
  const remote = await fetchCloudPayoutRequests(userId);
  if (remote.length === 0) return local;
  const byId = new Map<string, PayoutRequest>();
  for (const req of [...remote, ...local]) {
    if (req.id && !byId.has(req.id)) {
      byId.set(req.id, req);
    }
  }
  const merged = Array.from(byId.values()).sort(
    (a, b) => b.createdAt - a.createdAt
  );
  writeLocalPayoutRequests(merged);
  return merged;
}

export async function createPayoutRequest(input: {
  userId?: string | null;
  amountUsd: number;
  method: PayoutMethod;
  rawAccount: string;
  note?: string;
}): Promise<{
  request: PayoutRequest;
  syncedToCloud: boolean;
  error?: string;
}> {
  const request: PayoutRequest = {
    id: generateId('pay'),
    userId: input.userId ?? null,
    amountUsd: Math.max(10, Number(input.amountUsd.toFixed(2))),
    method: input.method,
    accountSummary: maskAccountForDisplay(input.rawAccount),
    note: input.note?.trim().slice(0, 140) || undefined,
    status: 'Pending',
    createdAt: Date.now(),
    syncedToCloud: false,
  };
  const cloudRes = await submitCloudPayoutRequest(request);
  const stored: PayoutRequest = {
    ...request,
    syncedToCloud: cloudRes.synced,
  };
  const next = [stored, ...readLocalPayoutRequests()].slice(0, 50);
  writeLocalPayoutRequests(next);
  return {
    request: stored,
    syncedToCloud: cloudRes.synced,
    error: cloudRes.error,
  };
}

// ---------- Voomcut Space Cloud Storage & Workspaces ----------

function createDefaultPersonalSpace(userHandle?: string): CloudSpace {
  const now = Date.now();
  return {
    id: 'space_personal_default',
    name: 'My Space',
    kind: 'personal',
    description: 'Cloud drafts, raw clips, audio stems & brand folders.',
    memberHandles: userHandle ? [userHandle] : ['@creator'],
    inviteCode: `VC-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    items: [],
    createdAt: now,
    updatedAt: now,
  };
}

function readLocalSpaces(userHandle?: string): CloudSpace[] {
  if (typeof window === 'undefined') return [createDefaultPersonalSpace(userHandle)];
  try {
    const raw = window.localStorage.getItem(CLOUD_SPACES_KEY);
    if (!raw) {
      const seed = [createDefaultPersonalSpace(userHandle)];
      window.localStorage.setItem(CLOUD_SPACES_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as CloudSpace[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const seed = [createDefaultPersonalSpace(userHandle)];
      window.localStorage.setItem(CLOUD_SPACES_KEY, JSON.stringify(seed));
      return seed;
    }
    return parsed;
  } catch {
    return [createDefaultPersonalSpace(userHandle)];
  }
}

function writeLocalSpaces(spaces: CloudSpace[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      CLOUD_SPACES_KEY,
      JSON.stringify(spaces.slice(0, 40))
    );
  } catch {
    // Ignore quota limits
  }
}

export async function listSpaces(
  userId?: string | null,
  userHandle?: string
): Promise<CloudSpace[]> {
  const local = readLocalSpaces(userHandle);
  if (!userId) return local;
  const remote = await fetchCloudSpaces(userId, userHandle);
  if (remote.length === 0) return local;

  const merged = new Map<string, CloudSpace>();
  for (const s of local) {
    merged.set(s.id, s);
  }
  for (const r of remote) {
    const existing = merged.get(r.id);
    if (!existing || r.updatedAt >= existing.updatedAt) {
      merged.set(r.id, r);
    }
  }
  const list = Array.from(merged.values()).sort(
    (a, b) => b.updatedAt - a.updatedAt
  );
  writeLocalSpaces(list);
  return list;
}

export async function saveSpace(
  space: CloudSpace,
  userId?: string | null
): Promise<CloudSpace[]> {
  const stamped: CloudSpace = {...space, updatedAt: Date.now()};
  const current = readLocalSpaces();
  const next = [stamped, ...current.filter((s) => s.id !== stamped.id)].sort(
    (a, b) => b.updatedAt - a.updatedAt
  );
  writeLocalSpaces(next);

  if (userId) {
    const synced = await upsertCloudSpace(userId, stamped);
    if (synced) {
      const updated = next.map((s) =>
        s.id === stamped.id ? {...s, syncedToCloud: true} : s
      );
      writeLocalSpaces(updated);
      return updated;
    }
  }
  return next;
}

export async function deleteSpace(
  spaceId: string,
  userId?: string | null
): Promise<CloudSpace[]> {
  const next = readLocalSpaces().filter((s) => s.id !== spaceId);
  writeLocalSpaces(next);
  if (userId) {
    void deleteCloudSpace(userId, spaceId);
  }
  return next;
}

export async function uploadSpaceMediaFile(input: {
  userId?: string | null;
  spaceId: string;
  folderId?: string | null;
  file: File;
  addedByHandle?: string;
}): Promise<CloudSpaceItem> {
  const id = generateId('spc_item');
  const mime = input.file.type || '';
  const kind: CloudSpaceItem['kind'] = mime.startsWith('video/')
    ? 'video'
    : mime.startsWith('audio/')
      ? 'audio'
      : 'image';
  const ext = guessMediaExtension(kind, mime);
  const folder = input.userId ? `users/${input.userId}` : 'public';

  let mediaUrl: string | undefined;
  if (isSupabaseConfigured() && input.file.size <= 50 * 1024 * 1024) {
    const uploaded = await uploadTemplateMediaBlob(
      `spaces/${folder}/${input.spaceId}/${id}.${ext}`,
      input.file,
      mime || undefined
    );
    if (uploaded) {
      mediaUrl = uploaded;
    }
  }

  if (!mediaUrl && input.file.size <= 3_500_000) {
    mediaUrl = await new Promise<string | undefined>((resolve) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve(typeof reader.result === 'string' ? reader.result : undefined);
      reader.onerror = () => resolve(undefined);
      reader.readAsDataURL(input.file);
    });
  }

  const now = Date.now();
  return {
    id,
    spaceId: input.spaceId,
    folderId: input.folderId ?? null,
    kind,
    name: input.file.name || `${kind}.${ext}`,
    mediaUrl,
    thumbnailUrl: kind === 'image' ? mediaUrl : undefined,
    mimeType: mime || undefined,
    sizeBytes: input.file.size,
    addedByHandle: input.addedByHandle,
    createdAt: now,
    updatedAt: now,
  };
}
