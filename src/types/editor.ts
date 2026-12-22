export type AspectRatio = '9:16' | '16:9' | '1:1' | '4:5' | '3:4';
export type ExportResolution = '480p' | '720p' | '1080p' | '2k' | '4k';
export const EXPORT_FPS_PRESETS = [24, 25, 30, 48, 50, 60] as const;
export type ExportFps = number;
export type ExportBitrateMbps = 5 | 10 | 20 | 50 | 100;
export type ExportFormat = 'video' | 'gif';
export type WatermarkMode = 'voomcut' | 'outro' | 'both' | 'none';
export type ProjectMode = 'video' | 'photo';
export type TrackId = 'overlay' | 'text' | 'main' | 'audio' | 'fx';
export type MediaKind = 'video' | 'image' | 'audio';

export type BlendMode =
  | 'normal'
  | 'screen'
  | 'multiply'
  | 'overlay'
  | 'lighten'
  | 'darken'
  | 'color-dodge'
  | 'difference'
  | 'soft-light';

export type EasingType =
  | 'linear'
  | 'ease-in'
  | 'ease-in-quad'
  | 'ease-in-expo'
  | 'ease-out'
  | 'ease-out-quad'
  | 'ease-out-expo'
  | 'ease-in-out'
  | 'ease-back-out'
  | 'bounce'
  | 'bounce-soft'
  | 'elastic-bounce'
  | 'bezier';

export type BezierControlPoints = [number, number, number, number];

export type TransitionType =
  | 'cross-dissolve'
  | 'fade-black'
  | 'fade-white'
  | 'flash'
  | 'slide-left'
  | 'slide-right'
  | 'slide-up'
  | 'slide-down'
  | 'push-left'
  | 'zoom-in'
  | 'zoom-out'
  | 'spin-360'
  | 'whip-pan'
  | 'glitch-rgb'
  | 'wipe-diagonal'
  | 'circle-iris'
  | (string & {});

export interface ClipTransition {
  id: TransitionType;
  duration: number; // 0.1 to 2.0 seconds
}

export type MaskShapeType =
  | 'none'
  | 'circle'
  | 'rectangle'
  | 'split-h'
  | 'split-v'
  | 'heart'
  | 'star';

export interface ClipMask {
  type: MaskShapeType;
  size: number; // 10 to 150 (%)
  x: number; // -50 to 50 (%)
  y: number; // -50 to 50 (%)
  rotation: number; // -180 to 180 (deg)
  invert: boolean;
  feather: number; // 0 to 60 (px)
}

export interface ClipChromaKey {
  enabled: boolean;
  color: string; // hex e.g. '#00FF00'
  tolerance: number; // 0 to 100
  feather: number; // 0 to 60
}

export interface ClipVideoEffects {
  shake: number; // 0 to 100
  pulse: number; // 0 to 100
  vhs: number; // 0 to 100
  neonEdge: number; // 0 to 100
  mirrorSplit: 0 | 2 | 4;
  motionBlur: number; // 0 to 100
}

export type HslChannelId =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'cyan'
  | 'blue'
  | 'purple'
  | 'magenta';

export interface HslChannelValues {
  h: number; // -30 to 30
  s: number; // -100 to 100
  l: number; // -100 to 100
}

export type HslMixer = Record<HslChannelId, HslChannelValues>;

export type CropAspectPreset = 'free' | '1:1' | '4:5' | '9:16' | '16:9' | '3:4' | '4:3';

export interface ClipCrop {
  x: number; // 0 to 1 normalized left
  y: number; // 0 to 1 normalized top
  width: number; // 0.05 to 1 normalized width
  height: number; // 0.05 to 1 normalized height
  straighten: number; // -45 to 45 deg
  aspectPreset: CropAspectPreset;
}

export interface ClipFilterState {
  id: string; // 'none' or preset id
  intensity: number; // 0 to 100
}

export interface ClipTransform {
  scale: number; // 0.1 to 3.0
  x: number; // -100 to 100 (% of canvas width)
  y: number; // -100 to 100 (% of canvas height)
  rotation: number; // -180 to 180 deg
  flipH: boolean;
  flipV: boolean;
  opacity: number; // 0 to 1
}

