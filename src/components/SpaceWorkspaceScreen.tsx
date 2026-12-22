import {type FormEvent, useEffect, useMemo, useRef, useState} from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Copy,
  Crown,
  Edit3,
  FileAudio,
  Film,
  Folder,
  FolderInput,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Plus,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  CloudSpace,
  CloudSpaceItem,
  CreatorProfile,
  SpaceKind,
  VoomcutAppSettings,
  VoomcutProject,
} from '../types/editor';
import {MONETIZATION_ENABLED} from '../config/features';
import {startProCheckout} from '../utils/billing';
import {uploadSpaceMediaFile} from '../utils/db';
import {
  formatRelativeTime,
  formatTimecode,
  generateId,
  getProjectDuration,
} from '../utils/timecode';
import {UnifiedMediaPicker} from './UnifiedMediaPicker';

interface SpaceWorkspaceScreenProps {
  userId?: string | null;
  profile: CreatorProfile;
  appSettings: VoomcutAppSettings;
  spaces: CloudSpace[];
  projects: VoomcutProject[];
  initialJoinInvite?: {code: string; name?: string} | null;
  onConsumeInitialJoinInvite?: () => void;
  onSaveSpace: (space: CloudSpace) => Promise<void>;
  onDeleteSpace: (spaceId: string) => Promise<void>;
  onOpenDraftProject: (project: VoomcutProject) => void;
  onBack: () => void;
}

function formatBytes(bytes: number): string {
  const b = Math.max(0, bytes);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function estimateDraftBytes(project: VoomcutProject): number {
  try {
    const jsonSize = new Blob([JSON.stringify(project)]).size;
    return Math.max(12_000, jsonSize);
  } catch {
    return 24_000;
  }
}

function buildSpaceInviteUrl(space: CloudSpace): string {
  const code = (space.inviteCode || 'VC-TEAM').trim();
  const origin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://voomcut.app';
  const params = new URLSearchParams({
    join_space: code,
    space_name: space.name || 'Team Space',
  });
  return `${origin}/?${params.toString()}`;
}

function parseTeamInviteInput(raw: string): {code: string; name?: string} | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.includes('join_space=')) {
    try {
      const parsed = new URL(
        trimmed.startsWith('http') ? trimmed : `https://voomcut.app/?${trimmed.split('?')[1] ?? trimmed}`
      );
      const code = parsed.searchParams.get('join_space')?.trim();
      const name = parsed.searchParams.get('space_name')?.trim();
      if (code) {
        return {
          code: code.slice(0, 24).toUpperCase(),
          name: name ? name.slice(0, 50) : undefined,
        };
      }
    } catch {
      // Fallback to raw code
    }
  }
  const cleanCode = trimmed.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24).toUpperCase();
  if (!cleanCode) return null;
  return {code: cleanCode};
}

