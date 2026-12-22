import type {TimelineClip, TrackId, VoomcutProject} from '../types/editor';
import {generateId} from './timecode';

export type CommandCategory =
  | 'trim'
  | 'split'
  | 'clip'
  | 'param'
  | 'track'
  | 'effect'
  | 'media'
  | 'project';

export const ALL_TRACK_IDS: TrackId[] = ['main', 'overlay', 'text', 'audio', 'fx'];

export interface EditorCommand {
  readonly id: string;
  readonly label: string;
  readonly category: CommandCategory;
  readonly timestamp: number;
  readonly beforeSnapshot: VoomcutProject;
  readonly afterSnapshot: VoomcutProject;
  readonly selectedClipIdBefore: string | null;
  readonly selectedClipIdAfter: string | null;
  readonly affectedTracks: TrackId[];
  readonly selectiveUndoForTrack?: TrackId;
  readonly selectiveTargetCommandId?: string;
  execute(): VoomcutProject;
  undo(): VoomcutProject;
  redo(): VoomcutProject;
}

export interface HistoryEntrySummary {
  id: string;
  label: string;
  category: CommandCategory;
  affectedTracks: TrackId[];
  timestamp: number;
}

export type TrackHistorySummary = Record<
  TrackId,
  {
    count: number;
    lastLabel: string | null;
  }
>;

export interface HistoryStatus {
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  undoCount: number;
  redoCount: number;
  trackSummary: TrackHistorySummary;
  recentEntries: HistoryEntrySummary[];
}

function deepClone<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      // Fallback for edge objects
    }
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Creates a fast, isolated snapshot of VoomcutProject so undo/redo never suffers
 * from shared mutable clip/adjustment/keyframe references while preserving heavy
 * media waveform/thumbnail arrays when unchanged.
 */
export function cloneProjectSnapshot(project: VoomcutProject): VoomcutProject {
  return {
    ...project,
    clips: deepClone(project.clips),
    canvasFrame: project.canvasFrame ? deepClone(project.canvasFrame) : undefined,
    trackSettings: project.trackSettings
      ? deepClone(project.trackSettings)
      : undefined,
    mediaLibrary: [...project.mediaLibrary],
  };
}

function serializeClipShallow(c: TimelineClip): string {
  return JSON.stringify(c);
}

/**
 * Determines which tracks (`main`, `overlay`, `text`, `audio`) changed between two snapshots
 * by comparing clips per track and `trackSettings[track]`.
 */
export function computeAffectedTracks(
  before: VoomcutProject,
  after: VoomcutProject
): TrackId[] {
  const beforeById = new Map<string, TimelineClip>();
  before.clips.forEach((c) => beforeById.set(c.id, c));
  const afterById = new Map<string, TimelineClip>();
  after.clips.forEach((c) => afterById.set(c.id, c));

  const touched = new Set<TrackId>();

  for (const bClip of before.clips) {
    const aClip = afterById.get(bClip.id);
    if (!aClip) {
      touched.add(bClip.track);
    } else if (
      aClip !== bClip &&
      serializeClipShallow(aClip) !== serializeClipShallow(bClip)
    ) {
      touched.add(bClip.track);
      touched.add(aClip.track);
    }
  }

  for (const aClip of after.clips) {
    if (!beforeById.has(aClip.id)) {
      touched.add(aClip.track);
    }
  }

  for (const track of ALL_TRACK_IDS) {
    const bSetting = before.trackSettings?.[track];
    const aSetting = after.trackSettings?.[track];
    if (JSON.stringify(bSetting ?? null) !== JSON.stringify(aSetting ?? null)) {
      touched.add(track);
    }
  }

  return ALL_TRACK_IDS.filter((t) => touched.has(t));
}

/**
 * Replaces ONLY clips on `track` and `trackSettings[track]` inside `currentProject`
 * with their state from `targetSnapshot`, leaving every other track completely untouched.
 */