export interface ClipAdjustments {
  brightness: number; // -100 to 100
  contrast: number; // -100 to 100
  saturation: number; // -100 to 100
  exposure: number; // -100 to 100
  temperature: number; // -100 to 100
  hueRotate: number; // -180 to 180
  blur: number; // 0 to 25
  vignette: number; // 0 to 100
  // Batch 2 Pro Color Grading & Tone/Detail
  highlights: number; // -100 to 100
  shadows: number; // -100 to 100
  whites: number; // -100 to 100
  blacks: number; // -100 to 100
  clarity: number; // -100 to 100 (Sharpen / Clarity)
  grain: number; // 0 to 100
  chromatic: number; // 0 to 100
  hsl?: HslMixer;
}

export type KeyframeChannel =
  | 'position'
  | 'scale'
  | 'rotation'
  | 'opacity'
  | 'filter'
  | 'blur';

export interface ClipKeyframe {
  id: string;
  timeOffset: number; // relative to clip start (seconds)
  scale: number;
  x: number;
  y: number;
  opacity: number;
  rotation?: number;
  filterIntensity?: number;
  blur?: number;
  easing?: EasingType;
  /** Custom cubic-bezier control handles [x1, y1, x2, y2] when easing === 'bezier'. */
  bezier?: BezierControlPoints;
  /** Which parameter tracks are anchored by this keyframe. Undefined = legacy/all channels. */
  channels?: KeyframeChannel[];
}

export type VoiceEffectPreset =
  | 'normal'
  | 'deep-bass'
  | 'chipmunk'
  | 'radio'
  | 'echo'
  | 'studio-vocal';

export type CaptionPreset =
  | 'none'
  | 'pop-bold'
  | 'karaoke'
  | 'neon-glow'
  | 'minimal';

export interface TrackAudioSettings {
  volume: number; // 0 to 2.0 (200%)
  muted: boolean;
  solo: boolean;
  ducking?: boolean;
}

export interface CaptionWordTiming {
  word: string;
  /** Seconds relative to clip start */
  start: number;
  /** Seconds relative to clip start */
  end: number;
}

export interface ClipTextStyle {
  text: string;
  fontFamily: string;
  fontSize: number; // 18 to 140 (relative to 1080 base)
  color: string;
  fontWeight: '400' | '600' | '700';
  shadow: boolean;
  outline: boolean;
  captionPreset?: CaptionPreset;
  highlightColor?: string;
  wordTimings?: CaptionWordTiming[];
}

export type ShapeKind =
  | 'rectangle'
  | 'circle'
  | 'arrow'
  | 'star'
  | 'badge'
  | 'lightning'
  | 'heart'
  | 'frame-corners';

export interface ClipShapeStyle {
  kind: ShapeKind;
  fillColor: string;
  strokeColor: string;
  strokeWidth: number; // 0 to 24
  cornerRadius: number; // 0 to 48
  size: number; // base width/height relative to 1080
  label?: string;
}

export interface DoodleStroke {
  id: string;
  points: {x: number; y: number}[]; // normalized 0..1 relative to canvas
  color: string;
  size: number; // relative to 1080px canvas
  opacity: number; // 0.1 to 1
  neon: boolean;
  eraser: boolean;
}

export interface CanvasFrameSettings {
  backgroundType: 'solid' | 'gradient' | 'blur';
  backgroundColor: string;
  gradientId: 'voomcut' | 'sunset' | 'midnight' | 'rose-gold';
  blurAmount: number; // 0 to 40
  padding: number; // 0 to 20 (% of canvas)
  borderRadius: number; // 0 to 64
  borderWidth: number; // 0 to 20
  borderColor: string;
  shadow: number; // 0 to 100
}

export interface MediaAsset {
  id: string;
  name: string;
  kind: MediaKind;
  duration: number; // seconds (for image default 5s)
  width?: number;
  height?: number;
  mimeType?: string;
  fileSizeBytes?: number;
  proxyReady?: boolean;
  /** Built-in asset path like /src/assets/images/... or null if stored in IndexedDB blob store */
  presetUrl?: string;
  /** Optional thumbnail data URL */
  thumbnailUrl?: string;
  /** Normalized peak amplitudes (0..1) decoded via Web Audio API */
  waveformPeaks?: number[];
  /** Detected beat onset timestamps in seconds */
  beatTimes?: number[];
  /** Silent segments detected in audio (seconds) */
  silentGaps?: {start: number; end: number}[];
}

export type SpeedRampPreset =
  | 'none'
  | 'montage'
  | 'hero-slowmo'
  | 'bullet-time'
  | 'flash';