export function SpaceWorkspaceScreen({
  userId,
  profile,
  appSettings,
  spaces,
  projects,
  initialJoinInvite,
  onConsumeInitialJoinInvite,
  onSaveSpace,
  onDeleteSpace,
  onOpenDraftProject,
  onBack,
}: SpaceWorkspaceScreenProps) {
  const [spaceKindTab, setSpaceKindTab] = useState<SpaceKind>('personal');
  const [selectedSpaceId, setSelectedSpaceId] = useState<string>('');
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Modals & Popovers
  const [showNewSpaceModal, setShowNewSpaceModal] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState('');
  const [newSpaceKind, setNewSpaceKind] = useState<SpaceKind>('personal');
  const [newSpaceDesc, setNewSpaceDesc] = useState('');

  const [showNewFolderModal, setShowNewFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const [showAddDraftModal, setShowAddDraftModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteHandleInput, setInviteHandleInput] = useState('');
  const [inviteCopied, setInviteCopied] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [joinLinkInput, setJoinLinkInput] = useState('');
  const [showStorageModal, setShowStorageModal] = useState(false);

  const [renameTarget, setRenameTarget] = useState<CloudSpaceItem | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const [moveTarget, setMoveTarget] = useState<CloudSpaceItem | null>(null);
  const [previewItem, setPreviewItem] = useState<CloudSpaceItem | null>(null);
  const [showProUpgradeModal, setShowProUpgradeModal] = useState(false);
  const [proCheckoutBusy, setProCheckoutBusy] = useState(false);
  const [proError, setProError] = useState<string | null>(null);

  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [showSpaceMediaPicker, setShowSpaceMediaPicker] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setStatusToast(msg);
    setTimeout(() => setStatusToast(null), 2600);
  };

  // Quota: generous 50 GB in free-access mode, or 5 GB Free / 50 GB Pro when monetized
  const quotaBytes =
    !MONETIZATION_ENABLED || profile.isPro
      ? 50 * 1024 * 1024 * 1024
      : 5 * 1024 * 1024 * 1024;
  const quotaLabel = !MONETIZATION_ENABLED || profile.isPro ? '50 GB' : '5 GB';

  const storageBreakdown = useMemo(() => {
    let videoBytes = 0;
    let videoCount = 0;
    let audioBytes = 0;
    let audioCount = 0;
    let draftBytes = 0;
    let draftCount = 0;
    let imageBytes = 0;
    let imageCount = 0;
    let folderCount = 0;

    for (const s of spaces) {
      for (const item of s.items) {
        const size = Math.max(0, Number(item.sizeBytes) || 0);
        if (item.kind === 'video') {
          videoBytes += size;
          videoCount += 1;
        } else if (item.kind === 'audio') {
          audioBytes += size;
          audioCount += 1;
        } else if (item.kind === 'draft') {
          draftBytes += size;
          draftCount += 1;
        } else if (item.kind === 'image') {
          imageBytes += size;
          imageCount += 1;
        } else if (item.kind === 'folder') {
          folderCount += 1;
        }
      }
    }

    const totalUsed = videoBytes + audioBytes + draftBytes + imageBytes;
    const pctOfQuota = (bytes: number) =>
      quotaBytes > 0 && bytes > 0 ? Math.max(1.5, (bytes / quotaBytes) * 100) : 0;

    return {
      totalUsed,
      freeBytes: Math.max(0, quotaBytes - totalUsed),
      totalItems: videoCount + audioCount + draftCount + imageCount,
      folderCount,
      categories: [
        {
          id: 'video' as const,
          label: 'Video Clips',
          bytes: videoBytes,
          count: videoCount,
          color: '#FF2E93',
          percent: pctOfQuota(videoBytes),
          icon: Film,
        },
        {
          id: 'audio' as const,
          label: 'Audio & Stems',
          bytes: audioBytes,
          count: audioCount,
          color: '#FF5CAA',
          percent: pctOfQuota(audioBytes),
          icon: FileAudio,
        },
        {
          id: 'draft' as const,
          label: 'Template Drafts',
          bytes: draftBytes,
          count: draftCount,
          color: '#DB2777',
          percent: pctOfQuota(draftBytes),
          icon: Layers,
        },
        {
          id: 'image' as const,
          label: 'Images & Covers',
          bytes: imageBytes,
          count: imageCount,
          color: '#F472B6',
          percent: pctOfQuota(imageBytes),
          icon: ImageIcon,
        },
      ],
    };
  }, [spaces, quotaBytes]);

  const totalUsedBytes = storageBreakdown.totalUsed;

  const usagePercent = Math.min(
    100,
    totalUsedBytes > 0
      ? Math.max(2, Math.round((totalUsedBytes / quotaBytes) * 100))
      : 0
  );

  const tabSpaces = useMemo(
    () => spaces.filter((s) => s.kind === spaceKindTab),
    [spaces, spaceKindTab]
  );

  const activeSpace = useMemo(() => {
    const match = tabSpaces.find((s) => s.id === selectedSpaceId);
    return match ?? tabSpaces[0] ?? null;
  }, [tabSpaces, selectedSpaceId]);

  // Build folder breadcrumbs inside activeSpace
  const folderBreadcrumbs = useMemo(() => {
    if (!activeSpace || !currentFolderId) return [];
    const chain: CloudSpaceItem[] = [];
    let cursor: string | null | undefined = currentFolderId;
    let guard = 0;
    while (cursor && guard < 12) {
      const folder = activeSpace.items.find(
        (i) => i.id === cursor && i.kind === 'folder'
      );
      if (!folder) break;
      chain.unshift(folder);
      cursor = folder.folderId;
      guard++;
    }
    return chain;
  }, [activeSpace, currentFolderId]);

  // Filter items for current folder (or globally inside activeSpace when searching)
  const visibleItems = useMemo(() => {
    if (!activeSpace) return [];
    const q = searchQuery.trim().toLowerCase();
    const list = activeSpace.items.filter((item) => {
      if (q) {
        return item.name.toLowerCase().includes(q);
      }
      return (item.folderId ?? null) === currentFolderId;
    });
    return [...list].sort((a, b) => {
      if (a.kind === 'folder' && b.kind !== 'folder') return -1;
      if (a.kind !== 'folder' && b.kind === 'folder') return 1;
      return b.updatedAt - a.updatedAt;
    });
  }, [activeSpace, currentFolderId, searchQuery]);

  const handleSwitchTab = (kind: SpaceKind) => {
    setSpaceKindTab(kind);
    setCurrentFolderId(null);
    const first = spaces.find((s) => s.kind === kind);
    setSelectedSpaceId(first?.id ?? '');
  };

  const handleCreateSpace = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newSpaceName.trim();
    if (!trimmed) return;
    const now = Date.now();
    const created: CloudSpace = {
      id: generateId('spc'),
      name: trimmed,
      kind: newSpaceKind,
      description: newSpaceDesc.trim() || undefined,
      ownerId: userId ?? null,
      memberHandles: [profile.handle || '@creator'],
      inviteCode: `VC-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      items: [],
      createdAt: now,
      updatedAt: now,
    };
    await onSaveSpace(created);
    setSpaceKindTab(newSpaceKind);
    setSelectedSpaceId(created.id);
    setCurrentFolderId(null);
    setShowNewSpaceModal(false);
    setNewSpaceName('');
    setNewSpaceDesc('');
    showToast(`Created ${newSpaceKind === 'shared' ? 'Shared' : 'Personal'} Space.`);
  };

  const handleCreateFolder = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeSpace) return;
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    const now = Date.now();
    const folder: CloudSpaceItem = {
      id: generateId('fld'),
      spaceId: activeSpace.id,
      folderId: currentFolderId,
      kind: 'folder',
      name: trimmed,
      sizeBytes: 0,
      addedByHandle: profile.handle,
      createdAt: now,
      updatedAt: now,
    };
    await onSaveSpace({
      ...activeSpace,
      items: [folder, ...activeSpace.items],
    });
    setShowNewFolderModal(false);
    setNewFolderName('');
    showToast(`Folder "${trimmed}" created.`);
  };

  const handleUploadMediaFiles = async (files: FileList | File[] | null) => {
    if (!files || !activeSpace) return;
    const list = Array.isArray(files) ? files : Array.from(files);
    if (list.length === 0) return;
    setUploadingMedia(true);
    try {
      const added: CloudSpaceItem[] = [];
      for (const file of list) {
        const uploaded = await uploadSpaceMediaFile({
          userId,
          spaceId: activeSpace.id,
          folderId: currentFolderId,
          file,
          addedByHandle: profile.handle,
        });
        added.push(uploaded);
      }
      if (added.length > 0) {
        await onSaveSpace({
          ...activeSpace,
          items: [...added, ...activeSpace.items],
        });
        showToast(
          `Uploaded ${added.length} file${added.length === 1 ? '' : 's'} to Space.`
        );
      }
    } catch {
      showToast('Unable to upload file right now.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleAddDraftToSpace = async (proj: VoomcutProject) => {
    if (!activeSpace) return;
    const now = Date.now();
    const snapshot = structuredClone(proj);
    const draftItem: CloudSpaceItem = {
      id: generateId('drf'),
      spaceId: activeSpace.id,
      folderId: currentFolderId,
      kind: 'draft',
      name: proj.name || 'Untitled Draft',
      thumbnailUrl: proj.thumbnailUrl,
      sizeBytes: estimateDraftBytes(snapshot),
      projectSnapshot: snapshot,
      addedByHandle: profile.handle,
      createdAt: now,
      updatedAt: now,
    };
    await onSaveSpace({
      ...activeSpace,
      items: [draftItem, ...activeSpace.items],
    });
    setShowAddDraftModal(false);
    showToast(`Saved "${draftItem.name}" to ${activeSpace.name}.`);
  };

  const handleRenameItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeSpace || !renameTarget) return;
    const nextName = renameValue.trim();
    if (!nextName) return;
    await onSaveSpace({
      ...activeSpace,
      items: activeSpace.items.map((item) =>
        item.id === renameTarget.id
          ? {...item, name: nextName, updatedAt: Date.now()}
          : item
      ),
    });
    setRenameTarget(null);
    setRenameValue('');
    showToast('Renamed item.');
  };

  const handleDeleteItem = async (target: CloudSpaceItem) => {
    if (!activeSpace) return;
    // Remove item and any nested children if folder
    const removeIds = new Set<string>([target.id]);
    if (target.kind === 'folder') {
      let changed = true;
      while (changed) {
        changed = false;
        for (const item of activeSpace.items) {
          if (item.folderId && removeIds.has(item.folderId) && !removeIds.has(item.id)) {
            removeIds.add(item.id);
            changed = true;
          }
        }
      }
    }
    await onSaveSpace({
      ...activeSpace,
      items: activeSpace.items.filter((i) => !removeIds.has(i.id)),
    });
    if (currentFolderId && removeIds.has(currentFolderId)) {
      setCurrentFolderId(null);
    }
    showToast(`Removed "${target.name}".`);
  };

  const handleCopyItemToSpace = async (targetSpaceId: string) => {
    if (!moveTarget) return;
    const destination = spaces.find((s) => s.id === targetSpaceId);
    if (!destination) return;
    const now = Date.now();
    const copy: CloudSpaceItem = {
      ...structuredClone(moveTarget),
      id: generateId('spc_cp'),
      spaceId: destination.id,
      folderId: null,
      addedByHandle: profile.handle,
      createdAt: now,
      updatedAt: now,
    };
    await onSaveSpace({
      ...destination,
      items: [copy, ...destination.items],
    });
    setMoveTarget(null);
    showToast(`Copied to "${destination.name}".`);
  };

  const handleInviteMember = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeSpace) return;
    const raw = inviteHandleInput.trim();
    if (!raw) return;
    const handle = raw.startsWith('@') ? raw : `@${raw}`;
    const current = activeSpace.memberHandles ?? [];
    if (current.some((h) => h.toLowerCase() === handle.toLowerCase())) {
      setInviteHandleInput('');
      showToast(`${handle} is already a member.`);
      return;
    }
    await onSaveSpace({
      ...activeSpace,
      memberHandles: [...current, handle],
    });
    setInviteHandleInput('');
    showToast(`Invited ${handle} to ${activeSpace.name}.`);
  };

  const joinTeamByParsedInvite = async (parsed: {code: string; name?: string}) => {
    const cleanHandle = profile.handle || '@creator';
    const existing = spaces.find(
      (s) => (s.inviteCode || '').toUpperCase() === parsed.code.toUpperCase()
    );
    if (existing) {
      const currentMembers = existing.memberHandles ?? [];
      const hasMember = currentMembers.some(
        (m) => m.toLowerCase() === cleanHandle.toLowerCase()
      );
      if (!hasMember || existing.kind !== 'shared') {
        await onSaveSpace({
          ...existing,
          kind: 'shared',
          memberHandles: hasMember ? currentMembers : [...currentMembers, cleanHandle],
        });
      }
      setSpaceKindTab('shared');
      setSelectedSpaceId(existing.id);
      setCurrentFolderId(null);
      showToast(`Joined "${existing.name}".`);
      return;
    }

    const now = Date.now();
    const joinedSpace: CloudSpace = {
      id: generateId('spc_team'),
      name: parsed.name || `Team Space (${parsed.code})`,
      kind: 'shared',
      description: `Shared Voomcut workspace · Invite ${parsed.code}`,
      ownerId: userId ?? null,
      memberHandles: [cleanHandle],
      inviteCode: parsed.code,
      items: [],
      createdAt: now,
      updatedAt: now,
    };
    await onSaveSpace(joinedSpace);
    setSpaceKindTab('shared');
    setSelectedSpaceId(joinedSpace.id);
    setCurrentFolderId(null);
    showToast(`Joined "${joinedSpace.name}".`);
  };

  useEffect(() => {
    if (!initialJoinInvite?.code) return;
    const invite = initialJoinInvite;
    onConsumeInitialJoinInvite?.();
    void joinTeamByParsedInvite(invite);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialJoinInvite]);

  const handleJoinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseTeamInviteInput(joinLinkInput);
    if (!parsed) {
      showToast('Enter a valid team link or space code.');
      return;
    }
    await joinTeamByParsedInvite(parsed);
    setJoinLinkInput('');
    setShowJoinModal(false);
  };

  const handleShareTeamLink = async (space?: CloudSpace | null) => {
    const target = space ?? activeSpace;
    if (!target) return;
    const ensuredCode =
      target.inviteCode ||
      `VC-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const preparedSpace: CloudSpace =
      target.inviteCode && target.kind === 'shared'
        ? target
        : {
            ...target,
            kind: 'shared',
            inviteCode: ensuredCode,
            memberHandles:
              target.memberHandles && target.memberHandles.length > 0
                ? target.memberHandles
                : [profile.handle || '@creator'],
          };
    if (preparedSpace !== target) {
      await onSaveSpace(preparedSpace);
      setSpaceKindTab('shared');
      setSelectedSpaceId(preparedSpace.id);
    }

    const inviteUrl = buildSpaceInviteUrl(preparedSpace);
    const shareText = `Join my Voomcut Space "${preparedSpace.name}" (${ensuredCode})`;
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: `${preparedSpace.name} · Voomcut Space`,
          text: shareText,
          url: inviteUrl,
        });
        showToast('Shared team invite link.');
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(inviteUrl);
      }
      setInviteCopied(true);
      setTimeout(() => setInviteCopied(false), 2000);
      showToast('Team invite link copied!');
    } catch {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        try {
          await navigator.clipboard.writeText(inviteUrl);
          setInviteCopied(true);
          setTimeout(() => setInviteCopied(false), 2000);
          showToast('Team invite link copied!');
          return;
        } catch {
          // Ignore clipboard errors
        }
      }
      showToast(`Invite code: ${ensuredCode}`);
    }
  };

  const handleCopyInviteLink = async () => {
    await handleShareTeamLink(activeSpace);
  };

  const handleStartProCheckout = async (plan: 'monthly' | 'annual') => {
    setProCheckoutBusy(true);
    setProError(null);
    try {
      const res = await startProCheckout(plan);
      if (res.error) {
        setProError('Unable to start upgrade right now. Please try again.');
      }
    } catch {
      setProError('Unable to start upgrade right now. Please try again.');
    } finally {
      setProCheckoutBusy(false);
    }
  };

  const folderItemCount = (folderId: string) =>
    activeSpace
      ? activeSpace.items.filter((i) => i.folderId === folderId).length
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-white text-[#831843] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
      role="dialog"
      aria-modal="true"
      aria-label="Voomcut Space Cloud Workspace"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="video/*,image/*,audio/*"
        className="hidden"
        onChange={(e) => {
          void handleUploadMediaFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Compact Top Header */}
      <header className="shrink-0 border-b border-[#FBCFE8] bg-white/95 backdrop-blur-md px-3 sm:px-5 pt-2.5 pb-2.5 space-y-2.5">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Home"
              className="w-8 h-8 rounded-lg bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] text-[#831843] flex items-center justify-center shrink-0 cursor-pointer touch-manipulation"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0 flex items-center gap-1.5">
              <Cloud className="w-4 h-4 text-[#FF2E93] shrink-0" />
              <h1 className="text-sm sm:text-base font-bold text-[#831843] truncate">
                Space
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setNewSpaceKind(spaceKindTab);
              setNewSpaceName('');
              setNewSpaceDesc('');
              setShowNewSpaceModal(true);
            }}
            className="h-8 px-3 rounded-full voomcut-gradient text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer touch-manipulation shadow-md shadow-[#FF2E93]/20"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Space</span>
          </button>
        </div>

        {/* Compact Search Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.blur();
          }}
          className="max-w-3xl mx-auto relative"
        >
          <Search className="w-3.5 h-3.5 text-[#BE185D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            enterKeyHint="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search folders, cloud drafts & media..."
            className="w-full h-8 pl-8 pr-8 rounded-full bg-[#FFF5FA] border border-[#FBCFE8] focus:border-[#FF2E93] text-xs text-[#831843] placeholder-[#C04A80] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="w-6 h-6 rounded-full absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center text-[#BE185D] hover:text-[#831843] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </form>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll px-3 sm:px-5 py-3">
        <div className="max-w-3xl mx-auto space-y-3 pb-6">
          {/* Storage Usage Bar Card (tappable for Detailed Storage Breakdown) */}
          <section
            aria-label="Cloud Storage Usage"
            className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowStorageModal(true)}
                className="min-w-0 text-left cursor-pointer group"
              >
                <div className="text-[11px] text-[#9D174D] font-medium flex items-center gap-1 group-hover:text-[#831843] transition-colors">
                  <HardDrive className="w-3 h-3 text-[#FF2E93]" />
                  <span>Cloud Storage</span>
                  <ChevronRight className="w-3 h-3 text-[#BE185D]" />
                </div>
                <div className="text-xs font-bold text-[#831843] font-mono-tabular mt-0.5">
                  {formatBytes(totalUsedBytes)} / {quotaLabel} used
                </div>
              </button>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowStorageModal(true)}
                  className="h-7 px-2.5 rounded-full bg-white border border-[#FBCFE8] hover:border-[#FF2E93] text-[10.5px] font-semibold text-[#9D174D] hover:text-[#831843] inline-flex items-center gap-1 cursor-pointer touch-manipulation"
                >
                  <span>Breakdown</span>
                </button>
                {!MONETIZATION_ENABLED ? (
                  <span className="h-7 px-2.5 rounded-full bg-[#FFE4F1] border border-[#F9A8D4] text-[10.5px] font-semibold text-[#9D174D] inline-flex items-center gap-1">
                    <Cloud className="w-3 h-3 text-[#FF2E93]" />
                    <span>Cloud Ready</span>
                  </span>
                ) : profile.isPro ? (
                  <span className="h-7 px-2.5 rounded-full bg-[#FFE4F1] border border-[#FF2E93] text-[10.5px] font-semibold text-[#DB2777] inline-flex items-center gap-1">
                    <Crown className="w-3 h-3" />
                    <span>Pro 50 GB</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowProUpgradeModal(true)}
                    className="h-7 px-3 rounded-full voomcut-gradient text-[11px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer touch-manipulation"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Upgrade</span>
                  </button>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowStorageModal(true)}
              aria-label="Open detailed storage breakdown"
              className="w-full h-1.5 rounded-full bg-white border border-[#FBCFE8] overflow-hidden flex cursor-pointer"
            >
              {storageBreakdown.totalUsed > 0 ? (
                storageBreakdown.categories.map((cat) =>
                  cat.bytes > 0 ? (
                    <span
                      key={cat.id}
                      style={{
                        width: `${Math.max(1.5, (cat.bytes / quotaBytes) * 100)}%`,
                        backgroundColor: cat.color,
                      }}
                      className="h-full transition-all duration-300"
                    />
                  ) : null
                )
              ) : (
                <span
                  className="h-full voomcut-gradient rounded-full transition-all duration-300"
                  style={{width: `${usagePercent}%`}}
                />
              )}
            </button>
          </section>

          {/* Segmented Tabs: My Space | Shared Spaces */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] gap-1">
            <button
              type="button"
              onClick={() => handleSwitchTab('personal')}
              className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                spaceKindTab === 'personal'
                  ? 'voomcut-gradient text-white shadow'
                  : 'text-[#9D174D] hover:text-[#831843]'
              }`}
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>My Space</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchTab('shared')}
              className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                spaceKindTab === 'shared'
                  ? 'voomcut-gradient text-white shadow'
                  : 'text-[#9D174D] hover:text-[#831843]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Shared Spaces</span>
            </button>
          </div>

          {/* Space Selector Pills + Join by Link Action */}
          {(tabSpaces.length > 0 || spaceKindTab === 'shared') && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {tabSpaces.map((spc) => {
                const isSelected = activeSpace?.id === spc.id;
                return (
                  <button
                    key={spc.id}
                    type="button"
                    onClick={() => {
                      setSelectedSpaceId(spc.id);
                      setCurrentFolderId(null);
                    }}
                    className={`h-7 px-3 rounded-full text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                      isSelected
                        ? 'bg-[#FFE4F1] border-[#FF2E93] text-[#DB2777]'
                        : 'bg-[#FFF5FA] border-[#FBCFE8] text-[#9D174D] hover:text-[#831843]'
                    }`}
                  >
                    <span>{spc.name}</span>
                    <span className="text-[10px] font-mono-tabular opacity-75">
                      ({spc.items.length})
                    </span>
                  </button>
                );
              })}
              {spaceKindTab === 'shared' && (
                <button
                  type="button"
                  onClick={() => {
                    setJoinLinkInput('');
                    setShowJoinModal(true);
                  }}
                  className="h-7 px-3 rounded-full bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] text-[11px] font-semibold text-[#DB2777] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Link2 className="w-3 h-3" />
                  <span>Join Link</span>
                </button>
              )}
            </div>
          )}

          {/* Active Workspace Panel or Empty Shared State */}
          {!activeSpace ? (
            <div className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-5 text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl voomcut-gradient mx-auto flex items-center justify-center text-white">
                <Users className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-[#831843]">
                  No Shared Spaces yet
                </h2>
                <p className="text-xs text-[#9D174D] max-w-xs mx-auto">
                  Create a shared team folder or join with a team link to collaborate on Voomcut drafts and media assets.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setNewSpaceKind('shared');
                    setNewSpaceName('');
                    setNewSpaceDesc('');
                    setShowNewSpaceModal(true);
                  }}
                  className="h-9 px-4 rounded-xl voomcut-gradient text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Shared Space</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setJoinLinkInput('');
                    setShowJoinModal(true);
                  }}
                  className="h-9 px-4 rounded-xl bg-white border border-[#FBCFE8] hover:border-[#FF2E93] text-[#831843] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5 text-[#FF2E93]" />
                  <span>Join by Link</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* Active Space Header + Collaborative Bar */}
              <div className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-3 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="text-sm font-bold text-[#831843] truncate">
                        {activeSpace.name}
                      </h2>
                      <span className="px-1.5 py-0.5 rounded bg-white border border-[#FBCFE8] text-[9.5px] font-semibold text-[#9D174D]">
                        {activeSpace.kind === 'shared' ? 'Shared' : 'Personal'}
                      </span>
                    </div>
                    {activeSpace.description && (
                      <p className="text-[11px] text-[#9D174D] truncate mt-0.5">
                        {activeSpace.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleShareTeamLink(activeSpace)}
                      title="Share Team Link"
                      className="h-7 px-2.5 rounded-lg bg-white border border-[#F9A8D4] hover:border-[#FF2E93] text-[11px] font-semibold text-[#DB2777] flex items-center gap-1 cursor-pointer"
                    >
                      <Share2 className="w-3 h-3" />
                      <span>Share Link</span>
                    </button>
                    {activeSpace.kind === 'shared' && (
                      <button
                        type="button"
                        onClick={() => setShowInviteModal(true)}
                        className="h-7 px-2.5 rounded-lg bg-[#FFE4F1] border border-[#FF2E93]/60 hover:border-[#FF2E93] text-[11px] font-semibold text-[#DB2777] flex items-center gap-1 cursor-pointer"
                      >
                        <UserPlus className="w-3 h-3" />
                        <span>
                          Invite ({activeSpace.memberHandles?.length ?? 1})
                        </span>
                      </button>
                    )}
                    {activeSpace.id !== 'space_personal_default' && (
                      <button
                        type="button"
                        onClick={() => {
                          void onDeleteSpace(activeSpace.id);
                          setSelectedSpaceId('');
                          setCurrentFolderId(null);
                          showToast(`Deleted "${activeSpace.name}".`);
                        }}
                        aria-label={`Delete space ${activeSpace.name}`}
                        className="w-7 h-7 rounded-lg bg-white border border-[#FBCFE8] hover:border-[#FF2E93] text-[#BE185D] hover:text-[#DB2777] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Folder Breadcrumbs */}
                {folderBreadcrumbs.length > 0 && !searchQuery && (
                  <div className="flex items-center gap-1 text-[11px] overflow-x-auto no-scrollbar pt-0.5">
                    <button
                      type="button"
                      onClick={() => setCurrentFolderId(null)}
                      className="text-[#DB2777] hover:underline font-medium cursor-pointer shrink-0"
                    >
                      {activeSpace.name}
                    </button>
                    {folderBreadcrumbs.map((crumb) => (
                      <div key={crumb.id} className="flex items-center gap-1 shrink-0">
                        <ChevronRight className="w-3 h-3 text-[#BE185D]" />
                        <button
                          type="button"
                          onClick={() => setCurrentFolderId(crumb.id)}
                          className="text-[#831843] font-semibold hover:underline cursor-pointer"
                        >
                          {crumb.name}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Quick Actions Bar */}
                <div className="grid grid-cols-3 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setNewFolderName('');
                      setShowNewFolderModal(true);
                    }}
                    className="h-8 px-2 rounded-xl bg-white border border-[#FBCFE8] hover:border-[#FF2E93] text-[11px] font-semibold text-[#831843] flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
                  >
                    <FolderPlus className="w-3.5 h-3.5 text-[#FF2E93]" />
                    <span>New Folder</span>
                  </button>

                  <button
                    type="button"
                    disabled={uploadingMedia}
                    onClick={() => setShowSpaceMediaPicker(true)}
                    className="h-8 px-2 rounded-xl bg-white border border-[#FBCFE8] hover:border-[#FF2E93] text-[11px] font-semibold text-[#831843] flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation disabled:opacity-50"
                  >
                    {uploadingMedia ? (
                      <Loader2 className="w-3.5 h-3.5 text-[#FF2E93] animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-[#FF2E93]" />
                    )}
                    <span>{uploadingMedia ? 'Uploading...' : 'Upload Media'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowAddDraftModal(true)}
                    className="h-8 px-2 rounded-xl bg-white border border-[#FBCFE8] hover:border-[#FF2E93] text-[11px] font-semibold text-[#831843] flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#DB2777]" />
                    <span>Add Draft</span>
                  </button>
                </div>
              </div>

              {/* Items List / Grid */}
              {visibleItems.length === 0 ? (
                <div className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-6 text-center space-y-2">
                  <Cloud className="w-7 h-7 text-[#FF2E93]/75 mx-auto" />
                  <p className="text-xs font-semibold text-[#831843]">
                    {searchQuery
                      ? 'No matching items in this Space'
                      : currentFolderId
                        ? 'This folder is empty'
                        : 'No drafts or files saved yet'}
                  </p>
                  <p className="text-[11px] text-[#9D174D] max-w-xs mx-auto">
                    Upload raw videos, photos, audio stems, or save a project draft here to access it anytime.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {visibleItems.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] p-2.5 flex items-center gap-2.5 transition-colors"
                    >
                      {/* Thumbnail / Kind Badge */}
                      <button
                        type="button"
                        onClick={() => {
                          if (item.kind === 'folder') {
                            setSearchQuery('');
                            setCurrentFolderId(item.id);
                          } else if (item.kind === 'draft' && item.projectSnapshot) {
                            onOpenDraftProject(structuredClone(item.projectSnapshot));
                          } else {
                            setPreviewItem(item);
                          }
                        }}
                        className="w-12 h-12 rounded-xl bg-white border border-[#FBCFE8] overflow-hidden flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        {item.kind === 'folder' ? (
                          <Folder className="w-5 h-5 text-[#FF2E93]" />
                        ) : item.thumbnailUrl ? (
                          <img
                            src={item.thumbnailUrl}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                        ) : item.kind === 'draft' ? (
                          <Layers className="w-5 h-5 text-[#DB2777]" />
                        ) : item.kind === 'video' ? (
                          <Film className="w-5 h-5 text-[#FF2E93]" />
                        ) : item.kind === 'audio' ? (
                          <FileAudio className="w-5 h-5 text-[#FF5CAA]" />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-[#DB2777]" />
                        )}
                      </button>

                      {/* Info */}
                      <button
                        type="button"
                        onClick={() => {
                          if (item.kind === 'folder') {
                            setSearchQuery('');
                            setCurrentFolderId(item.id);
                          } else if (item.kind === 'draft' && item.projectSnapshot) {
                            onOpenDraftProject(structuredClone(item.projectSnapshot));
                          } else {
                            setPreviewItem(item);
                          }
                        }}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-[#831843] truncate">
                            {item.name}
                          </span>
                          {item.kind === 'draft' && (
                            <span className="px-1.5 py-0.5 rounded bg-[#FFE4F1] text-[#DB2777] text-[9px] font-semibold shrink-0">
                              Draft
                            </span>
                          )}
                        </div>
                        <div className="text-[10.5px] text-[#9D174D] font-mono-tabular mt-0.5 truncate">
                          {item.kind === 'folder'
                            ? `${folderItemCount(item.id)} item${folderItemCount(item.id) === 1 ? '' : 's'}`
                            : `${formatBytes(item.sizeBytes)} · ${formatRelativeTime(item.updatedAt)}`}
                        </div>
                      </button>

                      {/* Item Actions */}
                      <div className="flex items-center gap-0.5 shrink-0">
                        {item.kind !== 'folder' && spaces.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setMoveTarget(item)}
                            title="Copy to another Space"
                            aria-label={`Copy ${item.name} to another Space`}
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#DB2777] hover:bg-[#FFE4F1] cursor-pointer"
                          >
                            <FolderInput className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setRenameTarget(item);
                            setRenameValue(item.name);
                          }}
                          title="Rename"
                          aria-label={`Rename ${item.name}`}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#831843] hover:bg-[#FFE4F1] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteItem(item)}
                          title="Delete"
                          aria-label={`Delete ${item.name}`}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#DB2777] hover:bg-[#FFE4F1] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Status Toast */}
      {statusToast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] max-w-[90vw] rounded-full bg-white border border-[#FF2E93] px-3.5 py-1.5 flex items-center gap-1.5 text-xs text-[#831843] font-medium shadow-xl">
          <Check className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
          <span className="truncate">{statusToast}</span>
        </div>
      )}

      {/* Create New Space Modal */}
      {showNewSpaceModal && (
        <div
          className="fixed inset-0 z-[60] bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleCreateSpace(e)}
            className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-white border border-[#F9A8D4] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]"
          >
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#831843]">New Space</h2>
              <button
                type="button"
                onClick={() => setShowNewSpaceModal(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {(['personal', 'shared'] as SpaceKind[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setNewSpaceKind(k)}
                    className={`h-9 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                      newSpaceKind === k
                        ? 'bg-[#FFE4F1] border-[#FF2E93] text-[#DB2777]'
                        : 'bg-[#FFF5FA] border-[#FBCFE8] text-[#9D174D]'
                    }`}
                  >
                    {k === 'personal' ? (
                      <Cloud className="w-3.5 h-3.5" />
                    ) : (
                      <Users className="w-3.5 h-3.5" />
                    )}
                    <span>{k === 'personal' ? 'Personal' : 'Shared Team'}</span>
                  </button>
                ))}
              </div>
              <input
                type="text"
                required
                maxLength={50}
                value={newSpaceName}
                onChange={(e) => setNewSpaceName(e.target.value)}
                placeholder={
                  newSpaceKind === 'shared'
                    ? 'e.g. Brand Campaign Team'
                    : 'e.g. Travel Footage Vault'
                }
                className="w-full h-9 px-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] text-xs text-[#831843] placeholder-[#C04A80] focus:outline-none focus:border-[#FF2E93]"
              />
              <input
                type="text"
                maxLength={100}
                value={newSpaceDesc}
                onChange={(e) => setNewSpaceDesc(e.target.value)}
                placeholder="Optional description..."
                className="w-full h-9 px-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] text-xs text-[#831843] placeholder-[#C04A80] focus:outline-none focus:border-[#FF2E93]"
              />
              <button
                type="submit"
                className="w-full h-9 rounded-xl voomcut-gradient text-white text-xs font-semibold cursor-pointer"
              >
                Create Space
              </button>
            </div>
          </form>
        </div>
      )}

      {/* New Folder Modal */}
      {showNewFolderModal && (
        <div
          className="fixed inset-0 z-[60] bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleCreateFolder(e)}
            className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl bg-white border border-[#F9A8D4] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]"
          >
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#831843]">New Folder</h2>
              <button
                type="button"
                onClick={() => setShowNewFolderModal(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <input
                type="text"
                required
                maxLength={50}
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Folder name (e.g. A-Roll Clips)"
                className="w-full h-9 px-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] text-xs text-[#831843] placeholder-[#C04A80] focus:outline-none focus:border-[#FF2E93]"
              />
              <button
                type="submit"
                className="w-full h-9 rounded-xl voomcut-gradient text-white text-xs font-semibold cursor-pointer"
              >
                Create Folder
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Existing Project Draft Modal */}
      {showAddDraftModal && (
        <div
          className="fixed inset-0 z-[60] bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-md max-h-[75dvh] rounded-t-2xl sm:rounded-2xl bg-white border border-[#F9A8D4] flex flex-col overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]">
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#831843]">
                Save Project Draft to Space
              </h2>
              <button
                type="button"
                onClick={() => setShowAddDraftModal(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll p-3 space-y-2">
              {projects.length === 0 ? (
                <p className="text-xs text-[#9D174D] text-center py-6">
                  Create a project first to back up its draft here.
                </p>
              ) : (
                projects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => void handleAddDraftToSpace(p)}
                    className="w-full rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] p-2.5 flex items-center gap-2.5 text-left cursor-pointer"
                  >
                    <div className="w-12 h-9 rounded-lg bg-white border border-[#FBCFE8] overflow-hidden flex items-center justify-center shrink-0">
                      {p.thumbnailUrl ? (
                        <img
                          src={p.thumbnailUrl}
                          alt={p.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Film className="w-4 h-4 text-[#FF2E93]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[#831843] truncate">
                        {p.name}
                      </div>
                      <div className="text-[10.5px] font-mono-tabular text-[#9D174D]">
                        {p.aspectRatio} · {formatTimecode(getProjectDuration(p.clips))}
                      </div>
                    </div>
                    <Plus className="w-4 h-4 text-[#FF2E93] shrink-0" />
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Invite Members Sheet (Shared Space) */}
      {showInviteModal && activeSpace && (
        <div
          className="fixed inset-0 z-[60] bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-white border border-[#F9A8D4] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]">
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#831843]">
                Collaborators · {activeSpace.name}
              </h2>
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] text-[#9D174D]">
                      Team Invite Code
                    </div>
                    <div className="text-xs font-mono-tabular font-bold text-[#DB2777]">
                      {activeSpace.inviteCode || 'VC-TEAM'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyInviteLink()}
                    className="h-8 px-3 rounded-lg voomcut-gradient text-[11px] font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    {inviteCopied ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5" />
                    )}
                    <span>{inviteCopied ? 'Copied Link' : 'Share Team Link'}</span>
                  </button>
                </div>
                <div className="text-[10.5px] font-mono-tabular text-[#9D174D] bg-white border border-[#FBCFE8] rounded-lg px-2.5 py-1.5 truncate select-all">
                  {buildSpaceInviteUrl(activeSpace)}
                </div>
              </div>

              <form onSubmit={(e) => void handleInviteMember(e)} className="flex items-center gap-2">
                <input
                  type="text"
                  value={inviteHandleInput}
                  onChange={(e) => setInviteHandleInput(e.target.value)}
                  placeholder="Invite by @handle..."
                  className="flex-1 h-9 px-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] text-xs text-[#831843] placeholder-[#C04A80] focus:outline-none focus:border-[#FF2E93]"
                />
                <button
                  type="submit"
                  className="h-9 px-3.5 rounded-xl voomcut-gradient text-white text-xs font-semibold cursor-pointer"
                >
                  Invite
                </button>
              </form>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-[#9D174D]">
                  Members ({activeSpace.memberHandles?.length ?? 1})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(activeSpace.memberHandles ?? [profile.handle]).map((m) => (
                    <span
                      key={m}
                      className="px-2.5 py-1 rounded-full bg-[#FFF5FA] border border-[#FBCFE8] text-[11px] text-[#831843]"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <div
          className="fixed inset-0 z-[60] bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleRenameItem(e)}
            className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl bg-white border border-[#F9A8D4] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]"
          >
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#831843]">Rename Item</h2>
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <input
                type="text"
                required
                maxLength={80}
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                className="w-full h-9 px-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] text-xs text-[#831843] focus:outline-none focus:border-[#FF2E93]"
              />
              <button
                type="submit"
                className="w-full h-9 rounded-xl voomcut-gradient text-white text-xs font-semibold cursor-pointer"
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Copy to Another Space Modal */}
      {moveTarget && (
        <div
          className="fixed inset-0 z-[60] bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl bg-white border border-[#F9A8D4] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]">
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#831843] truncate">
                Copy &ldquo;{moveTarget.name}&rdquo; to Space
              </h2>
              <button
                type="button"
                onClick={() => setMoveTarget(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 space-y-1.5">
              {spaces
                .filter((s) => s.id !== activeSpace?.id)
                .map((dest) => (
                  <button
                    key={dest.id}
                    type="button"
                    onClick={() => void handleCopyItemToSpace(dest.id)}
                    className="w-full h-10 px-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] flex items-center justify-between text-xs font-semibold text-[#831843] cursor-pointer"
                  >
                    <span className="truncate">{dest.name}</span>
                    <Copy className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Preview Media Item Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-[60] bg-[#831843]/55 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#F9A8D4] overflow-hidden shadow-2xl">
            <div className="px-4 py-2.5 border-b border-[#FBCFE8] flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#831843] truncate">
                {previewItem.name}
              </span>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              {previewItem.kind === 'video' && previewItem.mediaUrl ? (
                <video
                  src={previewItem.mediaUrl}
                  controls
                  playsInline
                  className="w-full max-h-72 rounded-xl bg-[#FFF5FA]"
                />
              ) : previewItem.kind === 'audio' && previewItem.mediaUrl ? (
                <audio src={previewItem.mediaUrl} controls className="w-full" />
              ) : previewItem.mediaUrl ? (
                <img
                  src={previewItem.mediaUrl}
                  alt={previewItem.name}
                  className="w-full max-h-72 object-contain rounded-xl bg-[#FFF5FA]"
                />
              ) : (
                <div className="py-10 text-center text-xs text-[#9D174D]">
                  Media file metadata saved ({formatBytes(previewItem.sizeBytes)}).
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pro Cloud Storage Upgrade Modal */}
      {MONETIZATION_ENABLED && showProUpgradeModal && (
        <div
          className="fixed inset-0 z-[60] bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl bg-white border border-[#F9A8D4] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]">
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Crown className="w-4 h-4 text-[#FF2E93]" />
                <h2 className="text-sm font-semibold text-[#831843]">
                  Upgrade Voomcut Space
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowProUpgradeModal(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-xs text-[#9D174D] leading-relaxed">
                Unlock 50 GB of cloud project storage, 4K export presets, and unlimited shared team spaces.
              </p>
              {proError && (
                <p className="text-[11px] text-[#DB2777]">{proError}</p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={proCheckoutBusy}
                  onClick={() => void handleStartProCheckout('monthly')}
                  className="p-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] text-left cursor-pointer disabled:opacity-50"
                >
                  <div className="text-[11px] text-[#9D174D]">Monthly</div>
                  <div className="text-sm font-bold text-[#831843] font-mono-tabular mt-0.5">
                    ${appSettings.proMonthlyPriceUsd.toFixed(2)}
                  </div>
                </button>
                <button
                  type="button"
                  disabled={proCheckoutBusy}
                  onClick={() => void handleStartProCheckout('annual')}
                  className="p-3 rounded-xl bg-[#FFE4F1] border border-[#FF2E93] text-left cursor-pointer disabled:opacity-50"
                >
                  <div className="text-[11px] text-[#DB2777] font-semibold">
                    Annual Best Value
                  </div>
                  <div className="text-sm font-bold text-[#831843] font-mono-tabular mt-0.5">
                    ${appSettings.proAnnualPriceUsd.toFixed(2)}
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Detailed Storage Breakdown Modal */}
      {showStorageModal && (
        <div
          className="fixed inset-0 z-[60] bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Cloud Storage Breakdown"
        >
          <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-white border border-[#F9A8D4] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]">
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-[#FF2E93]" />
                <h2 className="text-sm font-semibold text-[#831843]">
                  Storage Breakdown
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowStorageModal(false)}
                aria-label="Close Storage Breakdown"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5">
              {/* Total Summary + Multi-Segment Bar */}
              <div className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-3 space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <div className="text-[11px] text-[#9D174D]">Used across {spaces.length} Space{spaces.length === 1 ? '' : 's'}</div>
                    <div className="font-mono-tabular text-base font-bold text-[#831843] mt-0.5">
                      {formatBytes(storageBreakdown.totalUsed)}{' '}
                      <span className="text-xs font-normal text-[#9D174D]">
                        / {quotaLabel}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10.5px] text-[#DB2777] font-semibold">
                      Available
                    </div>
                    <div className="font-mono-tabular text-xs font-semibold text-[#831843]">
                      {formatBytes(storageBreakdown.freeBytes)}
                    </div>
                  </div>
                </div>

                <div className="h-2.5 w-full rounded-full bg-white border border-[#FBCFE8] overflow-hidden flex">
                  {storageBreakdown.categories.map((cat) =>
                    cat.bytes > 0 ? (
                      <span
                        key={cat.id}
                        style={{
                          width: `${cat.percent}%`,
                          backgroundColor: cat.color,
                        }}
                        className="h-full"
                      />
                    ) : null
                  )}
                </div>
              </div>

              {/* Per-Category Breakdown Rows */}
              <div className="space-y-2">
                {storageBreakdown.categories.map((cat) => {
                  const Icon = cat.icon;
                  const shareOfUsed =
                    storageBreakdown.totalUsed > 0
                      ? Math.round((cat.bytes / storageBreakdown.totalUsed) * 100)
                      : 0;
                  return (
                    <div
                      key={cat.id}
                      className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-2.5 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-white border border-[#FBCFE8] flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" style={{color: cat.color}} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#831843] flex items-center gap-1.5">
                            <span>{cat.label}</span>
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{backgroundColor: cat.color}}
                            />
                          </div>
                          <div className="text-[10.5px] font-mono-tabular text-[#9D174D]">
                            {cat.count} item{cat.count === 1 ? '' : 's'}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold font-mono-tabular text-[#831843]">
                          {formatBytes(cat.bytes)}
                        </div>
                        <div className="text-[10px] font-mono-tabular text-[#9D174D]">
                          {shareOfUsed}%
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {MONETIZATION_ENABLED && !profile.isPro && (
                <button
                  type="button"
                  onClick={() => {
                    setShowStorageModal(false);
                    setShowProUpgradeModal(true);
                  }}
                  className="w-full h-9 rounded-xl voomcut-gradient text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>Upgrade to 50 GB Cloud Space</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Join Shared Space by Link or Code Modal */}
      {showJoinModal && (
        <div
          className="fixed inset-0 z-[60] bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Join Shared Team Space"
        >
          <form
            onSubmit={(e) => void handleJoinSubmit(e)}
            className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl bg-white border border-[#F9A8D4] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]"
          >
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#FF2E93]" />
                <h2 className="text-sm font-semibold text-[#831843]">
                  Join Team Space
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowJoinModal(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-xs text-[#9D174D] leading-relaxed">
                Paste a Voomcut Space team invite link or enter a space code (e.g. VC-84K2).
              </p>
              <input
                type="text"
                required
                value={joinLinkInput}
                onChange={(e) => setJoinLinkInput(e.target.value)}
                placeholder="Paste invite link or code..."
                className="w-full h-9 px-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] text-xs text-[#831843] placeholder-[#C04A80] focus:outline-none focus:border-[#FF2E93]"
              />
              <button
                type="submit"
                className="w-full h-9 rounded-xl voomcut-gradient text-white text-xs font-semibold cursor-pointer"
              >
                Join Shared Space
              </button>
            </div>
          </form>
        </div>
      )}

      {showSpaceMediaPicker && (
        <UnifiedMediaPicker
          title="Upload to Space"
          multiple
          allowedKinds="both"
          includeAllProjectsMedia={false}
          showStockLibrary={false}
          confirmLabel="Upload"
          onConfirmFiles={(files) => handleUploadMediaFiles(files)}
          onClose={() => setShowSpaceMediaPicker(false)}
        />
      )}
    </div>
  );
}
