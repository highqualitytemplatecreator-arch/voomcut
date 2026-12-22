import type {PublishedTemplate, TimelineClip} from '../types/editor';

/**
 * Computes the exact number of editable visual clip/slot replacements
 * a project timeline needs when published as a template.
 */
export function computeTimelineClipCount(
  clips: TimelineClip[] | undefined | null,
  editableClipIds?: string[] | null,
  lockedClipIds?: string[] | null
): number {
  const safeClips = Array.isArray(clips) ? clips : [];
  const mainVisual = safeClips.filter(
    (c) => c.track === 'main' && (c.type === 'video' || c.type === 'image')
  );
  const pool =
    mainVisual.length > 0
      ? mainVisual
      : safeClips.filter((c) => c.type === 'video' || c.type === 'image');

  const lockedSet = new Set(Array.isArray(lockedClipIds) ? lockedClipIds : []);
  const editableArr = Array.isArray(editableClipIds) ? editableClipIds : null;
  const editableSet = editableArr ? new Set(editableArr) : null;

  if (pool.length > 0) {
    const unlocked = pool.filter((c) => {
      if (lockedSet.has(c.id)) return false;
      if (editableSet !== null && !editableSet.has(c.id)) return false;
      if (c.templateEditable === false) return false;
      return true;
    });
    if (unlocked.length > 0) return unlocked.length;
    return pool.length;
  }

  if (editableArr && editableArr.length > 0) {
    return editableArr.length;
  }

  return 1;
}

/**
 * Resolves the exact clip/slot count required to use a published template.
 * Never falls back to an arbitrary default like 20.
 */
export function getTemplateRequiredClipCount(
  template: PublishedTemplate | null | undefined
): number {
  if (!template) return 1;

  const snap =
    typeof template.projectSnapshot === 'string'
      ? (() => {
          try {
            return JSON.parse(template.projectSnapshot) as Record<string, unknown>;
          } catch {
            return {};
          }
        })()
      : ((template.projectSnapshot ?? {}) as unknown as Record<string, unknown>);

  const snapMeta = (snap.templateMeta ?? {}) as {
    clipCount?: unknown;
    clip_count?: unknown;
    editableClipIds?: string[];
    lockedClipIds?: string[];
  };

  const clips = Array.isArray(snap.clips) ? (snap.clips as TimelineClip[]) : [];
  const editableIds = Array.isArray(template.editableClipIds)
    ? template.editableClipIds
    : Array.isArray(snapMeta.editableClipIds)
      ? snapMeta.editableClipIds
      : undefined;
  const lockedIds = Array.isArray(template.lockedClipIds)
    ? template.lockedClipIds
    : Array.isArray(snapMeta.lockedClipIds)
      ? snapMeta.lockedClipIds
      : undefined;

  if (clips.length > 0) {
    const visualPool = clips.filter(
      (c) => c.type === 'video' || c.type === 'image'
    );
    if (visualPool.length > 0) {
      return computeTimelineClipCount(clips, editableIds, lockedIds);
    }
  }

  if (editableIds && editableIds.length > 0) {
    const lockedSet = new Set(lockedIds ?? []);
    const unlockedCount = editableIds.filter((id) => !lockedSet.has(id)).length;
    if (unlockedCount > 0) return unlockedCount;
  }

  const explicit =
    Number(template.clipCount) ||
    Number(snapMeta.clipCount) ||
    Number(snapMeta.clip_count) ||
    0;
  if (Number.isFinite(explicit) && explicit >= 1) {
    return Math.round(explicit);
  }

  return 1;
}