export interface SpeedCurvePoint {
  x: number; // 0..1 normalized clip timeline progress
  y: number; // 0.25..4.0 speed multiplier
}

export interface AiCutoutSettings {
  enabled: boolean;
  softness: number; // 0 to 30
  threshold: number; // 10 to 90
  maskDataUrl?: string;
  engine?: 'webgpu' | 'canvas';
  strokeWidth?: number; // 0 to 16
  strokeColor?: string;
}

export type AnimationMode = 'in' | 'out' | 'combo';
export type EffectTabId = 'video' | 'body' | 'style' | 'ai';

export interface ClipAnimationSlot {
  id: string;
  duration: number; // 0.2 to 3.0 seconds
}

export interface ClipAnimationState {
  in?: ClipAnimationSlot;
  out?: ClipAnimationSlot;
  combo?: ClipAnimationSlot;
}

export interface ClipEffectPreset {
  id: string;
  tab: EffectTabId;
  intensity: number; // 0 to 100
  speed?: number; // 0.25 to 3.0
}

export interface SmartCutMarker {
  id: string;
  timeOffset: number; // relative to clip.startTime (seconds)
  label: string;
  kind: 'cut' | 'highlight' | 'beat';
}

export interface TimelineClip {
  id: string;
  track: TrackId;
  type: MediaKind | 'text' | 'shape' | 'doodle' | 'effect' | 'filter';
  name: string;
  mediaId?: string;
  startTime: number; // seconds on timeline
  duration: number; // seconds on timeline
  sourceStart: number; // seconds offset into media source
  sourceDuration: number; // total source duration in seconds
  speed: number; // 0.25 to 4.0
  speedRamp?: SpeedRampPreset;
  speedCurve?: SpeedCurvePoint[];
  pitchLocked?: boolean;
  volume: number; // 0 to 2.0 (0% to 200% boost)
  muted: boolean;
  solo?: boolean;
  ducking?: boolean;
  fadeIn?: number; // 0 to 5 seconds
  fadeOut?: number; // 0 to 5 seconds
  voicePreset?: VoiceEffectPreset;
  eqBands?: [number, number, number, number, number]; // -12 to +12 dB
  transform: ClipTransform;
  adjustments: ClipAdjustments;
  keyframes: ClipKeyframe[];
  aiMarkers?: SmartCutMarker[];
  textStyle?: ClipTextStyle;
  shapeStyle?: ClipShapeStyle;
  doodleStrokes?: DoodleStroke[];
  crop?: ClipCrop;
  filterPreset?: ClipFilterState;
  blendMode?: BlendMode;
  zIndex?: number;
  locked?: boolean;
  hidden?: boolean;
  colorTag?: string;
  // Batch 3 & Pro Studio Keyframe / Compositing / Effects / Animations
  transitionOut?: ClipTransition;
  mask?: ClipMask;
  chromaKey?: ClipChromaKey;
  aiCutout?: AiCutoutSettings;
  motionTrackSourceId?: string;
  videoEffects?: ClipVideoEffects;
  animation?: ClipAnimationState;
  effectPreset?: ClipEffectPreset;
  reversed?: boolean;
  // Pro Edit & AI flags
  videoQualityEnhanced?: boolean;
  noiseReduced?: boolean;
  voiceEnhanced?: boolean;
  eyeContactCorrected?: boolean;
  aiExpanded?: boolean;
  aiRemixedStyle?: string;
  aiHighlightApplied?: boolean;
  lipSyncScript?: string;
  retouch?: {
    smooth: number; // 0 to 100
    brighten: number; // 0 to 100
    clarity: number; // 0 to 100
  };
  relight?: {
    enabled: boolean;
    preset: 'studio' | 'warm' | 'cool' | 'neon';
    direction: 'left' | 'right' | 'center' | 'rim';
    intensity: number; // 0 to 100
  };
  stabilize?: number; // 0 to 100
  autoReframe?: {
    enabled: boolean;
    focus: 'center' | 'upper' | 'action';
  };
  templateEditable?: boolean;
}

export interface VoomcutProject {
  id: string;
  name: string;
  mode: ProjectMode;
  aspectRatio: AspectRatio;
  resolution: ExportResolution;
  fps: ExportFps;
  exportFormat?: ExportFormat;
  aiUltraHd?: boolean;
  exportBitrateMbps?: ExportBitrateMbps;
  watermarkMode?: WatermarkMode;
  clips: TimelineClip[];
  mediaLibrary: MediaAsset[];
  canvasFrame?: CanvasFrameSettings;
  trackSettings?: Partial<Record<TrackId, TrackAudioSettings>>;
  updatedAt: number;
  thumbnailUrl?: string;
}

