import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  DollarSign,
  Flame,
  HelpCircle,
  ListChecks,
  Lock,
  Settings,
  Sparkles,
  TrendingUp,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import {MONETIZATION_ENABLED} from '../config/features';
import type {
  CreatorProfile,
  PublishedTemplate,
  VoomcutProject,
  VoomcutTask,
} from '../types/editor';
import {
  buildGrowthMissions,
  computeCreatorLevelStats,
  type CreatorTier,
  type GrowthMissionAction,
  VOOMCUT_CREATOR_TIERS,
} from '../utils/creatorGrowth';

export type CreatorGrowthInitialTab = 'growth' | 'pal';

interface CreatorGrowthScreenProps {
  initialTab?: CreatorGrowthInitialTab;
  authUserPresent: boolean;
  profile: CreatorProfile;
  projects: VoomcutProject[];
  templates: PublishedTemplate[];
  tasks: VoomcutTask[];
  onBack: () => void;
  onOpenSettings: () => void;
  onOpenCreationTasks: () => void;
  onOpenRewardCenter: () => void;
  onOpenApplyCreator: () => void;
  onOpenNewVideo: () => void;
  onOpenPostTemplate: () => void;
  onOpenTemplatesFeed: () => void;
  onOpenAiWorkspace: () => void;
}

