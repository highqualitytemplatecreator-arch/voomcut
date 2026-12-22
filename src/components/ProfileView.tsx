import {
  type ChangeEvent,
  type FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Award,
  Bell,
  BookmarkPlus,
  Bot,
  Calendar,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Crown,
  Eye,
  Film,
  Gift,
  Heart,
  HelpCircle,
  History,
  Image as ImageIcon,
  LayoutGrid,
  ListChecks,
  Mail,
  MessageSquare,
  Play,
  Plus,
  QrCode,
  Settings,
  ShoppingBag,
  Star,
  Upload,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type {
  CreatorNotification,
  CreatorProfile,
  PublishedTemplate,
  SupportMessage,
  VoomcutAppSettings,
  VoomcutPreferences,
  VoomcutProject,
  VoomcutTask,
} from '../types/editor';
import {MONETIZATION_ENABLED} from '../config/features';
import {
  type BillingPlan,
  isMobileBillingAvailable,
  restoreMobileOrCloudPurchases,
  startProCheckout,
} from '../utils/billing';
import {
  computeCreatorLevelStats,
  filterOwnTemplates,
} from '../utils/creatorGrowth';
import {uploadFileToVoomcutBucket} from '../utils/supabaseData';
import {formatTimecode} from '../utils/timecode';
import {CreationTasksScreen} from './CreationTasksScreen';
import {UnifiedMediaPicker} from './UnifiedMediaPicker';
import {
  CreatorGrowthScreen,
  type CreatorGrowthInitialTab,
} from './CreatorGrowthScreen';
import {CreatorPublicProfileScreen} from './CreatorPublicProfileScreen';
import {
  type DataCenterFocusMetric,
  DataCenterScreen,
} from './DataCenterScreen';
import {
  CreatorLevelHandleSign,
  ProfileClapperPromptVisual,
  ProfileCreatorCrestBadge,
  ProfileSilkBackdrop,
  PublicProfileCoverVisual,
} from './HomeStudioIllustrations';
import {InboxScreen} from './InboxScreen';
import {type MoreDestination, MoreFeatureScreen} from './MoreFeatureScreen';
import {
  type ProfileCropMode,
  ProfileImageCropModal,
} from './ProfileImageCropModal';
import {EditProfileScreen} from './EditProfileScreen';
import {ManageAccountsScreen} from './ManageAccountsScreen';
import {RewardCenterScreen} from './RewardCenterScreen';
import {SettingsScreen} from './SettingsScreen';
import {SocialLinkBadges} from './SocialLinkBadges';
import {SupportChatModal} from './SupportChatModal';

type ActiveSubScreen =
  | null
  | {type: 'settings'}
  | {type: 'manage-accounts'}
  | {type: 'creation-tasks'}
  | {type: 'creator-growth'; tab: CreatorGrowthInitialTab}
  | {type: 'reward-center'}
  | {type: 'data-center'; focusMetric: DataCenterFocusMetric}
  | {type: 'inbox'}
  | {type: 'more'; destination: MoreDestination};

interface ProfileViewProps {
  authUser: {id: string; email?: string} | null;
  profile: CreatorProfile;
  preferences: VoomcutPreferences;
  appSettings: VoomcutAppSettings;
  projects: VoomcutProject[];
  templates: PublishedTemplate[];
  tasks: VoomcutTask[];
  isLoadingTasks: boolean;
  notifications: CreatorNotification[];
  supportMessages: SupportMessage[];
  sendingSupportMessage: boolean;
  supabaseConfigured: boolean;
  onSignIn: (email: string, password: string) => Promise<{error?: string}>;
  onSignUp: (
    email: string,
    password: string,
    displayName?: string
  ) => Promise<{needsConfirmation?: boolean; error?: string}>;
  onSignOut: () => Promise<void>;
  onChangePassword: (newPassword: string) => Promise<{error?: string}>;
  onDeleteAccount: () => Promise<{error?: string}>;
  onUpdateProfile: (
    next: CreatorProfile
  ) => Promise<void | {syncedToCloud?: boolean}>;
  onUpdatePreferences: (next: VoomcutPreferences) => Promise<void>;
  profileHydrated?: boolean;
  onMarkNotificationsRead: () => void;
  onSendSupportMessage: (
    body: string
  ) => Promise<{ok: boolean; error?: string}>;
  onSyncCloud: () => Promise<void>;
  onRefreshTasks: () => Promise<void>;
  onOpenTemplatesTab: () => void;
  onOpenApplyCreator: () => void;
  onRequestPublishTemplate: () => void;
  onUseTemplate: (template: PublishedTemplate) => Promise<void>;
  onToggleFavoriteTemplate: (templateId: string) => Promise<void>;
  onToggleLikeTemplate?: (templateId: string) => Promise<void>;
  onAddTemplateComment?: (templateId: string, text: string) => Promise<void>;
  onOpenTemplateComments?: (templateId: string) => Promise<void>;
  onPreviewTemplate?: (template: PublishedTemplate) => Promise<void>;
  onToggleFollowCreator?: (creatorHandle: string) => Promise<void>;
  onCreateNewVideo: () => void;
  onCreateNewPhoto: () => void;
  onOpenAiWorkspace: () => void;
  onBackHome?: () => void;
  resetTick?: number;
  initialViewRequest?:
    | 'analytics'
    | 'settings'
    | 'growth'
    | 'manage-accounts'
    | null;
  onConsumeInitialViewRequest?: () => void;
}

export function ProfileView({
  authUser,
  profile,
  preferences,
  appSettings,
  projects,
  templates,
  tasks,
  isLoadingTasks,
  notifications,
  supportMessages,
  sendingSupportMessage,
  supabaseConfigured,
  onSignIn,
  onSignUp,
  onSignOut,
  onChangePassword,
  onDeleteAccount,
  onUpdateProfile,
  onUpdatePreferences,
  profileHydrated = true,
  onMarkNotificationsRead,
  onSendSupportMessage,
  onSyncCloud,
  onRefreshTasks,
  onOpenTemplatesTab,
  onOpenApplyCreator,
  onRequestPublishTemplate,
  onUseTemplate,
  onToggleFavoriteTemplate,
  onToggleLikeTemplate,
  onAddTemplateComment,
  onOpenTemplateComments,
  onPreviewTemplate,
  onToggleFollowCreator,
  onCreateNewVideo,
  onCreateNewPhoto,
  onOpenAiWorkspace,
  onBackHome,
  resetTick = 0,
  initialViewRequest = null,
  onConsumeInitialViewRequest,
}: ProfileViewProps) {
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [subScreen, setSubScreen] = useState<ActiveSubScreen>(null);
  const [showProModal, setShowProModal] = useState(false);
  const [showProfileEditor, setShowProfileEditor] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showSupportChat, setShowSupportChat] = useState(false);
  const [showQuickFabMenu, setShowQuickFabMenu] = useState(false);

  useEffect(() => {
    if (resetTick > 0) {
      setShowAnalytics(false);
      setSubScreen(null);
    }
  }, [resetTick]);

  useEffect(() => {
    if (!initialViewRequest) return;
    if (initialViewRequest === 'analytics') {
      setSubScreen(null);
      setShowAnalytics(true);
    } else if (initialViewRequest === 'settings') {
      setShowAnalytics(false);
      setSubScreen({type: 'settings'});
    } else if (initialViewRequest === 'growth') {
      setShowAnalytics(false);
      setSubScreen({type: 'creator-growth', tab: 'growth'});
    } else if (initialViewRequest === 'manage-accounts') {
      setShowAnalytics(false);
      setSubScreen({type: 'manage-accounts'});
    }
    onConsumeInitialViewRequest?.();
  }, [initialViewRequest, onConsumeInitialViewRequest]);

  // Email/Password Auth Form State
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authDisplayName, setAuthDisplayName] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Editable Profile Draft + Shared Cover Persistence
  const coverStorageKeyFor = (handle?: string) =>
    `voomcut_cover_${(handle || 'default').replace(/^@/, '').trim() || 'default'}`;

  const readSavedCover = (handle?: string): string => {
    if (typeof window === 'undefined') return '';
    try {
      return (
        window.localStorage.getItem(coverStorageKeyFor(handle)) ||
        window.localStorage.getItem('voomcut_cover_default') ||
        ''
      );
    } catch {
      return '';
    }
  };

  const [coverUrl, setCoverUrl] = useState<string>(() =>
    readSavedCover(profile.handle)
  );
  const [draftName, setDraftName] = useState(profile.displayName);
  const [draftHandle, setDraftHandle] = useState(profile.handle);
  const [draftBio, setDraftBio] = useState(profile.bio);
  const [draftAvatar, setDraftAvatar] = useState(profile.avatarUrl ?? '');
  const [draftCover, setDraftCover] = useState<string>(() =>
    readSavedCover(profile.handle)
  );
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [coverUploading, setCoverUploading] = useState(false);
  const [cropTarget, setCropTarget] = useState<{
    mode: ProfileCropMode;
    src: string;
  } | null>(null);
  const [profilePhotoPickerMode, setProfilePhotoPickerMode] =
    useState<ProfileCropMode | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [billingPlan, setBillingPlan] = useState<BillingPlan>('annual');
  const [billingBusy, setBillingBusy] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [billingMessage, setBillingMessage] = useState<string | null>(null);

  useEffect(() => {
    const cloudCover =
      profile.coverUrl && !profile.coverUrl.startsWith('blob:')
        ? profile.coverUrl
        : '';
    const saved = cloudCover || readSavedCover(profile.handle);
    if (saved) {
      setCoverUrl(saved);
    }
  }, [profile.handle, profile.coverUrl]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  // Filter strictly to templates authored by this creator so community templates never inflate personal stats
  const ownTemplates = useMemo(
    () => filterOwnTemplates(templates, profile, authUser?.id),
    [templates, profile, authUser?.id]
  );

  // Live 30-day metrics: bind to voomcut_profiles row when signed in (or 0 + own local templates in guest mode)
  const metrics = useMemo(() => {
    const ownViews = ownTemplates.reduce(
      (sum, t) => sum + (Number(t.viewsCount) || 0),
      0
    );
    const ownUses = ownTemplates.reduce(
      (sum, t) => sum + (Number(t.usesCount) || 0),
      0
    );
    const views = authUser ? Math.max(profile.views30d, ownViews) : ownViews;
    const uses = authUser ? Math.max(profile.uses30d, ownUses) : ownUses;
    const rewards = Number(profile.rewardsUsd30d) || 0;
    return {views, uses, rewards};
  }, [
    authUser,
    profile.views30d,
    profile.uses30d,
    profile.rewardsUsd30d,
    ownTemplates,
  ]);

  const completedTasksCount = useMemo(
    () => tasks.filter((t) => t.status === 'Completed').length,
    [tasks]
  );

  // Original 10-Level Creator System (Lv.1 Hatchling through Lv.10 VoomCut Legend)
  const levelStats = useMemo(
    () =>
      computeCreatorLevelStats({
        profile,
        projects,
        templates: ownTemplates,
        totalViews: metrics.views,
        totalUses: metrics.uses,
        completedTasksCount,
        authUserPresent: Boolean(authUser),
      }),
    [
      authUser,
      profile,
      projects,
      ownTemplates,
      metrics.views,
      metrics.uses,
      completedTasksCount,
    ]
  );

  const creationTasks = useMemo(
    () => [
      {
        id: 'task-project',
        label: 'Create your first video or photo edit',
        done: projects.length >= 1,
        reward: '+25 XP',
      },
      {
        id: 'task-publish',
        label: 'Publish a project to Templates',
        done: ownTemplates.length >= 1,
        reward: '+40 XP',
      },
      {
        id: 'task-creator',
        label: 'Apply to be a Voomcut creator',
        done: profile.isCreator || profile.creatorStatus !== 'standard',
        reward: '+30 XP',
      },
    ],
    [
      projects.length,
      ownTemplates.length,
      profile.isCreator,
      profile.creatorStatus,
    ]
  );

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthMessage(null);
    if (!authEmail.trim() || authPassword.length < 6) {
      setAuthError('Enter a valid email and at least 6 characters.');
      return;
    }
    setAuthLoading(true);
    try {
      if (authMode === 'signup') {
        const res = await onSignUp(authEmail, authPassword, authDisplayName);
        if (res.error) {
          setAuthError(res.error);
        } else if (res.needsConfirmation) {
          setAuthMessage(
            'Account created! Check your email inbox to confirm, then sign in.'
          );
        } else {
          setShowAuthModal(false);
        }
      } else {
        const res = await onSignIn(authEmail, authPassword);
        if (res.error) {
          setAuthError(res.error);
        } else {
          setShowAuthModal(false);
        }
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const openProfileEditor = () => {
    setDraftName(profile.displayName);
    setDraftHandle(profile.handle);
    setDraftBio(profile.bio);
    setDraftAvatar(profile.avatarUrl ?? '');
    setDraftCover(coverUrl || readSavedCover(profile.handle));
    setShowProfileEditor(true);
  };

  const readFileAsDataUrl = (file: File): Promise<string | null> =>
    new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    if (dataUrl) {
      setCropTarget({mode: 'avatar', src: dataUrl});
    }
  };

  const handleCoverUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    if (dataUrl) {
      setCropTarget({mode: 'cover', src: dataUrl});
    }
  };

  const handleConfirmCrop = async ({
    blob,
    dataUrl,
  }: {
    blob: Blob;
    dataUrl: string;
  }) => {
    const active = cropTarget;
    setCropTarget(null);
    if (!active) return;

    const isAvatar = active.mode === 'avatar';
    if (isAvatar) {
      setAvatarUploading(true);
    } else {
      setCoverUploading(true);
    }
    try {
      if (authUser) {
        const folder = isAvatar ? 'avatars' : 'covers';
        const uploadedUrl = await uploadFileToVoomcutBucket(
          `${folder}/${authUser.id}-${Date.now()}.jpg`,
          blob,
          'image/jpeg'
        );
        if (uploadedUrl) {
          if (isAvatar) setDraftAvatar(uploadedUrl);
          else setDraftCover(uploadedUrl);
          return;
        }
      }
      if (isAvatar) setDraftAvatar(dataUrl);
      else setDraftCover(dataUrl);
    } finally {
      if (isAvatar) setAvatarUploading(false);
      else setCoverUploading(false);
    }
  };

  const handleSaveProfileDetails = async () => {
    const nextHandle = draftHandle.trim() || '@voomcut.creator';
    const nextCover = draftCover.trim();
    setCoverUrl(nextCover);
    if (typeof window !== 'undefined') {
      try {
        const newKey = coverStorageKeyFor(nextHandle);
        const oldKey = coverStorageKeyFor(profile.handle);
        if (nextCover) {
          window.localStorage.setItem(newKey, nextCover);
          window.localStorage.setItem('voomcut_cover_default', nextCover);
          if (oldKey !== newKey) {
            window.localStorage.setItem(oldKey, nextCover);
          }
        } else {
          window.localStorage.removeItem(newKey);
          window.localStorage.removeItem(oldKey);
          window.localStorage.removeItem('voomcut_cover_default');
        }
      } catch {
        // Ignore storage quota errors
      }
    }
    await onUpdateProfile({
      ...profile,
      displayName: draftName.trim() || 'Voomcut Creator',
      handle: nextHandle,
      bio: draftBio.trim(),
      avatarUrl: draftAvatar || undefined,
    });
    setShowProfileEditor(false);
  };

  const handleUpgradePro = async () => {
    setBillingError(null);
    setBillingMessage(null);
    setBillingBusy(true);
    try {
      const res = await startProCheckout(billingPlan);
      if (res.verifiedPro) {
        await onSyncCloud();
        setBillingMessage('Voomcut Pro subscription activated and verified.');
        return;
      }
      if (res.redirectUrl) {
        try {
          const target = new URL(res.redirectUrl);
          if (target.protocol === 'https:' || target.hostname === 'localhost') {
            window.location.assign(target.toString());
            return;
          }
        } catch {
          // Invalid redirect URL ignored
        }
      }
      setBillingError(
        res.error || 'Unable to start checkout right now. Please try again later.'
      );
    } finally {
      setBillingBusy(false);
    }
  };

  const handleRestorePurchases = async () => {
    setBillingError(null);
    setBillingMessage(null);
    setBillingBusy(true);
    try {
      const res = await restoreMobileOrCloudPurchases();
      if (res.verified && res.isPro) {
        await onSyncCloud();
        setBillingMessage(res.message || 'VoomCut Pro entitlement restored.');
      } else {
        setBillingError(
          res.error ||
            res.message ||
            'No active subscription found for this account.'
        );
      }
    } finally {
      setBillingBusy(false);
    }
  };

  const handleRunSync = async () => {
    setSyncFeedback('Syncing...');
    await onSyncCloud();
    setSyncFeedback(
      supabaseConfigured && authUser
        ? 'Synced with Voomcut Cloud.'
        : 'Local workspace verified.'
    );
    setTimeout(() => setSyncFeedback(null), 2600);
  };

  const displayHandle = (profile.handle || '@voomcut.editor').replace(/^@/, '');

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-white text-[#111118]">
      {!showAnalytics ? (
        <CreatorPublicProfileScreen
          embedded
          isOwnProfile
          profile={profile}
          coverUrl={coverUrl}
          templates={ownTemplates}
          allTemplates={templates}
          levelStats={{
            level: levelStats.level,
            tierName: levelStats.tier.name,
          }}
          preferences={preferences}
          unreadNotificationsCount={unreadCount}
          onBack={() => onBackHome?.()}
          onOpenAnalytics={() => setShowAnalytics(true)}
          onOpenNotifications={() => {
            setSubScreen({type: 'inbox'});
            onMarkNotificationsRead();
          }}
          onOpenSettings={() => setSubScreen({type: 'settings'})}
          onOpenCreatorLevel={() =>
            setSubScreen({type: 'creator-growth', tab: 'growth'})
          }
          onOpenEditProfile={openProfileEditor}
          onOpenTemplatesPublish={onRequestPublishTemplate}
          onUseTemplate={onUseTemplate}
          onToggleFavoriteTemplate={onToggleFavoriteTemplate}
          onToggleLikeTemplate={onToggleLikeTemplate}
          onAddTemplateComment={onAddTemplateComment}
          onOpenTemplateComments={onOpenTemplateComments}
          onPreviewTemplate={onPreviewTemplate}
          onToggleFollowCreator={onToggleFollowCreator}
          onUpdatePreferences={onUpdatePreferences}
        />
      ) : (
        <div className="fixed inset-0 z-[35] bg-white text-[#111118] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] overflow-hidden">
          <ProfileSilkBackdrop />

          <div className="relative z-10 h-full overflow-y-auto voomcut-scroll">
            <div className="max-w-2xl mx-auto px-2.5 sm:px-3.5 pt-1.5 pb-14 space-y-1.5">
              {/* 1. Analytics Header Bar: < Analytics + Compact White Bell & Gear */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setShowAnalytics(false)}
                    aria-label="Back to Main Profile"
                    className="w-6 h-6 rounded-full flex items-center justify-center text-[#111118] hover:bg-white/70 cursor-pointer touch-manipulation"
                  >
                    <ChevronLeft className="w-4 h-4 stroke-[2.2]" />
                  </button>
                  <h1 className="text-sm font-extrabold text-[#111118] tracking-tight">
                    Analytics
                  </h1>
                </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setSubScreen({type: 'inbox'});
                  onMarkNotificationsRead();
                }}
                aria-label={`Inbox (${unreadCount} unread)`}
                className="relative w-7 h-7 rounded-full bg-white shadow-[0_3px_10px_rgba(219,39,119,0.14)] border border-[#FBCFE8]/70 flex items-center justify-center text-[#111118] hover:scale-105 transition-transform cursor-pointer touch-manipulation"
              >
                <Bell className="w-3.5 h-3.5 stroke-[2]" />
                <span
                  className={`absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full border border-white ${
                    unreadCount > 0 ? 'bg-[#FF1E8A]' : 'bg-[#FF1E8A]/85'
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => setSubScreen({type: 'settings'})}
                aria-label="Settings"
                className="w-7 h-7 rounded-full bg-white shadow-[0_3px_10px_rgba(219,39,119,0.14)] border border-[#FBCFE8]/70 flex items-center justify-center text-[#111118] hover:scale-105 transition-transform cursor-pointer touch-manipulation"
              >
                <Settings className="w-3.5 h-3.5 stroke-[2]" />
              </button>
            </div>
          </div>

          {/* 2. Compact Centered Avatar + Camera Badge + View Profile Pill + Identity */}
          <section className="relative pt-0.5 pb-0.5 text-center space-y-0.5">
            <div className="relative flex items-center justify-center">
              <button
                type="button"
                onClick={openProfileEditor}
                aria-label="Edit profile photo and cover"
                className="relative w-[64px] h-[64px] shrink-0 aspect-square rounded-full p-0.5 bg-gradient-to-br from-[#FF78C2] via-[#FF1E8A] to-[#D60B6D] shadow-[0_6px_14px_rgba(255,30,138,0.22)] cursor-pointer group touch-manipulation"
              >
                <div className="w-full h-full aspect-square rounded-full bg-gradient-to-br from-[#FF72BC] via-[#FF2A92] to-[#E20B74] border-2 border-white overflow-hidden flex items-center justify-center">
                  {profile.avatarUrl ? (
                    <img
                      src={profile.avatarUrl}
                      alt={profile.displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full aspect-square rounded-full object-cover object-center bg-white"
                    />
                  ) : (
                    <svg
                      viewBox="0 0 64 64"
                      className="w-8 h-8 drop-shadow-sm"
                      fill="none"
                      aria-hidden="true"
                    >
                      <g transform="rotate(-14 32 32)">
                        <path
                          d="M17 22 C17 19.5 19 18 21.5 18.8 L34 39 L45.5 21.5 C47 19.2 50 19.8 50.8 22.3 C51.4 24.3 50.6 26 49.4 27.8 L36.8 46.8 C35.3 49 32 49 30.6 46.7 L17.6 25.5 C17.1 24.4 17 23.2 17 22 Z"
                          fill="#FFFFFF"
                        />
                        <rect
                          x="29"
                          y="15"
                          width="22"
                          height="8"
                          rx="4"
                          transform="rotate(18 40 19)"
                          fill="#FF98CE"
                        />
                      </g>
                    </svg>
                  )}
                </div>
                <span className="absolute bottom-0 right-0 w-5 h-5 shrink-0 aspect-square rounded-full bg-white border border-[#FBCFE8] shadow-sm flex items-center justify-center text-[#111118] group-hover:scale-105 transition-transform">
                  <Camera className="w-2.5 h-2.5" />
                </span>
              </button>

              {/* Right-aligned Bright Pink View Profile Pill */}
              <button
                type="button"
                onClick={() => setShowAnalytics(false)}
                className="absolute right-0 bottom-0.5 h-6 px-2.5 rounded-full bg-gradient-to-r from-[#FF4DA6] to-[#FF1E8A] text-white text-[10px] font-bold shadow-[0_3px_10px_rgba(255,30,138,0.22)] hover:opacity-95 active:scale-[0.98] transition-all flex items-center gap-0.5 cursor-pointer touch-manipulation"
              >
                <span>View profile</span>
                <ChevronRight className="w-2.5 h-2.5" />
              </button>
            </div>

            <div>
              <div className="flex items-center justify-center gap-1">
                <h2 className="text-sm sm:text-base font-extrabold text-[#111118] tracking-tight leading-tight">
                  {profile.displayName || 'VoomCut'}
                </h2>
              </div>
              <div className="flex items-center justify-center gap-1 flex-wrap mt-0.5">
                <p className="text-[10.5px] font-medium text-[#374151] leading-tight">
                  @{displayHandle}
                </p>
                <CreatorLevelHandleSign
                  level={levelStats.level}
                  tierName={levelStats.tier.name}
                  onClick={() =>
                    setSubScreen({type: 'creator-growth', tab: 'growth'})
                  }
                />
              </div>
              <p className="text-[10.5px] font-medium text-[#111118] flex items-center justify-center gap-1 leading-tight mt-0.5">
                <span>{profile.bio?.trim() || 'Edit · Create · Share'}</span>
                <Heart className="w-2.5 h-2.5 fill-[#FF1E8A] text-[#FF1E8A] inline-block" />
              </p>
              <SocialLinkBadges
                links={profile.socialLinks}
                tone="light"
                className="mt-1.5"
              />
            </div>
          </section>

          {/* 3. Compact Creator Level Card */}
          <section>
            <button
              type="button"
              onClick={() =>
                setSubScreen({type: 'creator-growth', tab: 'growth'})
              }
              className="w-full rounded-xl bg-white border border-[#FBCFE8] hover:border-[#FF1E8A] shadow-[0_3px_10px_rgba(255,30,138,0.06)] px-2.5 py-2 text-left space-y-1 cursor-pointer touch-manipulation transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ProfileCreatorCrestBadge size={32} />
                  <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-extrabold text-[#111118] leading-none">
                      Creator Level
                    </span>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#FFEAF4] text-[#831843] text-[9.5px] font-bold leading-none">
                      <span>Lv. {levelStats.level}</span>
                      <span>{levelStats.tier.name}</span>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-0.5 text-[10.5px] font-mono-tabular text-[#111118] font-bold shrink-0">
                  <span>
                    {levelStats.totalXp.toLocaleString()} /{' '}
                    {levelStats.tier.nextXp
                      ? levelStats.tier.nextXp.toLocaleString()
                      : '38,000+'}{' '}
                    XP
                  </span>
                  <ChevronRight className="w-3 h-3 text-[#6B7280]" />
                </div>
              </div>

              <div className="w-full h-1 rounded-full bg-[#F2E9EE] overflow-hidden">
                <div
                  className="h-full min-w-[12px] rounded-full bg-gradient-to-r from-[#FF5CAA] to-[#FF1E8A] transition-all duration-300"
                  style={{width: `${levelStats.progressPercent}%`}}
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-medium text-[#1F2937] flex items-center gap-1 truncate">
                  <Zap className="w-2.5 h-2.5 fill-[#FF1E8A] text-[#FF1E8A] shrink-0" />
                  <span className="truncate">{levelStats.tier.tagline}</span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#FF1E8A] text-white font-mono-tabular text-[9.5px] font-bold shrink-0">
                  {levelStats.nextTier
                    ? `${Math.max(0, levelStats.nextThresholdXp - levelStats.totalXp).toLocaleString()} XP to Lv. ${levelStats.nextTier.level}`
                    : 'Max Tier'}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!profile.socialLinks?.prelisco?.url) {
                  setSubScreen({type: 'manage-accounts'});
                } else {
                  setSubScreen({type: 'creator-growth', tab: 'growth'});
                }
              }}
              className="mt-1.5 w-full rounded-xl bg-[#FFF5FA] border border-[#FBCFE8]/80 px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:border-[#FF1E8A]/60 transition-colors cursor-pointer"
            >
              <span className="text-[10.5px] font-medium text-[#831843] truncate">
                {!profile.socialLinks?.prelisco?.url
                  ? 'Tip: Link Prelisco & social profiles for instant Export sharing.'
                  : ownTemplates.length === 0
                    ? 'Tip: Publish a template and lock signature clips to grow faster.'
                    : 'Tip: Try Auto Cut & VoomCut AI tools to boost template remixes.'}
              </span>
              <ChevronRight className="w-3 h-3 text-[#FF1E8A] shrink-0" />
            </button>
          </section>

          {/* 4. Compact Three Metric Tiles: 30d views, 30d uses, 30d rewards */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() =>
                setSubScreen({type: 'data-center', focusMetric: 'views'})
              }
              className="rounded-xl bg-white border border-[#FBCFE8] hover:border-[#FF1E8A] shadow-[0_2px_8px_rgba(255,30,138,0.05)] active:scale-[0.98] transition-all py-1.5 px-1.5 text-center cursor-pointer touch-manipulation"
            >
              <div className="flex items-center justify-center gap-1">
                <Eye className="w-3 h-3 text-[#FF1E8A] shrink-0" />
                <span className="font-mono-tabular text-xs font-extrabold text-[#111118] leading-none">
                  {metrics.views}
                </span>
              </div>
              <div className="text-[9.5px] font-medium text-[#4B5563] leading-none mt-1">
                30d views
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setSubScreen({type: 'data-center', focusMetric: 'uses'})
              }
              className="rounded-xl bg-white border border-[#FBCFE8] hover:border-[#FF1E8A] shadow-[0_2px_8px_rgba(255,30,138,0.05)] active:scale-[0.98] transition-all py-1.5 px-1.5 text-center cursor-pointer touch-manipulation"
            >
              <div className="flex items-center justify-center gap-1">
                <Play className="w-3 h-3 fill-[#FF1E8A] text-[#FF1E8A] shrink-0" />
                <span className="font-mono-tabular text-xs font-extrabold text-[#111118] leading-none">
                  {metrics.uses}
                </span>
              </div>
              <div className="text-[9.5px] font-medium text-[#4B5563] leading-none mt-1">
                30d uses
              </div>
            </button>

            {MONETIZATION_ENABLED ? (
              <button
                type="button"
                onClick={() => setSubScreen({type: 'reward-center'})}
                className="rounded-xl bg-white border border-[#FBCFE8] hover:border-[#FF1E8A] shadow-[0_2px_8px_rgba(255,30,138,0.05)] active:scale-[0.98] transition-all py-1.5 px-1.5 text-center cursor-pointer touch-manipulation"
              >
                <div className="flex items-center justify-center gap-1">
                  <Gift className="w-3 h-3 text-[#FF1E8A] shrink-0" />
                  <span className="font-mono-tabular text-xs font-extrabold text-[#111118] leading-none">
                    ${metrics.rewards.toFixed(2)}
                  </span>
                </div>
                <div className="text-[9.5px] font-medium text-[#4B5563] leading-none mt-1">
                  30d rewards
                </div>
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequestPublishTemplate}
                className="rounded-xl bg-white border border-[#FBCFE8] hover:border-[#FF1E8A] shadow-[0_2px_8px_rgba(255,30,138,0.05)] active:scale-[0.98] transition-all py-1.5 px-1.5 text-center cursor-pointer touch-manipulation"
              >
                <div className="flex items-center justify-center gap-1">
                  <LayoutGrid className="w-3 h-3 text-[#FF1E8A] shrink-0" />
                  <span className="font-mono-tabular text-xs font-extrabold text-[#111118] leading-none">
                    {templates.length}
                  </span>
                </div>
                <div className="text-[9.5px] font-medium text-[#4B5563] leading-none mt-1">
                  Templates
                </div>
              </button>
            )}
          </div>

          {/* 5. Compact Creator Center + Follower Updates Card */}
          <section className="rounded-xl bg-white border border-[#FBCFE8] shadow-[0_3px_10px_rgba(255,30,138,0.05)] px-2.5 py-1.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <Star className="w-3 h-3 fill-[#FF1E8A] text-[#FF1E8A]" />
                <h2 className="text-[11px] font-extrabold text-[#111118]">
                  Creator Center
                </h2>
              </div>
              <button
                type="button"
                onClick={onOpenTemplatesTab}
                className="text-[10px] font-bold text-[#FF1E8A] hover:text-[#DB2777] flex items-center gap-0.5 cursor-pointer"
              >
                <span>Templates</span>
                <ChevronRight className="w-2.5 h-2.5" />
              </button>
            </div>

            <div className="rounded-lg bg-[#FFF6FA] border border-[#FDE2EF] px-2 py-1 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <div className="w-6 h-6 rounded-md bg-[#FFD8EC] flex items-center justify-center text-[#FF1E8A] shrink-0">
                  <Users className="w-3 h-3" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10.5px] font-bold text-[#111118] truncate leading-tight">
                    Follower Updates
                  </div>
                  <div className="text-[9.5px] text-[#374151] truncate leading-tight">
                    {profile.followersCount} followers · Grow your audience
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenTemplatesTab}
                className="h-6 px-2.5 rounded-md bg-[#FF1E8A] hover:bg-[#DB1475] text-white text-[10px] font-bold shrink-0 cursor-pointer"
              >
                Browse
              </button>
            </div>
          </section>

          {/* 6. Compact No Published Templates Banner OR Own Templates Strip */}
          {ownTemplates.length === 0 ? (
            <button
              type="button"
              onClick={onRequestPublishTemplate}
              className="w-full relative overflow-hidden rounded-xl border border-[#FBCFE8] bg-gradient-to-r from-[#FFD6EB] via-[#FFF6FA] to-[#FFE2F0] shadow-[0_3px_10px_rgba(255,30,138,0.06)] px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:border-[#FF1E8A] cursor-pointer touch-manipulation"
            >
              <div className="flex items-center gap-2 min-w-0">
                <ProfileClapperPromptVisual width={38} height={30} />
                <div className="min-w-0">
                  <div className="text-[11px] font-extrabold text-[#111118] truncate leading-tight">
                    No published templates yet
                  </div>
                  <div className="text-[9.5px] text-[#374151] truncate leading-tight">
                    Tap + below to create your first template
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3 h-3 text-[#FF1E8A] shrink-0" />
            </button>
          ) : (
            <div className="flex items-stretch gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {ownTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => void onUseTemplate(tpl)}
                  className="w-16 sm:w-18 shrink-0 rounded-xl bg-white border border-[#FBCFE8] hover:border-[#FF1E8A] overflow-hidden text-left cursor-pointer touch-manipulation shadow-xs"
                >
                  <div className="aspect-[3/4] bg-[#FFE4F1] relative overflow-hidden">
                    {tpl.thumbnailUrl ? (
                      <img
                        src={tpl.thumbnailUrl}
                        alt={tpl.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#FF1E8A]">
                        <LayoutGrid className="w-3 h-3" />
                      </div>
                    )}
                    <div
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-[#6B0F38]/90 via-[#831843]/40 to-transparent"
                      aria-hidden="true"
                    />
                    <span className="absolute top-1 right-1 font-mono-tabular text-[7.5px] text-white bg-[#831843]/75 px-1 py-0.5 rounded">
                      {formatTimecode(tpl.duration)}
                    </span>
                    <div className="absolute inset-x-1 bottom-1 flex items-center justify-between gap-1 text-[8px] font-mono-tabular text-white">
                      <span className="inline-flex items-center gap-0.5">
                        <Eye className="w-2 h-2 text-[#FBCFE8]" />
                        <span>{tpl.viewsCount}</span>
                      </span>
                      <span className="inline-flex items-center gap-0.5">
                        <Heart className="w-2 h-2 text-[#FF85C0]" />
                        <span>{tpl.likesCount ?? tpl.usesCount}</span>
                      </span>
                    </div>
                  </div>
                  <div className="px-1.5 py-1">
                    <div className="text-[9px] font-semibold text-[#111118] truncate">
                      {tpl.title}
                    </div>
                    <div className="text-[8px] font-mono-tabular text-[#6B7280]">
                      {tpl.usesCount} uses
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* 7. Compact Creation tasks & VoomCut AI guides */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setSubScreen({type: 'creation-tasks'})}
              className="rounded-xl bg-white border border-[#FBCFE8] hover:border-[#FF1E8A] shadow-[0_2px_8px_rgba(255,30,138,0.05)] px-2 py-1.5 flex items-center justify-between gap-1 text-left cursor-pointer touch-manipulation"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <div className="w-6 h-6 rounded-md bg-[#FFEAF4] flex items-center justify-center text-[#FF1E8A] shrink-0">
                  <ListChecks className="w-3 h-3" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10.5px] font-extrabold text-[#111118] truncate leading-tight">
                    Creation tasks
                  </div>
                  <div className="text-[9.5px] text-[#4B5563] truncate leading-tight">
                    {tasks.length > 0
                      ? `${tasks.filter((t) => t.status === 'Ongoing').length} active`
                      : `${creationTasks.filter((t) => t.done).length}/${creationTasks.length} completed`}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3 h-3 text-[#6B7280] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() =>
                setSubScreen({type: 'creator-growth', tab: 'pal'})
              }
              className="rounded-xl bg-white border border-[#FBCFE8] hover:border-[#FF1E8A] shadow-[0_2px_8px_rgba(255,30,138,0.05)] px-2 py-1.5 flex items-center justify-between gap-1 text-left cursor-pointer touch-manipulation"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <div className="w-6 h-6 rounded-md bg-[#FFEAF4] flex items-center justify-center text-[#FF1E8A] shrink-0">
                  <Bot className="w-3 h-3" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10.5px] font-extrabold text-[#111118] truncate leading-tight">
                    VoomCut AI guides
                  </div>
                  <div className="text-[9.5px] text-[#4B5563] truncate leading-tight">
                    Learn &amp; improve
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3 h-3 text-[#6B7280] shrink-0" />
            </button>
          </div>

          {/* 8. Compact More Section Card */}
          <section className="rounded-xl bg-white border border-[#FBCFE8] shadow-[0_3px_10px_rgba(255,30,138,0.05)] divide-y divide-[#FDE8F2] overflow-hidden">
            <div className="px-2.5 py-1.5 flex items-center gap-1.5">
              <span className="w-1 h-3 rounded-full bg-[#FF1E8A]" aria-hidden="true" />
              <h2 className="text-[10.5px] font-extrabold text-[#111118]">More</h2>
            </div>

            <MoreRow
              icon={<UserPlus className="w-3.5 h-3.5 text-[#FF1E8A]" />}
              title="Apply to be a creator"
              subtitle={
                profile.isCreator
                  ? 'Active VoomCut Creator account'
                  : !appSettings.creatorApplicationsEnabled
                    ? 'Applications temporarily paused'
                    : profile.creatorStatus === 'applied'
                      ? 'Application under review · Tap to edit'
                      : 'Share your talent on VoomCut'
              }
              onClick={onOpenApplyCreator}
            />
            <MoreRow
              icon={<Calendar className="w-3.5 h-3.5 text-[#FF1E8A]" />}
              title="Events"
              subtitle="Join upcoming events"
              onClick={() =>
                setSubScreen({type: 'more', destination: 'events'})
              }
            />
            {MONETIZATION_ENABLED && (
              <MoreRow
                icon={<ShoppingBag className="w-3.5 h-3.5 text-[#FF1E8A]" />}
                title="Purchased"
                subtitle="Your purchases & subscriptions"
                onClick={() =>
                  setSubScreen({type: 'more', destination: 'purchased'})
                }
              />
            )}
            <MoreRow
              icon={<Heart className="w-3.5 h-3.5 text-[#FF1E8A]" />}
              title="Likes & Favorites"
              detail={
                preferences.favoriteTemplateIds.length +
                  preferences.likedTemplateIds.length >
                0
                  ? `${preferences.favoriteTemplateIds.length + preferences.likedTemplateIds.length}`
                  : undefined
              }
              onClick={() =>
                setSubScreen({type: 'more', destination: 'likes-favorites'})
              }
            />
            <MoreRow
              icon={<History className="w-3.5 h-3.5 text-[#FF1E8A]" />}
              title="View history"
              detail={
                preferences.viewHistory.length > 0
                  ? `${preferences.viewHistory.length}`
                  : undefined
              }
              onClick={() =>
                setSubScreen({type: 'more', destination: 'view-history'})
              }
            />
            <MoreRow
              icon={<HelpCircle className="w-3.5 h-3.5 text-[#FF1E8A]" />}
              title="Help Center"
              onClick={() =>
                setSubScreen({type: 'more', destination: 'help-center'})
              }
            />
            <MoreRow
              icon={<MessageSquare className="w-3.5 h-3.5 text-[#FF1E8A]" />}
              title="Support / Message Voomcut"
              subtitle="Live chat with Voomcut Admin Hub"
              detail={
                supportMessages.length > 0
                  ? `${supportMessages.length}`
                  : undefined
              }
              onClick={() => setShowSupportChat(true)}
            />
            {MONETIZATION_ENABLED && (
              <MoreRow
                icon={<Award className="w-3.5 h-3.5 text-[#FF1E8A]" />}
                title="Reward Center"
                detail={`$${profile.rewardsUsd30d.toFixed(2)}`}
                onClick={() => setSubScreen({type: 'reward-center'})}
              />
            )}
            <MoreRow
              icon={<QrCode className="w-3.5 h-3.5 text-[#FF1E8A]" />}
              title="Scan"
              onClick={() => setSubScreen({type: 'more', destination: 'scan'})}
            />
            <MoreRow
              icon={<Cloud className="w-3.5 h-3.5 text-[#FF1E8A]" />}
              title="Account & Cloud Sync"
              subtitle={
                syncFeedback ||
                (supabaseConfigured && authUser
                  ? 'Sync voomcut_profiles, projects & templates'
                  : 'Local device storage active · Tap to verify')
              }
              onClick={() => void handleRunSync()}
            />
            {MONETIZATION_ENABLED && (
              <MoreRow
                icon={<Crown className="w-3.5 h-3.5 text-[#FF1E8A]" />}
                title={profile.isPro ? 'Manage Voomcut Pro' : 'Upgrade to Voomcut Pro'}
                subtitle={profile.isPro ? 'Pro membership active' : '4K export, AI tools & 50 GB Space'}
                onClick={() => {
                  setBillingError(null);
                  setBillingMessage(null);
                  setShowProModal(true);
                }}
              />
            )}
          </section>
        </div>
      </div>

      {/* Compact Floating Pink (+) Action Button (Analytics view) */}
      <div className="fixed bottom-4 right-3.5 sm:right-5 z-[38] flex flex-col items-end gap-1.5">
        {showQuickFabMenu && (
          <div className="w-40 rounded-xl bg-white border border-[#F9A8D4] shadow-xl p-1 space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setShowQuickFabMenu(false);
                onRequestPublishTemplate();
              }}
              className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[#FFF5FA] text-[11px] font-semibold text-[#111118] flex items-center gap-2 cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-[#FF1E8A]" />
              <span>Post as template</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowQuickFabMenu(false);
                onCreateNewVideo();
              }}
              className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[#FFF5FA] text-[11px] font-semibold text-[#111118] flex items-center gap-2 cursor-pointer"
            >
              <Film className="w-3.5 h-3.5 text-[#FF1E8A]" />
              <span>New Video</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowQuickFabMenu(false);
                onCreateNewPhoto();
              }}
              className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[#FFF5FA] text-[11px] font-semibold text-[#111118] flex items-center gap-2 cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5 text-[#FF1E8A]" />
              <span>Photo Studio</span>
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowQuickFabMenu((v) => !v)}
          aria-label="Create or post template"
          className="w-10 h-10 rounded-full bg-gradient-to-br from-[#FF52AD] to-[#FF1E8A] border-2 border-white text-white shadow-[0_6px_16px_rgba(255,30,138,0.38)] flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer touch-manipulation"
        >
          <Plus
            className={`w-5 h-5 stroke-[2.5] transition-transform duration-150 ${showQuickFabMenu ? 'rotate-45' : ''}`}
          />
        </button>
      </div>
        </div>
      )}

      {/* Email/Password Sign-In & Sign-Up Modal */}
      {showAuthModal && (
        <ModalShell
          title={authMode === 'signin' ? 'Sign In to Voomcut' : 'Create Voomcut Account'}
          onClose={() => setShowAuthModal(false)}
        >
          <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8]">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signin');
                  setAuthError(null);
                  setAuthMessage(null);
                }}
                className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  authMode === 'signin'
                    ? 'voomcut-gradient text-white'
                    : 'text-[#9D174D] hover:text-[#831843]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setAuthError(null);
                  setAuthMessage(null);
                }}
                className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  authMode === 'signup'
                    ? 'voomcut-gradient text-white'
                    : 'text-[#9D174D] hover:text-[#831843]'
                }`}
              >
                Sign Up
              </button>
            </div>

            {authMode === 'signup' && (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#831843]">
                  Display Name
                </label>
                <input
                  type="text"
                  value={authDisplayName}
                  onChange={(e) => setAuthDisplayName(e.target.value)}
                  placeholder="Voomcut Creator"
                  className="w-full h-10 px-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] text-xs text-[#831843] placeholder-[#C04A80] focus:outline-none focus:border-[#FF2E93]"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#831843]">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#BE185D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] text-xs text-[#831843] placeholder-[#C04A80] focus:outline-none focus:border-[#FF2E93]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#831843]">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full h-10 px-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] text-xs text-[#831843] placeholder-[#C04A80] focus:outline-none focus:border-[#FF2E93]"
              />
            </div>

            {authError && (
              <p className="text-xs text-[#DB2777] bg-[#FFE4F1] border border-[#FF2E93] rounded-lg p-2.5">
                {authError}
              </p>
            )}
            {authMessage && (
              <p className="text-xs text-[#831843] bg-[#FFE4F1] border border-[#F9A8D4] rounded-lg p-2.5">
                {authMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-2.5 rounded-xl voomcut-gradient text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {authLoading
                ? 'Please wait...'
                : authMode === 'signin'
                  ? 'Sign In'
                  : 'Create Account'}
            </button>
          </form>
        </ModalShell>
      )}

      {/* Full-Screen Dark Studio Edit Profile Screen */}
      {showProfileEditor && (
        <EditProfileScreen
          authUserId={authUser?.id ?? null}
          profile={profile}
          coverUrl={coverUrl}
          profileHydrated={profileHydrated}
          onBack={() => setShowProfileEditor(false)}
          onUpdateProfile={onUpdateProfile}
          onUpdateCoverUrl={(nextCover) => {
            const clean = nextCover.trim();
            setCoverUrl(clean);
            setDraftCover(clean);
            if (typeof window !== 'undefined') {
              try {
                const key = coverStorageKeyFor(profile.handle);
                if (clean) {
                  window.localStorage.setItem(key, clean);
                  window.localStorage.setItem('voomcut_cover_default', clean);
                } else {
                  window.localStorage.removeItem(key);
                  window.localStorage.removeItem('voomcut_cover_default');
                }
              } catch {
                // Ignore storage quota errors
              }
            }
          }}
        />
      )}

      {/* Interactive Zoom & Drag Crop Modal for Profile Picture & Cover */}
      {cropTarget && (
        <ProfileImageCropModal
          mode={cropTarget.mode}
          imageSrc={cropTarget.src}
          onCancel={() => setCropTarget(null)}
          onConfirm={(res) => void handleConfirmCrop(res)}
        />
      )}

      {profilePhotoPickerMode && (
        <UnifiedMediaPicker
          title={
            profilePhotoPickerMode === 'cover'
              ? 'Select Cover Photo'
              : 'Select Profile Photo'
          }
          multiple={false}
          allowedKinds="photo"
          confirmLabel="Use Photo"
          includeAllProjectsMedia={false}
          showStockLibrary={false}
          onConfirmFiles={async (files) => {
            const file = files[0];
            if (!file) return;
            const dataUrl = await readFileAsDataUrl(file);
            if (dataUrl) {
              setCropTarget({mode: profilePhotoPickerMode, src: dataUrl});
            }
          }}
          onClose={() => setProfilePhotoPickerMode(null)}
        />
      )}

      {/* Voomcut Pro Modal */}
      {MONETIZATION_ENABLED && showProModal && (
        <ModalShell title="Voomcut Pro" onClose={() => setShowProModal(false)}>
          <div className="space-y-3.5">
            <div className="rounded-2xl p-3.5 bg-[#FFF5FA] border border-[#F9A8D4] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#831843]">
                  <Crown className="w-4 h-4 text-[#FF2E93]" />
                  <span>
                    {profile.isPro
                      ? 'Voomcut Pro Active'
                      : 'Unlock Voomcut Pro Studio'}
                  </span>
                </div>
                {profile.isPro && (
                  <span className="px-2 py-0.5 rounded-full bg-[#FFE4F1] border border-[#FF2E93] text-[10px] font-semibold text-[#DB2777]">
                    Verified
                  </span>
                )}
              </div>
              <ul className="space-y-1.5 text-xs text-[#9D174D]">
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
                  <span>Priority 4K 60fps MP4 export &amp; custom LUT grading</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
                  <span>Full Voomcut AI captions, voiceover TTS &amp; cutout</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
                  <span>Verified Creator Pro badge &amp; 50 GB Cloud Space</span>
                </li>
              </ul>
            </div>

            {!profile.isPro && (() => {
              const monthlyPrice = appSettings.proMonthlyPriceUsd;
              const annualPrice = appSettings.proAnnualPriceUsd;
              const fullYearCost = monthlyPrice * 12;
              const savePct =
                fullYearCost > 0
                  ? Math.round(((fullYearCost - annualPrice) / fullYearCost) * 100)
                  : 0;
              return (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setBillingPlan('monthly')}
                    className={`rounded-xl p-2.5 border text-left transition-colors cursor-pointer ${
                      billingPlan === 'monthly'
                        ? 'bg-[#FFE4F1] border-[#FF2E93]'
                        : 'bg-[#FFF5FA] border-[#FBCFE8] hover:border-[#FF2E93]'
                    }`}
                  >
                    <div className="text-[11px] font-medium text-[#9D174D]">
                      Monthly
                    </div>
                    <div className="font-mono-tabular text-sm font-bold text-[#831843] mt-0.5">
                      ${monthlyPrice.toFixed(2)}
                      <span className="text-[10px] text-[#9D174D]">/mo</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingPlan('annual')}
                    className={`rounded-xl p-2.5 border text-left transition-colors cursor-pointer relative ${
                      billingPlan === 'annual'
                        ? 'bg-[#FFE4F1] border-[#FF2E93]'
                        : 'bg-[#FFF5FA] border-[#FBCFE8] hover:border-[#FF2E93]'
                    }`}
                  >
                    {savePct > 0 && (
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[#FF2E93] text-white text-[9px] font-bold">
                        SAVE {savePct}%
                      </span>
                    )}
                    <div className="text-[11px] font-medium text-[#9D174D]">
                      Annual
                    </div>
                    <div className="font-mono-tabular text-sm font-bold text-[#831843] mt-0.5">
                      ${annualPrice.toFixed(2)}
                      <span className="text-[10px] text-[#9D174D]">/yr</span>
                    </div>
                  </button>
                </div>
              );
            })()}

            {billingError && (
              <p className="text-xs text-[#DB2777] bg-[#FFE4F1] border border-[#FF2E93] rounded-xl p-2.5">
                {billingError}
              </p>
            )}
            {billingMessage && (
              <p className="text-xs text-[#831843] bg-[#FFE4F1] border border-[#F9A8D4] rounded-xl p-2.5">
                {billingMessage}
              </p>
            )}

            <div className="space-y-2">
              {!profile.isPro && (
                <button
                  type="button"
                  disabled={billingBusy}
                  onClick={() => void handleUpgradePro()}
                  className="w-full py-2.5 rounded-xl voomcut-gradient text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {billingBusy
                    ? 'Connecting...'
                    : isMobileBillingAvailable()
                      ? 'Subscribe with Store Billing'
                      : 'Upgrade with Voomcut Billing'}
                </button>
              )}

              <button
                type="button"
                disabled={billingBusy}
                onClick={() => void handleRestorePurchases()}
                className="w-full py-2 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] text-xs font-medium text-[#831843] cursor-pointer disabled:opacity-50"
              >
                {billingBusy ? 'Checking...' : 'Restore / Verify Purchase'}
              </button>
            </div>
          </div>
        </ModalShell>
      )}

      {/* Full-Screen Sub-Views */}
      {subScreen?.type === 'manage-accounts' && (
        <ManageAccountsScreen
          authUser={authUser}
          profile={profile}
          preferences={preferences}
          projects={projects}
          templates={templates}
          profileHydrated={profileHydrated}
          onBack={() => setSubScreen(null)}
          onUpdateProfile={onUpdateProfile}
          onChangePassword={onChangePassword}
          onDeleteAccount={onDeleteAccount}
          onSignOut={onSignOut}
        />
      )}

      {subScreen?.type === 'settings' && (
        <SettingsScreen
          authUser={authUser}
          profile={profile}
          preferences={preferences}
          projects={projects}
          templates={templates}
          onBack={() => setSubScreen(null)}
          onOpenEditProfile={openProfileEditor}
          onOpenAuthModal={() => {
            setAuthError(null);
            setAuthMessage(null);
            setShowAuthModal(true);
          }}
          onOpenSupportChat={() => setShowSupportChat(true)}
          onSignOut={onSignOut}
          onUpdatePreferences={onUpdatePreferences}
          onUpdateProfile={onUpdateProfile}
          profileHydrated={profileHydrated}
          onChangePassword={onChangePassword}
          onDeleteAccount={onDeleteAccount}
        />
      )}

      {subScreen?.type === 'creation-tasks' && (
        <CreationTasksScreen
          rewardsUsd30d={profile.rewardsUsd30d}
          tasks={tasks}
          isLoading={isLoadingTasks}
          onBack={() => setSubScreen(null)}
          onRefreshTasks={onRefreshTasks}
          onStartTaskProject={() => {
            setSubScreen(null);
            onCreateNewVideo();
          }}
        />
      )}

      {subScreen?.type === 'creator-growth' && (
        <CreatorGrowthScreen
          initialTab={subScreen.tab}
          authUserPresent={Boolean(authUser)}
          profile={profile}
          projects={projects}
          templates={ownTemplates}
          tasks={tasks}
          onBack={() => setSubScreen(null)}
          onOpenSettings={() => setSubScreen({type: 'settings'})}
          onOpenCreationTasks={() => setSubScreen({type: 'creation-tasks'})}
          onOpenRewardCenter={() => setSubScreen({type: 'reward-center'})}
          onOpenApplyCreator={() => {
            setSubScreen(null);
            onOpenApplyCreator();
          }}
          onOpenNewVideo={() => {
            setSubScreen(null);
            onCreateNewVideo();
          }}
          onOpenPostTemplate={() => {
            setSubScreen(null);
            onRequestPublishTemplate();
          }}
          onOpenTemplatesFeed={() => {
            setSubScreen(null);
            onOpenTemplatesTab();
          }}
          onOpenAiWorkspace={() => {
            setSubScreen(null);
            onOpenAiWorkspace();
          }}
        />
      )}

      {subScreen?.type === 'reward-center' && (
        <RewardCenterScreen
          userId={authUser?.id ?? null}
          profile={profile}
          templates={ownTemplates}
          onBack={() => setSubScreen(null)}
          onOpenTasksScreen={() => setSubScreen({type: 'creation-tasks'})}
          onOpenApplyCreator={() => {
            setSubScreen(null);
            onOpenApplyCreator();
          }}
        />
      )}

      {subScreen?.type === 'data-center' && (
        <DataCenterScreen
          initialMetric={subScreen.focusMetric}
          profile={profile}
          templates={ownTemplates}
          favoriteIds={preferences.favoriteTemplateIds}
          likedIds={preferences.likedTemplateIds}
          templateComments={preferences.templateComments ?? {}}
          onBack={() => setSubScreen(null)}
          onUseTemplate={onUseTemplate}
          onOpenTemplatesFeed={() => {
            setSubScreen(null);
            onOpenTemplatesTab();
          }}
          onOpenCreateVideo={() => {
            setSubScreen(null);
            onCreateNewVideo();
          }}
        />
      )}

      {subScreen?.type === 'inbox' && (
        <InboxScreen
          notifications={notifications}
          onBack={() => setSubScreen(null)}
          onMarkAllRead={onMarkNotificationsRead}
          onNavigateTarget={(target) => {
            if (target === 'tasks') {
              setSubScreen({type: 'creation-tasks'});
            } else if (target === 'templates') {
              setSubScreen(null);
              onOpenTemplatesTab();
            } else if (target === 'settings') {
              setSubScreen({type: 'settings'});
            } else if (target === 'rewards') {
              setSubScreen({type: 'reward-center'});
            } else {
              setSubScreen(null);
            }
          }}
        />
      )}

      {subScreen?.type === 'more' && (
        <MoreFeatureScreen
          destination={subScreen.destination}
          authUser={authUser}
          profile={profile}
          templates={templates}
          preferences={preferences}
          onBack={() => setSubScreen(null)}
          onOpenProModal={() => setShowProModal(true)}
          onOpenTasksScreen={() => setSubScreen({type: 'creation-tasks'})}
          onUseTemplate={onUseTemplate}
          onUpdatePreferences={onUpdatePreferences}
        />
      )}

      {/* Realtime Support Chat Modal */}
      {showSupportChat && (
        <SupportChatModal
          authUser={authUser}
          messages={supportMessages}
          sending={sendingSupportMessage}
          unreadBroadcastsCount={unreadCount}
          onSendMessage={onSendSupportMessage}
          onOpenAuth={() => {
            setAuthError(null);
            setAuthMessage(null);
            setShowAuthModal(true);
          }}
          onOpenAnnouncements={() => {
            setSubScreen({type: 'inbox'});
            onMarkNotificationsRead();
          }}
          onClose={() => setShowSupportChat(false)}
        />
      )}
    </div>
  );
}

function MoreRow({
  icon,
  title,
  subtitle,
  detail,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  detail?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full px-2.5 min-h-[30px] py-1 flex items-center justify-between gap-2 text-left hover:bg-[#FFF5FA] transition-colors cursor-pointer touch-manipulation"
    >
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-5 h-5 rounded-md bg-[#FFF5FA] border border-[#FDE2EF] flex items-center justify-center shrink-0">
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-[10.5px] font-bold text-[#111118] truncate leading-tight">
            {title}
          </div>
          {subtitle && (
            <div className="text-[9px] text-[#4B5563] truncate leading-tight">
              {subtitle}
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {detail && (
          <span className="font-mono-tabular text-[10px] font-semibold text-[#FF1E8A]">
            {detail}
          </span>
        )}
        <ChevronRight className="w-3 h-3 text-[#6B7280]" />
      </div>
    </button>
  );
}

function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-white border border-[#F9A8D4] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]">
        <div className="px-3.5 py-2.5 border-b border-[#FBCFE8] flex items-center justify-between">
          <h2 className="text-xs font-bold text-[#831843]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-[#BE185D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3.5 max-h-[82vh] overflow-y-auto voomcut-scroll">
          {children}
        </div>
      </div>
    </div>
  );
}