export interface ColorPreset {
  id: string;
  name: string;
  adjustments: Partial<ClipAdjustments>;
  swatch: string;
}

export type TemplateCategory =
  | 'All'
  | 'Trending'
  | 'Cinematic'
  | 'Vlogs'
  | 'Shorts'
  | 'Reels'
  | 'Cinema'
  | 'Photo'
  | 'Beats';

export interface TemplateComment {
  id: string;
  authorName: string;
  authorHandle: string;
  authorAvatarUrl?: string;
  text: string;
  createdAt: number;
}

export interface TemplateAdvancedOptions {
  watermarkMode?: WatermarkMode;
  visibility?: 'public' | 'followers';
  allowRemixes?: boolean;
  beatSyncLock?: boolean;
}

export interface AudioCheckResult {
  status: 'passed' | 'warning';
  checkedAt: number;
  tracksChecked: number;
  summary: string;
}

export type CreatorXpSource =
  | 'template_publish'
  | 'template_use'
  | 'template_like'
  | 'template_favorite'
  | 'project_export'
  | 'creator_apply'
  | 'creator_bonus';

export interface CreatorXpLog {
  id: string;
  userId?: string | null;
  amount: number;
  source: CreatorXpSource;
  referenceId?: string;
  label: string;
  createdAt: number;
}

export type TemplateDailyEventType =
  | 'view'
  | 'use'
  | 'export'
  | 'like'
  | 'share'
  | 'favorite';

export type AnalyticsRegion = 'All' | 'North America' | 'Europe' | 'Asia-Pacific';

export interface TemplateDailyEvent {
  id: string;
  templateId: string;
  creatorId?: string | null;
  eventType: TemplateDailyEventType;
  eventDate: string; // YYYY-MM-DD
  region: Exclude<AnalyticsRegion, 'All'>;
  createdAt: number;
}

export type PayoutMethod =
  | 'PayPal'
  | 'Bank Transfer'
  | 'Mobile Money'
  | 'Stripe Connect';

export type PayoutRequestStatus = 'Pending' | 'Processing' | 'Paid';

export interface PayoutRequest {
  id: string;
  userId?: string | null;
  amountUsd: number;
  method: PayoutMethod;
  accountSummary: string;
  note?: string;
  status: PayoutRequestStatus;
  createdAt: number;
  syncedToCloud?: boolean;
}

export type SpaceKind = 'personal' | 'shared';
export type SpaceItemKind = 'folder' | 'draft' | 'video' | 'image' | 'audio';

export interface CloudSpaceItem {
  id: string;
  spaceId: string;
  folderId?: string | null;
  kind: SpaceItemKind;
  name: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
  mimeType?: string;
  sizeBytes: number;
  projectSnapshot?: VoomcutProject;
  addedByHandle?: string;
  createdAt: number;
  updatedAt: number;
}

export interface CloudSpace {
  id: string;
  ownerId?: string | null;
  name: string;
  kind: SpaceKind;
  description?: string;
  memberHandles: string[];
  inviteCode: string;
  items: CloudSpaceItem[];
  createdAt: number;
  updatedAt: number;
  syncedToCloud?: boolean;
}

export interface PublishedTemplate {
  id: string;
  title: string;
  description?: string;
  category?: Exclude<TemplateCategory, 'All'>;
  hashtags?: string[];
  taskId?: string;
  clipCount?: number;
  editableClipIds?: string[];
  lockedClipIds?: string[];
  audioInfo?: {
    tracksCount: number;
    trackNames: string[];
  };
  aspectRatio: AspectRatio;
  mode: ProjectMode;
  duration: number;
  thumbnailUrl?: string;
  previewVideoUrl?: string;
  creatorId?: string | null;
  creatorName?: string;
  creatorHandle?: string;
  creatorAvatarUrl?: string;
  creatorPreliscoUrl?: string;
  creatorVoomcutId?: string;
  viewsCount: number;
  usesCount: number;
  likesCount?: number;
  bookmarksCount?: number;
  commentsCount?: number;
  advancedOptions?: TemplateAdvancedOptions;
  audioCheck?: AudioCheckResult;
  projectSnapshot: VoomcutProject;
  publishedAt: number;
  source?: 'local' | 'supabase';
}

