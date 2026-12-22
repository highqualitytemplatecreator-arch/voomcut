import {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  Bell,
  BookmarkPlus,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Copy,
  Edit3,
  Film,
  FolderInput,
  Home,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Rocket,
  RotateCcw,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  Upload,
  User,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AspectRatio,
  AudioCheckResult,
  CloudSpace,
  CloudSpaceItem,
  CreatorNotification,
  CreatorProfile,
  PublishedTemplate,
  SupportMessage,
  TemplateAdvancedOptions,
  TemplateCategory,
  TemplateReportReason,
  VoomcutAdBanner,
  VoomcutAppSettings,
  VoomcutPreferences,
  VoomcutProject,
  VoomcutTask,
} from '../types/editor';
import {
  buildProjectFromMediaFiles,
  pickGalleryMedia,
} from '../utils/galleryPicker';
import {
  generateProjectThumbnailDataUrl,
  PROJECT_COVER_THEMES,
  type ProjectCoverTheme,
  resizeUploadedThumbnailFile,
} from '../utils/projectThumbnail';
import {
  createBlankVideoProject,
  createPhotoStudioProject,
} from '../utils/templates';
import {
  formatProjectSizeMb,
  formatRelativeTime,
  formatShortTimecode,
  generateId,
  getProjectDuration,
} from '../utils/timecode';
import {computeCreatorLevelStats} from '../utils/creatorGrowth';
import {
  fetchPublicCreatorSnapshot,
  type PublicCreatorSnapshot,
} from '../utils/supabaseData';
import type {AssetDrawerTab} from './AssetDrawer';
import {CreatorApplicationScreen} from './CreatorApplicationScreen';
import {CreatorPublicProfileScreen} from './CreatorPublicProfileScreen';
import {
  CardIllustrationAutoCut,
  CardIllustrationNewVideo,
  CardIllustrationPhotoStudio,
  CardIllustrationSpace,
  HeroBeatSyncVisual,
  HomeClapperLogoMark,
  HomeSilkBackdrop,
} from './HomeStudioIllustrations';
import {InboxScreen} from './InboxScreen';
import {PostTemplateModal} from './PostTemplateModal';
import {PostPublishStudioScreen} from './PostPublishStudioScreen';
import {UnifiedMediaPicker} from './UnifiedMediaPicker';
import {ProfileView} from './ProfileView';
import {PWAInstallButton} from './PWAInstallButton';
import {SpaceWorkspaceScreen} from './SpaceWorkspaceScreen';
import {TemplatesHubView} from './TemplatesHubView';
import {TemplateUsePreviewScreen} from './TemplateUsePreviewScreen';
import {VoomcutLogo} from './VoomcutLogo';
import {getTemplateRequiredClipCount} from '../utils/templateSlots';

type HubTab = 'home' | 'projects' | 'templates' | 'profile';

interface VoomcutAdSlide extends VoomcutAdBanner {
  accentShift: string;
}

const ACCENT_SHIFTS = [
  'radial-gradient(circle at 18% 22%, rgba(255,46,147,0.34), transparent 54%), radial-gradient(circle at 82% 28%, rgba(255,142,199,0.32), transparent 52%)',
  'radial-gradient(circle at 78% 20%, rgba(255,46,147,0.32), transparent 54%), radial-gradient(circle at 22% 72%, rgba(255,112,184,0.30), transparent 52%), radial-gradient(circle at 50% 50%, rgba(255,255,255,0.18), transparent 48%)',
  'radial-gradient(circle at 50% 18%, rgba(255,46,147,0.34), transparent 56%), radial-gradient(circle at 16% 80%, rgba(219,39,119,0.28), transparent 50%), radial-gradient(circle at 85% 75%, rgba(255,255,255,0.20), transparent 46%)',
];

const FALLBACK_AD_VIDEOS = [
  '/ads/voomcut-ad-1.mp4',
  '/ads/voomcut-ad-2.mp4',
  '/ads/voomcut-ad-3.mp4',
  '/ads/voomcut-ad-4.mp4',
  '/ads/voomcut-ad-5.mp4',
  '/ads/voomcut-ad-6.mp4',
  '/ads/voomcut-ad-7.mp4',
  '/ads/voomcut-ad-8.mp4',
  '/ads/voomcut-ad-9.mp4',
  '/ads/voomcut-ad-10.mp4',
  '/ads/voomcut-ad-11.mp4',
  '/ads/voomcut-ad-12.mp4',
  '/ads/voomcut-ad-13.mp4',
];

const DEFAULT_VOOMCUT_ADS: VoomcutAdSlide[] = [
  {
    id: 'voomcut-ai-smart-cut',
    badge: 'VoomCut Studio',
    headline: 'Multi-Lane Audio, Auto-Duck & Beat-Synced Reels',
    description:
      'Stack audio tracks, auto-cut to the beat with 3 presets, duck music under speech, and export crisp 60fps videos.',
    ctaLabel: 'Launch Studio',
    mediaType: 'video',
    mediaUrl: '/ads/voomcut-ad-2.mp4',
    sortOrder: 0,
    accentShift: ACCENT_SHIFTS[0],
  },
  {
    id: 'voomcut-creator-paid',
    badge: 'Become a Creator',
    headline: 'How to Apply & Earn as a Template Creator',
    description:
      'Step 1: Edit a video. Step 2: Tap Apply Creator here or in Analytics. Step 3: Post reusable templates & earn rewards.',
    ctaLabel: 'Apply Now',
    mediaType: 'video',
    mediaUrl: '/ads/voomcut-ad-12.mp4',
    sortOrder: 1,
    accentShift: ACCENT_SHIFTS[2],
  },
  {
    id: 'voomcut-ai-studio',
    badge: 'VoomCut 4K AI',
    headline: 'Pro Multi-Track Cuts, Keyframes & 4K Export',
    description:
      'Edit smoothly on a black, white & pink pro timeline with live studio filters, transitions, and one-tap AI tools.',
    ctaLabel: 'Try AI Tool',
    mediaType: 'video',
    mediaUrl: '/ads/voomcut-ad-1.mp4',
    sortOrder: 2,
    accentShift: ACCENT_SHIFTS[1],
  },
  {
    id: 'voomcut-ai-vectors',
    badge: 'Templates Feed',
    headline: 'Remix Trending Templates & Share Your Profile',
    description:
      'Browse creator reels, tap any creator card to follow, save favorites, and post your own edits in seconds.',
    ctaLabel: 'Explore Templates',
    mediaType: 'video',
    mediaUrl: '/ads/voomcut-ad-3.mp4',
    sortOrder: 3,
    accentShift: ACCENT_SHIFTS[2],
  },
  {
    id: 'voomcut-creator-apply',
    badge: 'Creator Program',
    headline: 'Post Templates, Level Up & Get Featured',
    description:
      'Grow from Hatchling to VoomCut Legend with real XP from template uses, views & tasks—share your creativity on VoomCut.',
    ctaLabel: 'Explore Growth',
    mediaType: 'video',
    mediaUrl: '/ads/voomcut-ad-13.mp4',
    sortOrder: 4,
    accentShift: ACCENT_SHIFTS[0],
  },
  {
    id: 'voomcut-timeline-pro',
    badge: 'Pro Timeline',
    headline: 'Split, Trim, Drag & Stack Unlimited Tracks',
    description:
      'Layer main video, PIP overlays, effects, unlimited sound lanes, and captions cleanly with zero overwrites.',
    ctaLabel: 'Open Timeline',
    mediaType: 'video',
    mediaUrl: '/ads/voomcut-ad-8.mp4',
    sortOrder: 5,
    accentShift: ACCENT_SHIFTS[0],
  },
  {
    id: 'voomcut-auto-captions',
    badge: 'Auto-Captions AI',
    headline: 'Karaoke Word-Highlight Captions in 15+ Languages',
    description:
      'Generate synced viral captions automatically with bold fonts, bounce animations, and custom pink styles.',
    ctaLabel: 'Try Captions',
    mediaType: 'video',
    mediaUrl: '/ads/voomcut-ad-11.mp4',
    sortOrder: 6,
    accentShift: ACCENT_SHIFTS[1],
  },
  {
    id: 'voomcut-photo-studio',
    badge: 'Photo Studio',
    headline: 'Color Grade, Retouch & Design Stunning Covers',
    description:
      'Open Photo Studio for crisp RAW adjustments, LUT presets, filters, and export-ready creator thumbnails.',
    ctaLabel: 'Open Photo Studio',
    mediaType: 'video',
    mediaUrl: '/ads/voomcut-ad-10.mp4',
    sortOrder: 7,
    accentShift: ACCENT_SHIFTS[0],
  },
  {
    id: 'voomcut-autocut-beats',
    badge: 'Smart Auto Cut',
    headline: 'Fast Reels, Balanced & Drop Cut Beat Presets',
    description:
      'Pick a pacing preset and watch VoomCut automatically slice your footage right on the music beat.',
    ctaLabel: 'Try Auto Cut',
    mediaType: 'video',
    mediaUrl: '/ads/voomcut-ad-7.mp4',
    sortOrder: 8,
    accentShift: ACCENT_SHIFTS[2],
  },
  {
    id: 'voomcut-space-cloud',
    badge: 'Cloud Space',
    headline: 'Save Drafts, Share Folders & Edit Together',
    description:
      'Move any project to VoomCut Space, invite teammates via link, and sync edits safely across devices.',
    ctaLabel: 'Open Space',
    mediaType: 'video',
    mediaUrl: '/ads/voomcut-ad-9.mp4',
    sortOrder: 9,
    accentShift: ACCENT_SHIFTS[1],
  },
  {
    id: 'voomcut-ai-robot',
    badge: 'VoomCut AI VFX',
    headline: 'Turn Any Subject Into Sci-Fi VFX in One Tap',
    description:
      'Apply bold cybernetic overlays, smart tracking, and cinematic transitions directly inside VoomCut AI.',
    ctaLabel: 'Try AI VFX',
    mediaType: 'video',
    mediaUrl: '/ads/voomcut-ad-4.mp4',
    sortOrder: 10,
    accentShift: ACCENT_SHIFTS[1],
  },
  {
    id: 'voomcut-ai-flying',
    badge: 'AI Sky Flight',
    headline: 'Make Anyone Fly Across Skies & Clouds',
    description:
      'Build viral flight scenes with AI subject cutout, sky replacement, and smooth motion blur trails.',
    ctaLabel: 'Try Flight FX',
    mediaType: 'video',
    mediaUrl: '/ads/voomcut-ad-5.mp4',
    sortOrder: 11,
    accentShift: ACCENT_SHIFTS[0],
  },
  {
    id: 'voomcut-ai-fighting',
    badge: 'Action & Impact',
    headline: 'AI Action Impacts, Shockwaves & Speed Ramps',
    description:
      'Add hit sparks, camera shake, flash cuts, and silky slow-mo speed curves right onto your timeline.',
    ctaLabel: 'Open Editor',
    mediaType: 'video',
    mediaUrl: '/ads/voomcut-ad-6.mp4',
    sortOrder: 12,
    accentShift: ACCENT_SHIFTS[1],
  },
];

const AUTO_CUT_FORMATS: {
  ratio: AspectRatio;
  label: string;
}[] = [
  {ratio: '9:16', label: 'Vertical Reel'},
  {ratio: '16:9', label: 'Widescreen'},
  {ratio: '4:5', label: 'Editorial Frame'},
  {ratio: '1:1', label: 'Square Canvas'},
];