export function mergeTrackState(
  currentProject: VoomcutProject,
  targetSnapshot: VoomcutProject,
  track: TrackId
): VoomcutProject {
  const nextClips = [
    ...currentProject.clips.filter((c) => c.track !== track),
    ...deepClone(targetSnapshot.clips.filter((c) => c.track === track)),
  ];

  const nextTrackSettings = {
    ...(currentProject.trackSettings ? deepClone(currentProject.trackSettings) : {}),
  };
  if (targetSnapshot.trackSettings?.[track]) {
    nextTrackSettings[track] = deepClone(targetSnapshot.trackSettings[track]);
  } else {
    delete nextTrackSettings[track];
  }

  // Merge any referenced media assets that existed in targetSnapshot if missing now
  const existingMediaIds = new Set(currentProject.mediaLibrary.map((m) => m.id));
  const missingMedia = targetSnapshot.mediaLibrary.filter(
    (m) =>
      !existingMediaIds.has(m.id) &&
      nextClips.some((c) => c.mediaId === m.id)
  );

  return {
    ...currentProject,
    clips: nextClips,
    trackSettings:
      Object.keys(nextTrackSettings).length > 0 ? nextTrackSettings : undefined,
    mediaLibrary:
      missingMedia.length > 0
        ? [...currentProject.mediaLibrary, ...missingMedia]
        : currentProject.mediaLibrary,
  };
}

export class SnapshotProjectCommand implements EditorCommand {
  readonly id: string;
  readonly label: string;
  readonly category: CommandCategory;
  readonly timestamp: number;
  readonly beforeSnapshot: VoomcutProject;
  readonly afterSnapshot: VoomcutProject;
  readonly selectedClipIdBefore: string | null;
  readonly selectedClipIdAfter: string | null;
  readonly affectedTracks: TrackId[];
  readonly selectiveUndoForTrack?: TrackId;
  readonly selectiveTargetCommandId?: string;

  constructor(params: {
    label: string;
    category: CommandCategory;
    before: VoomcutProject;
    after: VoomcutProject;
    selectedClipIdBefore: string | null;
    selectedClipIdAfter: string | null;
    affectedTracks?: TrackId[];
    selectiveUndoForTrack?: TrackId;
    selectiveTargetCommandId?: string;
  }) {
    this.id = generateId('cmd');
    this.label = params.label;
    this.category = params.category;
    this.timestamp = Date.now();
    this.beforeSnapshot = cloneProjectSnapshot(params.before);
    this.afterSnapshot = cloneProjectSnapshot(params.after);
    this.selectedClipIdBefore = params.selectedClipIdBefore;
    this.selectedClipIdAfter = params.selectedClipIdAfter;
    this.affectedTracks =
      params.affectedTracks ??
      computeAffectedTracks(this.beforeSnapshot, this.afterSnapshot);
    this.selectiveUndoForTrack = params.selectiveUndoForTrack;
    this.selectiveTargetCommandId = params.selectiveTargetCommandId;
  }

  execute(): VoomcutProject {
    return cloneProjectSnapshot(this.afterSnapshot);
  }

  undo(): VoomcutProject {
    return cloneProjectSnapshot(this.beforeSnapshot);
  }

  redo(): VoomcutProject {
    return cloneProjectSnapshot(this.afterSnapshot);
  }
}

export interface HistoryTransitionResult {
  project: VoomcutProject;
  selectedClipId: string | null;
  command: EditorCommand;
}

export class ProjectCommandHistory {
  private past: EditorCommand[] = [];
  private future: EditorCommand[] = [];
  private selectivelyUndoneByTrack: Record<TrackId, Set<string>> = {
    main: new Set(),
    overlay: new Set(),
    text: new Set(),
    audio: new Set(),
    fx: new Set(),
  };
  private readonly maxDepth: number;

  constructor(maxDepth = 60) {
    this.maxDepth = Math.max(10, maxDepth);
  }

  execute(command: EditorCommand): HistoryTransitionResult {
    const project = command.execute();
    this.past.push(command);
    if (this.past.length > this.maxDepth) {
      this.past = this.past.slice(this.past.length - this.maxDepth);
    }
    this.future = [];
    return {
      project,
      selectedClipId: command.selectedClipIdAfter,
      command,
    };
  }

  /**
   * Records a command whose `afterSnapshot` has already been applied live to UI state
   * (for example, drag/slider scrub previews committed on pointer release).
   */
  pushExecuted(command: EditorCommand): void {
    this.past.push(command);
    if (this.past.length > this.maxDepth) {
      this.past = this.past.slice(this.past.length - this.maxDepth);
    }
    this.future = [];
  }

  undo(): HistoryTransitionResult | null {
    const command = this.past.pop();
    if (!command) return null;
    if (command.selectiveUndoForTrack && command.selectiveTargetCommandId) {
      this.selectivelyUndoneByTrack[command.selectiveUndoForTrack].delete(
        command.selectiveTargetCommandId
      );
    }
    this.future.unshift(command);
    const project = command.undo();
    return {
      project,
      selectedClipId: command.selectedClipIdBefore,
      command,
    };
  }