export type AppLanguage =
  | 'English'
  | 'French'
  | 'Spanish'
  | 'Portuguese'
  | 'Arabic'
  | 'Hindi'
  | 'Yoruba'
  | 'Hausa'
  | 'Igbo';

export const APP_LANGUAGES: readonly AppLanguage[] = [
  'English',
  'French',
  'Spanish',
  'Portuguese',
  'Arabic',
  'Hindi',
  'Yoruba',
  'Hausa',
  'Igbo',
];

export interface BlockedCreator {
  id: string;
  handle: string;
  displayName: string;
  blockedAt: number;
}

export interface ViewHistoryEntry {
  templateId: string;
  title: string;
  aspectRatio: AspectRatio;
  thumbnailUrl?: string;
  creatorName?: string;
  viewedAt: number;
}

export interface InspirationNote {
  id: string;
  title: string;
  aspectRatio: AspectRatio;
  prompt: string;
  createdAt: number;
}

export type CommentPermission = 'everyone' | 'followers' | 'nobody';

export interface CreatorPrivacySettings {
  privateAccount: boolean;
  showLikesOnProfile: boolean;
  showFollowingList: boolean;
  showFavoritesOnProfile: boolean;
  showCreatorLevelBadge: boolean;
  allowTemplateComments: CommentPermission;
  allowTemplateRemixes: boolean;
  allowProfileShareCard: boolean;
  allowDiscoveryInFeed: boolean;
  hideActivityStatus: boolean;
}

export const DEFAULT_CREATOR_PRIVACY: CreatorPrivacySettings = {
  privateAccount: false,
  showLikesOnProfile: true,
  showFollowingList: false,
  showFavoritesOnProfile: false,
  showCreatorLevelBadge: true,
  allowTemplateComments: 'everyone',
  allowTemplateRemixes: true,
  allowProfileShareCard: true,
  allowDiscoveryInFeed: true,
  hideActivityStatus: true,
};

export function normalizeCreatorPrivacy(
  raw?: Partial<CreatorPrivacySettings> | null
): CreatorPrivacySettings {
  const commentPerm =
    raw?.allowTemplateComments === 'followers' ||
    raw?.allowTemplateComments === 'nobody'
      ? raw.allowTemplateComments
      : 'everyone';
  return {
    privateAccount: Boolean(raw?.privateAccount ?? DEFAULT_CREATOR_PRIVACY.privateAccount),
    showLikesOnProfile:
      raw?.showLikesOnProfile ?? DEFAULT_CREATOR_PRIVACY.showLikesOnProfile,
    showFollowingList:
      raw?.showFollowingList ?? DEFAULT_CREATOR_PRIVACY.showFollowingList,
    showFavoritesOnProfile:
      raw?.showFavoritesOnProfile ?? DEFAULT_CREATOR_PRIVACY.showFavoritesOnProfile,
    showCreatorLevelBadge:
      raw?.showCreatorLevelBadge ?? DEFAULT_CREATOR_PRIVACY.showCreatorLevelBadge,
    allowTemplateComments: commentPerm,
    allowTemplateRemixes:
      raw?.allowTemplateRemixes ?? DEFAULT_CREATOR_PRIVACY.allowTemplateRemixes,
    allowProfileShareCard:
      raw?.allowProfileShareCard ?? DEFAULT_CREATOR_PRIVACY.allowProfileShareCard,
    allowDiscoveryInFeed:
      raw?.allowDiscoveryInFeed ?? DEFAULT_CREATOR_PRIVACY.allowDiscoveryInFeed,
    hideActivityStatus:
      raw?.hideActivityStatus ?? DEFAULT_CREATOR_PRIVACY.hideActivityStatus,
  };
}

export interface VoomcutPreferences {
  language: AppLanguage;
  addDefaultEnding: boolean;
  autoUploadCloud: boolean;
  syncWifiOnly: boolean;
  blockedUsers: BlockedCreator[];
  favoriteTemplateIds: string[];
  likedTemplateIds: string[];
  followedCreators?: string[];
  templateComments?: Record<string, TemplateComment[]>;
  purchasedItemIds: string[];
  viewHistory: ViewHistoryEntry[];
  inspirationNotes: InspirationNote[];
  privacy: CreatorPrivacySettings;
}