interface ProjectHubProps {
  authUser: {id: string; email?: string} | null;
  projects: VoomcutProject[];
  templates: PublishedTemplate[];
  ads: VoomcutAdBanner[];
  appSettings: VoomcutAppSettings;
  creatorProfile: CreatorProfile;
  preferences: VoomcutPreferences;
  tasks: VoomcutTask[];
  isLoadingTasks: boolean;
  notifications: CreatorNotification[];
  supportMessages: SupportMessage[];
  sendingSupportMessage: boolean;
  spaces: CloudSpace[];
  supabaseConfigured: boolean;
  isSyncingTemplates: boolean;
  isLoading: boolean;
  openCreatorApplyRequested?: boolean;
  onConsumeCreatorApplyRequest?: () => void;
  openTemplatesTabRequested?: boolean;
  onConsumeTemplatesTabRequest?: () => void;
  openManageAccountsRequested?: boolean;
  onConsumeManageAccountsRequest?: () => void;
  pendingJoinSpaceInvite?: {code: string; name?: string} | null;
  onConsumePendingJoinSpaceInvite?: () => void;
  pendingCreatorDeepLink?: string | null;
  onConsumePendingCreatorDeepLink?: () => void;
  onOpenProject: (project: VoomcutProject, drawerTab?: AssetDrawerTab) => void;
  onCreateProject: (project: VoomcutProject, drawerTab?: AssetDrawerTab) => void;
  onDeleteProject: (projectId: string) => void;
  onDuplicateProject: (project: VoomcutProject) => void;
  onRenameProject: (projectId: string, nextName: string) => Promise<void>;
  onUpdateProjectThumbnail: (
    projectId: string,
    thumbnailUrl: string | undefined,
    preserveUpdatedAt?: boolean
  ) => Promise<void>;
  onPublishTemplate: (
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
  ) => Promise<PublishedTemplate | void>;
  onDeleteTemplate: (templateId: string) => Promise<void>;
  onPreviewTemplate: (template: PublishedTemplate) => Promise<void>;
  onUseTemplate: (template: PublishedTemplate) => Promise<void>;
  onToggleFavoriteTemplate: (templateId: string) => Promise<void>;
  onToggleLikeTemplate: (templateId: string) => Promise<void>;
  onToggleFollowCreator: (creatorHandle: string) => Promise<void>;
  onAddTemplateComment: (templateId: string, text: string) => Promise<void>;
  onOpenTemplateComments?: (templateId: string) => Promise<void>;
  onShareTemplate?: (template: PublishedTemplate) => Promise<void>;
  onReportTemplate: (
    template: PublishedTemplate,
    reason: TemplateReportReason,
    details?: string
  ) => Promise<boolean>;
  onSaveSpace: (space: CloudSpace) => Promise<void>;
  onDeleteSpace: (spaceId: string) => Promise<void>;
  onSyncTemplates: () => Promise<void>;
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
}