export function CreatorGrowthScreen({
  initialTab = 'growth',
  authUserPresent,
  profile,
  projects,
  templates,
  tasks,
  onBack,
  onOpenSettings,
  onOpenCreationTasks,
  onOpenRewardCenter,
  onOpenApplyCreator,
  onOpenNewVideo,
  onOpenPostTemplate,
  onOpenTemplatesFeed,
  onOpenAiWorkspace,
}: CreatorGrowthScreenProps) {
  const [activeSegment, setActiveSegment] =
    useState<CreatorGrowthInitialTab>(initialTab);
  const [showBenefitsSheet, setShowBenefitsSheet] = useState(false);
  const [focusedTierLevel, setFocusedTierLevel] = useState<number | null>(null);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showEarningsModal, setShowEarningsModal] = useState(false);
  const [showAllMissions, setShowAllMissions] = useState(false);
  const [activeCarouselIdx, setActiveCarouselIdx] = useState(0);

  const carouselRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLElement | null)[]>([]);
  const benefitCardRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const scrollRafRef = useRef<number | null>(null);
  const didAutoCenterRef = useRef(false);

  const totalViews = useMemo(() => {
    const localViews = templates.reduce(
      (sum, t) => sum + (Number(t.viewsCount) || 0),
      0
    );
    return authUserPresent ? Math.max(profile.views30d, localViews) : localViews;
  }, [authUserPresent, profile.views30d, templates]);

  const totalUses = useMemo(() => {
    const localUses = templates.reduce(
      (sum, t) => sum + (Number(t.usesCount) || 0),
      0
    );
    return authUserPresent ? Math.max(profile.uses30d, localUses) : localUses;
  }, [authUserPresent, profile.uses30d, templates]);

  const completedTasksCount = useMemo(
    () => tasks.filter((t) => t.status === 'Completed').length,
    [tasks]
  );

  const levelStats = useMemo(
    () =>
      computeCreatorLevelStats({
        profile,
        projects,
        templates,
        totalViews,
        totalUses,
        completedTasksCount,
        authUserPresent,
      }),
    [
      profile,
      projects,
      templates,
      totalViews,
      totalUses,
      completedTasksCount,
      authUserPresent,
    ]
  );

  const missions = useMemo(
    () =>
      buildGrowthMissions({
        profile,
        projects,
        templates,
        totalUses,
      }),
    [profile, projects, templates, totalUses]
  );

  const visibleMissions = showAllMissions ? missions : missions.slice(0, 3);
  const ongoingTaskCount = tasks.filter((t) => t.status === 'Ongoing').length;

  // Earnings derivations based on profile 30d rewards
  const totalRewardsUsd = Number(profile.rewardsUsd30d) || 0;
  const last7DaysUsd = Number((totalRewardsUsd * 0.32).toFixed(2));
  const balanceUsd = totalRewardsUsd;

  const handleMissionAction = (action: GrowthMissionAction) => {
    if (action === 'new-video') {
      onOpenNewVideo();
    } else if (action === 'post-template') {
      onOpenPostTemplate();
    } else if (action === 'open-templates') {
      onOpenTemplatesFeed();
    } else {
      onOpenApplyCreator();
    }
  };

  const monetizationStatus = profile.isCreator
    ? 'Active — turn your templates into rewards.'
    : profile.creatorStatus === 'applied'
      ? 'Application under review — rewards unlock upon approval.'
      : 'Turn your templates into rewards — tap to apply.';

  const currentTierIndex = Math.max(
    0,
    Math.min(VOOMCUT_CREATOR_TIERS.length - 1, levelStats.tier.level - 1)
  );

  const scrollToTierIndex = useCallback(
    (index: number, behavior: ScrollBehavior = 'smooth') => {
      const container = carouselRef.current;
      const slide = slideRefs.current[index];
      if (!container || !slide) return;
      const targetLeft =
        slide.offsetLeft - (container.clientWidth - slide.offsetWidth) / 2;
      container.scrollTo({
        left: Math.max(0, targetLeft),
        behavior,
      });
      setActiveCarouselIdx(index);
    },
    []
  );

  // Auto-snap to user's active level when Growth view opens
  useEffect(() => {
    if (activeSegment !== 'growth') {
      didAutoCenterRef.current = false;
      return;
    }
    if (didAutoCenterRef.current) return;
    didAutoCenterRef.current = true;
    setActiveCarouselIdx(currentTierIndex);
    const id = window.requestAnimationFrame(() => {
      scrollToTierIndex(currentTierIndex, 'auto');
    });
    return () => window.cancelAnimationFrame(id);
  }, [activeSegment, currentTierIndex, scrollToTierIndex]);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  const handleCarouselScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const container = carouselRef.current;
      if (!container) return;
      const center = container.scrollLeft + container.clientWidth / 2;
      let closestIdx = 0;
      let minDist = Infinity;
      slideRefs.current.forEach((el, idx) => {
        if (!el) return;
        const elCenter = el.offsetLeft + el.offsetWidth / 2;
        const dist = Math.abs(elCenter - center);
        if (dist < minDist) {
          minDist = dist;
          closestIdx = idx;
        }
      });
      setActiveCarouselIdx(closestIdx);
    });
  }, []);

  const openBenefitsForTier = (tierLevel: number) => {
    setFocusedTierLevel(tierLevel);
    setShowBenefitsSheet(true);
  };

  useEffect(() => {
    if (!showBenefitsSheet || focusedTierLevel === null) return;
    const id = window.setTimeout(() => {
      benefitCardRefs.current[focusedTierLevel]?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 80);
    return () => window.clearTimeout(id);
  }, [showBenefitsSheet, focusedTierLevel]);

  const activePreviewTier =
    VOOMCUT_CREATOR_TIERS[activeCarouselIdx] ?? levelStats.tier;

  return (
    <div className="fixed inset-0 z-40 bg-white text-[#831843] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
      {/* Top Navigation Header: Back, Segmented Pal | Growth, Settings + Help */}
      <header className="shrink-0 h-13 border-b border-[#FBCFE8] bg-white/95 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Profile"
          className="w-10 h-10 rounded-xl flex items-center justify-center text-[#9D174D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer touch-manipulation shrink-0"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        {/* Centered Segmented Toggle: Pal | Growth */}
        <div
          role="tablist"
          aria-label="Creator view toggle"
          className="inline-flex items-center p-0.5 rounded-full bg-[#FFF5FA] border border-[#FBCFE8]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSegment === 'pal'}
            onClick={() => setActiveSegment('pal')}
            className={`px-4 h-7 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer touch-manipulation ${
              activeSegment === 'pal'
                ? 'voomcut-gradient text-white shadow-sm'
                : 'text-[#BE185D] hover:text-[#831843]'
            }`}
          >
            Pal
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSegment === 'growth'}
            onClick={() => setActiveSegment('growth')}
            className={`px-4 h-7 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer touch-manipulation ${
              activeSegment === 'growth'
                ? 'voomcut-gradient text-white shadow-sm'
                : 'text-[#BE185D] hover:text-[#831843]'
            }`}
          >
            Growth
          </button>
        </div>

        {/* Right Compact Controls: Settings + Help */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Creator Settings"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[#9D174D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer touch-manipulation"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowHelpModal(true)}
            aria-label="Creator Growth Guide"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[#9D174D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer touch-manipulation"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll">
        {activeSegment === 'growth' ? (
          <div className="max-w-3xl mx-auto px-3.5 sm:px-6 py-4 space-y-4 pb-12">
            {/* 1. Horizontal Snap-Scrolling Creator Tier Carousel (Hatchling → VoomCut Legend) */}
            <section aria-label="Creator tier carousel" className="space-y-2.5 -mx-3.5 sm:-mx-6">
              <div
                ref={carouselRef}
                onScroll={handleCarouselScroll}
                className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar px-3.5 sm:px-6 pb-0.5"
                style={{WebkitOverflowScrolling: 'touch'}}
              >
                {VOOMCUT_CREATOR_TIERS.map((tier, idx) => {
                  const isCurrent = tier.level === levelStats.tier.level;
                  const isUnlocked = tier.level < levelStats.tier.level;
                  const isLocked = tier.level > levelStats.tier.level;
                  const nextForTier = VOOMCUT_CREATOR_TIERS[idx + 1] ?? null;

                  const barPercent = isCurrent
                    ? levelStats.progressPercent
                    : isUnlocked
                      ? 100
                      : Math.min(
                          100,
                          Math.max(
                            levelStats.totalXp > 0 ? 4 : 0,
                            Math.round((levelStats.totalXp / Math.max(1, tier.minXp)) * 100)
                          )
                        );

                  const cumulativePerks = VOOMCUT_CREATOR_TIERS.filter(
                    (t) => t.level <= tier.level
                  ).reduce((sum, t) => sum + t.perks.length, 0);

                  const xpRemainingToUnlock = Math.max(0, tier.minXp - levelStats.totalXp);

                  return (
                    <article
                      key={tier.level}
                      ref={(el) => {
                        slideRefs.current[idx] = el;
                      }}
                      className={`relative w-[86%] sm:w-[82%] shrink-0 snap-center rounded-2xl border overflow-hidden p-4 sm:p-5 transition-opacity duration-200 ${
                        isCurrent
                          ? 'bg-[#FFF5FA] border-[#FF2E93]/45 shadow-[0_8px_22px_rgba(255,46,147,0.12)]'
                          : isUnlocked
                            ? 'bg-[#FFF5FA] border-[#FBCFE8]'
                            : 'bg-white border-[#FBCFE8] opacity-95'
                      }`}
                    >
                      {/* Subtle Ambient Aura */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-16 -right-16 w-48 h-48 rounded-full blur-3xl opacity-25"
                        style={{background: tier.primaryColor}}
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -bottom-20 -left-12 w-44 h-44 rounded-full blur-3xl opacity-15 bg-[#FF2E93]"
                      />

                      <div className="relative flex items-center justify-between gap-3.5">
                        <div className="min-w-0 flex-1 space-y-2.5">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10.5px] font-medium text-[#BE185D]">
                                Voomcut Creator Tier
                              </span>
                              {isCurrent && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-full bg-[#FF1E8A] text-white text-[9px] font-bold">
                                  Current
                                </span>
                              )}
                              {isUnlocked && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-full bg-[#FFE4F1] text-[#DB2777] text-[9px] font-bold">
                                  <Check className="w-2.5 h-2.5" />
                                  <span>Unlocked</span>
                                </span>
                              )}
                              {isLocked && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-full bg-[#FFF5FA] border border-[#FBCFE8] text-[#9D174D] text-[9px] font-bold">
                                  <Lock className="w-2.5 h-2.5" />
                                  <span>Locked</span>
                                </span>
                              )}
                            </div>
                            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#831843] mt-0.5">
                              Lv.{tier.level} {tier.name}
                            </h1>
                            <p className="text-[11.5px] text-[#9D174D] mt-0.5 line-clamp-2">
                              {tier.tagline}
                            </p>
                          </div>

                          {/* Dynamic Per-Tier XP Progress Bar */}
                          <div className="space-y-1.5 max-w-sm">
                            <div className="w-full h-2 rounded-full bg-white border border-[#FBCFE8] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  isLocked
                                    ? 'bg-[#F9A8D4]'
                                    : 'voomcut-gradient'
                                }`}
                                style={{width: `${barPercent}%`}}
                              />
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[10.5px]">
                              {isCurrent && (
                                <>
                                  <span className="font-mono-tabular font-semibold text-[#831843]">
                                    {levelStats.totalXp.toLocaleString()} /{' '}
                                    {tier.nextXp
                                      ? tier.nextXp.toLocaleString()
                                      : '38,000+'}{' '}
                                    XP
                                  </span>
                                  {nextForTier && (
                                    <span className="text-[#BE185D] truncate">
                                      Next: Lv.{nextForTier.level} {nextForTier.name}
                                    </span>
                                  )}
                                </>
                              )}
                              {isUnlocked && (
                                <>
                                  <span className="font-mono-tabular font-semibold text-[#831843]">
                                    {(tier.nextXp ?? tier.minXp).toLocaleString()} XP achieved
                                  </span>
                                  <span className="text-[#DB2777] font-medium">
                                    Mastered
                                  </span>
                                </>
                              )}
                              {isLocked && (
                                <>
                                  <span className="font-mono-tabular font-semibold text-[#831843]">
                                    {xpRemainingToUnlock.toLocaleString()} XP to unlock
                                  </span>
                                  <span className="font-mono-tabular text-[#BE185D] truncate">
                                    {tier.minXp.toLocaleString()} XP
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Tappable Benefits / Perks Link */}
                          <button
                            type="button"
                            onClick={() => openBenefitsForTier(tier.level)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#DB2777] hover:text-[#FF2E93] transition-colors cursor-pointer touch-manipulation pt-0.5"
                          >
                            <span>
                              {isLocked
                                ? `View ${tier.perks.length} perks`
                                : `${cumulativePerks} benefits unlocked`}
                            </span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Sleek Voomcut 3D Tier Emblem */}
                        <button
                          type="button"
                          onClick={() => openBenefitsForTier(tier.level)}
                          aria-label={`Inspect Lv.${tier.level} ${tier.name} emblem and perks`}
                          className={`shrink-0 cursor-pointer hover:scale-[1.03] active:scale-[0.98] transition-transform ${
                            isLocked ? 'opacity-80 grayscale-[20%]' : ''
                          }`}
                        >
                          <TierEmblem3D tier={tier} size={80} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Sleek Carousel Pagination Dots & Active Tier Pill */}
              <div className="px-3.5 sm:px-6 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF5FA] border border-[#FBCFE8] text-[10.5px] font-bold text-[#831843]">
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{backgroundColor: activePreviewTier.primaryColor}}
                  />
                  <span>
                    Lv.{activePreviewTier.level} {activePreviewTier.name}
                  </span>
                </span>

                <div
                  className="flex items-center gap-1.5"
                  role="tablist"
                  aria-label="Creator tiers"
                >
                  {VOOMCUT_CREATOR_TIERS.map((tier, idx) => {
                    const isActive = idx === activeCarouselIdx;
                    const isCurrent = tier.level === levelStats.tier.level;
                    return (
                      <button
                        key={tier.level}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        aria-label={`View ${tier.name} tier`}
                        onClick={() => scrollToTierIndex(idx, 'smooth')}
                        className={`h-1.5 rounded-full transition-all duration-200 cursor-pointer touch-manipulation ${
                          isActive
                            ? 'w-5 bg-[#FF1E8A]'
                            : isCurrent
                              ? 'w-2 bg-[#FF85C0]'
                              : 'w-1.5 bg-[#FBCFE8] hover:bg-[#F472B6]'
                        }`}
                      />
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => scrollToTierIndex(currentTierIndex, 'smooth')}
                  className="text-[10.5px] font-semibold text-[#DB2777] hover:text-[#FF1E8A] cursor-pointer touch-manipulation whitespace-nowrap"
                >
                  {activeCarouselIdx === currentTierIndex
                    ? 'Active'
                    : `Back to Lv.${levelStats.tier.level}`}
                </button>
              </div>
            </section>

            {/* 2. Level up faster Mission Cards */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <button
                  type="button"
                  onClick={() => setShowAllMissions((v) => !v)}
                  className="flex items-center gap-1 text-sm font-bold text-[#831843] hover:text-[#DB2777] transition-colors cursor-pointer"
                >
                  <span>Level up faster</span>
                  <ChevronRight
                    className={`w-4 h-4 text-[#BE185D] transition-transform ${
                      showAllMissions ? 'rotate-90' : ''
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={onOpenCreationTasks}
                  className="text-[11px] font-medium text-[#BE185D] hover:text-[#831843] cursor-pointer"
                >
                  All campaigns
                </button>
              </div>

              <div className="space-y-2">
                {visibleMissions.map((mission) => (
                  <div
                    key={mission.id}
                    className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs sm:text-[13px] font-semibold text-[#831843]">
                          {mission.title}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FFE4F1] text-[#DB2777] text-[10px] font-semibold whitespace-nowrap">
                          <Zap className="w-2.5 h-2.5" />
                          <span>{mission.rewardLabel}</span>
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <div className="w-28 h-1 rounded-full bg-white overflow-hidden border border-[#FBCFE8]">
                          <div
                            className="h-full voomcut-gradient rounded-full"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.max(
                                  mission.current > 0 ? 10 : 0,
                                  Math.round(
                                    (mission.current / mission.target) * 100
                                  )
                                )
                              )}%`,
                            }}
                          />
                        </div>
                        <span className="font-mono-tabular text-[11px] text-[#BE185D]">
                          {mission.current} / {mission.target}
                        </span>
                      </div>
                    </div>

                    {mission.completed ? (
                      <span className="h-8 px-3 rounded-xl bg-white border border-[#FF2E93]/40 text-[#DB2777] text-xs font-semibold inline-flex items-center gap-1 shrink-0">
                        <Check className="w-3.5 h-3.5" />
                        <span>Done</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleMissionAction(mission.action)}
                        className="h-8 px-4 rounded-xl voomcut-gradient text-white text-xs font-semibold hover:opacity-95 active:scale-[0.97] transition-all cursor-pointer touch-manipulation shrink-0"
                      >
                        Go
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* 3. Create & Grow / Create & Earn Section */}
            <section className="space-y-2.5">
              <div className="px-0.5">
                <h2 className="text-sm font-bold text-[#831843]">
                  {MONETIZATION_ENABLED ? 'Create & Earn' : 'Create & Grow'}
                </h2>
              </div>

              {/* Earnings Summary Card */}
              {MONETIZATION_ENABLED && (
                <button
                  type="button"
                  onClick={() => setShowEarningsModal(true)}
                  className="w-full rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93]/50 p-3.5 text-left space-y-3 transition-colors cursor-pointer touch-manipulation"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-[#FFE4F1] flex items-center justify-center text-[#DB2777]">
                        <DollarSign className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-semibold text-[#831843]">
                        Earnings summary
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#BE185D]" />
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-0.5">
                    <div className="rounded-xl bg-white border border-[#FBCFE8] p-2.5">
                      <div className="text-[10.5px] text-[#BE185D]">
                        Last 7 days
                      </div>
                      <div className="font-mono-tabular text-sm sm:text-base font-bold text-[#831843] mt-0.5">
                        ${last7DaysUsd.toFixed(2)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white border border-[#FBCFE8] p-2.5">
                      <div className="text-[10.5px] text-[#BE185D]">Total</div>
                      <div className="font-mono-tabular text-sm sm:text-base font-bold text-[#831843] mt-0.5">
                        ${totalRewardsUsd.toFixed(2)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white border border-[#FBCFE8] p-2.5">
                      <div className="text-[10.5px] text-[#BE185D]">Balance</div>
                      <div className="font-mono-tabular text-sm sm:text-base font-bold voomcut-gradient-text mt-0.5">
                        ${balanceUsd.toFixed(2)}
                      </div>
                    </div>
                  </div>
                </button>
              )}

              {/* Monetization & Tasks Rows */}
              <div className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] divide-y divide-[#FBCFE8] overflow-hidden">
                {MONETIZATION_ENABLED && (
                  <button
                    type="button"
                    onClick={onOpenApplyCreator}
                    className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FFE4F1]/60 transition-colors cursor-pointer touch-manipulation"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-[#FFE4F1] flex items-center justify-center text-[#FF2E93] shrink-0">
                        <TrendingUp className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#831843]">
                          Monetization
                        </div>
                        <div className="text-[11px] text-[#BE185D] truncate">
                          {monetizationStatus}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#BE185D] shrink-0" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onOpenCreationTasks}
                  className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FFE4F1]/60 transition-colors cursor-pointer touch-manipulation"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-[#FFE4F1] flex items-center justify-center text-[#DB2777] shrink-0">
                      <ListChecks className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#831843]">
                        Tasks
                      </div>
                      <div className="text-[11px] text-[#BE185D] truncate">
                        {ongoingTaskCount > 0
                          ? `${ongoingTaskCount} active reward campaign${ongoingTaskCount === 1 ? '' : 's'}`
                          : 'View creator tasks and template challenges'}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#BE185D] shrink-0" />
                </button>
              </div>
            </section>
          </div>
        ) : (
          /* Creator's Pal Tab inside Segmented Toggle */
          <div className="max-w-3xl mx-auto px-3.5 sm:px-6 py-4 space-y-4 pb-12">
            <section className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl voomcut-gradient flex items-center justify-center text-white shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h1 className="text-sm font-bold text-[#831843]">
                      Creator&apos;s Pal
                    </h1>
                    <p className="text-[11px] text-[#BE185D]">
                      Voomcut AI playbooks to boost template saves &amp; XP
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSegment('growth')}
                  className="text-[11px] font-semibold text-[#DB2777] hover:text-[#FF2E93] cursor-pointer whitespace-nowrap"
                >
                  Lv.{levelStats.tier.level} {levelStats.tier.name} &gt;
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-white border border-[#FBCFE8] p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#DB2777]">
                    <Flame className="w-3.5 h-3.5" />
                    <span>3-Second Hook Rule</span>
                  </div>
                  <p className="text-[11.5px] text-[#9D174D] leading-relaxed">
                    Open your edit with motion keyframes and bold karaoke captions in the first 3 seconds, then trim pauses cleanly.
                  </p>
                </div>

                <div className="rounded-xl bg-white border border-[#FBCFE8] p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#FF2E93]">
                    <Zap className="w-3.5 h-3.5" />
                    <span>Beat-Synced Clip Slots</span>
                  </div>
                  <p className="text-[11.5px] text-[#9D174D] leading-relaxed">
                    Mark 3–6 crisp replaceable clip slots with Beat-Sync Lock enabled so other creators export clean rhythmic edits.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onOpenAiWorkspace}
                  className="flex-1 h-9 rounded-xl voomcut-gradient text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Open Voomcut AI Suite</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenPostTemplate}
                  className="h-9 px-3.5 rounded-xl bg-white border border-[#FBCFE8] hover:border-[#FF2E93] text-xs font-semibold text-[#831843] cursor-pointer touch-manipulation whitespace-nowrap"
                >
                  Post template
                </button>
              </div>
            </section>

            {/* Quick Template Publishing Checklist */}
            <section className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-4 space-y-2.5">
              <h2 className="text-xs font-bold text-[#831843]">
                High-Converting Template Checklist
              </h2>
              <div className="space-y-2">
                {[
                  {
                    label: 'Create at least 1 multi-clip video edit',
                    done: projects.length >= 1,
                  },
                  {
                    label: 'Publish a template with hashtags & cover frame',
                    done: templates.length >= 1,
                  },
                  {
                    label: MONETIZATION_ENABLED
                      ? 'Unlock Creator Eligibility'
                      : 'Keep sharing templates to reach VoomCut Legend',
                    done: MONETIZATION_ENABLED
                      ? profile.isCreator || profile.creatorStatus === 'applied'
                      : levelStats.level >= 2 || templates.length >= 2,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl bg-white border border-[#FBCFE8] px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <span className="text-xs text-[#9D174D]">{item.label}</span>
                    {item.done ? (
                      <CheckCircle2 className="w-4 h-4 text-[#FF2E93] shrink-0" />
                    ) : (
                      <span className="text-[10.5px] text-[#BE185D] shrink-0">
                        Pending
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>

      {/* 10-Level Tier Benefits & Roadmap Sheet */}
      {showBenefitsSheet && (
        <div
          className="fixed inset-0 z-50 bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-lg max-h-[85vh] rounded-t-3xl sm:rounded-2xl bg-white border border-[#FBCFE8] flex flex-col overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]">
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between shrink-0 bg-[#FFF5FA]">
              <div>
                <h2 className="text-sm font-bold text-[#831843]">
                  Voomcut 10-Level Creator Tiers
                </h2>
                <p className="text-[11px] text-[#BE185D]">
                  Current: Lv.{levelStats.tier.level} {levelStats.tier.name} ·{' '}
                  {levelStats.totalXp.toLocaleString()} XP
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBenefitsSheet(false)}
                aria-label="Close tier benefits"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#831843] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll p-3.5 space-y-2.5">
              {VOOMCUT_CREATOR_TIERS.map((tier) => {
                const isCurrent = tier.level === levelStats.tier.level;
                const isFocused = focusedTierLevel === tier.level;
                const unlocked = tier.level <= levelStats.tier.level;
                const rangeLabel = tier.nextXp
                  ? `${tier.minXp.toLocaleString()}–${tier.nextXp.toLocaleString()} XP`
                  : `${tier.minXp.toLocaleString()}+ XP`;

                return (
                  <div
                    key={tier.level}
                    ref={(el) => {
                      benefitCardRefs.current[tier.level] = el;
                    }}
                    className={`rounded-2xl p-3 border transition-colors ${
                      isCurrent
                        ? 'bg-[#FFE4F1] border-[#FF2E93]'
                        : isFocused
                          ? 'bg-[#FFF0F8] border-[#FF65B8]'
                          : unlocked
                            ? 'bg-[#FFF5FA] border-[#FBCFE8]'
                            : 'bg-white border-[#FBCFE8] opacity-85'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <TierEmblem3D tier={tier} size={46} />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-bold text-[#831843] truncate">
                              Lv.{tier.level} {tier.name}
                            </span>
                            {isCurrent && (
                              <span className="px-1.5 py-0.5 rounded bg-[#FF2E93] text-white text-[9.5px] font-semibold">
                                Current
                              </span>
                            )}
                          </div>
                          <span className="font-mono-tabular text-[10.5px] text-[#BE185D] shrink-0 flex items-center gap-1">
                            {unlocked ? (
                              <CheckCircle2 className="w-3 h-3 text-[#FF2E93]" />
                            ) : (
                              <Lock className="w-3 h-3 text-[#F472B6]" />
                            )}
                            <span>{rangeLabel}</span>
                          </span>
                        </div>
                        <p className="text-[11px] text-[#9D174D] leading-snug">
                          {tier.tagline}
                        </p>
                        <ul className="pt-1 space-y-1">
                          {tier.perks.map((perk) => (
                            <li
                              key={perk}
                              className="text-[10.5px] text-[#831843] flex items-start gap-1.5"
                            >
                              <Award
                                className="w-3 h-3 shrink-0 mt-0.5"
                                style={{
                                  color: unlocked
                                    ? tier.primaryColor
                                    : '#F472B6',
                                }}
                              />
                              <span>{perk}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Earnings Summary Modal */}
      {MONETIZATION_ENABLED && showEarningsModal && (
        <div
          className="fixed inset-0 z-50 bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-[#FBCFE8] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]">
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between bg-[#FFF5FA]">
              <div className="flex items-center gap-2">
                <Crown className="w-4 h-4 text-[#FF2E93]" />
                <h2 className="text-sm font-bold text-[#831843]">
                  Creator Earnings Summary
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowEarningsModal(false)}
                aria-label="Close earnings summary"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#831843] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-2.5 text-center">
                  <div className="text-[10px] text-[#BE185D]">Last 7 days</div>
                  <div className="font-mono-tabular text-sm font-bold text-[#831843] mt-0.5">
                    ${last7DaysUsd.toFixed(2)}
                  </div>
                </div>
                <div className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-2.5 text-center">
                  <div className="text-[10px] text-[#BE185D]">Total</div>
                  <div className="font-mono-tabular text-sm font-bold text-[#831843] mt-0.5">
                    ${totalRewardsUsd.toFixed(2)}
                  </div>
                </div>
                <div className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-2.5 text-center">
                  <div className="text-[10px] text-[#BE185D]">Balance</div>
                  <div className="font-mono-tabular text-sm font-bold voomcut-gradient-text mt-0.5">
                    ${balanceUsd.toFixed(2)}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-3 text-xs text-[#9D174D] leading-relaxed">
                {profile.isCreator
                  ? 'Your templates earn rewards based on qualified exports, saves, and active Creation Task campaigns.'
                  : 'Apply to become an official Voomcut Creator to unlock payouts from template uses and campaigns.'}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowEarningsModal(false);
                    onOpenRewardCenter();
                  }}
                  className="flex-1 h-9 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] text-xs font-semibold text-[#831843] cursor-pointer"
                >
                  Reward Center
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowEarningsModal(false);
                    onOpenApplyCreator();
                  }}
                  className="flex-1 h-9 rounded-xl voomcut-gradient text-white text-xs font-semibold cursor-pointer"
                >
                  {profile.isCreator ? 'Monetization' : 'Apply Now'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Help Modal */}
      {showHelpModal && (
        <div
          className="fixed inset-0 z-50 bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-[#FBCFE8] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]">
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between bg-[#FFF5FA]">
              <h2 className="text-sm font-bold text-[#831843]">
                How Creator Growth Works
              </h2>
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                aria-label="Close help"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#831843] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2.5 text-xs text-[#9D174D] leading-relaxed">
              <p>
                Every project you edit, template you publish, and use or save from other creators earns XP toward Voomcut&apos;s 10 Creator Tiers (from{' '}
                <strong className="text-[#831843]">Lv.1 Hatchling</strong> up to{' '}
                <strong className="text-[#831843]">Lv.10 VoomCut Legend</strong>).
              </p>
              <p className="text-[#BE185D]">
                {MONETIZATION_ENABLED
                  ? 'Higher levels unlock priority feed placement, deeper export analytics, bonus XP multipliers, and enhanced template monetization rewards.'
                  : 'Higher levels unlock priority feed placement, deeper export analytics, and bonus XP multipliers as you share templates.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setShowHelpModal(false);
                  setShowBenefitsSheet(true);
                }}
                className="w-full h-9 rounded-xl voomcut-gradient text-white text-xs font-semibold cursor-pointer"
              >
                View All 10 Tiers &amp; Perks
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function TierEmblem3D({
  tier,
  size = 84,
}: {
  tier: CreatorTier;
  size?: number;
}) {
  const gradId = `vc-tier-grad-${tier.level}-${size}`;
  const bevelId = `vc-tier-bevel-${tier.level}-${size}`;
  const shineId = `vc-tier-shine-${tier.level}-${size}`;

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{width: size, height: size}}
    >
      <div
        aria-hidden="true"
        className="absolute inset-1 rounded-full blur-md opacity-45"
        style={{background: tier.glowColor}}
      />
      <svg
        viewBox="0 0 96 96"
        width={size}
        height={size}
        className="relative drop-shadow-[0_6px_14px_rgba(255,46,147,0.28)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={tier.primaryColor} />
            <stop offset="52%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="100%" stopColor={tier.secondaryColor} />
          </linearGradient>
          <linearGradient id={bevelId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFF5FA" />
            <stop offset="100%" stopColor="#FFE4F1" />
          </linearGradient>
          <linearGradient id={shineId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.7" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#FF2E93" stopOpacity="0.2" />
          </linearGradient>
        </defs>

        {/* Outer Faceted Shield */}
        <path
          d="M48 6 L82 20 L78 58 L48 90 L18 58 L14 20 Z"
          fill={`url(#${gradId})`}
        />
        {/* Inner Recessed 3D Plate */}
        <path
          d="M48 12 L76 24 L72 55 L48 82 L24 55 L20 24 Z"
          fill={`url(#${bevelId})`}
        />
        {/* Top Facet Specular Highlight */}
        <path
          d="M48 12 L76 24 L48 48 L20 24 Z"
          fill={`url(#${shineId})`}
          opacity="0.5"
        />
        {/* Voomcut Play / Diamond Core */}
        <polygon
          points="41,35 41,61 63,48"
          fill={`url(#${gradId})`}
        />
        {/* Tier Level Pill at Bottom */}
        <rect
          x="29"
          y="64"
          width="38"
          height="14"
          rx="7"
          fill="#FF2E93"
          stroke="#FFFFFF"
          strokeWidth="1.2"
        />
        <text
          x="48"
          y="74"
          textAnchor="middle"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="800"
          fontSize="8.5"
          fill="#FFFFFF"
        >
          LV.{tier.level}
        </text>
      </svg>
    </div>
  );
}
