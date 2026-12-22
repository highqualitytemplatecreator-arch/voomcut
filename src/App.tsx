import {Capacitor} from '@capacitor/core';
import type {User} from '@supabase/supabase-js';
import {LogOut, RefreshCw, ShieldAlert, Wrench} from 'lucide-react';
import {useCallback, useEffect, useRef, useState} from 'react';
import type {AssetDrawerTab} from './components/AssetDrawer';
import {DevicePermissionModal} from './components/DevicePermissionModal';
import {EditorWorkspace} from './components/EditorWorkspace';
import {OfflineIndicator} from './components/OfflineIndicator';
import {ProjectHub} from './components/ProjectHub';
import {VoomcutLogo} from './components/VoomcutLogo';
import {initSupabaseClient, isSupabaseConfigured} from './lib/supabase';
import {
  getDevicePermissionSnapshot,
  markDevicePermissionsPrompted,
  requestAllDevicePermissions,
  shouldAutoPromptDevicePermissions,
} from './utils/devicePermissions';
import {getCreatorPreliscoUrl} from './utils/socialLinks';
import {
  type AudioCheckResult,
  type CloudSpace,
  type CreatorNotification,
  type CreatorProfile,
  DEFAULT_VOOMCUT_APP_SETTINGS,
  DEFAULT_VOOMCUT_PREFERENCES,
  normalizeCreatorPrivacy,
  type ExportFormat,
  type PublishedTemplate,
  type SupportMessage,
  type TemplateAdvancedOptions,
  type TemplateCategory,
  type TemplateComment,
  type TemplateReport,
  type TemplateReportReason,
  type VoomcutAdBanner,
  type VoomcutAppSettings,
  type VoomcutPreferences,
  type VoomcutProject,
  type VoomcutTask,
} from './types/editor';
import {MONETIZATION_ENABLED} from './config/features';
import {verifyProEntitlement} from './utils/billing';
import {getTierForXp} from './utils/creatorGrowth';
import {
  addCreatorNotification,
  addMergedTemplateComment,
  clearAllLocalWorkspaceData,
  deleteProject,
  deletePublishedTemplate,
  deleteSpace,
  duplicateProject,
  flushPendingSyncQueue,
  incrementTemplateMetric,
  listCreatorXpLogs,
  listProjects,
  listSpaces,
  listTemplates,
  loadCreatorNotifications,
  loadCreatorProfile,
  loadMergedTemplateComments,
  loadProfileSnapshotForUser,
  loadReadNotificationIds,
  loadVoomcutPreferences,
  markAllCreatorNotificationsRead,
  mergeNonEmptyProfile,
  publishProjectAsTemplate,
  recordCreatorXpEvent,
  recordTemplateDailyEvent,
  saveCreatorProfile,
  saveLocalTemplateReport,
  saveProject,
  saveSpace,
  saveVoomcutPreferences,
  syncFollowCreator,
} from './utils/db';
import {
  deleteCurrentAccount,
  fetchActiveAds,
  fetchAppSettings,
  fetchBroadcastAnnouncements,
  fetchCloudCreatorFollows,
  fetchCloudNotifications,
  fetchCreationTasks,
  fetchOrCreateCloudProfile,
  fetchSupportMessages,
  markCloudNotificationsRead,
  sendSupportMessage,
  signInWithEmail,
  signOutUser,
  signUpWithEmail,
  submitTemplateReport,
  subscribeGlobalAppSettings,
  subscribeSupportAndBroadcastsRealtime,
  subscribeUserProfileRealtime,
  updateUserPassword,
} from './utils/supabaseData';
import {generateId} from './utils/timecode';