  redo(): HistoryTransitionResult | null {
    const command = this.future.shift();
    if (!command) return null;
    if (command.selectiveUndoForTrack && command.selectiveTargetCommandId) {
      this.selectivelyUndoneByTrack[command.selectiveUndoForTrack].add(
        command.selectiveTargetCommandId
      );
    }
    this.past.push(command);
    const project = command.redo();
    return {
      project,
      selectedClipId: command.selectedClipIdAfter,
      command,
    };
  }

  /**
   * Reverts ONLY the most recent un-reverted edit on `track` (Main / PIP / Text / Audio)
   * without discarding edits made on any other tracks. Pushes a redoable compensating command.
   */
  undoTrack(
    track: TrackId,
    currentProject: VoomcutProject,
    currentSelectedClipId: string | null
  ): HistoryTransitionResult | null {
    const undoneSet = this.selectivelyUndoneByTrack[track];
    let targetCmd: EditorCommand | null = null;
    for (let i = this.past.length - 1; i >= 0; i--) {
      const cmd = this.past[i];
      if (cmd.selectiveUndoForTrack === track) continue;
      if (cmd.affectedTracks.includes(track) && !undoneSet.has(cmd.id)) {
        targetCmd = cmd;
        break;
      }
    }
    if (!targetCmd) return null;

    undoneSet.add(targetCmd.id);
    const nextProject = mergeTrackState(
      currentProject,
      targetCmd.beforeSnapshot,
      track
    );
    const trackNames: Record<TrackId, string> = {
      main: 'Main',
      overlay: 'PIP',
      text: 'Text',
      audio: 'Audio',
      fx: 'FX & Filter',
    };

    const nextSelected =
      currentSelectedClipId &&
      nextProject.clips.some((c) => c.id === currentSelectedClipId)
        ? currentSelectedClipId
        : targetCmd.selectedClipIdBefore &&
            nextProject.clips.some((c) => c.id === targetCmd.selectedClipIdBefore)
          ? targetCmd.selectedClipIdBefore
          : nextProject.clips[0]?.id ?? null;

    const compensatingCmd = new SnapshotProjectCommand({
      label: `Undo ${trackNames[track]} · ${targetCmd.label}`,
      category: 'track',
      before: currentProject,
      after: nextProject,
      selectedClipIdBefore: currentSelectedClipId,
      selectedClipIdAfter: nextSelected,
      affectedTracks: [track],
      selectiveUndoForTrack: track,
      selectiveTargetCommandId: targetCmd.id,
    });

    this.pushExecuted(compensatingCmd);

    return {
      project: cloneProjectSnapshot(nextProject),
      selectedClipId: nextSelected,
      command: compensatingCmd,
    };
  }

  getStatus(): HistoryStatus {
    const lastUndo = this.past[this.past.length - 1];
    const nextRedo = this.future[0];

    const trackSummary: TrackHistorySummary = {
      main: {count: 0, lastLabel: null},
      overlay: {count: 0, lastLabel: null},
      text: {count: 0, lastLabel: null},
      audio: {count: 0, lastLabel: null},
      fx: {count: 0, lastLabel: null},
    };

    for (let i = this.past.length - 1; i >= 0; i--) {
      const cmd = this.past[i];
      for (const track of cmd.affectedTracks) {
        if (cmd.selectiveUndoForTrack === track) continue;
        if (this.selectivelyUndoneByTrack[track].has(cmd.id)) continue;
        trackSummary[track].count += 1;
        if (!trackSummary[track].lastLabel) {
          trackSummary[track].lastLabel = cmd.label;
        }
      }
    }

    const recentEntries: HistoryEntrySummary[] = this.past
      .slice(-10)
      .reverse()
      .map((cmd) => ({
        id: cmd.id,
        label: cmd.label,
        category: cmd.category,
        affectedTracks: cmd.affectedTracks,
        timestamp: cmd.timestamp,
      }));

    return {
      canUndo: this.past.length > 0,
      canRedo: this.future.length > 0,
      undoLabel: lastUndo?.label ?? null,
      redoLabel: nextRedo?.label ?? null,
      undoCount: this.past.length,
      redoCount: this.future.length,
      trackSummary,
      recentEntries,
    };
  }

  clear(): void {
    this.past = [];
    this.future = [];
    this.selectivelyUndoneByTrack = {
      main: new Set(),
      overlay: new Set(),
      text: new Set(),
      audio: new Set(),
      fx: new Set(),
    };
  }
}