export const DEFAULT_VOOMCUT_PREFERENCES: VoomcutPreferences = {
  language: 'English',
  addDefaultEnding: false,
  autoUploadCloud: true,
  syncWifiOnly: false,
  blockedUsers: [],
  favoriteTemplateIds: [],
  likedTemplateIds: [],
  followedCreators: [],
  templateComments: {},
  purchasedItemIds: [],
  viewHistory: [],
  inspirationNotes: [],
  privacy: {...DEFAULT_CREATOR_PRIVACY},
};

export type CreatorSpecialty =
  | 'Video Templates'
  | 'Photo & Preset Templates'
  | 'Transitions & Effects'
  | 'AI Edit Templates';

export interface CreatorApplication {
  id?: string;
  userId?: string | null;
  displayName: string;
  handle: string;
  specialty: CreatorSpecialty;
  portfolioUrl?: string;
  bio: string;
  agreedTerms: boolean;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
}

export type ProfileGender = 'male' | 'female' | 'unspecified';

export type SocialPlatformId =
  | 'prelisco'
  | 'tiktok'
  | 'instagram'
  | 'stories'
  | 'youtube'
  | 'whatsapp'
  | 'facebook'
  | 'google';

export interface SocialLinkEntry {
  handle: string;
  url: string;
  displayOnProfile: boolean;
  linkedAt?: number;
}

export type ProfileSocialLinks = Partial<
  Record<SocialPlatformId, SocialLinkEntry>
>;

export interface CreatorProfile {
  id: string;
  email?: string;
  displayName: string;
  handle: string;
  bio: string;
  gender?: ProfileGender;
  avatarUrl?: string;
  coverUrl?: string;
  socialLinks?: ProfileSocialLinks;
  deactivated?: boolean;
  isPro: boolean;
  isCreator: boolean;
  creatorStatus: 'standard' | 'applied' | 'verified';
  accountStatus?: 'active' | 'suspended';
  moderationNote?: string;
  creatorLevel: number;
  creatorXp: number;
  followingCount: number;
  followersCount: number;
  likesCount: number;
  views30d: number;
  uses30d: number;
  rewardsUsd30d: number;
  portfolioUrl?: string;
  specialty?: string;
  appliedAt?: number;
  lastSyncedAt?: number;
  privacy?: CreatorPrivacySettings;
}

export interface VoomcutAdBanner {
  id: string;
  badge: string;
  headline: string;
  description: string;
  ctaLabel: string;
  ctaUrl?: string;
  placement?: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'banner';
  sortOrder: number;
}

export type NotificationCategory = 'Growth' | 'Rewards' | 'Campaigns' | 'Account';
export type NotificationChannel = 'messages' | 'interactions';

export interface CreatorNotification {
  id: string;
  title: string;
  body: string;
  category: NotificationCategory;
  channel: NotificationChannel;
  createdAt: number;
  read: boolean;
  isAnnouncement?: boolean;
  ctaUrl?: string;
  learnMoreLabel?: string;
  targetScreen?: 'tasks' | 'templates' | 'profile' | 'settings' | 'rewards';
}

export type TaskFilterCategory = 'All' | 'Monetized' | 'Free' | 'AI effects';

export interface VoomcutTask {
  id: string;
  title: string;
  description?: string;
  category: Exclude<TaskFilterCategory, 'All'>;
  status: 'Ongoing' | 'Completed';
  rewardUsd: number;
  thumbnailUrl?: string;
  aspectRatio?: AspectRatio;
}

export interface SupportTicket {
  id: string;
  subject: string;
  message: string;
  email?: string;
  createdAt: number;
  syncedToCloud: boolean;
}

export interface SupportMessage {
  id: string;
  userId?: string | null;
  senderRole: 'user' | 'admin';
  body: string;
  createdAt: number;
}

export interface VoomcutAppSettings {
  id: string;
  maintenanceMode: boolean;
  maintenanceMessage?: string;
  creatorApplicationsEnabled: boolean;
  aiToolsEnabled: boolean;
  proMonthlyPriceUsd: number;
  proAnnualPriceUsd: number;
  updatedAt?: number;
}

export const DEFAULT_VOOMCUT_APP_SETTINGS: VoomcutAppSettings = {
  id: 'global',
  maintenanceMode: false,
  creatorApplicationsEnabled: true,
  aiToolsEnabled: true,
  proMonthlyPriceUsd: 9.99,
  proAnnualPriceUsd: 59.99,
};

