import {type FormEvent, useEffect, useMemo, useState} from 'react';
import {
  Ban,
  BarChart3,
  Bookmark,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Crown,
  Eye,
  Film,
  Flag,
  Heart,
  Image as ImageIcon,
  Lightbulb,
  Link2,
  Lock,
  Menu,
  MoreHorizontal,
  PenLine,
  Pin,
  Plus,
  Scissors,
  Settings,
  Share2,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {MONETIZATION_ENABLED} from '../config/features';
import {CreatorShareCardModal, buildCreatorDeepLink} from './CreatorShareCardModal';
import {
  normalizeCreatorPrivacy,
  type AspectRatio,
  type CreatorPrivacySettings,
  type CreatorProfile,
  type InspirationNote,
  type PublishedTemplate,
  type VoomcutPreferences,
} from '../types/editor';
import {
  CreatorLevelHandleSign,
  ProfileClapperPromptVisual,
  PublicProfileBottomWave,
  PublicProfileCoverVisual,
} from './HomeStudioIllustrations';
import {SocialLinkBadges} from './SocialLinkBadges';
import {TemplatesHubView} from './TemplatesHubView';

type PublicProfileTab = 'templates' | 'inspiration' | 'favorites';

interface CreatorPublicProfileScreenProps {
  profile: CreatorProfile;
  coverUrl?: string | null;
  templates: PublishedTemplate[];
  allTemplates?: PublishedTemplate[];
  levelStats?: {level: number; tierName: string};
  preferences: VoomcutPreferences;
  embedded?: boolean;
  isOwnProfile?: boolean;
  creatorPrivacy?: CreatorPrivacySettings;
  unreadNotificationsCount?: number;
  isFollowingVisitor?: boolean;
  isBlockedVisitor?: boolean;
  onBack: () => void;
  onOpenAnalytics?: () => void;
  onOpenNotifications?: () => void;
  onOpenSettings?: () => void;
  onOpenCreatorLevel?: () => void;
  onOpenEditProfile: () => void;
  onOpenTemplatesPublish: () => void;
  onUseTemplate: (template: PublishedTemplate) => Promise<void>;
  onToggleFavoriteTemplate: (templateId: string) => Promise<void>;
  onToggleLikeTemplate?: (templateId: string) => Promise<void>;
  onAddTemplateComment?: (templateId: string, text: string) => Promise<void>;
  onOpenTemplateComments?: (templateId: string) => Promise<void>;
  onPreviewTemplate?: (template: PublishedTemplate) => Promise<void>;
  onDeleteTemplate?: (templateId: string) => Promise<void>;
  onToggleFollowCreator?: (creatorHandle: string) => Promise<void>;
  onToggleFollowVisitor?: () => void;
  onBlockVisitor?: () => void;
  onUnblockVisitor?: () => void;
  onUpdatePreferences: (next: VoomcutPreferences) => Promise<void>;
}

export function CreatorPublicProfileScreen({
  profile,
  coverUrl,
  templates,
  allTemplates,
  levelStats,
  preferences,
  embedded = false,
  isOwnProfile = true,
  creatorPrivacy,
  isFollowingVisitor = false,
  isBlockedVisitor = false,
  onBack,
  onOpenAnalytics,
  onOpenSettings,
  onOpenCreatorLevel,
  onOpenEditProfile,
  onOpenTemplatesPublish,
  onUseTemplate,
  onToggleFavoriteTemplate,
  onToggleLikeTemplate,
  onAddTemplateComment,
  onOpenTemplateComments,
  onPreviewTemplate,
  onDeleteTemplate,
  onToggleFollowCreator,
  onToggleFollowVisitor,
  onBlockVisitor,
  onUnblockVisitor,
  onUpdatePreferences,
}: CreatorPublicProfileScreenProps) {
  const [activeTab, setActiveTab] = useState<PublicProfileTab>('templates');
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [showShareCard, setShowShareCard] = useState(false);
  const [showOwnerMenu, setShowOwnerMenu] = useState(false);
  const [showVisitorMenu, setShowVisitorMenu] = useState(false);
  const [showAddInspiration, setShowAddInspiration] = useState(false);
  const [showFollowingModal, setShowFollowingModal] = useState(false);
  const [playerState, setPlayerState] = useState<{
    items: PublishedTemplate[];
    templateId: string;
  } | null>(null);

  useEffect(() => {
    if (!showOwnerMenu && !showVisitorMenu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowOwnerMenu(false);
        setShowVisitorMenu(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showOwnerMenu, showVisitorMenu]);
  const [inspTitle, setInspTitle] = useState('');
  const [inspPrompt, setInspPrompt] = useState('');
  const [inspRatio, setInspRatio] = useState<AspectRatio>('9:16');

  const effectivePrivacy = useMemo(
    () =>
      normalizeCreatorPrivacy(
        isOwnProfile ? preferences.privacy : (creatorPrivacy ?? profile.privacy)
      ),
    [isOwnProfile, preferences.privacy, creatorPrivacy, profile.privacy]
  );

  const isPrivateLocked =
    !isOwnProfile && effectivePrivacy.privateAccount && !isFollowingVisitor;
  const showLikesPublicly = isOwnProfile || effectivePrivacy.showLikesOnProfile;
  const showFollowingPublicly =
    isOwnProfile || effectivePrivacy.showFollowingList;
  const showLevelBadge = isOwnProfile || effectivePrivacy.showCreatorLevelBadge;
  const allowVisitorShareCard =
    isOwnProfile || effectivePrivacy.allowProfileShareCard;

  const favoriteTemplates = useMemo(() => {
    if (!isOwnProfile) return [];
    const favSet = new Set(preferences.favoriteTemplateIds);
    const pool = allTemplates ?? templates;
    return pool.filter((t) => favSet.has(t.id));
  }, [isOwnProfile, allTemplates, templates, preferences.favoriteTemplateIds]);

  const ownLikesTotal = useMemo(
    () => templates.reduce((sum, t) => sum + (Number(t.likesCount) || 0), 0),
    [templates]
  );

  const followedHandles = isOwnProfile ? (preferences.followedCreators ?? []) : [];
  const displayFollowingCount = isOwnProfile
    ? Math.max(profile.followingCount, followedHandles.length)
    : profile.followingCount;
  const displayLikesCount = Math.max(profile.likesCount, ownLikesTotal);
  const effectiveLevel = levelStats?.level ?? Math.max(1, profile.creatorLevel || 1);
  const effectiveTierName = levelStats?.tierName;

  const handleShareProfile = () => {
    setShareToast(null);
    setShowVisitorMenu(false);
    setShowShareCard(true);
  };

  const handleCopyVisitorLink = async () => {
    setShowVisitorMenu(false);
    const link = buildCreatorDeepLink(profile.handle);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(link);
      }
      setShareToast('Profile link copied.');
      setTimeout(() => setShareToast(null), 2400);
    } catch {
      setShareToast('Could not copy link on this device.');
      setTimeout(() => setShareToast(null), 2400);
    }
  };

  const handleReportVisitor = () => {
    setShowVisitorMenu(false);
    setShareToast('Account report submitted for Voomcut review.');
    setTimeout(() => setShareToast(null), 2800);
  };

  const handleAddInspiration = async (e: FormEvent) => {
    e.preventDefault();
    if (!inspTitle.trim()) return;
    const item: InspirationNote = {
      id: `insp_${Date.now()}`,
      title: inspTitle.trim(),
      aspectRatio: inspRatio,
      prompt: inspPrompt.trim(),
      createdAt: Date.now(),
    };
    await onUpdatePreferences({
      ...preferences,
      inspirationNotes: [item, ...preferences.inspirationNotes],
    });
    setInspTitle('');
    setInspPrompt('');
    setShowAddInspiration(false);
  };

  const handleDeleteInspiration = async (id: string) => {
    await onUpdatePreferences({
      ...preferences,
      inspirationNotes: preferences.inspirationNotes.filter((i) => i.id !== id),
    });
  };

  const handleAtString = profile.handle?.startsWith('@')
    ? profile.handle
    : `@${profile.handle || 'voomcut.creator'}`;

  return (
    <div
      className={
        embedded
          ? 'relative flex-1 min-h-0 h-full bg-white text-[#111118] flex flex-col overflow-hidden'
          : 'fixed inset-0 z-40 bg-white text-[#111118] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] overflow-hidden'
      }
    >
      <PublicProfileBottomWave />

      {/* Main Scrollable Content */}
      <div className="relative z-10 flex-1 min-h-0 overflow-y-auto voomcut-scroll">
        <div className="relative overflow-visible">
          {/* Compact Top Hero Cover Banner (z-10 so avatar at z-20 overlaps cleanly) */}
          <div className="relative z-10 h-[108px] sm:h-[124px] w-full overflow-visible">
            <div className="absolute inset-0 overflow-hidden">
              {coverUrl ? (
                <img
                  src={coverUrl}
                  alt="Profile cover"
                  className="absolute inset-0 w-full h-full object-cover object-center"
                />
              ) : (
                <PublicProfileCoverVisual />
              )}

              {/* Convex Curved White Bottom Cut */}
              <svg
                className="absolute bottom-0 inset-x-0 w-full h-7 pointer-events-none"
                viewBox="0 0 430 36"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path d="M0 36 Q215 -14 430 36 Z" fill="#FFFFFF" />
              </svg>
            </div>
          </div>

          {/* Top Floating Actions (separate z-40 layer so dropdown never clips and arch never covers avatar) */}
          <div className="pointer-events-none absolute top-0 inset-x-0 z-40">
            <div className="max-w-2xl mx-auto px-3 sm:px-4 pt-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onBack}
                aria-label={isOwnProfile ? 'Back to Home' : 'Close creator profile'}
                className="pointer-events-auto w-7 h-7 rounded-full bg-white/95 backdrop-blur-sm border border-[#FBCFE8] shadow-[0_3px_10px_rgba(131,24,67,0.16)] text-[#111118] hover:text-[#FF1E8A] hover:border-[#FF1E8A] flex items-center justify-center cursor-pointer touch-manipulation transition-colors"
              >
              <ChevronLeft className="w-3.5 h-3.5 stroke-[2.2]" />
            </button>

            {isOwnProfile ? (
              (onOpenAnalytics || onOpenSettings) && (
                <div className="pointer-events-auto relative">
                  <button
                    type="button"
                    onClick={() => setShowOwnerMenu((v) => !v)}
                    aria-label="Open profile menu"
                    aria-haspopup="menu"
                    aria-expanded={showOwnerMenu}
                    className={`w-7 h-7 rounded-full bg-white/95 backdrop-blur-sm border shadow-[0_3px_10px_rgba(131,24,67,0.16)] flex items-center justify-center cursor-pointer touch-manipulation transition-all active:scale-95 ${
                      showOwnerMenu
                        ? 'border-[#FF1E8A] text-[#FF1E8A]'
                        : 'border-[#FBCFE8] text-[#111118] hover:text-[#FF1E8A] hover:border-[#FF1E8A]'
                    }`}
                  >
                    <Menu className="w-3.5 h-3.5 stroke-[2.2]" />
                  </button>

                  {showOwnerMenu && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setShowOwnerMenu(false)}
                        aria-hidden="true"
                      />
                      <div
                        role="menu"
                        aria-label="Profile menu"
                        className="absolute right-0 top-9 w-48 rounded-2xl bg-white/98 backdrop-blur-md border border-[#FBCFE8] shadow-[0_12px_32px_rgba(131,24,67,0.16)] p-1.5 z-50 origin-top-right animate-in fade-in zoom-in-95 duration-150"
                      >
                        {onOpenSettings && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setShowOwnerMenu(false);
                              onOpenSettings();
                            }}
                            className="w-full px-2.5 py-2 rounded-xl text-left text-[12px] font-semibold text-[#111118] hover:bg-[#FFF5FA] hover:text-[#831843] active:scale-[0.99] flex items-center justify-between gap-2 cursor-pointer transition-colors"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span className="w-6 h-6 rounded-lg bg-[#FFF5FA] border border-[#FCE7F3] flex items-center justify-center shrink-0">
                                <Settings className="w-3.5 h-3.5 text-[#FF1E8A] stroke-[2]" />
                              </span>
                              <span className="truncate">Settings &amp; privacy</span>
                            </span>
                            <ChevronRight className="w-3 h-3 text-[#BE185D]/60 shrink-0" />
                          </button>
                        )}
                        {onOpenSettings && onOpenAnalytics && (
                          <div className="my-1 mx-2 h-px bg-[#FCE7F3]" />
                        )}
                        {onOpenAnalytics && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setShowOwnerMenu(false);
                              onOpenAnalytics();
                            }}
                            className="w-full px-2.5 py-2 rounded-xl text-left text-[12px] font-semibold text-[#111118] hover:bg-[#FFF5FA] hover:text-[#831843] active:scale-[0.99] flex items-center justify-between gap-2 cursor-pointer transition-colors"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span className="w-6 h-6 rounded-lg bg-[#FFF5FA] border border-[#FCE7F3] flex items-center justify-center shrink-0">
                                <BarChart3 className="w-3.5 h-3.5 text-[#FF1E8A] stroke-[2]" />
                              </span>
                              <span className="truncate">Analytics</span>
                            </span>
                            <ChevronRight className="w-3 h-3 text-[#BE185D]/60 shrink-0" />
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )
            ) : (
              <div className="pointer-events-auto flex items-center gap-1 relative">
                {allowVisitorShareCard && !isBlockedVisitor && (
                  <button
                    type="button"
                    onClick={handleShareProfile}
                    aria-label="Share Creator Card"
                    className="h-7 px-2 rounded-full bg-white/95 backdrop-blur-sm border border-[#FBCFE8] shadow-[0_3px_10px_rgba(131,24,67,0.16)] text-[#111118] hover:text-[#FF1E8A] hover:border-[#FF1E8A] text-[10px] font-bold flex items-center gap-1 cursor-pointer touch-manipulation transition-colors"
                  >
                    <Share2 className="w-3 h-3 text-[#FF1E8A]" />
                    <span>Share</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowVisitorMenu((v) => !v)}
                  aria-label="More profile options"
                  className="w-7 h-7 rounded-full bg-white/95 backdrop-blur-sm border border-[#FBCFE8] shadow-[0_3px_10px_rgba(131,24,67,0.16)] text-[#111118] hover:text-[#FF1E8A] hover:border-[#FF1E8A] flex items-center justify-center cursor-pointer touch-manipulation transition-colors"
                >
                  <MoreHorizontal className="w-3.5 h-3.5 stroke-[2.2]" />
                </button>
                {showVisitorMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setShowVisitorMenu(false)}
                      aria-hidden="true"
                    />
                    <div className="absolute right-0 top-10 w-44 rounded-2xl bg-white border border-[#FBCFE8] shadow-xl p-1.5 z-50 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyVisitorLink()}
                        className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-[#831843] hover:bg-[#FFF5FA] flex items-center gap-2 cursor-pointer"
                      >
                        <Link2 className="w-3.5 h-3.5 text-[#FF1E8A]" />
                        <span>Copy profile link</span>
                      </button>
                      {isBlockedVisitor ? (
                        onUnblockVisitor && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowVisitorMenu(false);
                              onUnblockVisitor();
                            }}
                            className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-[#831843] hover:bg-[#FFF5FA] flex items-center gap-2 cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5 text-[#FF1E8A]" />
                            <span>Unblock creator</span>
                          </button>
                        )
                      ) : (
                        onBlockVisitor && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowVisitorMenu(false);
                              onBlockVisitor();
                            }}
                            className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-[#DB2777] hover:bg-[#FFE4F1] flex items-center gap-2 cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Block creator</span>
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        onClick={handleReportVisitor}
                        className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-[#DB2777] hover:bg-[#FFE4F1] flex items-center gap-2 cursor-pointer"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span>Report account</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
            </div>
          </div>
        </div>

        <div className="relative z-20 overflow-visible max-w-2xl mx-auto px-3 sm:px-4 pb-20 space-y-2">
          {/* Overlapping Full-Round Avatar + Identity */}
          <section className="space-y-1.5 -mt-10 relative z-20 overflow-visible">
            <div className="flex flex-col items-center text-center space-y-0.5 overflow-visible">
              {isOwnProfile ? (
                <div className="relative z-20 w-[72px] h-[72px] sm:w-[80px] sm:h-[80px] shrink-0 aspect-square">
                  <button
                    type="button"
                    onClick={onOpenEditProfile}
                    aria-label="Edit avatar and cover"
                    className="w-full h-full aspect-square rounded-full border-[3px] border-white bg-white shadow-[0_6px_18px_rgba(255,30,138,0.2)] cursor-pointer group touch-manipulation overflow-hidden flex items-center justify-center p-0"
                  >
                    <div className="w-full h-full aspect-square rounded-full bg-gradient-to-br from-[#FF78C2] via-[#FF1E8A] to-[#D60B6D] overflow-hidden flex items-center justify-center">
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
                          className="w-10 h-10 drop-shadow-sm"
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
                  </button>
                  <button
                    type="button"
                    onClick={onOpenEditProfile}
                    aria-label="Change profile photo"
                    className="absolute bottom-0.5 right-0.5 z-30 w-6 h-6 shrink-0 aspect-square rounded-full bg-white border border-[#FBCFE8] shadow-sm flex items-center justify-center text-[#111118] hover:text-[#FF1E8A] hover:border-[#FF1E8A] active:scale-95 transition-all cursor-pointer touch-manipulation"
                  >
                    <Camera className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <div className="relative z-20 w-[72px] h-[72px] sm:w-[80px] sm:h-[80px] shrink-0 aspect-square rounded-full border-[3px] border-white bg-white shadow-[0_6px_18px_rgba(255,30,138,0.2)] overflow-hidden flex items-center justify-center">
                  <div className="w-full h-full aspect-square rounded-full bg-gradient-to-br from-[#FF78C2] via-[#FF1E8A] to-[#D60B6D] overflow-hidden flex items-center justify-center">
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
                        className="w-10 h-10 drop-shadow-sm"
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
                </div>
              )}

              {shareToast && (
                <div className="w-full mt-1.5 rounded-xl bg-[#FFE4F1] border border-[#FF1E8A]/40 px-3 py-2 flex items-center gap-2 text-[11px] text-[#831843] text-left">
                  <Check className="w-3.5 h-3.5 text-[#FF1E8A] shrink-0" />
                  <span>{shareToast}</span>
                </div>
              )}

              <div className="pt-0.5 flex items-center justify-center gap-1 flex-wrap">
                <h1 className="text-base sm:text-lg font-extrabold text-[#111118] tracking-tight">
                  {profile.displayName}
                </h1>
              </div>
              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                <p className="text-[11px] font-medium text-[#4B5563]">
                  {handleAtString}
                </p>
                {effectivePrivacy.privateAccount && (
                  <span
                    title={isOwnProfile ? 'Your account is set to Private' : 'Private account'}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#FFEAF4] border border-[#FBCFE8] text-[9.5px] font-bold text-[#9D174D]"
                  >
                    <Lock className="w-2.5 h-2.5 text-[#FF1E8A]" />
                    <span>Private</span>
                  </span>
                )}
                {showLevelBadge && (
                  <CreatorLevelHandleSign
                    level={effectiveLevel}
                    tierName={effectiveTierName}
                    onClick={isOwnProfile ? onOpenCreatorLevel : undefined}
                  />
                )}
              </div>
            </div>

            {/* Borderless Minimal Inline Stats: Following, Followers, Likes */}
            {isOwnProfile ? (
              <div className="flex items-center justify-center gap-6 py-1 text-center">
                <button
                  type="button"
                  onClick={() => setShowFollowingModal(true)}
                  className="flex flex-col items-center leading-tight hover:opacity-80 transition cursor-pointer touch-manipulation"
                >
                  <span className="font-mono-tabular text-[14px] font-extrabold text-[#111118]">
                    {displayFollowingCount}
                  </span>
                  <span className="text-[10.5px] font-medium text-[#6B7280]">
                    Following
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAnalytics?.()}
                  className="flex flex-col items-center leading-tight hover:opacity-80 transition cursor-pointer touch-manipulation"
                >
                  <span className="font-mono-tabular text-[14px] font-extrabold text-[#111118]">
                    {profile.followersCount}
                  </span>
                  <span className="text-[10.5px] font-medium text-[#6B7280]">
                    Followers
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAnalytics?.()}
                  className="flex flex-col items-center leading-tight hover:opacity-80 transition cursor-pointer touch-manipulation"
                >
                  <span className="font-mono-tabular text-[14px] font-extrabold text-[#111118]">
                    {displayLikesCount}
                  </span>
                  <span className="text-[10.5px] font-medium text-[#6B7280]">
                    Likes
                  </span>
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-6 py-1 text-center">
                <div className="flex flex-col items-center leading-tight">
                  {showFollowingPublicly && !isPrivateLocked ? (
                    <span className="font-mono-tabular text-[14px] font-extrabold text-[#111118]">
                      {displayFollowingCount}
                    </span>
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-[#9CA3AF] my-0.5" />
                  )}
                  <span className="text-[10.5px] font-medium text-[#6B7280]">
                    Following
                  </span>
                </div>
                <div className="flex flex-col items-center leading-tight">
                  <span className="font-mono-tabular text-[14px] font-extrabold text-[#111118]">
                    {isBlockedVisitor ? '—' : profile.followersCount}
                  </span>
                  <span className="text-[10.5px] font-medium text-[#6B7280]">
                    Followers
                  </span>
                </div>
                <div className="flex flex-col items-center leading-tight">
                  {showLikesPublicly && !isPrivateLocked && !isBlockedVisitor ? (
                    <span className="font-mono-tabular text-[14px] font-extrabold text-[#111118]">
                      {displayLikesCount}
                    </span>
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-[#9CA3AF] my-0.5" />
                  )}
                  <span className="text-[10.5px] font-medium text-[#6B7280]">
                    Likes
                  </span>
                </div>
              </div>
            )}

            {/* Borderless Clean Bio Line */}
            {isOwnProfile ? (
              <button
                type="button"
                onClick={onOpenEditProfile}
                className="w-full px-3 py-0.5 text-center text-[11.5px] font-medium text-[#374151] hover:text-[#111118] transition cursor-pointer touch-manipulation bg-transparent border-0 shadow-none"
              >
                <span className="line-clamp-2">
                  {profile.bio?.trim() || 'Tap to add bio'}
                </span>
              </button>
            ) : (
              profile.bio?.trim() ? (
                <p className="w-full px-3 py-0.5 text-center text-[11.5px] font-medium text-[#374151] line-clamp-2">
                  {profile.bio.trim()}
                </p>
              ) : null
            )}

            <SocialLinkBadges links={profile.socialLinks} tone="light" />

            {/* Primary CTA: Edit profile + Share Card (owner) or Follow / Following (visitor) */}
            {isOwnProfile ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenEditProfile}
                  className="relative overflow-hidden flex-1 h-8 rounded-full bg-gradient-to-r from-[#FF65B8] via-[#FF1E8A] to-[#EC0D79] text-white text-[11px] font-bold shadow-[0_4px_12px_rgba(255,30,138,0.26)] hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer touch-manipulation"
                >
                  <span
                    className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-white/20 via-transparent to-white/10"
                    aria-hidden="true"
                  />
                  <span className="relative z-10">Edit profile</span>
                </button>
                <button
                  type="button"
                  onClick={handleShareProfile}
                  aria-label="Share creator profile card"
                  className="h-8 px-3 rounded-full bg-white border border-[#FBCFE8] hover:border-[#FF1E8A] text-[#111118] hover:text-[#FF1E8A] text-[11px] font-bold shadow-[0_3px_10px_rgba(255,30,138,0.08)] active:scale-[0.98] transition-all flex items-center justify-center gap-1 cursor-pointer touch-manipulation shrink-0"
                >
                  <Share2 className="w-3 h-3 text-[#FF1E8A]" />
                  <span>Share</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onToggleFollowVisitor}
                className={`relative overflow-hidden w-full h-8 rounded-full text-[11px] font-bold transition-all cursor-pointer touch-manipulation flex items-center justify-center gap-1.5 ${
                  isFollowingVisitor
                    ? 'bg-[#FFF5FA] border border-[#FF1E8A] text-[#FF1E8A] shadow-xs'
                    : 'bg-gradient-to-r from-[#FF65B8] via-[#FF1E8A] to-[#EC0D79] text-white shadow-[0_4px_12px_rgba(255,30,138,0.26)] hover:opacity-95 active:scale-[0.99]'
                }`}
              >
                {isFollowingVisitor ? (
                  <>
                    <UserCheck className="w-3 h-3" />
                    <span>Following</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-3 h-3" />
                    <span>Follow Creator</span>
                  </>
                )}
              </button>
            )}
          </section>

          {/* Compact Sub-Tabs */}
          {isOwnProfile ? (
            <div className="grid grid-cols-3 border-b border-[#FBCFE8]">
              {(
                [
                  {id: 'templates', label: 'Templates', count: templates.length},
                  {
                    id: 'inspiration',
                    label: 'Inspiration',
                    count: preferences.inspirationNotes.length,
                  },
                  {
                    id: 'favorites',
                    label: 'Favorites',
                    count: favoriteTemplates.length,
                  },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative py-2 text-xs font-semibold transition-colors cursor-pointer touch-manipulation ${
                      active
                        ? 'text-[#FF1E8A]'
                        : 'text-[#374151] hover:text-[#111118]'
                    }`}
                  >
                    <span>
                      {tab.label} ({tab.count})
                    </span>
                    {active && (
                      <span className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-[#FF1E8A]" />
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="border-b border-[#FBCFE8] py-2 text-center">
              <span className="text-xs font-bold text-[#FF1E8A]">
                {isBlockedVisitor
                  ? 'Blocked Creator'
                  : isPrivateLocked
                    ? 'Private Account'
                    : `Published Templates (${templates.length})`}
              </span>
            </div>
          )}

          {/* Tab Content */}
          {!isOwnProfile && isBlockedVisitor ? (
            <div className="rounded-2xl border border-[#FBCFE8] bg-[#FFF5FA] p-6 text-center space-y-2.5">
              <div className="w-11 h-11 rounded-full bg-white border border-[#FBCFE8] mx-auto flex items-center justify-center text-[#DB2777]">
                <Ban className="w-5 h-5" />
              </div>
              <div className="text-sm font-extrabold text-[#831843]">
                You blocked {handleAtString}
              </div>
              <p className="text-[11px] text-[#BE185D] max-w-xs mx-auto leading-relaxed">
                Their templates and profile activity are hidden from your feed until you unblock them.
              </p>
              {onUnblockVisitor && (
                <button
                  type="button"
                  onClick={onUnblockVisitor}
                  className="px-4 py-2 rounded-full voomcut-gradient text-white text-xs font-bold cursor-pointer"
                >
                  Unblock creator
                </button>
              )}
            </div>
          ) : !isOwnProfile && isPrivateLocked ? (
            <div className="rounded-2xl border border-[#FBCFE8] bg-[#FFF5FA] p-6 text-center space-y-2.5">
              <div className="w-11 h-11 rounded-full bg-white border border-[#FBCFE8] mx-auto flex items-center justify-center text-[#FF1E8A]">
                <Lock className="w-5 h-5" />
              </div>
              <div className="text-sm font-extrabold text-[#831843]">
                This account is private
              </div>
              <p className="text-[11px] text-[#BE185D] max-w-xs mx-auto leading-relaxed">
                Follow {handleAtString} to see their published templates. Analytics, drafts, and account settings are always private.
              </p>
            </div>
          ) : (isOwnProfile ? activeTab === 'templates' : true) ? (
            <TemplateGrid
              items={templates}
              emptyTitle="No published templates yet"
              emptyBody={
                isOwnProfile
                  ? 'Tap the + button to publish one of your VoomCut edits as a reusable template.'
                  : 'This creator has not published any public templates yet.'
              }
              favoriteIds={preferences.favoriteTemplateIds}
              isOwnProfile={isOwnProfile}
              allowRemixes={isOwnProfile || effectivePrivacy.allowTemplateRemixes}
              isFollowingVisitor={isFollowingVisitor}
              onWatchTemplate={(tpl) =>
                setPlayerState({items: templates, templateId: tpl.id})
              }
              onToggleFavorite={onToggleFavoriteTemplate}
              onUseTemplate={onUseTemplate}
            />
          ) : null}

          {isOwnProfile && activeTab === 'inspiration' && (
            <div className="space-y-2">
              {preferences.inspirationNotes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#F9A8D4] bg-[#FFF5FA] p-4 text-center space-y-2">
                  <Lightbulb className="w-5 h-5 text-[#FF2E93] mx-auto" />
                  <div className="text-xs font-semibold text-[#831843]">
                    No saved inspiration ideas yet
                  </div>
                  <p className="text-[11px] text-[#BE185D] max-w-xs mx-auto">
                    Save creative shot concepts, hook prompts, or visual references for upcoming Voomcut edits.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowAddInspiration(true)}
                    className="voomcut-gradient text-white text-[11px] font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
                  >
                    Save Inspiration Idea
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#831843]">
                      Saved creative notes ({preferences.inspirationNotes.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAddInspiration(true)}
                      className="px-2.5 py-1 rounded-full voomcut-gradient text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add idea</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {preferences.inspirationNotes.map((note) => (
                      <div
                        key={note.id}
                        className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-3 space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-xs font-semibold text-[#831843]">
                            {note.title}
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteInspiration(note.id)}
                            aria-label={`Remove ${note.title}`}
                            className="text-[#BE185D] hover:text-[#FF2E93] p-0.5 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {note.prompt && (
                          <p className="text-[11px] text-[#9D174D] leading-relaxed">
                            {note.prompt}
                          </p>
                        )}
                        <div className="text-[10px] font-mono-tabular text-[#DB2777]">
                          {note.aspectRatio}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {isOwnProfile && activeTab === 'favorites' && (
            <TemplateGrid
              items={favoriteTemplates}
              emptyTitle="No favorite templates yet"
              emptyBody="Bookmark templates from the Templates tab to save them here for quick reuse."
              favoriteIds={preferences.favoriteTemplateIds}
              isOwnProfile={isOwnProfile}
              allowRemixes
              isFollowingVisitor
              onWatchTemplate={(tpl) =>
                setPlayerState({items: favoriteTemplates, templateId: tpl.id})
              }
              onToggleFavorite={onToggleFavoriteTemplate}
              onUseTemplate={onUseTemplate}
            />
          )}
        </div>
      </div>

      {/* Compact Floating Glossy Pink (+) Button (Owner Only) */}
      {isOwnProfile && (
        <button
          type="button"
          onClick={() =>
            activeTab === 'inspiration'
              ? setShowAddInspiration(true)
              : onOpenTemplatesPublish()
          }
          aria-label={
            activeTab === 'inspiration'
              ? 'Add inspiration idea'
              : 'Publish template'
          }
          className={`fixed right-3.5 sm:right-5 w-10 h-10 rounded-full bg-gradient-to-br from-[#FF52AD] to-[#FF1E8A] border-2 border-white text-white shadow-[0_8px_18px_rgba(255,30,138,0.4)] flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer touch-manipulation ${
            embedded ? 'bottom-[68px] z-30' : 'bottom-4 z-50'
          }`}
        >
          <Plus className="w-5 h-5 stroke-[2.5]" />
        </button>
      )}

      {/* Add Inspiration Modal (Owner Only) */}
      {isOwnProfile && showAddInspiration && (
        <div
          className="fixed inset-0 z-50 bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-[#FBCFE8] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]">
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between bg-[#FFF5FA]">
              <h2 className="text-sm font-semibold text-[#831843]">
                Save Creative Inspiration
              </h2>
              <button
                type="button"
                onClick={() => setShowAddInspiration(false)}
                aria-label="Close"
                className="w-8 h-8 flex items-center justify-center rounded-lg text-[#BE185D] hover:text-[#831843] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => void handleAddInspiration(e)}
              className="p-4 space-y-3"
            >
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#9D174D]">
                  Concept Title
                </label>
                <input
                  type="text"
                  enterKeyHint="next"
                  autoComplete="off"
                  required
                  value={inspTitle}
                  onChange={(e) => setInspTitle(e.target.value)}
                  placeholder="e.g. Fast Beat Cut Transition"
                  className="w-full h-9 px-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] text-xs text-[#831843] placeholder-[#C04A80] focus:outline-none focus:border-[#FF2E93]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#9D174D]">
                  Target Aspect Ratio
                </label>
                <select
                  value={inspRatio}
                  onChange={(e) => setInspRatio(e.target.value as AspectRatio)}
                  className="w-full h-9 px-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] text-xs text-[#831843] focus:outline-none focus:border-[#FF2E93]"
                >
                  <option value="9:16">9:16 Vertical Reel</option>
                  <option value="16:9">16:9 Widescreen</option>
                  <option value="4:5">4:5 Editorial</option>
                  <option value="3:4">3:4 Portrait</option>
                  <option value="1:1">1:1 Square</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#9D174D]">
                  Shot / Edit Notes
                </label>
                <textarea
                  rows={2}
                  enterKeyHint="send"
                  autoComplete="off"
                  value={inspPrompt}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (inspTitle.trim()) void handleAddInspiration(e);
                    }
                  }}
                  onChange={(e) => setInspPrompt(e.target.value)}
                  placeholder="Hooks, pacing notes, or LUT style..."
                  className="w-full p-2.5 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] text-xs text-[#831843] placeholder-[#C04A80] focus:outline-none focus:border-[#FF2E93] resize-none"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-xl voomcut-gradient text-white text-xs font-semibold cursor-pointer"
              >
                Save Inspiration
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Following Creators List Modal (Owner Only — Never Leaks Viewer's Following to Visitors) */}
      {isOwnProfile && showFollowingModal && (
        <div
          className="fixed inset-0 z-50 bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-[#FBCFE8] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]">
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between bg-[#FFF5FA]">
              <h2 className="text-sm font-semibold text-[#831843]">
                Following ({displayFollowingCount})
              </h2>
              <button
                type="button"
                onClick={() => setShowFollowingModal(false)}
                aria-label="Close"
                className="w-8 h-8 flex items-center justify-center rounded-lg text-[#BE185D] hover:text-[#831843] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 max-h-[60vh] overflow-y-auto voomcut-scroll space-y-2">
              {followedHandles.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#F9A8D4] bg-[#FFF5FA] p-4 text-center space-y-1">
                  <Users className="w-5 h-5 text-[#FF1E8A] mx-auto" />
                  <div className="text-xs font-semibold text-[#831843]">
                    Not following any creators yet
                  </div>
                  <p className="text-[11px] text-[#BE185D]">
                    Follow creators in the Templates feed to keep up with their latest drops.
                  </p>
                </div>
              ) : (
                followedHandles.map((creatorHandle) => (
                  <div
                    key={creatorHandle}
                    className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <span className="text-xs font-semibold text-[#831843] truncate">
                      {creatorHandle.startsWith('@')
                        ? creatorHandle
                        : `@${creatorHandle}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (onToggleFollowCreator) {
                          void onToggleFollowCreator(creatorHandle);
                        } else {
                          void onUpdatePreferences({
                            ...preferences,
                            followedCreators: followedHandles.filter(
                              (h) =>
                                h.toLowerCase() !== creatorHandle.toLowerCase()
                            ),
                          });
                        }
                      }}
                      className="px-2.5 py-1 rounded-full bg-white border border-[#FBCFE8] hover:border-[#FF1E8A] text-[10.5px] font-semibold text-[#BE185D] cursor-pointer"
                    >
                      Following
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Creator Profile Share Card Modal */}
      {showShareCard && allowVisitorShareCard && (
        <CreatorShareCardModal
          profile={profile}
          coverUrl={coverUrl}
          level={effectiveLevel}
          tierName={
            effectiveTierName ||
            [
              'Hatchling',
              'Feather',
              'Night Eye',
              'Wing Builder',
              'Wise Owl',
              'Golden Owl',
              'Laurel Keeper',
              'Shield Creator',
              'Crowned Owl',
              'VoomCut Legend',
            ][Math.min(10, Math.max(1, effectiveLevel)) - 1]
          }
          templatesCount={isPrivateLocked ? 0 : templates.length}
          likesCount={displayLikesCount}
          hideLikesCount={!showLikesPublicly || isPrivateLocked}
          onClose={() => setShowShareCard(false)}
        />
      )}
      {/* Full-Screen Vertical Swipeable Template Player (watch directly from profile) */}
      {playerState && (
        <div
          className="fixed inset-0 z-[60] bg-[#0B0B0F] flex flex-col overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Template player"
        >
          <TemplatesHubView
            templates={playerState.items}
            creatorProfile={profile}
            favoriteIds={preferences.favoriteTemplateIds}
            likedIds={preferences.likedTemplateIds ?? []}
            followedCreators={preferences.followedCreators ?? []}
            templateComments={preferences.templateComments ?? {}}
            supabaseConfigured={false}
            isSyncing={false}
            initialTemplateId={playerState.templateId}
            playerTitle={handleAtString}
            isFeedActive
            onClosePlayer={() => setPlayerState(null)}
            onSyncTemplates={async () => {}}
            onDeleteTemplate={
              onDeleteTemplate ?? (async () => {})
            }
            onPreviewTemplate={
              onPreviewTemplate ?? (async () => {})
            }
            onUseTemplate={async (tpl) => {
              setPlayerState(null);
              await onUseTemplate(tpl);
            }}
            onToggleFavorite={onToggleFavoriteTemplate}
            onToggleLike={onToggleLikeTemplate}
            onToggleFollowCreator={onToggleFollowCreator}
            onAddComment={onAddTemplateComment}
            onOpenComments={onOpenTemplateComments}
          />
        </div>
      )}
    </div>
  );
}