export function ProjectHub({
  authUser,
  projects,
  templates,
  ads,
  appSettings,
  creatorProfile,
  preferences,
  tasks,
  isLoadingTasks,
  notifications,
  supportMessages,
  sendingSupportMessage,
  spaces,
  supabaseConfigured,
  isSyncingTemplates,
  isLoading,
  openCreatorApplyRequested,
  onConsumeCreatorApplyRequest,
  openTemplatesTabRequested,
  onConsumeTemplatesTabRequest,
  openManageAccountsRequested,
  onConsumeManageAccountsRequest,
  pendingJoinSpaceInvite,
  onConsumePendingJoinSpaceInvite,
  pendingCreatorDeepLink,
  onConsumePendingCreatorDeepLink,
  onOpenProject,
  onCreateProject,
  onDeleteProject,
  onDuplicateProject,
  onRenameProject,
  onUpdateProjectThumbnail,
  onPublishTemplate,
  onDeleteTemplate,
  onPreviewTemplate,
  onUseTemplate,
  onToggleFavoriteTemplate,
  onToggleLikeTemplate,
  onToggleFollowCreator,
  onAddTemplateComment,
  onOpenTemplateComments,
  onShareTemplate,
  onReportTemplate,
  onSaveSpace,
  onDeleteSpace,
  onSyncTemplates,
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
}: ProjectHubProps) {
  const [activeTab, setActiveTab] = useState<HubTab>('home');
  const [profileTabResetTick, setProfileTabResetTick] = useState(0);
  const [filterMode, setFilterMode] = useState<'all' | 'video' | 'photo'>('all');
  const [projectSort, setProjectSort] = useState<'recent' | 'name' | 'duration'>('recent');
  const [showProjectSearch, setShowProjectSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [adPaused, setAdPaused] = useState(false);
  const [adMuted, setAdMuted] = useState(true);
  const [adVideoReadyId, setAdVideoReadyId] = useState<string | null>(null);
  const [failedAdIds, setFailedAdIds] = useState<Record<string, boolean>>({});
  const adVideoRef = useRef<HTMLVideoElement | null>(null);
  const adProgressBarRef = useRef<HTMLDivElement | null>(null);
  const adProgressValueRef = useRef<number>(0);
  const adTouchStartXRef = useRef<number | null>(null);

  const [showAutoCutModal, setShowAutoCutModal] = useState(false);
  const [showSpaceScreen, setShowSpaceScreen] = useState(false);
  const [showInboxScreen, setShowInboxScreen] = useState(false);
  const [showCreatorAppScreen, setShowCreatorAppScreen] = useState(false);
  const [publishedStudioTemplate, setPublishedStudioTemplate] =
    useState<PublishedTemplate | null>(null);
  const [templateUsePicker, setTemplateUsePicker] =
    useState<PublishedTemplate | null>(null);
  const [templateUsePreview, setTemplateUsePreview] = useState<{
    template: PublishedTemplate;
    files: File[];
  } | null>(null);
  const [visitorCreator, setVisitorCreator] = useState<{
    handle: string;
    name?: string;
    avatarUrl?: string;
    creatorId?: string;
  } | null>(null);
  const [visitorPublicSnapshot, setVisitorPublicSnapshot] =
    useState<PublicCreatorSnapshot | null>(null);
  const [profileViewRequest, setProfileViewRequest] = useState<
    'analytics' | 'settings' | 'growth' | 'manage-accounts' | null
  >(null);

  useEffect(() => {
    if (!visitorCreator) {
      setVisitorPublicSnapshot(null);
      return;
    }
    let active = true;
    setVisitorPublicSnapshot(null);
    void fetchPublicCreatorSnapshot(
      visitorCreator.creatorId,
      visitorCreator.handle
    ).then((snap) => {
      if (active) setVisitorPublicSnapshot(snap);
    });
    return () => {
      active = false;
    };
  }, [visitorCreator]);

  const [projectMenuTarget, setProjectMenuTarget] = useState<VoomcutProject | null>(null);
  const [renameProjectTarget, setRenameProjectTarget] = useState<VoomcutProject | null>(null);
  const [renameProjectValue, setRenameProjectValue] = useState('');
  const [moveToSpaceProject, setMoveToSpaceProject] = useState<VoomcutProject | null>(null);

  useEffect(() => {
    if (openCreatorApplyRequested) {
      setShowCreatorAppScreen(true);
      onConsumeCreatorApplyRequest?.();
    }
  }, [openCreatorApplyRequested, onConsumeCreatorApplyRequest]);

  useEffect(() => {
    if (openTemplatesTabRequested) {
      setActiveTab('templates');
      onConsumeTemplatesTabRequest?.();
    }
  }, [openTemplatesTabRequested, onConsumeTemplatesTabRequest]);

  useEffect(() => {
    if (openManageAccountsRequested) {
      setActiveTab('profile');
      setProfileViewRequest('manage-accounts');
      onConsumeManageAccountsRequest?.();
    }
  }, [openManageAccountsRequested, onConsumeManageAccountsRequest]);

  useEffect(() => {
    if (pendingJoinSpaceInvite?.code) {
      setShowSpaceScreen(true);
    }
  }, [pendingJoinSpaceInvite]);

  useEffect(() => {
    if (pendingCreatorDeepLink) {
      setVisitorCreator({handle: pendingCreatorDeepLink});
      onConsumePendingCreatorDeepLink?.();
    }
  }, [pendingCreatorDeepLink, onConsumePendingCreatorDeepLink]);

  const [showPublishModal, setShowPublishModal] = useState(false);
  const [pubProjectId, setPubProjectId] = useState('');
  const [publishedToast, setPublishedToast] = useState<string | null>(null);
  const emptyMediaCacheRef = useRef(new Map());

  const [thumbModalProject, setThumbModalProject] =
    useState<VoomcutProject | null>(null);
  const [thumbDraftUrl, setThumbDraftUrl] = useState<string | undefined>(
    undefined
  );
  const [thumbBusy, setThumbBusy] = useState(false);
  const [thumbError, setThumbError] = useState<string | null>(null);
  const thumbUploadRef = useRef<HTMLInputElement>(null);
  const autoThumbAttemptedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (isLoading || projects.length === 0) return;
    const candidates = projects.filter(
      (p) => !p.thumbnailUrl && !autoThumbAttemptedRef.current.has(p.id)
    );
    if (candidates.length === 0) return;

    let active = true;
    void (async () => {
      for (const proj of candidates) {
        if (!active) return;
        autoThumbAttemptedRef.current.add(proj.id);
        try {
          const generated = await generateProjectThumbnailDataUrl(proj, 'auto');
          if (active && generated) {
            await onUpdateProjectThumbnail(proj.id, generated, true);
          }
        } catch {
          // Ignore individual auto-thumbnail failures
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [isLoading, projects, onUpdateProjectThumbnail]);

  const handleOpenThumbnailModal = (project: VoomcutProject) => {
    const currentPreview =
      project.thumbnailUrl ||
      project.mediaLibrary.find((m) => m.thumbnailUrl || m.presetUrl)
        ?.thumbnailUrl ||
      project.mediaLibrary.find((m) => m.presetUrl)?.presetUrl;
    setThumbModalProject(project);
    setThumbDraftUrl(currentPreview);
    setThumbError(null);
  };

  const handleGenerateCoverTheme = async (theme: ProjectCoverTheme) => {
    if (!thumbModalProject) return;
    setThumbBusy(true);
    setThumbError(null);
    try {
      const nextUrl = await generateProjectThumbnailDataUrl(
        thumbModalProject,
        theme
      );
      if (nextUrl) {
        setThumbDraftUrl(nextUrl);
      }
    } catch (err) {
      setThumbError(
        err instanceof Error ? err.message : 'Failed to generate cover.'
      );
    } finally {
      setThumbBusy(false);
    }
  };

  const handleUploadCustomThumbnail = async (file: File) => {
    setThumbBusy(true);
    setThumbError(null);
    try {
      const dataUrl = await resizeUploadedThumbnailFile(file);
      setThumbDraftUrl(dataUrl);
    } catch (err) {
      setThumbError(
        err instanceof Error ? err.message : 'Could not load image file.'
      );
    } finally {
      setThumbBusy(false);
    }
  };

  const handleSaveProjectCover = async () => {
    if (!thumbModalProject) return;
    setThumbBusy(true);
    try {
      let finalUrl = thumbDraftUrl;
      if (!finalUrl) {
        finalUrl = await generateProjectThumbnailDataUrl(
          thumbModalProject,
          'auto'
        );
      }
      await onUpdateProjectThumbnail(thumbModalProject.id, finalUrl, false);
      const savedName = thumbModalProject.name;
      setThumbModalProject(null);
      setPublishedToast(`Updated thumbnail for "${savedName}"`);
      setTimeout(() => setPublishedToast(null), 2400);
    } finally {
      setThumbBusy(false);
    }
  };

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const adSlides = useMemo<VoomcutAdSlide[]>(() => {
    const mappedRemote: VoomcutAdSlide[] = ads.map((ad, idx) => ({
      ...ad,
      mediaType: ad.mediaUrl ? ad.mediaType : 'video',
      mediaUrl:
        ad.mediaUrl || FALLBACK_AD_VIDEOS[idx % FALLBACK_AD_VIDEOS.length],
      accentShift: ACCENT_SHIFTS[idx % ACCENT_SHIFTS.length],
    }));
    const existingIds = new Set(mappedRemote.map((a) => a.id));
    const builtIn = DEFAULT_VOOMCUT_ADS.filter((a) => !existingIds.has(a.id));
    return [...mappedRemote, ...builtIn];
  }, [ads]);

  const safeSlideIndex =
    adSlides.length > 0 ? activeSlideIndex % adSlides.length : 0;
  const displayedAd = adSlides[safeSlideIndex] ?? DEFAULT_VOOMCUT_ADS[0];

  const isDisplayedAdVideo =
    displayedAd.mediaType === 'video' &&
    Boolean(displayedAd.mediaUrl) &&
    !failedAdIds[displayedAd.id];

  const nextSlideIndex =
    adSlides.length > 1 ? (safeSlideIndex + 1) % adSlides.length : safeSlideIndex;
  const nextAd = adSlides[nextSlideIndex];
  const isNextAdVideo =
    nextSlideIndex !== safeSlideIndex &&
    nextAd?.mediaType === 'video' &&
    Boolean(nextAd.mediaUrl) &&
    !failedAdIds[nextAd.id];

  // Reset progress bar cleanly when switching to a different ad slide
  useEffect(() => {
    adProgressValueRef.current = 0;
    if (adProgressBarRef.current) {
      adProgressBarRef.current.style.width = '0%';
    }
    if (isDisplayedAdVideo && adVideoRef.current) {
      adVideoRef.current.currentTime = 0;
    }
  }, [safeSlideIndex, isDisplayedAdVideo]);

  // Buttery 60fps requestAnimationFrame playback & auto-advance loop (zero React re-renders per frame)
  useEffect(() => {
    if (activeTab !== 'home' || adSlides.length <= 1) return;
    if (adPaused) {
      adVideoRef.current?.pause();
      return;
    }

    let rafId = 0;
    let cancelled = false;

    if (isDisplayedAdVideo) {
      const vid = adVideoRef.current;
      if (vid) {
        vid.muted = adMuted;
        void vid.play().catch(() => {
          // Ignore autoplay promise rejections when backgrounded
        });
      }

      const tickVideo = () => {
        if (cancelled) return;
        const el = adVideoRef.current;
        if (el && el.duration && Number.isFinite(el.duration) && el.duration > 0) {
          const pct = Math.min(100, (el.currentTime / el.duration) * 100);
          adProgressValueRef.current = pct;
          if (adProgressBarRef.current) {
            adProgressBarRef.current.style.width = `${pct.toFixed(2)}%`;
          }
        }
        rafId = window.requestAnimationFrame(tickVideo);
      };
      rafId = window.requestAnimationFrame(tickVideo);

      const stallTimer = window.setTimeout(() => {
        setActiveSlideIndex((prev) => (prev + 1) % adSlides.length);
      }, 15000);

      return () => {
        cancelled = true;
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(stallTimer);
      };
    }

    // Smooth fallback pacing for image/unavailable video ads (6s reel)
    const startPct = adProgressValueRef.current;
    const start = performance.now();
    const durationMs = Math.max(800, 6000 * (1 - startPct / 100));

    const tickFallback = (now: number) => {
      if (cancelled) return;
      const pct = Math.min(
        100,
        startPct + ((now - start) / durationMs) * (100 - startPct)
      );
      adProgressValueRef.current = pct;
      if (adProgressBarRef.current) {
        adProgressBarRef.current.style.width = `${pct.toFixed(2)}%`;
      }
      if (pct >= 100) {
        setActiveSlideIndex((prev) => (prev + 1) % adSlides.length);
        return;
      }
      rafId = window.requestAnimationFrame(tickFallback);
    };
    rafId = window.requestAnimationFrame(tickFallback);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [activeTab, safeSlideIndex, adSlides.length, adPaused, isDisplayedAdVideo]);

  // Keep mute state synced seamlessly without restarting video
  useEffect(() => {
    if (adVideoRef.current) {
      adVideoRef.current.muted = adMuted;
    }
  }, [adMuted]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = projects.filter((proj) => {
      if (filterMode !== 'all' && proj.mode !== filterMode) return false;
      if (q && !proj.name.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...filtered].sort((a, b) => {
      if (projectSort === 'name') {
        return a.name.localeCompare(b.name);
      }
      if (projectSort === 'duration') {
        return getProjectDuration(b.clips) - getProjectDuration(a.clips);
      }
      return b.updatedAt - a.updatedAt;
    });
  }, [projects, filterMode, searchQuery, projectSort]);

  const handleConfirmRenameProject = async () => {
    if (!renameProjectTarget) return;
    const trimmed = renameProjectValue.trim();
    if (!trimmed) return;
    await onRenameProject(renameProjectTarget.id, trimmed);
    setRenameProjectTarget(null);
    setRenameProjectValue('');
    setPublishedToast(`Renamed project to "${trimmed}"`);
    setTimeout(() => setPublishedToast(null), 2400);
  };

  const handleMoveProjectToSpace = async (targetSpace: CloudSpace) => {
    if (!moveToSpaceProject) return;
    const snapshot = structuredClone(moveToSpaceProject);
    let sizeBytes = 24_000;
    try {
      sizeBytes = Math.max(12_000, new Blob([JSON.stringify(snapshot)]).size);
    } catch {
      sizeBytes = 24_000;
    }
    const now = Date.now();
    const draftItem: CloudSpaceItem = {
      id: generateId('drf'),
      spaceId: targetSpace.id,
      folderId: null,
      kind: 'draft',
      name: snapshot.name || 'Untitled Project',
      thumbnailUrl: snapshot.thumbnailUrl,
      sizeBytes,
      projectSnapshot: snapshot,
      addedByHandle: creatorProfile.handle,
      createdAt: now,
      updatedAt: now,
    };
    await onSaveSpace({
      ...targetSpace,
      items: [draftItem, ...targetSpace.items],
    });
    setMoveToSpaceProject(null);
    setPublishedToast(`Saved "${draftItem.name}" to ${targetSpace.name}`);
    setTimeout(() => setPublishedToast(null), 2600);
  };

  const [isImportingGallery, setIsImportingGallery] = useState(false);
  const [galleryCancelPrompt, setGalleryCancelPrompt] = useState<{
    mode: 'video' | 'photo';
    aspectRatio: AspectRatio;
    drawerTab?: AssetDrawerTab;
  } | null>(null);

  const [hubMediaPicker, setHubMediaPicker] = useState<{
    mode: 'video' | 'photo';
    aspectRatio: AspectRatio;
    drawerTab?: AssetDrawerTab;
    title: string;
  } | null>(null);

  const startGalleryFirstProject = (
    mode: 'video' | 'photo',
    aspectRatio: AspectRatio,
    drawerTab?: AssetDrawerTab
  ) => {
    setGalleryCancelPrompt(null);
    setHubMediaPicker({
      mode,
      aspectRatio,
      drawerTab,
      title:
        drawerTab === 'ai'
          ? 'Auto Cut · Select Clips'
          : mode === 'photo'
            ? 'Photo Studio'
            : 'New Video',
    });
  };

  const handleConfirmHubMediaFiles = async (
    files: File[],
    config: {
      mode: 'video' | 'photo';
      aspectRatio: AspectRatio;
      drawerTab?: AssetDrawerTab;
    }
  ) => {
    try {
      setIsImportingGallery(true);
      const built = await buildProjectFromMediaFiles(files, {
        mode: config.mode,
        aspectRatio: config.aspectRatio,
        addDefaultEnding: preferences.addDefaultEnding,
      });
      onCreateProject(built, config.drawerTab);
    } catch {
      setPublishedToast('network unstable please try again later');
      setTimeout(() => setPublishedToast(null), 2800);
    } finally {
      setIsImportingGallery(false);
    }
  };

  const handleNewVideo = (aspectRatio: AspectRatio = '9:16') => {
    void startGalleryFirstProject('video', aspectRatio);
  };

  const handleNewPhoto = (aspectRatio: AspectRatio = '4:5') => {
    void startGalleryFirstProject('photo', aspectRatio);
  };

  const handleTryAiTool = () => {
    if (!appSettings.aiToolsEnabled) {
      setPublishedToast('Voomcut AI tools are currently paused by admin.');
      setTimeout(() => setPublishedToast(null), 2600);
      return;
    }
    const latestVideo = projects.find((p) => p.mode === 'video') ?? projects[0];
    if (latestVideo) {
      onOpenProject(latestVideo, 'ai');
    } else {
      onCreateProject(
        createBlankVideoProject(
          '9:16',
          'Voomcut AI Edit',
          preferences.addDefaultEnding
        ),
        'ai'
      );
    }
  };

  const handleAdAction = (ad: VoomcutAdSlide) => {
    if (
      ad.id === 'voomcut-creator-paid' ||
      ad.id === 'voomcut-creator-apply'
    ) {
      setShowCreatorAppScreen(true);
      return;
    }
    if (ad.id === 'voomcut-ai-vectors') {
      setActiveTab('templates');
      return;
    }
    if (ad.id === 'voomcut-photo-studio') {
      handleNewPhoto('4:5');
      return;
    }
    if (ad.id === 'voomcut-autocut-beats') {
      setShowAutoCutModal(true);
      return;
    }
    if (ad.id === 'voomcut-space-cloud') {
      setShowSpaceScreen(true);
      return;
    }
    if (ad.id === 'voomcut-timeline-pro' || ad.id === 'voomcut-ai-fighting') {
      const latestVideo = projects.find((p) => p.mode === 'video') ?? projects[0];
      if (latestVideo) {
        onOpenProject(latestVideo);
      } else {
        handleNewVideo('9:16');
      }
      return;
    }
    handleTryAiTool();
  };

  const handleRequestPublishTemplate = (project?: VoomcutProject) => {
    const target = project ?? projects[0];
    setPubProjectId(target?.id ?? '');
    setShowPublishModal(true);
  };

  return (
    <div
      className={`relative h-[100dvh] flex flex-col overflow-hidden pt-[env(safe-area-inset-top,0px)] ${
        activeTab === 'templates'
          ? 'bg-[#0B0B0F] text-white'
          : 'bg-white text-[#111118]'
      }`}
    >
      {activeTab === 'home' && <HomeSilkBackdrop />}

      {/* Home Floating Header over Silk Wave OR Standard Projects Header */}
      {activeTab === 'home' ? (
        <header className="relative z-20 shrink-0 px-4 sm:px-6 py-2 max-w-2xl w-full mx-auto flex items-center justify-between">
          <HomeClapperLogoMark size={36} />
          <button
            type="button"
            onClick={() => {
              setShowInboxScreen(true);
              onMarkNotificationsRead();
            }}
            aria-label="Notifications & Inbox"
            className="relative w-9 h-9 rounded-full bg-white shadow-[0_5px_14px_rgba(219,39,119,0.22)] border border-white flex items-center justify-center text-[#111118] hover:scale-105 active:scale-95 transition-transform cursor-pointer touch-manipulation"
          >
            <Bell className="w-4 h-4 stroke-[2]" />
            <span
              className={`absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
                unreadNotifications > 0 ? 'bg-[#FF1E8A]' : 'bg-[#FF1E8A]/85'
              }`}
            />
          </button>
        </header>
      ) : activeTab === 'projects' ? (
        <header className="relative shrink-0 h-14 border-b border-[#FBCFE8] bg-white/95 backdrop-blur-md z-20">
          <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
            <VoomcutLogo size={32} />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowInboxScreen(true);
                  onMarkNotificationsRead();
                }}
                aria-label="Notifications & Inbox"
                className="relative w-8 h-8 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] flex items-center justify-center text-[#9D174D] hover:text-[#FF2E93] cursor-pointer touch-manipulation"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#FF2E93]" />
                )}
              </button>
              <PWAInstallButton />
            </div>
          </div>
        </header>
      ) : null}

      {/* Main Content Area */}
      <main
        className={`relative flex-1 min-h-0 flex flex-col overflow-hidden ${
          activeTab === 'home' ? 'bg-transparent z-10' : 'bg-white'
        }`}
      >
        {publishedToast && (
          <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-40 max-w-[92vw] rounded-xl bg-white/95 backdrop-blur-md border border-[#FF2E93]/45 px-3.5 py-2 flex items-center gap-2 text-xs text-[#831843] font-medium shadow-xl shadow-[#FF2E93]/15">
            <Check className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
            <span className="truncate">{publishedToast}</span>
          </div>
        )}
        {isImportingGallery && (
          <div className="absolute inset-0 z-50 bg-[#831843]/40 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="rounded-2xl bg-white border border-[#FBCFE8] px-4 py-3 flex items-center gap-2.5 shadow-2xl">
              <span className="w-4 h-4 rounded-full border-2 border-[#FF2E93] border-t-transparent animate-spin shrink-0" />
              <span className="text-xs font-semibold text-[#831843]">
                Loading media onto Voomcut timeline...
              </span>
            </div>
          </div>
        )}
        {galleryCancelPrompt && (
          <div className="fixed bottom-[76px] inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-50 sm:w-full sm:max-w-md rounded-2xl bg-white/95 backdrop-blur-md border border-[#F9A8D4] px-3 py-2.5 flex items-center justify-between gap-2 shadow-xl shadow-[#FF2E93]/15">
            <span className="text-xs text-[#9D174D] font-medium truncate">
              No media selected
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  void startGalleryFirstProject(
                    galleryCancelPrompt.mode,
                    galleryCancelPrompt.aspectRatio,
                    galleryCancelPrompt.drawerTab
                  )
                }
                className="h-8 px-3 rounded-xl voomcut-gradient text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Pick from Gallery
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = galleryCancelPrompt;
                  setGalleryCancelPrompt(null);
                  if (target.mode === 'photo') {
                    onCreateProject(
                      createPhotoStudioProject(target.aspectRatio),
                      target.drawerTab
                    );
                  } else {
                    onCreateProject(
                      createBlankVideoProject(
                        target.aspectRatio,
                        undefined,
                        preferences.addDefaultEnding
                      ),
                      target.drawerTab
                    );
                  }
                }}
                className="h-8 px-2.5 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] text-[11px] font-medium text-[#831843] cursor-pointer whitespace-nowrap"
              >
                Blank
              </button>
              <button
                type="button"
                onClick={() => setGalleryCancelPrompt(null)}
                aria-label="Dismiss"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#FF2E93] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
        {activeTab === 'home' && (
          <div className="flex-1 min-h-0 max-w-2xl w-full mx-auto px-3.5 sm:px-5 pt-1 pb-20 flex flex-col overflow-y-auto no-scrollbar">
            {/* 1. Real Auto-Playing Video Ad Showcase + Interactive Reel Controls */}
            <div className="shrink-0">
              <section
                aria-label="Voomcut AI Video Ads Showcase"
                onTouchStart={(e) => {
                  adTouchStartXRef.current = e.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  const startX = adTouchStartXRef.current;
                  adTouchStartXRef.current = null;
                  if (startX === null) return;
                  const delta = (e.changedTouches[0]?.clientX ?? startX) - startX;
                  if (Math.abs(delta) < 36) return;
                  setActiveSlideIndex((prev) =>
                    delta < 0
                      ? (prev + 1) % Math.max(1, adSlides.length)
                      : (prev - 1 + Math.max(1, adSlides.length)) %
                        Math.max(1, adSlides.length)
                  );
                }}
                className="relative rounded-[20px] bg-[#180C16] border border-white/90 overflow-hidden shadow-[0_10px_24px_rgba(255,30,138,0.16)] h-[156px] sm:h-[188px] flex flex-col justify-end select-none"
              >
                {/* Fallback animated studio illustration behind video */}
                <HeroBeatSyncVisual />

                {/* Real auto-playing ad video / image media with smooth fade-in */}
                {isDisplayedAdVideo ? (
                  <video
                    key={displayedAd.id}
                    ref={adVideoRef}
                    src={displayedAd.mediaUrl}
                    autoPlay
                    muted={adMuted}
                    playsInline
                    preload="auto"
                    onLoadedData={() => setAdVideoReadyId(displayedAd.id)}
                    onCanPlay={() => setAdVideoReadyId(displayedAd.id)}
                    onEnded={() =>
                      setActiveSlideIndex((prev) => (prev + 1) % adSlides.length)
                    }
                    onError={() =>
                      setFailedAdIds((prev) => ({
                        ...prev,
                        [displayedAd.id]: true,
                      }))
                    }
                    className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500 ease-out ${
                      adVideoReadyId === displayedAd.id ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                ) : displayedAd.mediaType === 'image' && displayedAd.mediaUrl ? (
                  <img
                    key={displayedAd.id}
                    src={displayedAd.mediaUrl}
                    alt={displayedAd.headline}
                    className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500"
                  />
                ) : null}

                {/* Silent background preloader for instant, stutter-free next ad transition */}
                {isNextAdVideo && (
                  <video
                    key={`preload-${nextAd.id}`}
                    src={nextAd.mediaUrl}
                    muted
                    playsInline
                    preload="auto"
                    aria-hidden="true"
                    className="hidden"
                  />
                )}

                {/* Subtle bottom-only scrim so center video/heart art stays 100% clear & vibrant */}
                <div
                  className="absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-t from-[#130812]/88 via-[#130812]/38 to-transparent pointer-events-none"
                  aria-hidden="true"
                />

                {/* Top-Right Tiny Frosted Ad Controls: Counter, Mute, Pause/Play */}
                <div className="absolute top-2 right-2 z-20 flex items-center gap-1">
                  <span className="h-5 px-1.5 rounded-full bg-black/45 backdrop-blur-md border border-white/25 text-[8.5px] font-mono-tabular font-bold text-white inline-flex items-center">
                    {safeSlideIndex + 1}/{adSlides.length}
                  </span>
                  {isDisplayedAdVideo && (
                    <button
                      type="button"
                      onClick={() => setAdMuted((m) => !m)}
                      aria-label={adMuted ? 'Unmute ad video' : 'Mute ad video'}
                      className="w-5 h-5 rounded-full bg-black/45 backdrop-blur-md border border-white/25 text-white hover:bg-black/65 flex items-center justify-center cursor-pointer touch-manipulation transition-colors"
                    >
                      {adMuted ? (
                        <VolumeX className="w-2.5 h-2.5" />
                      ) : (
                        <Volume2 className="w-2.5 h-2.5 text-[#FF7CC2]" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setAdPaused((p) => !p)}
                    aria-label={adPaused ? 'Play ad reel' : 'Pause ad reel'}
                    className="w-5 h-5 rounded-full bg-black/45 backdrop-blur-md border border-white/25 text-white hover:bg-black/65 flex items-center justify-center cursor-pointer touch-manipulation transition-colors"
                  >
                    {adPaused ? (
                      <Play className="w-2.5 h-2.5 fill-[#FF7CC2] text-[#FF7CC2] ml-0.5" />
                    ) : (
                      <Pause className="w-2.5 h-2.5" />
                    )}
                  </button>
                </div>

                {/* Compact Bottom-Anchored Ad Copy + Sleek Right CTA (keeps center art completely clear) */}
                <div className="relative z-10 px-3 pb-3 pt-8 flex items-end justify-between gap-2.5">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FF1E8A]/95 text-white text-[8.5px] font-bold shadow-xs max-w-full">
                      <span
                        className="w-0 h-0 border-y-[3px] border-y-transparent border-l-[4.5px] border-l-white shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">{displayedAd.badge}</span>
                    </div>

                    <h1 className="text-[13px] sm:text-[15px] font-extrabold tracking-tight text-white leading-tight truncate drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]">
                      {displayedAd.headline}
                    </h1>

                    <p className="text-[9.5px] sm:text-[10.5px] text-white/90 leading-snug line-clamp-1 font-medium drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]">
                      {displayedAd.description}
                    </p>
                  </div>

                  <div className="shrink-0">
                    {displayedAd.ctaUrl ? (
                      <a
                        href={displayedAd.ctaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-white/95 text-[#FF1E8A] text-[10px] font-bold shadow-md border border-[#FBCFE8]/80 hover:scale-[1.03] active:scale-[0.97] transition-transform whitespace-nowrap"
                      >
                        <Rocket className="w-2.5 h-2.5 shrink-0" />
                        <span>{displayedAd.ctaLabel}</span>
                        <ChevronRight className="w-2.5 h-2.5 shrink-0" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleAdAction(displayedAd)}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-white/95 text-[#FF1E8A] text-[10px] font-bold shadow-md border border-[#FBCFE8]/80 hover:scale-[1.03] active:scale-[0.97] transition-transform whitespace-nowrap cursor-pointer touch-manipulation"
                      >
                        <Rocket className="w-2.5 h-2.5 shrink-0" />
                        <span>{displayedAd.ctaLabel}</span>
                        <ChevronRight className="w-2.5 h-2.5 shrink-0" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Silky 60fps Live Playback Progress Bar at Bottom Edge */}
                <div className="absolute inset-x-0 bottom-0 z-20 h-[3px] bg-white/30">
                  <div
                    ref={adProgressBarRef}
                    className="h-full bg-gradient-to-r from-[#FF65B8] to-[#FF1E8A] will-change-[width]"
                    style={{width: '0%'}}
                  />
                </div>
              </section>

              {/* Compact Reel Controls + Pagination Dots below Hero Video Ad */}
              <div
                className="my-2 flex items-center justify-center gap-2"
                role="tablist"
                aria-label="Featured video ads"
              >
                <button
                  type="button"
                  onClick={() =>
                    setActiveSlideIndex(
                      (prev) =>
                        (prev - 1 + Math.max(1, adSlides.length)) %
                        Math.max(1, adSlides.length)
                    )
                  }
                  aria-label="Previous ad"
                  className="w-5 h-5 rounded-full bg-white/90 border border-[#FBCFE8] text-[#9D174D] hover:text-[#FF1E8A] flex items-center justify-center cursor-pointer touch-manipulation"
                >
                  <ChevronLeft className="w-3 h-3" />
                </button>
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-[72%]">
                  {adSlides.map((slide, idx) => {
                    const isActive = idx === safeSlideIndex;
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        aria-label={`Play ad ${idx + 1}: ${slide.badge}`}
                        onClick={() => setActiveSlideIndex(idx)}
                        className={`h-1.5 rounded-full transition-all duration-200 cursor-pointer shrink-0 ${
                          isActive
                            ? 'w-5 bg-[#FF1E8A]'
                            : 'w-1.5 bg-[#F7D7E7] hover:bg-[#F4A6CA]'
                        }`}
                      />
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setActiveSlideIndex(
                      (prev) => (prev + 1) % Math.max(1, adSlides.length)
                    )
                  }
                  aria-label="Next ad"
                  className="w-5 h-5 rounded-full bg-white/90 border border-[#FBCFE8] text-[#9D174D] hover:text-[#FF1E8A] flex items-center justify-center cursor-pointer touch-manipulation"
                >
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* 2. Compact Illustrated 2x2 Quick Studio Action Cards */}
            <section
              aria-label="Quick Studio Actions"
              className="grid grid-cols-2 gap-3 shrink-0"
            >
              {/* Row 1, Left: New Video */}
              <button
                type="button"
                onClick={() => handleNewVideo('9:16')}
                className="group relative overflow-hidden h-[152px] sm:h-[164px] rounded-[20px] p-3 sm:p-3.5 flex flex-col justify-between text-left shadow-[0_8px_20px_rgba(17,17,24,0.09)] hover:shadow-[0_12px_24px_rgba(255,30,138,0.2)] active:scale-[0.98] transition-all duration-150 cursor-pointer touch-manipulation border border-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF1E8A]"
              >
                <CardIllustrationNewVideo />
                <div
                  className="absolute inset-x-0 bottom-0 h-[46%] bg-gradient-to-t from-white/65 via-white/25 to-transparent pointer-events-none"
                  aria-hidden="true"
                />
                <div className="relative z-10 flex justify-end w-full">
                  <span className="px-2 py-0.5 rounded-full bg-[#FF1E8A] text-white text-[9.5px] font-bold shadow-sm leading-none">
                    4k
                  </span>
                </div>
                <div className="relative z-10 flex items-end justify-between gap-2 w-full">
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] sm:text-[15px] font-bold text-[#111118] leading-tight truncate">
                      New Video
                    </div>
                    <div className="text-[10px] sm:text-[10.5px] font-medium text-[#1F2937] leading-snug mt-0.5 truncate">
                      Multi-track timeline editing
                    </div>
                  </div>
                  <span className="w-7 h-7 rounded-full bg-white text-[#111118] shadow-md flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
                    <ArrowRight className="w-3.5 h-3.5 stroke-[2.2]" />
                  </span>
                </div>
              </button>

              {/* Row 1, Right: Photo Studio */}
              <button
                type="button"
                onClick={() => handleNewPhoto('4:5')}
                className="group relative overflow-hidden h-[152px] sm:h-[164px] rounded-[20px] p-3 sm:p-3.5 flex flex-col justify-between text-left shadow-[0_8px_20px_rgba(17,17,24,0.09)] hover:shadow-[0_12px_24px_rgba(124,123,255,0.2)] active:scale-[0.98] transition-all duration-150 cursor-pointer touch-manipulation border border-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF1E8A]"
              >
                <CardIllustrationPhotoStudio />
                <div
                  className="absolute inset-x-0 bottom-0 h-[46%] bg-gradient-to-t from-white/65 via-white/25 to-transparent pointer-events-none"
                  aria-hidden="true"
                />
                <div className="relative z-10 flex justify-end w-full">
                  <span className="px-2 py-0.5 rounded-full bg-[#FF1E8A] text-white text-[9.5px] font-bold shadow-sm leading-none">
                    RAW
                  </span>
                </div>
                <div className="relative z-10 flex items-end justify-between gap-2 w-full">
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] sm:text-[15px] font-bold text-[#111118] leading-tight truncate">
                      Photo Studio
                    </div>
                    <div className="text-[10px] sm:text-[10.5px] font-medium text-[#1F2937] leading-snug mt-0.5 truncate">
                      Color grade &amp; AI retouch
                    </div>
                  </div>
                  <span className="w-7 h-7 rounded-full bg-white text-[#111118] shadow-md flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
                    <ArrowRight className="w-3.5 h-3.5 stroke-[2.2]" />
                  </span>
                </div>
              </button>

              {/* Row 2, Left: Auto Cut */}
              <button
                type="button"
                onClick={() => setShowAutoCutModal(true)}
                className="group relative overflow-hidden h-[152px] sm:h-[164px] rounded-[20px] p-3 sm:p-3.5 flex flex-col justify-between text-left shadow-[0_8px_20px_rgba(17,17,24,0.09)] hover:shadow-[0_12px_24px_rgba(18,179,78,0.2)] active:scale-[0.98] transition-all duration-150 cursor-pointer touch-manipulation border border-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF1E8A]"
              >
                <CardIllustrationAutoCut />
                <div
                  className="absolute inset-x-0 bottom-0 h-[46%] bg-gradient-to-t from-white/65 via-white/25 to-transparent pointer-events-none"
                  aria-hidden="true"
                />
                <div className="relative z-10 flex justify-end w-full">
                  <span className="px-2 py-0.5 rounded-full bg-[#FF1E8A] text-white text-[9.5px] font-bold shadow-sm leading-none">
                    AI
                  </span>
                </div>
                <div className="relative z-10 flex items-end justify-between gap-2 w-full">
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] sm:text-[15px] font-bold text-[#111118] leading-tight truncate">
                      Auto Cut
                    </div>
                    <div className="text-[10px] sm:text-[10.5px] font-medium text-[#1F2937] leading-snug mt-0.5 truncate">
                      Smart beat &amp; silence cut
                    </div>
                  </div>
                  <span className="w-7 h-7 rounded-full bg-white text-[#111118] shadow-md flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
                    <ArrowRight className="w-3.5 h-3.5 stroke-[2.2]" />
                  </span>
                </div>
              </button>

              {/* Row 2, Right: Space Cloud Workspace */}
              <button
                type="button"
                onClick={() => setShowSpaceScreen(true)}
                className="group relative overflow-hidden h-[152px] sm:h-[164px] rounded-[20px] p-3 sm:p-3.5 flex flex-col justify-between text-left shadow-[0_8px_20px_rgba(17,17,24,0.09)] hover:shadow-[0_12px_24px_rgba(255,150,26,0.2)] active:scale-[0.98] transition-all duration-150 cursor-pointer touch-manipulation border border-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF1E8A]"
              >
                <CardIllustrationSpace />
                <div
                  className="absolute inset-x-0 bottom-0 h-[46%] bg-gradient-to-t from-white/65 via-white/25 to-transparent pointer-events-none"
                  aria-hidden="true"
                />
                <div className="relative z-10 flex justify-end w-full">
                  <span className="px-2 py-0.5 rounded-full bg-[#FF1E8A] text-white text-[9.5px] font-bold shadow-sm leading-none">
                    Cloud
                  </span>
                </div>
                <div className="relative z-10 flex items-end justify-between gap-2 w-full">
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] sm:text-[15px] font-bold text-[#111118] leading-tight truncate">
                      Space
                    </div>
                    <div className="text-[10px] sm:text-[10.5px] font-medium text-[#1F2937] leading-snug mt-0.5 truncate">
                      Cloud drafts &amp; team work
                    </div>
                  </div>
                  <span className="w-7 h-7 rounded-full bg-white text-[#111118] shadow-md flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
                    <ArrowRight className="w-3.5 h-3.5 stroke-[2.2]" />
                  </span>
                </div>
              </button>
            </section>
          </div>
        )}

        {/* Projects Tab View (Clean Voomcut Project List Layout) */}
        {activeTab === 'projects' && (
          <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll pb-20">
            <div className="max-w-3xl mx-auto px-3.5 sm:px-6 py-3 sm:py-4 space-y-3.5">
              {/* Top Quick Actions: Wide (+) New Video on left + Photo Studio on right */}
              <div className="grid grid-cols-[1.65fr_1fr] gap-2.5">
                <button
                  type="button"
                  onClick={() => handleNewVideo('9:16')}
                  className="h-12 sm:h-13 rounded-2xl voomcut-gradient text-white font-semibold flex items-center justify-center gap-2 shadow-lg shadow-[#FF2E93]/25 hover:opacity-95 active:scale-[0.98] transition-transform cursor-pointer touch-manipulation"
                >
                  <Plus className="w-5 h-5 stroke-[2.5]" />
                  <span className="text-sm font-bold">New project</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleNewPhoto('4:5')}
                  className="h-12 sm:h-13 rounded-2xl bg-[#FFF5FA] border border-[#F9A8D4] hover:border-[#FF2E93] text-[#831843] font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer touch-manipulation"
                >
                  <ImageIcon className="w-4 h-4 text-[#FF2E93]" />
                  <span className="text-xs sm:text-sm font-semibold">Photo Studio</span>
                </button>
              </div>

              {/* Section Header: Left-aligned Projects + Space cloud pill, Manage / Sort on right */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-2 min-w-0">
                  <h1 className="text-base sm:text-lg font-bold text-[#831843]">
                    Projects
                  </h1>
                  <button
                    type="button"
                    onClick={() => setShowSpaceScreen(true)}
                    className="h-7 px-2.5 rounded-full bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] text-[11px] font-semibold text-[#831843] inline-flex items-center gap-1 cursor-pointer touch-manipulation shrink-0"
                  >
                    <Cloud className="w-3 h-3 text-[#FF2E93]" />
                    <span>Space</span>
                    <ChevronRight className="w-3 h-3 text-[#BE185D]" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setFilterMode((prev) =>
                        prev === 'all' ? 'video' : prev === 'video' ? 'photo' : 'all'
                      )
                    }
                    title="Filter projects"
                    className="h-7 px-2.5 rounded-full bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] text-[10.5px] font-semibold text-[#9D174D] hover:text-[#831843] capitalize cursor-pointer"
                  >
                    {filterMode === 'all' ? 'All' : filterMode}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setProjectSort((prev) =>
                        prev === 'recent'
                          ? 'name'
                          : prev === 'name'
                            ? 'duration'
                            : 'recent'
                      )
                    }
                    title={`Sort by ${projectSort}`}
                    aria-label={`Sort projects (currently ${projectSort})`}
                    className="h-7 px-2 rounded-full bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] text-[10.5px] font-medium text-[#9D174D] hover:text-[#831843] flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowUpDown className="w-3 h-3 text-[#FF2E93]" />
                    <span className="capitalize">{projectSort}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowProjectSearch((s) => {
                        if (s) setSearchQuery('');
                        return !s;
                      });
                    }}
                    aria-label="Search projects"
                    className={`w-7 h-7 rounded-full border flex items-center justify-center cursor-pointer ${
                      showProjectSearch || searchQuery
                        ? 'bg-[#FFE4F1] border-[#FF2E93] text-[#DB2777]'
                        : 'bg-[#FFF5FA] border-[#FBCFE8] text-[#9D174D] hover:text-[#FF2E93]'
                    }`}
                  >
                    <Search className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Optional Compact Search Input */}
              {(showProjectSearch || searchQuery) && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.blur();
                  }}
                  className="relative"
                >
                  <Search className="w-3.5 h-3.5 text-[#BE185D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    enterKeyHint="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search projects..."
                    className="w-full h-8 pl-8 pr-8 rounded-full bg-[#FFF5FA] border border-[#FBCFE8] focus:border-[#FF2E93] text-xs text-[#831843] placeholder-[#C04A80] focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="w-6 h-6 rounded-full absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center text-[#BE185D] hover:text-[#FF2E93] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </form>
              )}

              {isLoading ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-2.5 flex items-center gap-3 animate-pulse"
                    >
                      <div className="w-14 h-14 rounded-xl bg-[#FFE4F1] shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3.5 bg-[#FBCFE8] rounded w-1/2" />
                        <div className="h-2.5 bg-[#FFE4F1] rounded w-1/3" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredProjects.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#F9A8D4] bg-[#FFF5FA] p-6 sm:p-7 text-center space-y-3">
                  <div className="w-11 h-11 rounded-xl bg-white border border-[#FBCFE8] mx-auto flex items-center justify-center text-[#FF2E93]">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-sm sm:text-base font-semibold text-[#831843]">
                      {projects.length === 0
                        ? 'No projects yet'
                        : 'No matching projects'}
                    </h2>
                    <p className="text-xs text-[#BE185D]">
                      {projects.length === 0
                        ? 'Tap + New project above to import clips or open Photo Studio.'
                        : 'Try clearing your search or switching project filter.'}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 pb-4">
                  {filteredProjects.map((project) => {
                    const duration = getProjectDuration(project.clips);
                    const sizeLabel = formatProjectSizeMb(project);
                    const previewImg =
                      project.thumbnailUrl ||
                      project.mediaLibrary.find(
                        (m) => m.thumbnailUrl || m.presetUrl
                      )?.thumbnailUrl ||
                      project.mediaLibrary.find((m) => m.presetUrl)?.presetUrl;

                    return (
                      <article
                        key={project.id}
                        className="group rounded-xl bg-white border border-[#FBCFE8] hover:border-[#FF2E93] px-2.5 py-2 flex items-center gap-3 transition-colors shadow-xs"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenProject(project)}
                          className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E93] rounded-lg"
                        >
                          {/* Compact Rounded Square Thumbnail (~56px × 56px) */}
                          <div className="w-14 h-14 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] overflow-hidden shrink-0 flex items-center justify-center relative">
                            {previewImg ? (
                              <img
                                src={previewImg}
                                alt={project.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : project.mode === 'photo' ? (
                              <ImageIcon className="w-5 h-5 text-[#FF2E93]" />
                            ) : (
                              <Film className="w-5 h-5 text-[#DB2777]" />
                            )}
                          </div>

                          {/* Title + Relative Date · Size · Duration */}
                          <div className="min-w-0 flex-1">
                            <h2 className="text-[13px] sm:text-sm font-semibold text-[#831843] truncate group-hover:text-[#FF2E93] transition-colors">
                              {project.name}
                            </h2>
                            <p className="mt-0.5 text-[11px] text-[#BE185D] font-mono-tabular flex items-center gap-1.5 truncate">
                              <span>{formatRelativeTime(project.updatedAt)}</span>
                              <span aria-hidden="true">·</span>
                              <span>{sizeLabel}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatShortTimecode(duration)}</span>
                            </p>
                          </div>
                        </button>

                        {/* Compact ··· Options Menu */}
                        <button
                          type="button"
                          onClick={() => setProjectMenuTarget(project)}
                          aria-label={`Options for ${project.name}`}
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#FF2E93] hover:bg-[#FFF5FA] shrink-0 cursor-pointer touch-manipulation"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Creator Templates Hub Tab */}
        {activeTab === 'templates' && (
          <div className="flex-1 min-h-0 flex flex-col pb-[calc(56px+env(safe-area-inset-bottom,0px))]">
            <TemplatesHubView
              templates={templates}
              ads={ads}
              creatorProfile={creatorProfile}
              favoriteIds={preferences.favoriteTemplateIds}
              likedIds={preferences.likedTemplateIds}
              followedCreators={preferences.followedCreators ?? []}
              blockedHandles={preferences.blockedUsers.map((u) => u.handle)}
              templateComments={preferences.templateComments ?? {}}
              supabaseConfigured={supabaseConfigured}
              isSyncing={isSyncingTemplates}
              isFeedActive={
                activeTab === 'templates' &&
                !visitorCreator &&
                !showAutoCutModal &&
                !showSpaceScreen &&
                !showInboxScreen &&
                !showCreatorAppScreen &&
                !templateUsePicker &&
                !templateUsePreview
              }
              onSyncTemplates={onSyncTemplates}
              onDeleteTemplate={onDeleteTemplate}
              onPreviewTemplate={onPreviewTemplate}
              onUseTemplate={async (tpl) => {
                setVisitorCreator(null);
                setTemplateUsePicker(tpl);
              }}
              onToggleFavorite={onToggleFavoriteTemplate}
              onToggleLike={onToggleLikeTemplate}
              onToggleFollowCreator={onToggleFollowCreator}
              onAddComment={onAddTemplateComment}
              onOpenComments={onOpenTemplateComments}
              onShareTemplate={onShareTemplate}
              onReportTemplate={onReportTemplate}
              onOpenAutoCut={() => setShowAutoCutModal(true)}
              onTryAiTool={handleTryAiTool}
              onOpenCreatorProfile={(creator) => setVisitorCreator(creator)}
            />
          </div>
        )}

        {/* Profile Screen Tab */}
        {activeTab === 'profile' && (
          <ProfileView
            authUser={authUser}
            profile={creatorProfile}
            preferences={preferences}
            appSettings={appSettings}
            projects={projects}
            templates={templates}
            tasks={tasks}
            isLoadingTasks={isLoadingTasks}
            notifications={notifications}
            supportMessages={supportMessages}
            sendingSupportMessage={sendingSupportMessage}
            supabaseConfigured={supabaseConfigured}
            onSignIn={onSignIn}
            onSignUp={onSignUp}
            onSignOut={onSignOut}
            onChangePassword={onChangePassword}
            onDeleteAccount={onDeleteAccount}
            onUpdateProfile={onUpdateProfile}
            onUpdatePreferences={onUpdatePreferences}
            profileHydrated={profileHydrated}
            onMarkNotificationsRead={onMarkNotificationsRead}
            onSendSupportMessage={onSendSupportMessage}
            onSyncCloud={onSyncCloud}
            onRefreshTasks={onRefreshTasks}
            onOpenTemplatesTab={() => setActiveTab('templates')}
            onOpenApplyCreator={() => setShowCreatorAppScreen(true)}
            onRequestPublishTemplate={() => handleRequestPublishTemplate()}
            onUseTemplate={async (tpl) => {
              setVisitorCreator(null);
              setTemplateUsePicker(tpl);
            }}
            onToggleFavoriteTemplate={onToggleFavoriteTemplate}
            onToggleLikeTemplate={onToggleLikeTemplate}
            onAddTemplateComment={onAddTemplateComment}
            onOpenTemplateComments={onOpenTemplateComments}
            onPreviewTemplate={onPreviewTemplate}
            onToggleFollowCreator={onToggleFollowCreator}
            onCreateNewVideo={() => handleNewVideo('9:16')}
            onCreateNewPhoto={() => handleNewPhoto('4:5')}
            onOpenAiWorkspace={handleTryAiTool}
            onBackHome={() => setActiveTab('home')}
            resetTick={profileTabResetTick}
            initialViewRequest={profileViewRequest}
            onConsumeInitialViewRequest={() => setProfileViewRequest(null)}
          />
        )}
      </main>

      {/* 3. Fixed Bottom Navigation Bar: Home, Projects, Templates, Profile */}
      {!publishedStudioTemplate && !templateUsePreview && (
      <nav
        aria-label="Primary Navigation"
        className={
          activeTab === 'home'
            ? 'fixed bottom-0 left-0 right-0 z-50 px-3 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] pointer-events-none'
            : activeTab === 'templates'
              ? 'fixed bottom-0 left-0 right-0 z-50 border-t border-white/10 bg-[#0B0B0F]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom,0px)]'
              : 'fixed bottom-0 left-0 right-0 z-50 border-t border-[#FBCFE8] bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom,0px)]'
        }
      >
        <div
          className={
            activeTab === 'home'
              ? 'pointer-events-auto max-w-md mx-auto grid grid-cols-4 h-[54px] px-2 rounded-full bg-white/95 backdrop-blur-md border border-white shadow-[0_10px_28px_rgba(219,39,119,0.28)]'
              : 'max-w-2xl mx-auto grid grid-cols-4 h-14'
          }
        >
          {(
            [
              {id: 'home' as HubTab, label: 'Home'},
              {id: 'projects' as HubTab, label: 'Projects'},
              {id: 'templates' as HubTab, label: 'Templates'},
              {id: 'profile' as HubTab, label: 'Profile'},
            ] as const
          ).map((item) => {
            const active = activeTab === item.id;
            return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'profile') {
                      setProfileTabResetTick((n) => n + 1);
                    }
                    setActiveTab(item.id);
                  }}
                  aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF1E8A] ${
                  active
                    ? activeTab === 'templates'
                      ? 'text-[#FF2E93]'
                      : 'text-[#FF1E8A]'
                    : activeTab === 'templates'
                      ? 'text-white/70 hover:text-white'
                      : 'text-[#111118] hover:text-[#FF1E8A]'
                }`}
              >
                {item.id === 'home' ? (
                  <Home
                    className={`w-5 h-5 ${active ? 'fill-[#FF1E8A] text-[#FF1E8A]' : 'stroke-[1.9]'}`}
                  />
                ) : item.id === 'projects' ? (
                  <svg
                    viewBox="0 0 24 24"
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                    <polygon points="10.5,11 10.5,15.5 14.5,13.25" fill="currentColor" stroke="none" />
                  </svg>
                ) : item.id === 'templates' ? (
                  <LayoutGrid className="w-5 h-5 stroke-[1.9]" />
                ) : (
                  <User className="w-5 h-5 stroke-[1.9]" />
                )}
                <span
                  className={`text-[11px] tracking-tight leading-none whitespace-nowrap ${
                    active ? 'font-bold' : 'font-medium'
                  }`}
                >
                  {item.label}
                </span>
                {active && (
                  <span
                    className="absolute bottom-0.5 w-12 h-[3px] rounded-full bg-[#FF1E8A]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>
      )}

      {/* Auto Cut Workflow Modal */}
      {showAutoCutModal && (
        <div
          className="fixed inset-0 z-50 bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="autocut-modal-title"
        >
          <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-white border border-[#FBCFE8] overflow-hidden shadow-2xl max-h-[88dvh] flex flex-col pb-[env(safe-area-inset-bottom,0px)]">
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg voomcut-gradient flex items-center justify-center text-white">
                  <Scissors className="w-4 h-4" />
                </div>
                <div>
                  <h2
                    id="autocut-modal-title"
                    className="text-sm font-semibold text-[#831843]"
                  >
                    Auto Cut &amp; Smart Trim
                  </h2>
                  <p className="text-[11px] text-[#BE185D]">
                    Choose a format or trim pauses with Voomcut AI
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAutoCutModal(false)}
                aria-label="Close Auto Cut"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[#BE185D] hover:text-[#FF2E93] hover:bg-[#FFF5FA] cursor-pointer touch-manipulation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 overflow-y-auto voomcut-scroll space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {AUTO_CUT_FORMATS.map((starter) => (
                  <button
                    key={starter.ratio}
                    type="button"
                    onClick={() => {
                      setShowAutoCutModal(false);
                      void startGalleryFirstProject(
                        'video',
                        starter.ratio,
                        'ai'
                      );
                    }}
                    className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] p-2.5 text-left space-y-0.5 cursor-pointer touch-manipulation"
                  >
                    <div className="font-mono-tabular text-xs font-bold text-[#FF2E93]">
                      {starter.ratio}
                    </div>
                    <div className="text-[11px] font-semibold text-[#831843]">
                      {starter.label}
                    </div>
                  </button>
                ))}
              </div>

              <div className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <div className="text-xs font-semibold text-[#831843]">
                    Voomcut AI Silence Trim
                  </div>
                  <div className="text-[11px] text-[#BE185D]">
                    Open your timeline directly in Voomcut AI to trim silent gaps automatically.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowAutoCutModal(false);
                    handleTryAiTool();
                  }}
                  className="voomcut-gradient text-white text-xs font-semibold px-3.5 py-2 rounded-xl whitespace-nowrap shrink-0 cursor-pointer touch-manipulation"
                >
                  Launch Smart Cut
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Post as template Screen (reached from Projects or Profile FAB) */}
      {showPublishModal && (() => {
        const selectedTarget =
          projects.find((p) => p.id === pubProjectId) ?? projects[0];
        if (!selectedTarget) {
          return (
            <div
              className="fixed inset-0 z-50 bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-white border border-[#FBCFE8] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]">
                <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BookmarkPlus className="w-4 h-4 text-[#FF2E93]" />
                    <h2 className="text-sm font-semibold text-[#831843]">
                      Post as template
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPublishModal(false)}
                    aria-label="Close modal"
                    className="w-8 h-8 flex items-center justify-center rounded-lg text-[#BE185D] hover:text-[#FF2E93] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-4 text-center space-y-3">
                  <p className="text-xs text-[#9D174D]">
                    Create and save an edit first before posting it as a reusable Voomcut template.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPublishModal(false);
                      handleNewVideo('9:16');
                    }}
                    className="voomcut-gradient text-white text-xs font-semibold px-4 py-2 rounded-xl cursor-pointer"
                  >
                    Create Video Project
                  </button>
                </div>
              </div>
            </div>
          );
        }

        return (
          <PostTemplateModal
            key={selectedTarget.id}
            project={selectedTarget}
            creatorProfile={creatorProfile}
            tasks={tasks}
            mediaCache={emptyMediaCacheRef.current}
            onCapturePlayheadCover={() => selectedTarget.thumbnailUrl}
            onPublishTemplate={async (proj, meta) => {
              const published = await onPublishTemplate(proj, meta);
              setPublishedToast(
                `Posted "${meta.title || proj.name}" to Templates`
              );
              setTimeout(() => setPublishedToast(null), 2600);
              return published;
            }}
            onPublishedOpenStudio={(tpl) => {
              setShowPublishModal(false);
              setPublishedStudioTemplate(tpl);
            }}
            onPublishedNavigate={() => {
              setShowPublishModal(false);
              setActiveTab('templates');
            }}
            onOpenApplyCreator={() => setShowCreatorAppScreen(true)}
            onClose={() => setShowPublishModal(false)}
          />
        );
      })()}

      {/* Post-Publish Studio Screen (Top Preview + Share to Prelisco, Bottom Text + VoomCut AI Tools) */}
      {publishedStudioTemplate && (
        <PostPublishStudioScreen
          template={publishedStudioTemplate}
          creatorProfile={creatorProfile}
          onOpenManageAccounts={() => {
            setPublishedStudioTemplate(null);
            setActiveTab('profile');
            setProfileViewRequest('manage-accounts');
          }}
          onDone={() => {
            setPublishedStudioTemplate(null);
            setActiveTab('templates');
          }}
          onClose={() => setPublishedStudioTemplate(null)}
        />
      )}

      {/* Unified VoomCut Media Gallery Picker (New Video / Photo Studio / Auto Cut) */}
      {hubMediaPicker && (
        <UnifiedMediaPicker
          title={hubMediaPicker.title}
          multiple
          allowedKinds={hubMediaPicker.mode === 'photo' ? 'photo' : 'both'}
          initialTab={hubMediaPicker.mode === 'photo' ? 'photos' : 'all'}
          includeAllProjectsMedia={false}
          showStockLibrary
          confirmLabel="Next"
          onConfirmFiles={(files) =>
            handleConfirmHubMediaFiles(files, hubMediaPicker)
          }
          onClose={() => setHubMediaPicker(null)}
        />
      )}

      {/* Project Thumbnail Generator & Picker Modal */}
      {thumbModalProject && (
        <div
          className="fixed inset-0 z-50 bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-thumb-modal-title"
        >
          <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-white border border-[#FBCFE8] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]">
            <input
              ref={thumbUploadRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void handleUploadCustomThumbnail(file);
                }
                e.target.value = '';
              }}
            />

            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#FF2E93]" />
                <h2
                  id="project-thumb-modal-title"
                  className="text-sm font-semibold text-[#831843] truncate max-w-[240px]"
                >
                  Project Thumbnail · {thumbModalProject.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setThumbModalProject(null)}
                aria-label="Close thumbnail modal"
                className="w-8 h-8 flex items-center justify-center rounded-lg text-[#BE185D] hover:text-[#FF2E93] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5">
              <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-[#FFF5FA] border border-[#FBCFE8]">
                {thumbDraftUrl ? (
                  <img
                    src={thumbDraftUrl}
                    alt={thumbModalProject.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[#BE185D]">
                    <ImageIcon className="w-7 h-7 text-[#FF2E93]/80" />
                    <span className="text-xs">No thumbnail selected</span>
                  </div>
                )}
                {thumbBusy && (
                  <div className="absolute inset-0 bg-white/75 flex items-center justify-center">
                    <span className="w-5 h-5 rounded-full border-2 border-[#FF2E93] border-t-transparent animate-spin" />
                  </div>
                )}
              </div>

              {thumbError && (
                <p className="text-xs text-[#DB2777] font-medium">{thumbError}</p>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#9D174D]">
                  <Wand2 className="w-3.5 h-3.5 text-[#FF2E93]" />
                  <span>Generate Thumbnail</span>
                </div>
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  {PROJECT_COVER_THEMES.map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      disabled={thumbBusy}
                      onClick={() => void handleGenerateCoverTheme(theme.id)}
                      className="h-8 px-3 rounded-lg bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] text-[11px] font-medium text-[#831843] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {theme.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={thumbBusy}
                  onClick={() => thumbUploadRef.current?.click()}
                  className="flex-1 h-9 px-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] text-xs font-medium text-[#831843] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5 text-[#FF2E93]" />
                  <span>Upload Image</span>
                </button>
                <button
                  type="button"
                  disabled={thumbBusy}
                  onClick={() => void handleGenerateCoverTheme('auto')}
                  className="h-9 px-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] text-xs font-medium text-[#9D174D] hover:text-[#831843] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  title="Auto-reset from project media"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Auto</span>
                </button>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1 border-t border-[#FBCFE8]">
                <button
                  type="button"
                  onClick={() => setThumbModalProject(null)}
                  className="h-9 px-3.5 rounded-xl text-xs font-medium text-[#BE185D] hover:text-[#831843] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={thumbBusy}
                  onClick={() => void handleSaveProjectCover()}
                  className="voomcut-gradient text-white text-xs font-semibold h-9 px-4 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  Save Thumbnail
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Notifications & Announcements Inbox */}
      {showInboxScreen && (
        <InboxScreen
          notifications={notifications}
          onBack={() => setShowInboxScreen(false)}
          onMarkAllRead={onMarkNotificationsRead}
          onNavigateTarget={(target) => {
            setShowInboxScreen(false);
            if (target === 'templates') {
              setActiveTab('templates');
            } else if (target === 'profile' || target === 'settings' || target === 'tasks' || target === 'rewards') {
              setActiveTab('profile');
            }
          }}
        />
      )}

      {/* Full-Screen Apply to be a Voomcut Creator Screen */}
      {showCreatorAppScreen && (
        <CreatorApplicationScreen
          authUser={authUser}
          profile={creatorProfile}
          creatorApplicationsEnabled={appSettings.creatorApplicationsEnabled}
          onBack={() => setShowCreatorAppScreen(false)}
          onUpdateProfile={async (next) => {
            await onUpdateProfile(next);
          }}
        />
      )}

      {/* Project Options Action Sheet (Rename, Duplicate, Move to Space, Delete) */}
      {projectMenuTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Options for ${projectMenuTarget.name}`}
        >
          <div className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl bg-white border border-[#FBCFE8] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]">
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-[#831843] truncate">
                  {projectMenuTarget.name}
                </h2>
                <p className="text-[11px] font-mono-tabular text-[#BE185D]">
                  {formatRelativeTime(projectMenuTarget.updatedAt)} ·{' '}
                  {formatProjectSizeMb(projectMenuTarget)} ·{' '}
                  {formatShortTimecode(getProjectDuration(projectMenuTarget.clips))}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProjectMenuTarget(null)}
                aria-label="Close options"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#FF2E93] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-2.5 space-y-1">
              <button
                type="button"
                onClick={() => {
                  const target = projectMenuTarget;
                  setProjectMenuTarget(null);
                  setRenameProjectTarget(target);
                  setRenameProjectValue(target.name);
                }}
                className="w-full h-11 px-3 rounded-xl hover:bg-[#FFF5FA] flex items-center gap-3 text-xs font-semibold text-[#831843] cursor-pointer"
              >
                <Edit3 className="w-4 h-4 text-[#FF2E93]" />
                <span>Rename</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const target = projectMenuTarget;
                  setProjectMenuTarget(null);
                  onDuplicateProject(target);
                }}
                className="w-full h-11 px-3 rounded-xl hover:bg-[#FFF5FA] flex items-center gap-3 text-xs font-semibold text-[#831843] cursor-pointer"
              >
                <Copy className="w-4 h-4 text-[#9D174D]" />
                <span>Duplicate</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const target = projectMenuTarget;
                  setProjectMenuTarget(null);
                  setMoveToSpaceProject(target);
                }}
                className="w-full h-11 px-3 rounded-xl hover:bg-[#FFF5FA] flex items-center gap-3 text-xs font-semibold text-[#831843] cursor-pointer"
              >
                <FolderInput className="w-4 h-4 text-[#FF2E93]" />
                <span>Move to Space</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const target = projectMenuTarget;
                  setProjectMenuTarget(null);
                  handleRequestPublishTemplate(target);
                }}
                className="w-full h-11 px-3 rounded-xl hover:bg-[#FFF5FA] flex items-center gap-3 text-xs font-semibold text-[#831843] cursor-pointer"
              >
                <BookmarkPlus className="w-4 h-4 text-[#FF2E93]" />
                <span>Post as Template</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const target = projectMenuTarget;
                  setProjectMenuTarget(null);
                  handleOpenThumbnailModal(target);
                }}
                className="w-full h-11 px-3 rounded-xl hover:bg-[#FFF5FA] flex items-center gap-3 text-xs font-semibold text-[#831843] cursor-pointer"
              >
                <Camera className="w-4 h-4 text-[#9D174D]" />
                <span>Change Cover</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const target = projectMenuTarget;
                  setProjectMenuTarget(null);
                  onDeleteProject(target.id);
                }}
                className="w-full h-11 px-3 rounded-xl hover:bg-[#FFE4F1] flex items-center gap-3 text-xs font-semibold text-[#DB2777] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Project Modal */}
      {renameProjectTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Rename Project"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleConfirmRenameProject();
            }}
            className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl bg-white border border-[#FBCFE8] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]"
          >
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#831843]">Rename Project</h2>
              <button
                type="button"
                onClick={() => setRenameProjectTarget(null)}
                aria-label="Close rename modal"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#FF2E93] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <input
                type="text"
                required
                maxLength={80}
                autoFocus
                value={renameProjectValue}
                onChange={(e) => setRenameProjectValue(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] text-xs text-[#831843] focus:outline-none focus:border-[#FF2E93]"
              />
              <button
                type="submit"
                className="w-full h-10 rounded-xl voomcut-gradient text-white text-xs font-semibold cursor-pointer"
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Move Project Draft to Space Modal */}
      {moveToSpaceProject && (
        <div
          className="fixed inset-0 z-50 bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Move Project to Space"
        >
          <div className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl bg-white border border-[#FBCFE8] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]">
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Cloud className="w-4 h-4 text-[#FF2E93] shrink-0" />
                <h2 className="text-sm font-semibold text-[#831843] truncate">
                  Move &ldquo;{moveToSpaceProject.name}&rdquo; to Space
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setMoveToSpaceProject(null)}
                aria-label="Close Space picker"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#FF2E93] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 space-y-2 max-h-[65dvh] overflow-y-auto voomcut-scroll">
              {spaces.map((spc) => (
                <button
                  key={spc.id}
                  type="button"
                  onClick={() => void handleMoveProjectToSpace(spc)}
                  className="w-full h-11 px-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#831843] truncate">
                      {spc.name}
                    </div>
                    <div className="text-[10px] text-[#BE185D]">
                      {spc.kind === 'shared' ? 'Shared Team Space' : 'Personal Space'} ·{' '}
                      {spc.items.length} items
                    </div>
                  </div>
                  <FolderInput className="w-4 h-4 text-[#FF2E93] shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Space Cloud Workspace Screen */}
      {showSpaceScreen && (
        <SpaceWorkspaceScreen
          userId={authUser?.id ?? null}
          profile={creatorProfile}
          appSettings={appSettings}
          spaces={spaces}
          projects={projects}
          initialJoinInvite={pendingJoinSpaceInvite}
          onConsumeInitialJoinInvite={onConsumePendingJoinSpaceInvite}
          onSaveSpace={onSaveSpace}
          onDeleteSpace={onDeleteSpace}
          onOpenDraftProject={(draftProj) => {
            setShowSpaceScreen(false);
            const existing = projects.find((p) => p.id === draftProj.id);
            if (existing) {
              onOpenProject(existing);
            } else {
              onCreateProject({
                ...draftProj,
                updatedAt: Date.now(),
              });
            }
          }}
          onBack={() => setShowSpaceScreen(false)}
        />
      )}

      {/* Full-Screen Visitor Creator Profile Screen (from Templates feed or Deep Link) */}
      {visitorCreator && (() => {
        const cleanTarget = visitorCreator.handle.replace(/^@+/, '').toLowerCase();
        const ownClean = (creatorProfile.handle || '').replace(/^@+/, '').toLowerCase();
        const isSelf = Boolean(
          (visitorCreator.creatorId &&
            authUser?.id &&
            visitorCreator.creatorId === authUser.id) ||
            (cleanTarget && ownClean && cleanTarget === ownClean)
        );
        const matchedTemplates = templates.filter((t) => {
          if (visitorCreator.creatorId && t.creatorId) {
            return t.creatorId === visitorCreator.creatorId;
          }
          const tHandle = (t.creatorHandle || '').replace(/^@+/, '').toLowerCase();
          return tHandle === cleanTarget;
        });
        const totalViews = matchedTemplates.reduce(
          (sum, t) => sum + (Number(t.viewsCount) || 0),
          0
        );
        const totalUses = matchedTemplates.reduce(
          (sum, t) => sum + (Number(t.usesCount) || 0),
          0
        );
        const publicSnap =
          !isSelf && visitorPublicSnapshot ? visitorPublicSnapshot : null;
        const resolvedPrivacy = isSelf
          ? preferences.privacy
          : publicSnap?.privacy;
        const isBlockedVisitor =
          !isSelf &&
          preferences.blockedUsers.some(
            (u) => u.handle.replace(/^@+/, '').toLowerCase() === cleanTarget
          );
        const totalLikes = matchedTemplates.reduce(
          (sum, t) => sum + (Number(t.likesCount) || 0),
          0
        );
        const isPrivateForVisitor =
          !isSelf &&
          Boolean(resolvedPrivacy?.privateAccount) &&
          !(preferences.followedCreators ?? []).some(
            (h) => h.replace(/^@+/, '').toLowerCase() === cleanTarget
          );
        const showLikesPublic =
          isSelf || (resolvedPrivacy?.showLikesOnProfile ?? true);
        const showFollowingPublic =
          isSelf || (resolvedPrivacy?.showFollowingList ?? false);

        // Strictly strip ALL private analytics, email, XP, rewards, and account fields for visitors
        const profileObj: CreatorProfile = isSelf
          ? creatorProfile
          : {
              id: publicSnap?.id || visitorCreator.creatorId || `creator_${cleanTarget}`,
              email: undefined,
              displayName:
                publicSnap?.displayName ||
                visitorCreator.name ||
                matchedTemplates[0]?.creatorName ||
                visitorCreator.handle.replace(/^@+/, ''),
              handle: publicSnap?.handle || `@${cleanTarget || 'voomcut.creator'}`,
              bio:
                publicSnap?.bio ||
                'Voomcut Template Creator · Tap any template below to remix it.',
              avatarUrl:
                publicSnap?.avatarUrl ||
                visitorCreator.avatarUrl ||
                matchedTemplates[0]?.creatorAvatarUrl ||
                undefined,
              isCreator: publicSnap?.isCreator ?? true,
              creatorStatus: 'verified',
              isPro: publicSnap?.isPro ?? false,
              followingCount: showFollowingPublic
                ? (publicSnap?.followingCount ?? 0)
                : 0,
              followersCount:
                publicSnap?.followersCount ??
                Math.max(matchedTemplates.length * 12, totalUses),
              likesCount: showLikesPublic
                ? Math.max(publicSnap?.likesCount ?? 0, totalLikes)
                : 0,
              creatorXp: 0,
              creatorLevel: publicSnap?.creatorLevel ?? 1,
              views30d: 0,
              uses30d: 0,
              rewardsUsd30d: 0,
              socialLinks: publicSnap?.socialLinks,
              privacy: resolvedPrivacy,
            };
        const lvl = computeCreatorLevelStats({
          profile: profileObj,
          projects: isSelf ? projects : [],
          templates: isSelf ? matchedTemplates : [],
          totalViews: isSelf ? totalViews : 0,
          totalUses: isSelf ? totalUses : 0,
          authUserPresent: isSelf ? Boolean(authUser) : false,
        });
        const isFollowingVisitor = (preferences.followedCreators ?? []).some(
          (h) => h.replace(/^@+/, '').toLowerCase() === cleanTarget
        );

        const handleBlockVisitor = () => {
          const normalized = `@${cleanTarget || 'voomcut.creator'}`;
          if (
            preferences.blockedUsers.some(
              (u) => u.handle.replace(/^@+/, '').toLowerCase() === cleanTarget
            )
          ) {
            return;
          }
          void onUpdatePreferences({
            ...preferences,
            blockedUsers: [
              {
                id: `blk_${Date.now()}`,
                handle: normalized,
                displayName: profileObj.displayName,
                blockedAt: Date.now(),
              },
              ...preferences.blockedUsers,
            ],
            followedCreators: (preferences.followedCreators ?? []).filter(
              (h) => h.replace(/^@+/, '').toLowerCase() !== cleanTarget
            ),
          });
        };

        const handleUnblockVisitor = () => {
          void onUpdatePreferences({
            ...preferences,
            blockedUsers: preferences.blockedUsers.filter(
              (u) => u.handle.replace(/^@+/, '').toLowerCase() !== cleanTarget
            ),
          });
        };

        return (
          <CreatorPublicProfileScreen
            embedded={false}
            isOwnProfile={isSelf}
            creatorPrivacy={resolvedPrivacy}
            profile={profileObj}
            templates={
              !isSelf && (isBlockedVisitor || isPrivateForVisitor)
                ? []
                : matchedTemplates
            }
            allTemplates={isSelf ? templates : []}
            levelStats={{
              level: isSelf ? lvl.level : (publicSnap?.creatorLevel ?? 1),
              tierName: isSelf ? lvl.tier.name : '',
            }}
            preferences={preferences}
            isFollowingVisitor={isFollowingVisitor}
            isBlockedVisitor={isBlockedVisitor}
            unreadNotificationsCount={isSelf ? unreadNotifications : 0}
            onBack={() => setVisitorCreator(null)}
            onOpenNotifications={
              isSelf
                ? () => {
                    setVisitorCreator(null);
                    setShowInboxScreen(true);
                    onMarkNotificationsRead();
                  }
                : undefined
            }
            onOpenSettings={
              isSelf
                ? () => {
                    setVisitorCreator(null);
                    setProfileViewRequest('settings');
                    setActiveTab('profile');
                  }
                : undefined
            }
            onOpenAnalytics={
              isSelf
                ? () => {
                    setVisitorCreator(null);
                    setProfileViewRequest('analytics');
                    setActiveTab('profile');
                  }
                : undefined
            }
            onOpenCreatorLevel={
              isSelf
                ? () => {
                    setVisitorCreator(null);
                    setProfileViewRequest('growth');
                    setActiveTab('profile');
                  }
                : undefined
            }
            onOpenEditProfile={() => {
              if (!isSelf) return;
              setVisitorCreator(null);
              setActiveTab('profile');
            }}
            onOpenTemplatesPublish={() => {
              if (!isSelf) return;
              setVisitorCreator(null);
              handleRequestPublishTemplate();
            }}
            onUseTemplate={async (tpl) => {
              setVisitorCreator(null);
              setTemplateUsePicker(tpl);
            }}
            onToggleFavoriteTemplate={onToggleFavoriteTemplate}
            onToggleLikeTemplate={onToggleLikeTemplate}
            onAddTemplateComment={onAddTemplateComment}
            onOpenTemplateComments={onOpenTemplateComments}
            onPreviewTemplate={onPreviewTemplate}
            onToggleFollowCreator={isSelf ? onToggleFollowCreator : undefined}
            onToggleFollowVisitor={() =>
              void onToggleFollowCreator(`@${cleanTarget || 'voomcut.creator'}`)
            }
            onBlockVisitor={isSelf ? undefined : handleBlockVisitor}
            onUnblockVisitor={isSelf ? undefined : handleUnblockVisitor}
            onUpdatePreferences={onUpdatePreferences}
          />
        );
      })()}

      {/* Use Template → Unified Media Picker (All | Videos | Photos) */}
      {templateUsePicker && (() => {
        const requiredClips = getTemplateRequiredClipCount(templateUsePicker);
        const pickerTitle = `Select ${requiredClips} ${requiredClips === 1 ? 'clip' : 'clips'}`;

        return (
          <UnifiedMediaPicker
            title={pickerTitle}
            multiple
            maxClips={requiredClips}
            exactClipCount={requiredClips}
            allowedKinds="both"
            initialTab="all"
            confirmLabel="Next"
            showStockLibrary
            onConfirmFiles={(files) => {
              const target = templateUsePicker;
              setTemplateUsePicker(null);
              if (target) {
                setTemplateUsePreview({
                  template: target,
                  files: files.slice(0, requiredClips),
                });
              }
            }}
            onClose={() => setTemplateUsePicker(null)}
          />
        );
      })()}

      {/* Full-Screen Template Preview + Half-Screen Top Export Sheet */}
      {templateUsePreview && (
        <TemplateUsePreviewScreen
          template={templateUsePreview.template}
          initialFiles={templateUsePreview.files}
          creatorProfile={creatorProfile}
          onOpenManageAccounts={() => {
            setTemplateUsePreview(null);
            setActiveTab('profile');
            setProfileViewRequest('manage-accounts');
          }}
          onClose={() => setTemplateUsePreview(null)}
        />
      )}
    </div>
  );
}
