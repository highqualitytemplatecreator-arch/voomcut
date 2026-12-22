import {MONETIZATION_ENABLED} from '../config/features';
import type {CreatorProfile, PublishedTemplate, VoomcutProject} from '../types/editor';

export interface CreatorTier {
  level: number;
  name: string;
  minXp: number;
  nextXp: number | null;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
  badgeGradient: string;
  perks: string[];
}

export const VOOMCUT_CREATOR_TIERS: readonly CreatorTier[] = [
  {
    level: 1,
    name: 'Hatchling',
    minXp: 0,
    nextXp: 500,
    tagline: 'Just starting out — publish your first templates.',
    primaryColor: '#FF70B8',
    secondaryColor: '#FFFFFF',
    glowColor: 'rgba(255, 112, 184, 0.35)',
    badgeGradient: 'linear-gradient(135deg, #FF70B8 0%, #FFB8DC 55%, #FFFFFF 100%)',
    perks: [
      'Publish reusable templates to the VoomCut feed',
      'Auto-generated cover & slot tagging',
      'Basic 30-day view & use counters',
    ],
  },
  {
    level: 2,
    name: 'Feather',
    minXp: 500,
    nextXp: 1500,
    tagline: 'Building momentum with consistent posts and saves.',
    primaryColor: '#F472B6',
    secondaryColor: '#FFF5FA',
    glowColor: 'rgba(244, 114, 182, 0.38)',
    badgeGradient: 'linear-gradient(135deg, #EC4899 0%, #F472B6 55%, #FFF5FA 100%)',
    perks: [
      'Custom template cover frame capture',
      'Follower update alerts on new posts',
      'Expanded template library slots',
    ],
  },
  {
    level: 3,
    name: 'Night Eye',
    minXp: 1500,
    nextXp: 3000,
    tagline: 'Sharpening your eye for transitions, timing & color.',
    primaryColor: '#FF5CAA',
    secondaryColor: '#FFFFFF',
    glowColor: 'rgba(255, 92, 170, 0.38)',
    badgeGradient: 'linear-gradient(135deg, #FF85C0 0%, #FFFFFF 45%, #FF2E93 100%)',
    perks: [
      'Signature transition & color LUT presets',
      'Beat-sync lock for multi-clip templates',
      'Profile Night Eye showcase ring',
    ],
  },
  {
    level: 4,
    name: 'Wing Builder',
    minXp: 3000,
    nextXp: 5000,
    tagline: 'Growing your reach with steady template remixes.',
    primaryColor: '#FB7185',
    secondaryColor: '#FFF1F6',
    glowColor: 'rgba(251, 113, 133, 0.35)',
    badgeGradient: 'linear-gradient(135deg, #F43F5E 0%, #FDA4AF 50%, #FFFFFF 100%)',
    perks: [
      'Remix attribution & creator card badge',
      'Priority audio & clip check queue',
      'Creation task XP boost (1.1x)',
    ],
  },
  {
    level: 5,
    name: 'Wise Owl',
    minXp: 5000,
    nextXp: 8000,
    tagline: 'Trusted creator unlocking priority feed placement.',
    primaryColor: '#FF5CAA',
    secondaryColor: '#FFFFFF',
    glowColor: 'rgba(255, 92, 170, 0.4)',
    badgeGradient: 'linear-gradient(135deg, #FFFFFF 0%, #FF8EC7 48%, #FF2E93 100%)',
    perks: [
      'Priority placement in Trending templates',
      'Pinned creator profile template spotlight',
      'Weekly retention & remix insights',
    ],
  },
  {
    level: 6,
    name: 'Golden Owl',
    minXp: 8000,
    nextXp: 12000,
    tagline: 'Proven storyteller with deeper creator analytics.',
    primaryColor: '#EC4899',
    secondaryColor: '#FFE4F1',
    glowColor: 'rgba(236, 72, 153, 0.42)',
    badgeGradient: 'linear-gradient(135deg, #DB2777 0%, #F472B6 55%, #FFE4F1 100%)',
    perks: [
      'Deep export completion & clip insights',
      'Verified Golden Owl badge on cards',
      'Priority review for Creation Tasks',
    ],
  },
  {
    level: 7,
    name: 'Laurel Keeper',
    minXp: 12000,
    nextXp: 18000,
    tagline: 'High-impact editor with featured slots & bonus XP.',
    primaryColor: '#E11D48',
    secondaryColor: '#FFFFFF',
    glowColor: 'rgba(225, 29, 72, 0.38)',
    badgeGradient: 'linear-gradient(135deg, #BE123C 0%, #FB7185 52%, #FFFFFF 100%)',
    perks: [
      'Eligible for Home & Templates featured slots',
      '+25% bonus XP on every published template',
      'Early access to VoomCut AI Studio effects',
    ],
  },
  {
    level: 8,
    name: 'Shield Creator',
    minXp: 18000,
    nextXp: 26000,
    tagline: 'Respected creator protecting signature studio craft.',
    primaryColor: '#BE185D',
    secondaryColor: '#FF2E93',
    glowColor: 'rgba(190, 24, 93, 0.4)',
    badgeGradient: 'linear-gradient(135deg, #831843 0%, #DB2777 50%, #FF5CAA 100%)',
    perks: [
      'Animated Shield Creator profile crest',
      'Signature locked-clip style attribution',
      '4K export watermark customization',
    ],
  },
  {
    level: 9,
    name: 'Crowned Owl',
    minXp: 26000,
    nextXp: 38000,
    tagline: 'Trendsetter driving popular templates across VoomCut.',
    primaryColor: '#FF2E93',
    secondaryColor: '#FFFFFF',
    glowColor: 'rgba(255, 46, 147, 0.45)',
    badgeGradient: 'linear-gradient(135deg, #DB2777 0%, #FFFFFF 42%, #FF2E93 100%)',
    perks: [
      'Featured Crowned Owl spotlight across feed',
      'Direct community challenge invitations',
      'Top-tier XP multiplier on remixes',
    ],
  },
  {
    level: 10,
    name: 'VoomCut Legend',
    minXp: 38000,
    nextXp: null,
    tagline: 'Peak VoomCut creator with the Legend emblem.',
    primaryColor: '#DB2777',
    secondaryColor: '#FF2E93',
    glowColor: 'rgba(255, 46, 147, 0.5)',
    badgeGradient: 'linear-gradient(135deg, #9D174D 0%, #FF2E93 52%, #FFFFFF 100%)',
    perks: [
      'VoomCut Legend 3D emblem across all feeds',
      'Signature spotlight on Trending templates',
      'Full VoomCut Studio creative perks',
    ],
  },
];