function formatCompactStat(value: number): string {
  const n = Math.max(0, Number(value) || 0);
  if (n >= 1_000_000) {
    return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (n >= 1_000) {
    return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(Math.round(n));
}

function TemplateGrid({
  items,
  emptyTitle,
  emptyBody,
  favoriteIds,
  isOwnProfile = true,
  allowRemixes = true,
  isFollowingVisitor = false,
  onWatchTemplate,
  onToggleFavorite,
  onUseTemplate,
}: {
  items: PublishedTemplate[];
  emptyTitle: string;
  emptyBody: string;
  favoriteIds: string[];
  isOwnProfile?: boolean;
  allowRemixes?: boolean;
  isFollowingVisitor?: boolean;
  onWatchTemplate: (tpl: PublishedTemplate) => void;
  onToggleFavorite: (id: string) => Promise<void>;
  onUseTemplate: (tpl: PublishedTemplate) => Promise<void>;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-[#FBCFE8] bg-white shadow-[0_4px_14px_rgba(255,30,138,0.08)] p-4 text-center space-y-1.5 flex flex-col items-center">
        <ProfileClapperPromptVisual width={52} height={40} />
        <div className="text-xs font-extrabold text-[#111118]">{emptyTitle}</div>
        <p className="text-[11px] text-[#4B5563] max-w-xs mx-auto leading-snug">
          {emptyBody}
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 px-1">
      {items.map((tpl) => {
        const isFav = favoriteIds.includes(tpl.id);
        const isPinned = Boolean(
          (tpl as PublishedTemplate & {pinned?: boolean; isPinned?: boolean}).pinned ||
            (tpl as PublishedTemplate & {pinned?: boolean; isPinned?: boolean}).isPinned
        );
        const followersOnlyLocked =
          !isOwnProfile &&
          tpl.advancedOptions?.visibility === 'followers' &&
          !isFollowingVisitor;
        const remixDisabled =
          !isOwnProfile &&
          (!allowRemixes || tpl.advancedOptions?.allowRemixes === false);
        const views = Math.max(0, Number(tpl.viewsCount) || 0);
        const uses = Math.max(0, Number(tpl.usesCount) || 0);

        return (
          <article key={tpl.id} className="min-w-0 group">
            <div className="relative rounded-xl bg-[#14141C] overflow-hidden aspect-[3/4]">
              <button
                type="button"
                disabled={followersOnlyLocked}
                onClick={() => {
                  if (followersOnlyLocked) return;
                  onWatchTemplate(tpl);
                }}
                aria-label={`Watch ${tpl.title}`}
                className="w-full h-full block p-0 border-0 bg-transparent text-left cursor-pointer disabled:cursor-default relative overflow-hidden"
              >
                {followersOnlyLocked ? (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 px-2 text-center bg-[#FFF5FA] text-[#9D174D]">
                    <Lock className="w-5 h-5 text-[#FF1E8A]" />
                    <span className="text-[11px] font-bold">Followers only</span>
                  </div>
                ) : tpl.thumbnailUrl ? (
                  <img
                    src={tpl.thumbnailUrl}
                    alt={tpl.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-active:scale-[1.03] transition-transform duration-150"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-[#1C1422] to-[#0B0B0F] text-white/75">
                    {tpl.mode === 'photo' ? (
                      <ImageIcon className="w-6 h-6 text-[#FF6B00]" />
                    ) : (
                      <Film className="w-6 h-6 text-[#FF2E93]" />
                    )}
                    <span className="font-mono-tabular text-[10px] text-white/60">
                      {tpl.aspectRatio}
                    </span>
                  </div>
                )}

                {!followersOnlyLocked && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                )}

                {!followersOnlyLocked && (
                  <div className="pointer-events-none absolute left-2 right-2 bottom-2 flex items-center gap-2.5 text-[11px] font-semibold text-white drop-shadow font-mono-tabular">
                    <span className="inline-flex items-center gap-1">
                      <Eye className="w-3.5 h-3.5 text-white/90 shrink-0" />
                      <span>{formatCompactStat(views)}</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Scissors className="w-3 h-3 text-white/90 shrink-0" />
                      <span>{formatCompactStat(uses)}</span>
                    </span>
                  </div>
                )}
              </button>

              {!followersOnlyLocked && isPinned && (
                <div
                  aria-label="Pinned template"
                  className="pointer-events-none absolute top-2 right-2 w-6 h-6 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center text-white"
                >
                  <Pin className="w-3 h-3 rotate-45" />
                </div>
              )}

              {!followersOnlyLocked && !isPinned && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void onToggleFavorite(tpl.id);
                  }}
                  aria-label={isFav ? 'Remove favorite' : 'Save to favorites'}
                  className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/45 backdrop-blur-sm flex items-center justify-center text-white cursor-pointer"
                >
                  <Bookmark
                    className={`w-3 h-3 ${isFav ? 'fill-[#FF2E93] text-[#FF2E93]' : ''}`}
                  />
                </button>
              )}

              {!followersOnlyLocked && !remixDisabled && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void onUseTemplate(tpl);
                  }}
                  aria-label={`Use ${tpl.title}`}
                  className="sr-only"
                >
                  Use Template
                </button>
              )}
            </div>

            <div className="mt-1.5 px-0.5 text-sm font-medium text-[#111118] truncate">
              {tpl.title}
            </div>
          </article>
        );
      })}
    </div>
  );
}