function mergeNotifications(
  cloud: CreatorNotification[],
  local: CreatorNotification[],
  broadcasts: CreatorNotification[] = []
): CreatorNotification[] {
  const readIds = loadReadNotificationIds();
  const map = new Map<string, CreatorNotification>();
  for (const item of local) {
    map.set(item.id, {...item, read: item.read || readIds.has(item.id)});
  }
  for (const item of [...broadcasts, ...cloud]) {
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, {...item, read: item.read || readIds.has(item.id)});
    } else {
      map.set(item.id, {
        ...item,
        read: existing.read || item.read || readIds.has(item.id),
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
}

const GUEST_PROFILE_DEFAULTS: CreatorProfile = {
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

export default function App() {
  const [authUser, setAuthUser] = useState<{id: string; email?: string} | null>(
    null
  );
  const [projects, setProjects] = useState<VoomcutProject[]>([]);
  const [templates, setTemplates] = useState<PublishedTemplate[]>([]);
  const [ads, setAds] = useState<VoomcutAdBanner[]>([]);
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);
  const [isSyncingTemplates, setIsSyncingTemplates] = useState(false);
  const [creatorProfile, setCreatorProfile] = useState<CreatorProfile>(() =>
    loadCreatorProfile()
  );
  const [preferences, setPreferences] = useState<VoomcutPreferences>(() =>
    loadVoomcutPreferences()
  );
  const [tasks, setTasks] = useState<VoomcutTask[]>([]);
  const [isLoadingTasks, setIsLoadingTasks] = useState(false);
  const [notifications, setNotifications] = useState<CreatorNotification[]>(
    () => loadCreatorNotifications()
  );
  const [appSettings, setAppSettings] = useState<VoomcutAppSettings>(() => ({
    ...DEFAULT_VOOMCUT_APP_SETTINGS,
  }));
  const [supportMessages, setSupportMessages] = useState<SupportMessage[]>([]);
  const [sendingSupportMessage, setSendingSupportMessage] = useState(false);
  const [spaces, setSpaces] = useState<CloudSpace[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [profileHydrated, setProfileHydrated] = useState(false);
  const [activeProject, setActiveProject] = useState<VoomcutProject | null>(
    null
  );
  const [initialDrawerTab, setInitialDrawerTab] = useState<
    AssetDrawerTab | undefined
  >(undefined);
  const [openCreatorApplyOnHub, setOpenCreatorApplyOnHub] = useState(false);
  const [openTemplatesTabOnHub, setOpenTemplatesTabOnHub] = useState(false);
  const [openManageAccountsOnHub, setOpenManageAccountsOnHub] = useState(false);
  const [pendingJoinSpaceInvite, setPendingJoinSpaceInvite] = useState<{
    code: string;
    name?: string;
  } | null>(null);
  const [pendingCreatorDeepLink, setPendingCreatorDeepLink] = useState<string | null>(
    null
  );
  const [showPermissionModal, setShowPermissionModal] = useState(false);

  const workspaceLoadSeqRef = useRef(0);

  // Ask device permissions automatically when installed on phone (native Capacitor / PWA install / standalone mobile)
  useEffect(() => {
    let active = true;
    const handleInstalled = () => {
      markDevicePermissionsPrompted(false);
      if (active) setShowPermissionModal(true);
    };
    window.addEventListener('appinstalled', handleInstalled);
    window.addEventListener('voomcut:installed', handleInstalled);

    if (shouldAutoPromptDevicePermissions()) {
      void (async () => {
        if (Capacitor.isNativePlatform()) {
          // Immediately trigger native OS permission dialogs on first Capacitor phone install,
          // then show summary sheet only if anything still needs confirmation.
          const snap = await requestAllDevicePermissions();
          if (
            active &&
            (snap.photosVideos !== 'granted' || snap.microphone !== 'granted')
          ) {
            setShowPermissionModal(true);
          }
          return;
        }
        const snap = await getDevicePermissionSnapshot();
        if (!active) return;
        if (snap.microphone !== 'granted' || snap.camera !== 'granted') {
          setShowPermissionModal(true);
        } else {
          markDevicePermissionsPrompted(true);
        }
      })();
    }

    return () => {
      active = false;
      window.removeEventListener('appinstalled', handleInstalled);
      window.removeEventListener('voomcut:installed', handleInstalled);
    };
  }, []);

  const loadWorkspaceForUser = useCallback(async (user: User | null) => {
    const seq = ++workspaceLoadSeqRef.current;
    const uid = user?.id ?? null;
    // Instant hydration from user-scoped snapshot so saved fields never flash blank
    const cachedSnapshot = uid ? loadProfileSnapshotForUser(uid) : null;
    if (cachedSnapshot) {
      setCreatorProfile(cachedSnapshot);
      setProfileHydrated(true);
    }
    setIsLoadingTasks(true);
    const [
      projItems,
      tplRes,
      activeAds,
      cloudProfileRes,
      cloudTasks,
      cloudNotifs,
      broadcasts,
      liveSettings,
      messages,
      mergedComments,
      cloudFollows,
      xpLogs,
      userSpaces,
    ] = await Promise.all([
      listProjects(uid),
      listTemplates(),
      fetchActiveAds(),
      user ? fetchOrCreateCloudProfile(user) : Promise.resolve(null),
      fetchCreationTasks(),
      fetchCloudNotifications(uid),
      fetchBroadcastAnnouncements(),
      fetchAppSettings(),
      uid ? fetchSupportMessages(uid) : Promise.resolve([]),
      loadMergedTemplateComments(),
      uid ? fetchCloudCreatorFollows(uid) : Promise.resolve([]),
      listCreatorXpLogs(uid),
      listSpaces(uid),
    ]);

    if (seq !== workspaceLoadSeqRef.current) return;

    setProjects(projItems);
    setTemplates(tplRes.templates);
    setAds(activeAds);
    setTasks(cloudTasks);
    setAppSettings(liveSettings);
    setSupportMessages(messages);
    setSpaces(userSpaces);
    setIsLoadingTasks(false);
    setNotifications(
      mergeNotifications(cloudNotifs, loadCreatorNotifications(), broadcasts)
    );
    setSupabaseConfigured(tplRes.supabaseConfigured || isSupabaseConfigured());

    const xpLogSum = xpLogs.reduce((sum, l) => sum + (Number(l.amount) || 0), 0);

    if (cloudProfileRes) {
      const mergedRemote = mergeNonEmptyProfile(
        cachedSnapshot,
        cloudProfileRes.profile
      );
      const nextXp = Math.max(mergedRemote.creatorXp, xpLogSum);
      const nextTier = getTierForXp(nextXp);
      const hydratedProfile: CreatorProfile = {
        ...mergedRemote,
        creatorXp: nextXp,
        creatorLevel: nextTier.level,
      };
      setCreatorProfile(hydratedProfile);
      await saveCreatorProfile(hydratedProfile, null);
      if (uid && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            `voomcut_creator_profile_v1_${uid}`,
            JSON.stringify(hydratedProfile)
          );
        } catch {
          // Ignore quota errors
        }
      }

      const basePrefs = loadVoomcutPreferences();
      const remoteFollowed = cloudProfileRes.remotePreferences?.followedCreators ?? [];
      const mergedFollowed = Array.from(
        new Set([...cloudFollows, ...remoteFollowed, ...(basePrefs.followedCreators ?? [])])
      );
      const mergedPrefs: VoomcutPreferences = {
        ...basePrefs,
        ...(cloudProfileRes.remotePreferences ?? {}),
        followedCreators: mergedFollowed,
        templateComments: mergedComments,
        privacy: normalizeCreatorPrivacy(
          cloudProfileRes.remotePreferences?.privacy ?? basePrefs.privacy
        ),
      };
      setPreferences(mergedPrefs);
      await saveVoomcutPreferences(mergedPrefs, null);
      if (uid) {
        void flushPendingSyncQueue(uid);
      }
    } else if (user && cachedSnapshot) {
      // Never wipe saved fields to blank on a failed cloud fetch
      setCreatorProfile(cachedSnapshot);
    } else if (!user) {
      const rawLocal = loadCreatorProfile();
      const localProfile =
        rawLocal.id === 'creator_guest' ? rawLocal : GUEST_PROFILE_DEFAULTS;
      const nextXp = Math.max(localProfile.creatorXp, xpLogSum);
      const nextTier = getTierForXp(nextXp);
      setCreatorProfile({
        ...localProfile,
        creatorXp: nextXp,
        creatorLevel: nextTier.level,
      });
      const basePrefs = loadVoomcutPreferences();
      setPreferences({
        ...basePrefs,
        templateComments: mergedComments,
      });
    }
    setProfileHydrated(true);
    setIsLoading(false);
  }, []);

  // Automatically flush any queued offline profile/project/comment writes when back online
  useEffect(() => {
    if (typeof window === 'undefined' || !authUser?.id) return;
    const handleOnline = () => {
      void flushPendingSyncQueue(authUser.id);
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [authUser?.id]);

  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | undefined;

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const joinCode = params.get('join_space')?.trim();
      const joinName = params.get('space_name')?.trim();
      if (joinCode) {
        setPendingJoinSpaceInvite({
          code: joinCode.slice(0, 24).toUpperCase(),
          name: joinName ? joinName.slice(0, 50) : undefined,
        });
        window.history.replaceState({}, '', window.location.pathname);
      }

      const creatorParam = params.get('creator')?.trim();
      const pathMatch = window.location.pathname.match(/^\/creator\/([^/?#]+)/i);
      const rawCreator = creatorParam || (pathMatch ? decodeURIComponent(pathMatch[1]) : '');
      if (rawCreator) {
        const cleanHandle = rawCreator.trim().replace(/^@+/, '');
        if (cleanHandle) {
          setPendingCreatorDeepLink(`@${cleanHandle}`);
        }
        window.history.replaceState({}, '', '/');
      }
    }

    void (async () => {
      const supabase = await initSupabaseClient();
      if (!mounted) return;
      setSupabaseConfigured(isSupabaseConfigured());

      if (supabase) {
        const {data} = await supabase.auth.getSession();
        if (!mounted) return;
        const sessionUser = data.session?.user ?? null;
        setAuthUser(
          sessionUser
            ? {id: sessionUser.id, email: sessionUser.email}
            : null
        );
        if (sessionUser && typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          const checkoutSessionId = params.get('checkout_session_id');
          if (checkoutSessionId) {
            if (MONETIZATION_ENABLED) {
              await verifyProEntitlement('stripe', checkoutSessionId);
            }
            window.history.replaceState({}, '', window.location.pathname);
          } else if (params.get('checkout_cancelled')) {
            window.history.replaceState({}, '', window.location.pathname);
          }
        }
        await loadWorkspaceForUser(sessionUser);

        const {data: listener} = supabase.auth.onAuthStateChange(
          (event, session) => {
            if (!mounted || event === 'INITIAL_SESSION') return;
            const nextUser = session?.user ?? null;
            setAuthUser(
              nextUser ? {id: nextUser.id, email: nextUser.email} : null
            );
            void loadWorkspaceForUser(nextUser);
          }
        );
        unsubscribe = () => listener.subscription.unsubscribe();
      } else {
        await loadWorkspaceForUser(null);
      }
    })();

    return () => {
      mounted = false;
      unsubscribe?.();
    };
  }, [loadWorkspaceForUser]);

  // Global App Settings Realtime subscription (maintenance mode, creator apps, AI tools, Pro USD pricing)
  useEffect(() => {
    let active = true;
    let cleanup: (() => void) | undefined;

    void subscribeGlobalAppSettings((nextSettings) => {
      if (active) {
        setAppSettings(nextSettings);
      }
    }).then((unsub) => {
      if (active) {
        cleanup = unsub;
      } else {
        unsub();
      }
    });

    return () => {
      active = false;
      cleanup?.();
    };
  }, []);

  // User-scoped Realtime subscriptions: live profile updates (creator approval, Pro, suspension), live support chat, and live broadcasts
  useEffect(() => {
    let active = true;
    const cleanups: (() => void)[] = [];
    const uid = authUser?.id ?? null;

    if (uid) {
      void subscribeUserProfileRealtime(
        uid,
        authUser?.email,
        (nextProfile, remotePrefs) => {
          if (!active) return;
          setCreatorProfile((prev) => {
            if (!prev.isCreator && nextProfile.isCreator) {
              setNotifications((curr) =>
                mergeNotifications(
                  curr,
                  addCreatorNotification(
                    'Creator Profile Activated',
                    'Your Voomcut Creator status is now active.',
                    'Growth',
                    'messages',
                    'profile'
                  )
                )
              );
            }
            return nextProfile;
          });
          void saveCreatorProfile(nextProfile, null);
          if (remotePrefs) {
            const mergedPrefs: VoomcutPreferences = {
              ...loadVoomcutPreferences(),
              ...remotePrefs,
            };
            setPreferences(mergedPrefs);
            void saveVoomcutPreferences(mergedPrefs, null);
          }
        }
      ).then((unsub) => {
        if (active) cleanups.push(unsub);
        else unsub();
      });
    }

    void subscribeSupportAndBroadcastsRealtime(uid, {
      onMessage: (incoming) => {
        if (!active) return;
        setSupportMessages((prev) => {
          const existingIdx = prev.findIndex((m) => m.id === incoming.id);
          if (existingIdx >= 0) {
            const copy = [...prev];
            copy[existingIdx] = incoming;
            return copy;
          }
          return [...prev, incoming].sort((a, b) => a.createdAt - b.createdAt);
        });
      },
      onBroadcast: (broadcastNotif) => {
        if (!active) return;
        setNotifications((prev) =>
          mergeNotifications([], prev, [broadcastNotif])
        );
      },
    }).then((unsub) => {
      if (active) cleanups.push(unsub);
      else unsub();
    });

    return () => {
      active = false;
      for (const unsub of cleanups) {
        unsub();
      }
    };
  }, [authUser?.id, authUser?.email]);

  const handleSyncTemplates = useCallback(async () => {
    setIsSyncingTemplates(true);
    try {
      const [tplRes, activeAds] = await Promise.all([
        listTemplates(),
        fetchActiveAds(),
      ]);
      setTemplates(tplRes.templates);
      setAds(activeAds);
      setSupabaseConfigured(
        tplRes.supabaseConfigured || isSupabaseConfigured()
      );
    } finally {
      setIsSyncingTemplates(false);
    }
  }, []);

  const handleCreateProject = async (
    project: VoomcutProject,
    drawerTab?: AssetDrawerTab
  ) => {
    await saveProject(project, authUser?.id ?? null);
    setProjects((prev) => [
      project,
      ...prev.filter((p) => p.id !== project.id),
    ]);
    setInitialDrawerTab(drawerTab);
    setActiveProject(project);
  };

  const handleOpenProject = (
    project: VoomcutProject,
    drawerTab?: AssetDrawerTab
  ) => {
    setInitialDrawerTab(drawerTab);
    setActiveProject(project);
  };

  const handleSaveProject = useCallback(
    async (updated: VoomcutProject) => {
      const stamped = {...updated, updatedAt: Date.now()};
      await saveProject(stamped, authUser?.id ?? null);
      setProjects((prev) => {
        const others = prev.filter((p) => p.id !== stamped.id);
        return [stamped, ...others];
      });
    },
    [authUser?.id]
  );

  const handleUpdateProjectThumbnail = useCallback(
    async (
      projectId: string,
      thumbnailUrl: string | undefined,
      preserveUpdatedAt = false
    ) => {
      let updatedTarget: VoomcutProject | null = null;
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== projectId) return p;
          updatedTarget = {
            ...p,
            thumbnailUrl,
            updatedAt: preserveUpdatedAt ? p.updatedAt : Date.now(),
          };
          return updatedTarget;
        })
      );
      if (updatedTarget) {
        await saveProject(updatedTarget, authUser?.id ?? null, {
          preserveUpdatedAt,
        });
      }
    },
    [authUser?.id]
  );

  const handleBackToHub = async (latest: VoomcutProject) => {
    await handleSaveProject(latest);
    setInitialDrawerTab(undefined);
    setActiveProject(null);
  };

  const handleDeleteProject = async (projectId: string) => {
    await deleteProject(projectId, authUser?.id ?? null);
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
  };

  const handleDuplicateProject = async (project: VoomcutProject) => {
    const copy = await duplicateProject(project, authUser?.id ?? null);
    setProjects((prev) => [copy, ...prev]);
  };

  const handleRenameProject = useCallback(
    async (projectId: string, nextName: string) => {
      const trimmed = nextName.trim();
      if (!trimmed) return;
      let updatedTarget: VoomcutProject | null = null;
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== projectId) return p;
          updatedTarget = {
            ...p,
            name: trimmed,
            updatedAt: Date.now(),
          };
          return updatedTarget;
        })
      );
      if (updatedTarget) {
        await saveProject(updatedTarget, authUser?.id ?? null);
      }
    },
    [authUser?.id]
  );

  const awardCreatorXp = useCallback(
    async (
      amount: number,
      source: 'template_publish' | 'template_use' | 'project_export' | 'creator_bonus',
      label: string,
      referenceId?: string
    ) => {
      await recordCreatorXpEvent({
        userId: authUser?.id ?? null,
        amount,
        source,
        label,
        referenceId,
      });
      const nextXp = Math.max(0, creatorProfile.creatorXp + amount);
      const nextTier = getTierForXp(nextXp);
      const updatedProfile: CreatorProfile = {
        ...creatorProfile,
        creatorXp: nextXp,
        creatorLevel: nextTier.level,
      };
      setCreatorProfile(updatedProfile);
      await saveCreatorProfile(updatedProfile, authUser?.id ?? null);
    },
    [authUser?.id, creatorProfile]
  );

  const handlePublishTemplate = async (
    project: VoomcutProject,
    meta?: {
      title?: string;
      description?: string;
      category?: Exclude<TemplateCategory, 'All'>;
      hashtags?: string[];
      taskId?: string;
      thumbnailUrl?: string;
      editableClipIds?: string[];
      lockedClipIds?: string[];
      advancedOptions?: TemplateAdvancedOptions;
      audioCheck?: AudioCheckResult;
    }
  ): Promise<PublishedTemplate> => {
    await saveProject(project, authUser?.id ?? null);
    setProjects((prev) => [
      project,
      ...prev.filter((p) => p.id !== project.id),
    ]);
    const creatorPreliscoUrl = getCreatorPreliscoUrl(creatorProfile);
    const {template} = await publishProjectAsTemplate(project, {
      ...meta,
      creatorName: creatorProfile.displayName,
      creatorHandle: creatorProfile.handle,
      creatorAvatarUrl: creatorProfile.avatarUrl,
      creatorPreliscoUrl,
      creatorVoomcutId: creatorProfile.handle,
      userId: authUser?.id ?? null,
    });
    setTemplates((prev) => [
      template,
      ...prev.filter((t) => t.id !== template.id),
    ]);
    void awardCreatorXp(
      250,
      'template_publish',
      `Published "${template.title}"`,
      template.id
    );
    setNotifications((prev) =>
      mergeNotifications(
        prev,
        addCreatorNotification(
          'Template Published',
          `"${template.title}" is now live in Templates.`,
          'Growth',
          'messages',
          'templates'
        )
      )
    );
    return template;
  };

  const handleDeleteTemplate = async (templateId: string) => {
    await deletePublishedTemplate(templateId);
    setTemplates((prev) => prev.filter((t) => t.id !== templateId));
  };

  const handleReportTemplate = async (
    template: PublishedTemplate,
    reason: TemplateReportReason,
    details?: string
  ): Promise<boolean> => {
    const report: TemplateReport = {
      id: generateId('rpt'),
      templateId: template.id,
      templateTitle: template.title,
      reason,
      details: details?.trim() || undefined,
      reporterId: authUser?.id ?? null,
      createdAt: Date.now(),
      syncedToCloud: false,
    };
    const synced = await submitTemplateReport(authUser?.id ?? null, report);
    saveLocalTemplateReport({...report, syncedToCloud: synced});
    return synced;
  };

  const recordTemplateHistory = useCallback(
    async (template: PublishedTemplate) => {
      const nextHistory = [
        {
          templateId: template.id,
          title: template.title,
          aspectRatio: template.aspectRatio,
          thumbnailUrl: template.thumbnailUrl,
          creatorName: template.creatorName,
          viewedAt: Date.now(),
        },
        ...preferences.viewHistory.filter((h) => h.templateId !== template.id),
      ].slice(0, 30);
      const nextPrefs: VoomcutPreferences = {
        ...preferences,
        viewHistory: nextHistory,
      };
      setPreferences(nextPrefs);
      await saveVoomcutPreferences(
        nextPrefs,
        authUser?.id ?? null,
        creatorProfile
      );
    },
    [authUser?.id, creatorProfile, preferences]
  );

  const handlePreviewTemplate = async (template: PublishedTemplate) => {
    void recordTemplateHistory(template);
    void recordTemplateDailyEvent({
      templateId: template.id,
      creatorId: template.creatorId ?? null,
      eventType: 'view',
    });
    const updated = await incrementTemplateMetric(template, 'viewsCount');
    setTemplates((prev) =>
      prev.map((t) => (t.id === updated.id ? updated : t))
    );
  };

  const handleUsePublishedTemplate = async (template: PublishedTemplate) => {
    void recordTemplateHistory(template);
    void recordTemplateDailyEvent({
      templateId: template.id,
      creatorId: template.creatorId ?? null,
      eventType: 'use',
    });
    void awardCreatorXp(
      15,
      'template_use',
      `Used template "${template.title}"`,
      template.id
    );
    const updated = await incrementTemplateMetric(template, 'usesCount');
    setTemplates((prev) =>
      prev.map((t) => (t.id === updated.id ? updated : t))
    );

    let rawSnapshot: Partial<VoomcutProject> = {};
    try {
      const candidate =
        typeof template.projectSnapshot === 'string'
          ? (JSON.parse(template.projectSnapshot) as Partial<VoomcutProject>)
          : template.projectSnapshot;
      rawSnapshot =
        candidate && typeof candidate === 'object'
          ? structuredClone(candidate)
          : {};
    } catch {
      rawSnapshot = {};
    }

    const snapMeta = (
      rawSnapshot as VoomcutProject & {
        templateMeta?: {
          editableClipIds?: string[];
          lockedClipIds?: string[];
        };
      }
    ).templateMeta;
    const rawEditableIds = Array.isArray(template.editableClipIds)
      ? template.editableClipIds
      : Array.isArray(snapMeta?.editableClipIds)
        ? snapMeta.editableClipIds
        : undefined;
    const rawLockedIds = Array.isArray(template.lockedClipIds)
      ? template.lockedClipIds
      : Array.isArray(snapMeta?.lockedClipIds)
        ? snapMeta.lockedClipIds
        : undefined;
    const editableIdSet = rawEditableIds ? new Set(rawEditableIds) : null;
    const lockedIdSet = rawLockedIds ? new Set(rawLockedIds) : null;

    const preparedClips = (
      Array.isArray(rawSnapshot.clips) ? rawSnapshot.clips : []
    ).map((clip) => {
      const explicitlyLocked =
        Boolean(lockedIdSet?.has(clip.id)) ||
        (editableIdSet !== null && !editableIdSet.has(clip.id)) ||
        clip.templateEditable === false;
      const shouldLock =
        lockedIdSet !== null || editableIdSet !== null
          ? explicitlyLocked
          : Boolean(clip.locked);
      return {
        ...clip,
        locked: shouldLock,
        templateEditable: !shouldLock,
      };
    });

    const cloned: VoomcutProject = {
      ...rawSnapshot,
      id: generateId('proj'),
      name: `${template.title} Edit`,
      mode: rawSnapshot.mode ?? template.mode ?? 'video',
      aspectRatio: rawSnapshot.aspectRatio ?? template.aspectRatio ?? '9:16',
      resolution: rawSnapshot.resolution ?? '1080p',
      fps: rawSnapshot.fps ?? 60,
      watermarkMode: rawSnapshot.watermarkMode ?? 'both',
      clips: preparedClips,
      mediaLibrary: Array.isArray(rawSnapshot.mediaLibrary)
        ? rawSnapshot.mediaLibrary
        : [],
      updatedAt: Date.now(),
    };
    await handleCreateProject(cloned);
  };

  const handleToggleFavoriteTemplate = async (templateId: string) => {
    const exists = preferences.favoriteTemplateIds.includes(templateId);
    const nextIds = exists
      ? preferences.favoriteTemplateIds.filter((id) => id !== templateId)
      : [templateId, ...preferences.favoriteTemplateIds];
    const nextPrefs: VoomcutPreferences = {
      ...preferences,
      favoriteTemplateIds: nextIds,
    };
    setPreferences(nextPrefs);
    const targetTpl = templates.find((t) => t.id === templateId);
    if (targetTpl) {
      const updated = await incrementTemplateMetric(
        targetTpl,
        'bookmarksCount',
        exists ? -1 : 1
      );
      setTemplates((prev) =>
        prev.map((t) => (t.id === templateId ? updated : t))
      );
      if (!exists) {
        void recordTemplateDailyEvent({
          templateId,
          creatorId: targetTpl.creatorId ?? null,
          eventType: 'favorite',
        });
      }
    }
    await saveVoomcutPreferences(nextPrefs, authUser?.id ?? null, creatorProfile);
  };

  const handleToggleLikeTemplate = async (templateId: string) => {
    const exists = preferences.likedTemplateIds.includes(templateId);
    const nextIds = exists
      ? preferences.likedTemplateIds.filter((id) => id !== templateId)
      : [templateId, ...preferences.likedTemplateIds];
    const nextPrefs: VoomcutPreferences = {
      ...preferences,
      likedTemplateIds: nextIds,
    };
    setPreferences(nextPrefs);
    const targetTpl = templates.find((t) => t.id === templateId);
    if (targetTpl) {
      const updated = await incrementTemplateMetric(
        targetTpl,
        'likesCount',
        exists ? -1 : 1
      );
      setTemplates((prev) =>
        prev.map((t) => (t.id === templateId ? updated : t))
      );
      if (!exists) {
        void recordTemplateDailyEvent({
          templateId,
          creatorId: targetTpl.creatorId ?? null,
          eventType: 'like',
        });
      }
    }
    await saveVoomcutPreferences(nextPrefs, authUser?.id ?? null, creatorProfile);
  };

  const handleToggleFollowCreator = async (creatorHandle: string) => {
    const normalized = creatorHandle.trim();
    if (!normalized) return;
    const currentList = preferences.followedCreators ?? [];
    const exists = currentList.some(
      (h) => h.toLowerCase() === normalized.toLowerCase()
    );
    const nextList = exists
      ? currentList.filter((h) => h.toLowerCase() !== normalized.toLowerCase())
      : [normalized, ...currentList];
    const nextPrefs: VoomcutPreferences = {
      ...preferences,
      followedCreators: nextList,
    };
    setPreferences(nextPrefs);
    const nextProfile: CreatorProfile = {
      ...creatorProfile,
      followingCount: Math.max(
        0,
        creatorProfile.followingCount + (exists ? -1 : 1)
      ),
    };
    setCreatorProfile(nextProfile);
    await syncFollowCreator(authUser?.id ?? null, normalized, !exists);
    await saveCreatorProfile(nextProfile, authUser?.id ?? null);
    await saveVoomcutPreferences(nextPrefs, authUser?.id ?? null, nextProfile);
  };

  const handleOpenTemplateComments = async (templateId: string) => {
    const merged = await loadMergedTemplateComments(templateId);
    const latestList = merged[templateId];
    if (latestList) {
      setPreferences((prev) => ({
        ...prev,
        templateComments: {
          ...(prev.templateComments ?? {}),
          [templateId]: latestList,
        },
      }));
    }
  };

  const handleAddTemplateComment = async (templateId: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const newComment: TemplateComment = {
      id: generateId('cmt'),
      authorName: creatorProfile.displayName || 'Voomcut Creator',
      authorHandle: creatorProfile.handle || '@voomcut.creator',
      authorAvatarUrl: creatorProfile.avatarUrl,
      text: trimmed,
      createdAt: Date.now(),
    };
    const existing = preferences.templateComments?.[templateId] ?? [];
    const nextCommentsMap = {
      ...(preferences.templateComments ?? {}),
      [templateId]: [newComment, ...existing].slice(0, 60),
    };
    const nextPrefs: VoomcutPreferences = {
      ...preferences,
      templateComments: nextCommentsMap,
    };
    setPreferences(nextPrefs);
    const targetTpl = templates.find((t) => t.id === templateId);
    const nextCount = Math.max(0, (targetTpl?.commentsCount ?? 0) + 1);
    setTemplates((prev) =>
      prev.map((t) =>
        t.id === templateId ? {...t, commentsCount: nextCount} : t
      )
    );
    await addMergedTemplateComment(
      templateId,
      authUser?.id ?? null,
      newComment,
      nextCount
    );
    await saveVoomcutPreferences(nextPrefs, authUser?.id ?? null, creatorProfile);
  };

  const handleShareTemplate = async (template: PublishedTemplate) => {
    void recordTemplateDailyEvent({
      templateId: template.id,
      creatorId: template.creatorId ?? null,
      eventType: 'share',
    });
  };

  const handleExportComplete = useCallback(
    (exportedProject: VoomcutProject, format: ExportFormat | 'png') => {
      void recordTemplateDailyEvent({
        templateId: 'studio_export',
        creatorId: authUser?.id ?? null,
        eventType: 'export',
      });
      void awardCreatorXp(
        25,
        'project_export',
        `Exported "${exportedProject.name}" (${format.toUpperCase()})`,
        exportedProject.id
      );
    },
    [authUser?.id, awardCreatorXp]
  );

  const handleSaveSpace = async (space: CloudSpace) => {
    const updated = await saveSpace(space, authUser?.id ?? null);
    setSpaces(updated);
  };

  const handleDeleteSpace = async (spaceId: string) => {
    const updated = await deleteSpace(spaceId, authUser?.id ?? null);
    setSpaces(updated);
  };

  const handleUpdateProfile = async (
    next: CreatorProfile
  ): Promise<{syncedToCloud: boolean}> => {
    const prevCreator = creatorProfile.isCreator;
    const {profile, syncedToCloud} = await saveCreatorProfile(
      next,
      authUser?.id ?? null
    );
    setCreatorProfile(profile);
    if (!prevCreator && profile.isCreator) {
      setNotifications(
        mergeNotifications(
          [],
          addCreatorNotification(
            'Creator Profile Activated',
            'Your Voomcut Creator status is now active.',
            'Growth',
            'messages',
            'profile'
          )
        )
      );
    }
    return {syncedToCloud};
  };

  const handleUpdatePreferences = async (next: VoomcutPreferences) => {
    setPreferences(next);
    await saveVoomcutPreferences(next, authUser?.id ?? null, creatorProfile);
  };

  const handleSignIn = async (
    email: string,
    password: string
  ): Promise<{error?: string}> => {
    const res = await signInWithEmail(email, password);
    if (res.error) return {error: res.error};
    if (res.user) {
      setAuthUser({id: res.user.id, email: res.user.email});
      await loadWorkspaceForUser(res.user);
    }
    return {};
  };

  const handleSignUp = async (
    email: string,
    password: string,
    displayName?: string
  ): Promise<{needsConfirmation?: boolean; error?: string}> => {
    const res = await signUpWithEmail(email, password, displayName);
    if (res.error) return {error: res.error};
    if (res.user && !res.needsConfirmation) {
      setAuthUser({id: res.user.id, email: res.user.email});
      await loadWorkspaceForUser(res.user);
    }
    return {needsConfirmation: res.needsConfirmation};
  };

  const handleSignOut = async () => {
    await signOutUser();
    setAuthUser(null);
    const {profile} = await saveCreatorProfile(GUEST_PROFILE_DEFAULTS, null);
    setCreatorProfile(profile);
    await loadWorkspaceForUser(null);
  };

  const handleChangePassword = async (
    newPassword: string
  ): Promise<{error?: string}> => {
    return updateUserPassword(newPassword);
  };

  const handleDeleteAccount = async (): Promise<{error?: string}> => {
    const res = await deleteCurrentAccount();
    if (!res.deleted) {
      return {error: res.error || 'Unable to delete account.'};
    }
    await clearAllLocalWorkspaceData();
    setAuthUser(null);
    setProjects([]);
    setNotifications([]);
    setPreferences({...DEFAULT_VOOMCUT_PREFERENCES});
    setCreatorProfile({...GUEST_PROFILE_DEFAULTS});
    await loadWorkspaceForUser(null);
    return {};
  };

  const handleMarkNotificationsRead = () => {
    const allIds = notifications.map((n) => n.id);
    const nextLocal = markAllCreatorNotificationsRead(allIds);
    setNotifications((prev) =>
      mergeNotifications(
        prev.map((n) => ({...n, read: true})),
        nextLocal
      )
    );
    if (authUser?.id) {
      void markCloudNotificationsRead(authUser.id);
    }
  };

  const handleRefreshTasks = useCallback(async () => {
    setIsLoadingTasks(true);
    try {
      const cloudTasks = await fetchCreationTasks();
      setTasks(cloudTasks);
    } finally {
      setIsLoadingTasks(false);
    }
  }, []);

  const handleSendSupportMessage = async (
    body: string
  ): Promise<{ok: boolean; error?: string}> => {
    if (!authUser?.id) {
      return {ok: false, error: 'Sign in first to message Voomcut Support.'};
    }
    const optimisticId = generateId('sup_opt');
    const optimisticMsg: SupportMessage = {
      id: optimisticId,
      userId: authUser.id,
      senderRole: 'user',
      body,
      createdAt: Date.now(),
    };
    setSupportMessages((prev) => [...prev, optimisticMsg]);
    setSendingSupportMessage(true);
    try {
      const res = await sendSupportMessage(authUser.id, body);
      if (!res.message) {
        setSupportMessages((prev) => prev.filter((m) => m.id !== optimisticId));
        return {ok: false, error: 'network unstable please try again later'};
      }
      const created = res.message;
      setSupportMessages((prev) => {
        const withoutOpt = prev.filter((m) => m.id !== optimisticId);
        if (withoutOpt.some((m) => m.id === created.id)) return withoutOpt;
        return [...withoutOpt, created].sort((a, b) => a.createdAt - b.createdAt);
      });
      return {ok: true};
    } catch {
      setSupportMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      return {ok: false, error: 'network unstable please try again later'};
    } finally {
      setSendingSupportMessage(false);
    }
  };

  const handleSyncCloud = async () => {
    const supabase = await initSupabaseClient();
    const uid = authUser?.id ?? null;
    setIsLoadingTasks(true);
    const [
      projItems,
      tplRes,
      activeAds,
      cloudTasks,
      cloudNotifs,
      broadcasts,
      liveSettings,
      messages,
      mergedComments,
      cloudFollows,
      xpLogs,
      userSpaces,
    ] = await Promise.all([
      listProjects(uid),
      listTemplates(),
      fetchActiveAds(),
      fetchCreationTasks(),
      fetchCloudNotifications(uid),
      fetchBroadcastAnnouncements(),
      fetchAppSettings(),
      uid ? fetchSupportMessages(uid) : Promise.resolve([]),
      loadMergedTemplateComments(),
      uid ? fetchCloudCreatorFollows(uid) : Promise.resolve([]),
      listCreatorXpLogs(uid),
      listSpaces(uid),
    ]);
    setProjects(projItems);
    setTemplates(tplRes.templates);
    setAds(activeAds);
    setTasks(cloudTasks);
    setAppSettings(liveSettings);
    setSupportMessages(messages);
    setSpaces(userSpaces);
    setIsLoadingTasks(false);
    setNotifications(
      mergeNotifications(cloudNotifs, loadCreatorNotifications(), broadcasts)
    );
    setSupabaseConfigured(isSupabaseConfigured());

    const xpLogSum = xpLogs.reduce((sum, l) => sum + (Number(l.amount) || 0), 0);

    if (supabase && uid) {
      const {data} = await supabase.auth.getUser();
      if (data.user) {
        const cloudProfileRes = await fetchOrCreateCloudProfile(data.user);
        if (cloudProfileRes) {
          const nextXp = Math.max(cloudProfileRes.profile.creatorXp, xpLogSum);
          const nextTier = getTierForXp(nextXp);
          const hydratedProfile: CreatorProfile = {
            ...cloudProfileRes.profile,
            creatorXp: nextXp,
            creatorLevel: Math.max(cloudProfileRes.profile.creatorLevel, nextTier.level),
          };
          setCreatorProfile(hydratedProfile);
          await saveCreatorProfile(hydratedProfile, null);
          const basePrefs = loadVoomcutPreferences();
          const mergedPrefs: VoomcutPreferences = {
            ...basePrefs,
            ...(cloudProfileRes.remotePreferences ?? {}),
            followedCreators: Array.from(
              new Set([
                ...cloudFollows,
                ...(cloudProfileRes.remotePreferences?.followedCreators ?? []),
                ...(basePrefs.followedCreators ?? []),
              ])
            ),
            templateComments: mergedComments,
            privacy: normalizeCreatorPrivacy(
              cloudProfileRes.remotePreferences?.privacy ?? basePrefs.privacy
            ),
          };
          setPreferences(mergedPrefs);
          await saveVoomcutPreferences(mergedPrefs, null);
          return;
        }
      }
    }
    await saveCreatorProfile(creatorProfile, uid);
  };

  if (authUser && creatorProfile.accountStatus === 'suspended') {
    return (
      <div className="min-h-[100dvh] bg-white text-[#831843] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
        <header className="h-12 border-b border-[#FBCFE8] bg-white/95 px-4 sm:px-6 flex items-center justify-between">
          <VoomcutLogo size={26} />
        </header>
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-5 space-y-4 shadow-xl shadow-[#FF2E93]/10">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#FFE4F1] border border-[#FF2E93]/35 flex items-center justify-center text-[#FF2E93] shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base font-bold text-[#831843]">
                  Account Suspended
                </h1>
                <p className="text-xs text-[#BE185D] truncate">
                  {authUser.email || creatorProfile.handle}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-white border border-[#FBCFE8] p-3.5 space-y-1.5">
              <div className="text-[11px] font-semibold text-[#FF2E93] uppercase tracking-wider">
                Moderation Note
              </div>
              <p className="text-xs text-[#9D174D] leading-relaxed">
                {creatorProfile.moderationNote ||
                  'Your Voomcut account is currently suspended for violating community or platform guidelines.'}
              </p>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleSyncCloud()}
                className="flex-1 h-10 rounded-xl bg-white border border-[#F9A8D4] hover:border-[#FF2E93] text-xs font-semibold text-[#831843] flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#FF2E93]" />
                <span>Check Status</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="flex-1 h-10 rounded-xl voomcut-gradient text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </main>
        <OfflineIndicator />
      </div>
    );
  }

  if (appSettings.maintenanceMode) {
    return (
      <div className="min-h-[100dvh] bg-white text-[#831843] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
        <header className="h-12 border-b border-[#FBCFE8] bg-white/95 px-4 sm:px-6 flex items-center justify-between">
          <VoomcutLogo size={26} />
        </header>
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-5 space-y-4 shadow-xl shadow-[#FF2E93]/10">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl voomcut-gradient flex items-center justify-center text-white shrink-0">
                <Wrench className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base font-bold text-[#831843]">
                  Scheduled Maintenance
                </h1>
                <p className="text-xs text-[#BE185D]">
                  Voomcut Studio is being updated
                </p>
              </div>
            </div>

            <p className="text-xs text-[#9D174D] leading-relaxed rounded-xl bg-white border border-[#FBCFE8] p-3.5">
              {appSettings.maintenanceMessage ||
                'Voomcut is undergoing scheduled maintenance. Please check back in a few moments.'}
            </p>

            <button
              type="button"
              onClick={() => void handleSyncCloud()}
              className="w-full h-10 rounded-xl bg-white border border-[#F9A8D4] hover:border-[#FF2E93] text-xs font-semibold text-[#831843] flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#FF2E93]" />
              <span>Check Status</span>
            </button>
          </div>
        </main>
        <OfflineIndicator />
      </div>
    );
  }

  if (activeProject) {
    return (
      <>
        <EditorWorkspace
          key={activeProject.id}
          initialProject={activeProject}
          initialDrawerTab={initialDrawerTab}
          aiToolsEnabled={appSettings.aiToolsEnabled}
          creatorProfile={creatorProfile}
          tasks={tasks}
          onPublishTemplate={handlePublishTemplate}
          onTemplatePublishedNavigate={() => {
            setInitialDrawerTab(undefined);
            setActiveProject(null);
            setOpenTemplatesTabOnHub(true);
          }}
          onExportComplete={handleExportComplete}
          onOpenCreatorApply={() => {
            setInitialDrawerTab(undefined);
            setActiveProject(null);
            setOpenCreatorApplyOnHub(true);
          }}
          onOpenManageAccounts={() => {
            setInitialDrawerTab(undefined);
            setActiveProject(null);
            setOpenManageAccountsOnHub(true);
          }}
          onSaveProject={handleSaveProject}
          onBackToHub={handleBackToHub}
        />
        {showPermissionModal && (
          <DevicePermissionModal
            onClose={() => setShowPermissionModal(false)}
          />
        )}
        <OfflineIndicator />
      </>
    );
  }

  return (
    <>
      <ProjectHub
        authUser={authUser}
        projects={projects}
        templates={templates}
        ads={ads}
        appSettings={appSettings}
        creatorProfile={creatorProfile}
        preferences={preferences}
        tasks={tasks}
        isLoadingTasks={isLoadingTasks}
        notifications={notifications}
        supportMessages={supportMessages}
        sendingSupportMessage={sendingSupportMessage}
        spaces={spaces}
        supabaseConfigured={supabaseConfigured}
        isSyncingTemplates={isSyncingTemplates}
        isLoading={isLoading}
        openCreatorApplyRequested={openCreatorApplyOnHub}
        onConsumeCreatorApplyRequest={() => setOpenCreatorApplyOnHub(false)}
        openTemplatesTabRequested={openTemplatesTabOnHub}
        onConsumeTemplatesTabRequest={() => setOpenTemplatesTabOnHub(false)}
        openManageAccountsRequested={openManageAccountsOnHub}
        onConsumeManageAccountsRequest={() => setOpenManageAccountsOnHub(false)}
        pendingJoinSpaceInvite={pendingJoinSpaceInvite}
        onConsumePendingJoinSpaceInvite={() => setPendingJoinSpaceInvite(null)}
        pendingCreatorDeepLink={pendingCreatorDeepLink}
        onConsumePendingCreatorDeepLink={() => setPendingCreatorDeepLink(null)}
        onOpenProject={handleOpenProject}
        onCreateProject={handleCreateProject}
        onDeleteProject={handleDeleteProject}
        onDuplicateProject={handleDuplicateProject}
        onRenameProject={handleRenameProject}
        onUpdateProjectThumbnail={handleUpdateProjectThumbnail}
        onPublishTemplate={handlePublishTemplate}
        onDeleteTemplate={handleDeleteTemplate}
        onPreviewTemplate={handlePreviewTemplate}
        onUseTemplate={handleUsePublishedTemplate}
        onToggleFavoriteTemplate={handleToggleFavoriteTemplate}
        onToggleLikeTemplate={handleToggleLikeTemplate}
        onToggleFollowCreator={handleToggleFollowCreator}
        onAddTemplateComment={handleAddTemplateComment}
        onOpenTemplateComments={handleOpenTemplateComments}
        onShareTemplate={handleShareTemplate}
        onReportTemplate={handleReportTemplate}
        onSaveSpace={handleSaveSpace}
        onDeleteSpace={handleDeleteSpace}
        onSyncTemplates={handleSyncTemplates}
        onSignIn={handleSignIn}
        onSignUp={handleSignUp}
        onSignOut={handleSignOut}
        onChangePassword={handleChangePassword}
        onDeleteAccount={handleDeleteAccount}
        onUpdateProfile={handleUpdateProfile}
        onUpdatePreferences={handleUpdatePreferences}
        profileHydrated={profileHydrated}
        onMarkNotificationsRead={handleMarkNotificationsRead}
        onSendSupportMessage={handleSendSupportMessage}
        onSyncCloud={handleSyncCloud}
        onRefreshTasks={handleRefreshTasks}
      />
      {showPermissionModal && (
        <DevicePermissionModal
          onClose={() => setShowPermissionModal(false)}
        />
      )}
      <OfflineIndicator />
    </>
  );
}