export type TemplateReportReason =
  | 'Copyright / Originality'
  | 'Inappropriate Content'
  | 'Broken Layout / Spam'
  | 'Other';

export interface TemplateReport {
  id: string;
  templateId: string;
  templateTitle: string;
  reason: TemplateReportReason;
  details?: string;
  reporterId?: string | null;
  createdAt: number;
  syncedToCloud: boolean;
}

export const HSL_CHANNELS: {id: HslChannelId; label: string; color: string; hueCenter: number}[] = [
  {id: 'red', label: 'Red', color: '#EF4444', hueCenter: 0},
  {id: 'orange', label: 'Orange', color: '#FF6B00', hueCenter: 30},
  {id: 'yellow', label: 'Yellow', color: '#FACC15', hueCenter: 60},
  {id: 'green', label: 'Green', color: '#22C55E', hueCenter: 120},
  {id: 'cyan', label: 'Cyan', color: '#06B6D4', hueCenter: 180},
  {id: 'blue', label: 'Blue', color: '#3B82F6', hueCenter: 235},
  {id: 'purple', label: 'Purple', color: '#8B5CF6', hueCenter: 275},
  {id: 'magenta', label: 'Magenta', color: '#FF2E93', hueCenter: 320},
];

export const DEFAULT_HSL_MIXER: HslMixer = {
  red: {h: 0, s: 0, l: 0},
  orange: {h: 0, s: 0, l: 0},
  yellow: {h: 0, s: 0, l: 0},
  green: {h: 0, s: 0, l: 0},
  cyan: {h: 0, s: 0, l: 0},
  blue: {h: 0, s: 0, l: 0},
  purple: {h: 0, s: 0, l: 0},
  magenta: {h: 0, s: 0, l: 0},
};

export const DEFAULT_CROP: ClipCrop = {
  x: 0,
  y: 0,
  width: 1,
  height: 1,
  straighten: 0,
  aspectPreset: 'free',
};

export const DEFAULT_CANVAS_FRAME: CanvasFrameSettings = {
  backgroundType: 'solid',
  backgroundColor: '#050508',
  gradientId: 'voomcut',
  blurAmount: 24,
  padding: 0,
  borderRadius: 0,
  borderWidth: 0,
  borderColor: '#FFFFFF',
  shadow: 0,
};

export const DEFAULT_TRANSFORM: ClipTransform = {
  scale: 1,
  x: 0,
  y: 0,
  rotation: 0,
  flipH: false,
  flipV: false,
  opacity: 1,
};

export const DEFAULT_ADJUSTMENTS: ClipAdjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  exposure: 0,
  temperature: 0,
  hueRotate: 0,
  blur: 0,
  vignette: 0,
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
  clarity: 0,
  grain: 0,
  chromatic: 0,
};

export const DEFAULT_TEXT_STYLE: ClipTextStyle = {
  text: 'VOOMCUT STUDIO',
  fontFamily: 'Plus Jakarta Sans',
  fontSize: 64,
  color: '#FFFFFF',
  fontWeight: '700',
  shadow: true,
  outline: false,
};

export const DEFAULT_MASK: ClipMask = {
  type: 'none',
  size: 72,
  x: 0,
  y: 0,
  rotation: 0,
  invert: false,
  feather: 6,
};

export const DEFAULT_CHROMA_KEY: ClipChromaKey = {
  enabled: false,
  color: '#00FF00',
  tolerance: 38,
  feather: 14,
};

export const DEFAULT_VIDEO_EFFECTS: ClipVideoEffects = {
  shake: 0,
  pulse: 0,
  vhs: 0,
  neonEdge: 0,
  mirrorSplit: 0,
  motionBlur: 0,
};

export const EQ_BAND_FREQUENCIES: readonly number[] = [60, 250, 1000, 4000, 12000];
export const EQ_BAND_LABELS: readonly string[] = ['60Hz', '250Hz', '1kHz', '4kHz', '12kHz'];
export const DEFAULT_EQ_BANDS: [number, number, number, number, number] = [0, 0, 0, 0, 0];
export const DEFAULT_TRACK_AUDIO: TrackAudioSettings = {
  volume: 1,
  muted: false,
  solo: false,
  ducking: false,
};

export type BeatAutoCutPreset = 'fast' | 'balanced' | 'cinematic';