export interface CreatorLevelStats {
  tier: CreatorTier;
  nextTier: CreatorTier | null;
  level: number;
  totalXp: number;
  nextThresholdXp: number;
  xpIntoCurrentTier: number;
  xpNeededInTier: number;
  progressPercent: number;
  unlockedPerksCount: number;
}

export function getTierForXp(xp: number): CreatorTier {
  const safeXp = Math.max(0, Math.floor(xp));
  let matched = VOOMCUT_CREATOR_TIERS[0];
  for (const tier of VOOMCUT_CREATOR_TIERS) {
    if (safeXp >= tier.minXp) {
      matched = tier;
    }
  }
  return matched;
}

export function filterOwnTemplates(
  templates: PublishedTemplate[],
  profile: CreatorProfile,
  authUserId?: string | null
): PublishedTemplate[] {
  const normalizedHandle = (profile.handle || '').trim().toLowerCase();
  return templates.filter((t) => {
    if (authUserId) {
      if (t.creatorId) return t.creatorId === authUserId;
      if (t.source === 'local') return true;
      const tplHandle = (t.creatorHandle || '').trim().toLowerCase();
      return Boolean(
        normalizedHandle &&
          tplHandle &&
          tplHandle === normalizedHandle &&
          normalizedHandle !== '@guest.voomcut'
      );
    }
    if (t.creatorId) return false;
    const tplHandle = (t.creatorHandle || '').trim().toLowerCase();
    if (t.source === 'local') {
      return !tplHandle || tplHandle === normalizedHandle;
    }
    return false;
  });
}

export function computeCreatorLevelStats(input: {
  profile: CreatorProfile;
  projects: VoomcutProject[];
  templates: PublishedTemplate[];
  totalViews: number;
  totalUses: number;
  completedTasksCount?: number;
  authUserPresent: boolean;
}): CreatorLevelStats {
  const {
    profile,
    templates,
    totalViews,
    totalUses,
    completedTasksCount = 0,
  } = input;

  const likesTotal = templates.reduce(
    (sum, t) => sum + (Number(t.likesCount) || 0),
    0
  );

  // Real progression strictly from the creator's own templates, views/uses, completed tasks, and verified status
  const activityXp =
    templates.length * 250 +
    totalUses * 45 +
    likesTotal * 20 +
    Math.floor(totalViews * 0.5) +
    completedTasksCount * 100 +
    (profile.isCreator
      ? 500
      : profile.creatorStatus === 'applied'
        ? 150
        : 0) +
    (profile.isPro ? 200 : 0);

  const storedXp = Math.max(0, Number(profile.creatorXp) || 0);
  const totalXp = Math.max(storedXp, activityXp);

  const tier = getTierForXp(totalXp);
  const nextTier =
    VOOMCUT_CREATOR_TIERS.find((t) => t.level === tier.level + 1) ?? null;

  const nextThresholdXp = tier.nextXp ?? tier.minXp;
  const xpIntoCurrentTier = Math.max(0, totalXp - tier.minXp);
  const xpNeededInTier = tier.nextXp
    ? Math.max(1, tier.nextXp - tier.minXp)
    : 1;
  const progressPercent = tier.nextXp
    ? Math.min(
        100,
        xpIntoCurrentTier > 0
          ? Math.max(3, Math.round((xpIntoCurrentTier / xpNeededInTier) * 100))
          : 0
      )
    : 100;

  const unlockedPerksCount = VOOMCUT_CREATOR_TIERS.filter(
    (t) => t.level <= tier.level
  ).reduce((sum, t) => sum + t.perks.length, 0);

  return {
    tier,
    nextTier,
    level: tier.level,
    totalXp,
    nextThresholdXp,
    xpIntoCurrentTier,
    xpNeededInTier,
    progressPercent,
    unlockedPerksCount,
  };
}

export type GrowthMissionAction =
  | 'new-video'
  | 'post-template'
  | 'open-templates'
  | 'apply-creator';

export interface GrowthMission {
  id: string;
  title: string;
  rewardLabel: string;
  current: number;
  target: number;
  action: GrowthMissionAction;
  completed: boolean;
}

export function buildGrowthMissions(input: {
  profile: CreatorProfile;
  projects: VoomcutProject[];
  templates: PublishedTemplate[];
  totalUses: number;
}): GrowthMission[] {
  const {profile, projects, templates, totalUses} = input;

  return [
    {
      id: 'mission-post-5',
      title: 'Publish templates to Voomcut feed',
      rewardLabel: '+250 XP per post',
      current: Math.min(5, templates.length),
      target: 5,
      action: 'post-template',
      completed: templates.length >= 5,
    },
    {
      id: 'mission-first-pro',
      title: 'Reach 10 template uses from creators',
      rewardLabel: '+45 XP per use',
      current: Math.min(10, totalUses),
      target: 10,
      action: 'open-templates',
      completed: totalUses >= 10,
    },
    {
      id: 'mission-edit-3',
      title: 'Create & edit multi-track projects',
      rewardLabel: '+60 XP each',
      current: Math.min(3, projects.length),
      target: 3,
      action: 'new-video',
      completed: projects.length >= 3,
    },
    {
      id: 'mission-creator-apply',
      title: 'Apply to become a Voomcut Creator',
      rewardLabel: MONETIZATION_ENABLED
        ? '+500 XP + Monetization'
        : '+500 XP + Verified Badge',
      current: profile.isCreator || profile.creatorStatus === 'applied' ? 1 : 0,
      target: 1,
      action: 'apply-creator',
      completed: profile.isCreator || profile.creatorStatus === 'applied',
    },
  ];
}
