import type {AnimationMode, EffectTabId} from '../types/editor';

export type AnimationPreviewKind =
  | 'fade'
  | 'pop'
  | 'slide-up'
  | 'slide-down'
  | 'slide-left'
  | 'slide-right'
  | 'zoom'
  | 'spin'
  | 'flash'
  | 'glitch'
  | 'iris'
  | 'tilt3d'
  | 'shake'
  | 'bounce'
  | 'blur'
  | 'float'
  | 'pendulum'
  | 'whip';

export interface AnimationMotionParams {
  dx?: number;
  dy?: number;
  scaleFrom?: number;
  scaleTo?: number;
  rotDeg?: number;
  opacityFrom?: number;
  blurPx?: number;
  flash?: number;
  glitch?: number;
  iris?: boolean;
  cycles?: number;
  bounce?: boolean;
  overshoot?: number;
}

export type AnimationCategory =
  | 'Trending'
  | 'Basic'
  | 'Slide'
  | 'Zoom'
  | 'Spin'
  | 'Bounce'
  | 'Glitch'
  | 'Fade'
  | 'Pop'
  | 'Whip'
  | 'Light'
  | 'Mask'
  | '3D';

export interface AnimationPresetDef {
  id: string;
  label: string;
  mode: AnimationMode;
  category: AnimationCategory;
  accent: string;
  desc: string;
  previewKind: AnimationPreviewKind;
  motion: AnimationMotionParams;
}

export const ANIMATION_CATEGORIES = [
  'All',
  'Trending',
  'Basic',
  'Slide',
  'Zoom',
  'Spin',
  'Bounce',
  'Glitch',
  'Fade',
  'Pop',
  'Whip',
  'Light',
  'Mask',
  '3D',
] as const;

export function matchesAnimationCategory(
  preset: AnimationPresetDef,
  category: string
): boolean {
  if (category === 'All') return true;
  if (preset.category === category) return true;
  switch (category) {
    case 'Trending':
      return preset.previewKind === 'pop' || preset.previewKind === 'whip' || preset.previewKind === 'tilt3d';
    case 'Pop':
      return preset.previewKind === 'pop';
    case 'Whip':
      return preset.previewKind === 'whip';
    case 'Slide':
      return preset.previewKind.startsWith('slide-') || preset.previewKind === 'whip';
    case 'Zoom':
      return preset.previewKind === 'zoom' || (preset.motion.scaleFrom !== undefined && preset.motion.scaleFrom < 0.7);
    case 'Spin':
      return preset.previewKind === 'spin' || Math.abs(preset.motion.rotDeg ?? 0) >= 60;
    case 'Bounce':
      return preset.previewKind === 'bounce' || Boolean(preset.motion.bounce);
    case 'Glitch':
      return preset.previewKind === 'glitch' || preset.previewKind === 'shake';
    case 'Fade':
      return preset.previewKind === 'fade' || preset.previewKind === 'blur';
    case 'Light':
      return preset.previewKind === 'flash';
    case 'Mask':
      return preset.previewKind === 'iris' || Boolean(preset.motion.iris);
    case '3D':
      return preset.previewKind === 'tilt3d' || preset.previewKind === 'pendulum';
    default:
      return false;
  }
}

type AnimSeed = Omit<AnimationPresetDef, 'mode' | 'motion'> & {
  motion?: AnimationMotionParams;
};

function defaultMotionForPreview(
  mode: AnimationMode,
  kind: AnimationPreviewKind
): AnimationMotionParams {
  if (mode === 'combo') {
    switch (kind) {
      case 'pendulum':
        return {rotDeg: 8, cycles: 4};
      case 'bounce':
        return {dy: -6, scaleTo: 1.07, cycles: 4, bounce: true};
      case 'tilt3d':
        return {scaleTo: 1.14, rotDeg: 6, cycles: 2};
      case 'glitch':
        return {dx: 3, glitch: 0.65, cycles: 6};
      case 'flash':
        return {flash: 34, cycles: 3};
      case 'iris':
        return {iris: true, cycles: 1};
      case 'spin':
        return {rotDeg: 18, scaleTo: 1.12, cycles: 2};
      case 'float':
        return {dx: 2.5, dy: 4.5, cycles: 3};
      case 'shake':
        return {dx: 4, dy: 3, cycles: 10};
      case 'whip':
        return {dx: 14, rotDeg: 4, cycles: 3};
      case 'zoom':
        return {scaleTo: 1.18, cycles: 2};
      default:
        return {scaleTo: 1.1, cycles: 4, overshoot: 1.08};
    }
  }
  switch (kind) {
    case 'fade':
      return {opacityFrom: 0};
    case 'pop':
      return {scaleFrom: 0.25, overshoot: 1.14, opacityFrom: 0};
    case 'slide-up':
      return {dy: 40, opacityFrom: 0.1};
    case 'slide-down':
      return {dy: -40, opacityFrom: 0.1};
    case 'slide-left':
      return {dx: 54, opacityFrom: 0.1};
    case 'slide-right':
      return {dx: -54, opacityFrom: 0.1};
    case 'whip':
      return {dx: 72, rotDeg: -8, blurPx: 5, opacityFrom: 0.2};
    case 'zoom':
      return {scaleFrom: 0.42, opacityFrom: 0};
    case 'spin':
      return {rotDeg: 180, scaleFrom: 0.4, opacityFrom: 0};
    case 'bounce':
      return {scaleFrom: 0.35, bounce: true, opacityFrom: 0};
    case 'flash':
      return {flash: 125, opacityFrom: 0};
    case 'glitch':
      return {glitch: 0.85, dx: 4.5, opacityFrom: 0.15};
    case 'iris':
      return {iris: true};
    case 'tilt3d':
      return {rotDeg: 26, scaleFrom: 0.65, dy: 12, opacityFrom: 0};
    case 'shake':
      return {dx: 5, dy: 4, scaleFrom: 1.14};
    case 'blur':
      return {blurPx: 16, scaleFrom: 1.12, opacityFrom: 0};
    case 'float':
      return {dy: 18, opacityFrom: 0};
    case 'pendulum':
      return {rotDeg: 16, opacityFrom: 0};
  }
}

function buildAnimList(mode: AnimationMode, seeds: AnimSeed[]): AnimationPresetDef[] {
  return seeds.map((s) => ({
    ...s,
    mode,
    motion: s.motion ?? defaultMotionForPreview(mode, s.previewKind),
  }));
}

// 36 IN + 34 OUT + 35 COMBO = 105 distinct real-motion Animations
const IN_SEEDS: AnimSeed[] = [
  {id: 'fade-in', label: 'Fade In', category: 'Fade', accent: '#FF8C38', desc: 'Smooth opacity reveal', previewKind: 'fade'},
  {id: 'pop-in', label: 'Pop Up', category: 'Trending', accent: '#FF6B00', desc: 'Crisp scale spring entry', previewKind: 'pop'},
  {id: 'slide-up', label: 'Slide Up', category: 'Slide', accent: '#FF2E93', desc: 'Vertical upward glide', previewKind: 'slide-up'},
  {id: 'slide-down', label: 'Slide Down', category: 'Slide', accent: '#FF8C38', desc: 'Drop-in glide reveal', previewKind: 'slide-down'},
  {id: 'slide-left', label: 'Slide Left', category: 'Slide', accent: '#38BDF8', desc: 'Horizontal leftward enter', previewKind: 'slide-left'},
  {id: 'slide-right', label: 'Slide Right', category: 'Slide', accent: '#FB7185', desc: 'Rightward glide reveal', previewKind: 'slide-right'},
  {id: 'zoom-in-anim', label: 'Zoom In', category: 'Zoom', accent: '#FF2E93', desc: 'Punchy focal zoom', previewKind: 'zoom'},
  {id: 'spin-in', label: 'Spin In', category: 'Spin', accent: '#A855F7', desc: 'Dynamic rotation entry', previewKind: 'spin'},
  {id: 'bounce-in', label: 'Elastic Pop', category: 'Bounce', accent: '#FF2E93', desc: 'Springy double bounce', previewKind: 'bounce'},
  {id: 'flash-in', label: 'Light Flash', category: 'Light', accent: '#FACC15', desc: 'Bright exposure burst', previewKind: 'flash'},
  {id: 'glitch-in', label: 'RGB Glitch', category: 'Glitch', accent: '#22D3EE', desc: 'Digital slice flicker', previewKind: 'glitch'},
  {id: 'iris-in', label: 'Circle Iris', category: 'Mask', accent: '#FF6B00', desc: 'Radial aperture open', previewKind: 'iris'},
  {id: 'tilt-3d-in', label: '3D Flip', category: '3D', accent: '#EC4899', desc: 'Perspective swing open', previewKind: 'tilt3d'},
  {id: 'shake-in', label: 'Impact Shake', category: 'Trending', accent: '#F97316', desc: 'Beat-hit camera jolt', previewKind: 'shake'},
  {id: 'blur-in', label: 'Blur Reveal', category: 'Basic', accent: '#818CF8', desc: 'Rack-focus crisp reveal', previewKind: 'blur'},
  // New 21 In Animations
  {id: 'whip-left-in', label: 'Whip Left', category: 'Whip', accent: '#FF6B00', desc: 'Fast side whip entry', previewKind: 'whip', motion: {dx: 76, rotDeg: -9, blurPx: 6, opacityFrom: 0.25}},
  {id: 'whip-right-in', label: 'Whip Right', category: 'Whip', accent: '#FF2E93', desc: 'Fast right whip entry', previewKind: 'whip', motion: {dx: -76, rotDeg: 9, blurPx: 6, opacityFrom: 0.25}},
  {id: 'whip-up-in', label: 'Whip Up', category: 'Whip', accent: '#38BDF8', desc: 'High-speed vertical whip', previewKind: 'slide-up', motion: {dy: 68, blurPx: 5, scaleFrom: 0.92, opacityFrom: 0.2}},
  {id: 'whip-down-in', label: 'Whip Down', category: 'Whip', accent: '#FACC15', desc: 'Rapid top drop whip', previewKind: 'slide-down', motion: {dy: -68, blurPx: 5, scaleFrom: 0.92, opacityFrom: 0.2}},
  {id: 'pop-micro-in', label: 'Micro Pop', category: 'Pop', accent: '#FF8C38', desc: 'Subtle crisp 12% pop', previewKind: 'pop', motion: {scaleFrom: 0.78, overshoot: 1.08, opacityFrom: 0}},
  {id: 'pop-slam-in', label: 'Stamp Slam', category: 'Pop', accent: '#EF4444', desc: 'Oversized slam lock-in', previewKind: 'pop', motion: {scaleFrom: 1.65, overshoot: 0.94, opacityFrom: 0}},
  {id: 'pop-corner-in', label: 'Corner Pop', category: 'Pop', accent: '#EC4899', desc: 'Diagonal corner spring', previewKind: 'pop', motion: {dx: -24, dy: 24, scaleFrom: 0.4, overshoot: 1.1, opacityFrom: 0}},
  {id: 'zoom-punch-in', label: 'Zoom Punch', category: 'Zoom', accent: '#FF6B00', desc: 'Aggressive snap push', previewKind: 'zoom', motion: {scaleFrom: 1.48, blurPx: 4, opacityFrom: 0.1}},
  {id: 'zoom-macro-in', label: 'Macro Zoom', category: 'Zoom', accent: '#A855F7', desc: 'Deep lens pull reveal', previewKind: 'zoom', motion: {scaleFrom: 0.18, opacityFrom: 0}},
  {id: 'zoom-soft-in', label: 'Velvet Zoom', category: 'Zoom', accent: '#FB7185', desc: 'Gentle 15% glide zoom', previewKind: 'zoom', motion: {scaleFrom: 0.85, opacityFrom: 0}},
  {id: 'spin-360-in', label: 'Spin 360', category: 'Spin', accent: '#8B5CF6', desc: 'Full 360 twirl enter', previewKind: 'spin', motion: {rotDeg: -360, scaleFrom: 0.25, opacityFrom: 0}},
  {id: 'spin-quarter-in', label: 'Quarter Turn', category: 'Spin', accent: '#06B6D4', desc: '90-deg crisp snap turn', previewKind: 'spin', motion: {rotDeg: 90, scaleFrom: 0.75, opacityFrom: 0}},
  {id: 'spin-swirl-in', label: 'Swirl Blur', category: 'Spin', accent: '#FF2E93', desc: 'Motion-blurred spin in', previewKind: 'spin', motion: {rotDeg: 145, blurPx: 8, scaleFrom: 0.5, opacityFrom: 0}},
  {id: 'bounce-drop-in', label: 'Gravity Drop', category: 'Bounce', accent: '#FF5CAA', desc: 'Top drop bounce settle', previewKind: 'bounce', motion: {dy: -48, bounce: true, opacityFrom: 0}},
  {id: 'bounce-hop-in', label: 'Hop Enter', category: 'Bounce', accent: '#FBBF24', desc: 'Playful upward hop', previewKind: 'bounce', motion: {dy: 36, scaleFrom: 0.7, bounce: true, opacityFrom: 0}},
  {id: 'glitch-tear-in', label: 'Cyber Tear', category: 'Glitch', accent: '#22D3EE', desc: 'Horizontal scan tear', previewKind: 'glitch', motion: {glitch: 1.0, dx: 9, opacityFrom: 0.2}},
  {id: 'glitch-stutter-in', label: 'Frame Stutter', category: 'Glitch', accent: '#F43F5E', desc: 'Stepped signal stutter', previewKind: 'glitch', motion: {glitch: 0.7, dy: 5, scaleFrom: 1.08, opacityFrom: 0.1}},
  {id: 'fade-velvet-in', label: 'Velvet Fade', category: 'Fade', accent: '#FDA4AF', desc: 'Ultra-smooth soft reveal', previewKind: 'fade', motion: {opacityFrom: 0, blurPx: 4}},
  {id: 'fade-glide-in', label: 'Drift Reveal', category: 'Basic', accent: '#93C5FD', desc: 'Gentle hover fade-in', previewKind: 'float', motion: {dy: 14, opacityFrom: 0}},
  {id: 'tilt-horizon-in', label: 'Horizon Rise', category: '3D', accent: '#C084FC', desc: 'Cinematic tilt rise', previewKind: 'tilt3d', motion: {rotDeg: -18, dy: 20, scaleFrom: 0.8, opacityFrom: 0}},
  {id: 'flash-prism-in', label: 'Prism Burst', category: 'Light', accent: '#FDE047', desc: 'Luminous flash & bloom', previewKind: 'flash', motion: {flash: 145, scaleFrom: 1.15, opacityFrom: 0}},
];

const OUT_SEEDS: AnimSeed[] = [
  {id: 'fade-out', label: 'Fade Out', category: 'Fade', accent: '#FF8C38', desc: 'Smooth opacity exit', previewKind: 'fade'},
  {id: 'pop-out', label: 'Shrink Pop', category: 'Trending', accent: '#FF2E93', desc: 'Snap scale vanish', previewKind: 'pop'},
  {id: 'slide-out-down', label: 'Drop Out', category: 'Slide', accent: '#38BDF8', desc: 'Slide down off stage', previewKind: 'slide-down'},
  {id: 'slide-out-up', label: 'Slide Up Out', category: 'Slide', accent: '#F59E0B', desc: 'Swipe upward exit', previewKind: 'slide-up'},
  {id: 'slide-out-left', label: 'Slide Left Out', category: 'Slide', accent: '#FF6B00', desc: 'Side swipe left exit', previewKind: 'slide-left'},
  {id: 'slide-out-right', label: 'Slide Right Out', category: 'Slide', accent: '#EC4899', desc: 'Side swipe right exit', previewKind: 'slide-right'},
  {id: 'zoom-out-anim', label: 'Zoom Away', category: 'Zoom', accent: '#FF2E93', desc: 'Pull-back speed exit', previewKind: 'zoom'},
  {id: 'spin-out', label: 'Spin Out', category: 'Spin', accent: '#A855F7', desc: 'Twirl exit motion', previewKind: 'spin'},
  {id: 'flash-out', label: 'Flash Fade', category: 'Light', accent: '#FACC15', desc: 'Overexposed dissolve', previewKind: 'flash'},
  {id: 'glitch-out', label: 'Signal Cut', category: 'Glitch', accent: '#22D3EE', desc: 'Static tear shutoff', previewKind: 'glitch'},
  {id: 'iris-out', label: 'Iris Close', category: 'Mask', accent: '#FF6B00', desc: 'Closing circle wipe', previewKind: 'iris'},
  {id: 'blur-out', label: 'Blur Dissolve', category: 'Basic', accent: '#818CF8', desc: 'Soft defocus fade out', previewKind: 'blur'},
  // New 22 Out Animations
  {id: 'whip-out-left', label: 'Whip Out Left', category: 'Whip', accent: '#FF6B00', desc: 'Fast whip left vanish', previewKind: 'whip', motion: {dx: -78, rotDeg: -10, blurPx: 6, opacityFrom: 0}},
  {id: 'whip-out-right', label: 'Whip Out Right', category: 'Whip', accent: '#FF2E93', desc: 'Fast whip right vanish', previewKind: 'whip', motion: {dx: 78, rotDeg: 10, blurPx: 6, opacityFrom: 0}},
  {id: 'whip-out-up', label: 'Whip Skyward', category: 'Whip', accent: '#38BDF8', desc: 'Rapid upward whip exit', previewKind: 'slide-up', motion: {dy: -72, blurPx: 6, opacityFrom: 0}},
  {id: 'whip-out-down', label: 'Whip Plunge', category: 'Whip', accent: '#F97316', desc: 'Rapid downward whip exit', previewKind: 'slide-down', motion: {dy: 72, blurPx: 6, opacityFrom: 0}},
  {id: 'pop-burst-out', label: 'Pop Expand', category: 'Pop', accent: '#FF5CAA', desc: 'Scale up burst fade', previewKind: 'pop', motion: {scaleTo: 1.55, opacityFrom: 0}},
  {id: 'pop-micro-out', label: 'Micro Shrink', category: 'Pop', accent: '#FB923C', desc: 'Subtle crisp exit', previewKind: 'pop', motion: {scaleTo: 0.72, opacityFrom: 0}},
  {id: 'zoom-warp-out', label: 'Warp Exit', category: 'Zoom', accent: '#8B5CF6', desc: 'Rush forward zoom out', previewKind: 'zoom', motion: {scaleTo: 2.1, blurPx: 8, opacityFrom: 0}},
  {id: 'zoom-tiny-out', label: 'Pinpoint Out', category: 'Zoom', accent: '#06B6D4', desc: 'Shrink to center dot', previewKind: 'zoom', motion: {scaleTo: 0.08, opacityFrom: 0}},
  {id: 'spin-360-out', label: 'Vortex 360 Out', category: 'Spin', accent: '#A855F7', desc: 'Full 360 spiral exit', previewKind: 'spin', motion: {rotDeg: 360, scaleTo: 0.15, opacityFrom: 0}},
  {id: 'spin-quarter-out', label: 'Tilt Twist Out', category: 'Spin', accent: '#F43F5E', desc: '90-deg twist exit', previewKind: 'spin', motion: {rotDeg: -90, scaleTo: 0.65, opacityFrom: 0}},
  {id: 'bounce-drop-out', label: 'Bounce Drop', category: 'Bounce', accent: '#DB2777', desc: 'Elastic drop vanish', previewKind: 'bounce', motion: {dy: 50, bounce: true, opacityFrom: 0}},
  {id: 'bounce-shrink-out', label: 'Spring Shrink', category: 'Bounce', accent: '#FACC15', desc: 'Overshoot shrink out', previewKind: 'bounce', motion: {scaleTo: 0.12, overshoot: 1.15, opacityFrom: 0}},
  {id: 'glitch-tv-out', label: 'CRT Shutoff', category: 'Glitch', accent: '#22D3EE', desc: 'Retro tube collapse', previewKind: 'glitch', motion: {glitch: 0.95, scaleTo: 0.35, opacityFrom: 0}},
  {id: 'glitch-slice-out', label: 'Data Tear Out', category: 'Glitch', accent: '#EC4899', desc: 'Chromatic shear exit', previewKind: 'glitch', motion: {glitch: 0.8, dx: -10, opacityFrom: 0}},
  {id: 'fade-mist-out', label: 'Mist Fade', category: 'Fade', accent: '#94A3B8', desc: 'Airy blur opacity out', previewKind: 'fade', motion: {blurPx: 6, opacityFrom: 0}},
  {id: 'fade-sink-out', label: 'Soft Sink', category: 'Basic', accent: '#60A5FA', desc: 'Gentle drop dissolve', previewKind: 'float', motion: {dy: 16, opacityFrom: 0}},
  {id: 'flash-glow-out', label: 'Glow Vanish', category: 'Light', accent: '#FDE047', desc: 'Warm bloom fade out', previewKind: 'flash', motion: {flash: 110, scaleTo: 1.08, opacityFrom: 0}},
  {id: 'tilt-3d-out', label: '3D Swing Out', category: '3D', accent: '#FF2E93', desc: 'Perspective fold exit', previewKind: 'tilt3d', motion: {rotDeg: -26, dy: 14, scaleTo: 0.6, opacityFrom: 0}},
  {id: 'tilt-flip-out', label: 'Horizon Fold', category: '3D', accent: '#A855F7', desc: 'Tilted dive vanish', previewKind: 'tilt3d', motion: {rotDeg: 22, dy: -16, scaleTo: 0.55, opacityFrom: 0}},
  {id: 'shake-out', label: 'Shake Vanish', category: 'Trending', accent: '#EF4444', desc: 'Tremor fade exit', previewKind: 'shake', motion: {dx: 6, dy: 5, opacityFrom: 0}},
  {id: 'slide-diag-out', label: 'Corner Slide', category: 'Slide', accent: '#FB923C', desc: 'Diagonal corner exit', previewKind: 'slide-right', motion: {dx: 48, dy: 34, opacityFrom: 0}},
  {id: 'iris-soft-out', label: 'Soft Iris Out', category: 'Mask', accent: '#FF6B00', desc: 'Smooth vignette collapse', previewKind: 'iris', motion: {iris: true, opacityFrom: 0.2}},
];

const COMBO_SEEDS: AnimSeed[] = [
  {id: 'combo-pendulum', label: 'Pendulum', category: 'Trending', accent: '#FF6B00', desc: 'Gentle sway loop', previewKind: 'pendulum'},
  {id: 'combo-bounce', label: 'Bounce Beat', category: 'Bounce', accent: '#FF2E93', desc: 'Rhythmic pulse bounce', previewKind: 'bounce'},
  {id: 'combo-zoom-rock', label: 'Zoom & Rock', category: '3D', accent: '#A855F7', desc: '3D tilt zoom wave', previewKind: 'tilt3d'},
  {id: 'combo-glitch-pulse', label: 'Glitch Beat', category: 'Glitch', accent: '#22D3EE', desc: 'Syncopated RGB twitch', previewKind: 'glitch'},
  {id: 'combo-glow-breathe', label: 'Light Breathe', category: 'Light', accent: '#FACC15', desc: 'Luminous flash wave', previewKind: 'flash'},
  {id: 'combo-wipe-loop', label: 'Sweep Mask', category: 'Mask', accent: '#F97316', desc: 'In & out iris reveal', previewKind: 'iris'},
  {id: 'combo-spin-pop', label: 'Spin & Pop', category: 'Spin', accent: '#FF2E93', desc: 'Spin entrance & punch exit', previewKind: 'spin'},
  {id: 'combo-float', label: 'Drift Float', category: 'Basic', accent: '#38BDF8', desc: 'Smooth weightless hover', previewKind: 'float'},
  {id: 'combo-heartbeat', label: 'Heart Throb', category: 'Zoom', accent: '#F43F5E', desc: 'Double-beat focal pulse', previewKind: 'pop'},
  {id: 'combo-vortex', label: 'Vortex Whip', category: '3D', accent: '#8B5CF6', desc: '360 whip zoom loop', previewKind: 'spin'},
  {id: 'combo-elastic', label: 'Elastic Sway', category: 'Bounce', accent: '#FF2E93', desc: 'Elastic stretch bounce', previewKind: 'bounce'},
  // New 24 Combo Animations
  {id: 'combo-whip-rock', label: 'Whip Sway', category: 'Whip', accent: '#FF6B00', desc: 'Fast side-to-side whip', previewKind: 'whip', motion: {dx: 12, rotDeg: 5, cycles: 3}},
  {id: 'combo-whip-bounce', label: 'Whip Bounce', category: 'Whip', accent: '#FF2E93', desc: 'Dynamic horizontal bounce', previewKind: 'whip', motion: {dx: 9, dy: 4, cycles: 4}},
  {id: 'combo-zoom-pulse', label: 'Beat Zoom', category: 'Zoom', accent: '#FF8C38', desc: 'Rhythmic 16% focal beat', previewKind: 'zoom', motion: {scaleTo: 1.16, cycles: 4}},
  {id: 'combo-zoom-drift', label: 'Ken Burns', category: 'Zoom', accent: '#FB923C', desc: 'Slow cinema push drift', previewKind: 'zoom', motion: {scaleTo: 1.14, dx: 2, cycles: 1}},
  {id: 'combo-zoom-slam', label: 'Drop Zoom', category: 'Zoom', accent: '#F43F5E', desc: 'Punch zoom & recover', previewKind: 'zoom', motion: {scaleTo: 1.24, cycles: 2}},
  {id: 'combo-spin-swirl', label: 'Swirl Loop', category: 'Spin', accent: '#A855F7', desc: 'Continuous subtle swirl', previewKind: 'spin', motion: {rotDeg: 14, scaleTo: 1.08, cycles: 3}},
  {id: 'combo-turntable', label: 'Turntable', category: 'Spin', accent: '#6366F1', desc: 'Smooth deck spin rock', previewKind: 'spin', motion: {rotDeg: 22, cycles: 2}},
  {id: 'combo-pop-beat', label: 'Pop Tempo', category: 'Pop', accent: '#FF6B00', desc: 'Clean tempo scale pop', previewKind: 'pop', motion: {scaleTo: 1.12, cycles: 5}},
  {id: 'combo-pop-tilt', label: 'Pop & Tilt', category: 'Pop', accent: '#EC4899', desc: 'Playful alternating tilt', previewKind: 'pop', motion: {scaleTo: 1.1, rotDeg: 6, cycles: 4}},
  {id: 'combo-double-hop', label: 'Double Hop', category: 'Bounce', accent: '#FF5CAA', desc: 'Energetic twin hop loop', previewKind: 'bounce', motion: {dy: -8, scaleTo: 1.05, cycles: 6}},
  {id: 'combo-jelly', label: 'Jelly Vibe', category: 'Bounce', accent: '#22D3EE', desc: 'Squishy wave bounce', previewKind: 'bounce', motion: {dy: -5, rotDeg: 4, scaleTo: 1.09, cycles: 5}},
  {id: 'combo-glitch-strobe', label: 'Cyber Strobe', category: 'Glitch', accent: '#22D3EE', desc: 'High-energy glitch wave', previewKind: 'glitch', motion: {glitch: 0.78, dx: 4, cycles: 8}},
  {id: 'combo-twitch', label: 'Micro Twitch', category: 'Glitch', accent: '#F43F5E', desc: 'Fast subtle edge jitter', previewKind: 'shake', motion: {dx: 2.8, dy: 2.2, cycles: 12}},
  {id: 'combo-flash-beat', label: 'Sunset Pulse', category: 'Light', accent: '#FACC15', desc: 'Warm rhythmic exposure', previewKind: 'flash', motion: {flash: 42, scaleTo: 1.05, cycles: 4}},
  {id: 'combo-flash-halo', label: 'Halo Breathe', category: 'Light', accent: '#FDE047', desc: 'Soft luminous breathe', previewKind: 'fade', motion: {flash: 25, opacityFrom: 0.78, cycles: 3}},
  {id: 'combo-slide-glide', label: 'Horizontal Pan', category: 'Slide', accent: '#38BDF8', desc: 'Smooth sideways camera pan', previewKind: 'slide-left', motion: {dx: 7, scaleTo: 1.08, cycles: 2}},
  {id: 'combo-slide-rise', label: 'Vertical Tilt', category: 'Slide', accent: '#FB7185', desc: 'Vertical pan drift loop', previewKind: 'slide-up', motion: {dy: 6, scaleTo: 1.08, cycles: 2}},
  {id: 'combo-fade-pulse', label: 'Mist Pulse', category: 'Fade', accent: '#94A3B8', desc: 'Soft opacity shimmer', previewKind: 'fade', motion: {opacityFrom: 0.55, blurPx: 3, cycles: 4}},
  {id: 'combo-3d-swing', label: '3D Swing', category: '3D', accent: '#C084FC', desc: 'Depth-like swing loop', previewKind: 'tilt3d', motion: {rotDeg: 11, scaleTo: 1.1, cycles: 3}},
  {id: 'combo-horizon-float', label: 'Horizon Sway', category: '3D', accent: '#818CF8', desc: 'Gentle 3D camera sway', previewKind: 'pendulum', motion: {rotDeg: 5, dx: 3, dy: 2, cycles: 3}},
  {id: 'combo-shake-bass', label: 'Bass Tremor', category: 'Trending', accent: '#F97316', desc: 'Heavy kick drum rumble', previewKind: 'shake', motion: {dx: 4.5, dy: 3.5, scaleTo: 1.08, cycles: 10}},
  {id: 'combo-iris-pulse', label: 'Iris Pulse', category: 'Mask', accent: '#FF6B00', desc: 'Breathing vignette mask', previewKind: 'iris', motion: {iris: true, scaleTo: 1.06, cycles: 3}},
  {id: 'combo-hover-calm', label: 'Calm Hover', category: 'Basic', accent: '#60A5FA', desc: 'Minimal floating lift', previewKind: 'float', motion: {dy: 3, cycles: 2}},
  {id: 'combo-handheld', label: 'Handheld Cam', category: 'Basic', accent: '#A1A1AA', desc: 'Organic handheld float', previewKind: 'float', motion: {dx: 2.2, dy: 2.2, rotDeg: 1.6, cycles: 4}},
];

export const ANIMATION_PRESETS: AnimationPresetDef[] = [
  ...buildAnimList('in', IN_SEEDS),
  ...buildAnimList('out', OUT_SEEDS),
  ...buildAnimList('combo', COMBO_SEEDS),
];

export function getAnimationPresetById(id?: string): AnimationPresetDef | undefined {
  if (!id || id === 'none') return undefined;
  return ANIMATION_PRESETS.find((a) => a.id === id);
}

export interface EffectRenderParams {
  bright?: number;
  contrast?: number;
  sat?: number;
  sepia?: number;
  gray?: number;
  hue?: number;
  blur?: number;
  clarity?: number;
  shakeAmp?: number;
  shakeFreq?: number;
  wobbleAmp?: number;
  pulseAmp?: number;
  pulseHz?: number;
  strobeAmp?: number;
  strobeHz?: number;
  blackFlash?: boolean;
  whiteFlash?: boolean;
  vhs?: number;
  neonEdge?: number;
  neonColor?: [number, number, number];
  rgbSplit?: number;
  bloom?: number;
  edgeGlowColor?: string;
  lightLeakColor?: [number, number, number];
  lightLeakAlpha?: number;
  redLight?: number;
  colorBeams?: boolean;
  stageBeams?: boolean;
  pulsingRays?: boolean;
  panelStrobe?: boolean;
  rainbowFrame?: boolean;
  slashReveal?: boolean;
  rollFilm?: boolean;
  slantedSlice?: boolean;
  glassBreak?: boolean;
  fisheye?: boolean;
  astral?: boolean;
  spinBlur?: boolean;
  collision?: boolean;
  vignette?: number;
  zoomPunch?: number;
  prismSplit?: 0 | 2 | 4;
  posterize?: number;
  halftone?: boolean;
  duotone?: {
    dark: [number, number, number];
    light: [number, number, number];
  };
  motionBlur?: number;
  shadowTint?: [number, number, number, number];
  highlightTint?: [number, number, number, number];
}

export type EffectPreviewMotion =
  | 'glow'
  | 'shake'
  | 'wobble'
  | 'roll'
  | 'mini-zoom'
  | 'flash-jitter'
  | 'glass'
  | 'fisheye'
  | 'earthquake'
  | 'club'
  | 'rays'
  | 'red-light'
  | 'beams'
  | 'astral'
  | 'black-flash'
  | 'spin-blur'
  | 'slice'
  | 'alarm'
  | 'white-flash'
  | 'rainbow'
  | 'slash'
  | 'stage'
  | 'panel-strobe'
  | 'vignette'
  | 'collision'
  | 'split4'
  | 'rgb'
  | 'pulse'
  | 'vhs'
  | 'blur'
  | 'glitch'
  | 'leak'
  | 'prism'
  | 'neon'
  | 'comic'
  | 'grade';

export interface EffectPresetDef {
  id: string;
  label: string;
  tab: EffectTabId;
  category: string;
  accent: string;
  desc: string;
  isNew?: boolean;
  previewMotion: EffectPreviewMotion;
  params: EffectRenderParams;
}

export const EFFECT_TABS: {id: EffectTabId; label: string; isNew?: boolean}[] = [
  {id: 'video', label: 'Video effects'},
  {id: 'body', label: 'Body effects'},
  {id: 'style', label: 'Photo effects', isNew: true},
  {id: 'ai', label: 'AI effects'},
];

export const EFFECT_CATEGORIES_BY_TAB: Record<EffectTabId, string[]> = {
  video: [
    'All',
    'Trending',
    'Shake & Bounce',
    'Glitch & VHS',
    'Glow & Neon',
    'Blur & Zoom',
    'Light & Prism',
    'Retro & Film',
    'Split & Mirror',
    'Color & Pulse',
  ],
  body: ['All', 'Trending', 'Glow & Neon', 'Aura', 'Outline', 'Clone & Trail'],
  style: ['All', 'Trending', 'Comic', 'Sketch', 'Cinema', 'Retro & Film'],
  ai: ['All', 'Trending', 'Glow & Neon', 'Voomcut AI', 'Remix', 'Lighting'],
};

export function matchesEffectCategory(
  fx: EffectPresetDef,
  category: string
): boolean {
  if (category === 'All') return true;
  if (fx.category === category) return true;
  const p = fx.params;
  switch (category) {
    case 'Trending':
      return (
        Boolean(fx.isNew) ||
        fx.category === 'Shake & Bounce' ||
        fx.category === 'Glitch & VHS' ||
        fx.category === 'Color & Pulse' ||
        fx.category === 'Glow & Neon'
      );
    case 'Shake & Bounce':
    case 'Motion':
      return Boolean(
        p.shakeAmp ||
          p.wobbleAmp ||
          p.collision ||
          fx.category === 'Shake & Bounce' ||
          fx.category === 'Clone & Trail'
      );
    case 'Glitch & VHS':
    case 'Glitch':
      return Boolean(
        p.vhs ||
          p.rgbSplit ||
          p.slantedSlice ||
          p.glassBreak ||
          fx.category === 'Glitch & VHS'
      );
    case 'Glow & Neon':
    case 'Glow':
      return Boolean(
        p.bloom ||
          p.edgeGlowColor ||
          p.neonEdge ||
          p.rainbowFrame ||
          p.astral ||
          fx.category === 'Glow & Neon' ||
          fx.category === 'Aura'
      );
    case 'Blur & Zoom':
    case 'Blur':
    case 'Zoom':
      return Boolean(
        (p.blur && p.blur > 0) ||
          (p.motionBlur && p.motionBlur > 0) ||
          p.spinBlur ||
          p.fisheye ||
          p.zoomPunch ||
          fx.category === 'Blur & Zoom'
      );
    case 'Light & Prism':
    case 'Light Leak':
      return Boolean(
        p.lightLeakColor ||
          p.colorBeams ||
          p.stageBeams ||
          p.pulsingRays ||
          p.redLight ||
          p.slashReveal ||
          fx.category === 'Light & Prism'
      );
    case 'Retro & Film':
    case 'Retro/VHS':
      return Boolean(
        p.rollFilm ||
          p.sepia ||
          fx.category === 'Retro & Film'
      );
    case 'Split & Mirror':
      return Boolean(p.prismSplit || p.panelStrobe || fx.category === 'Split & Mirror');
    case 'Color & Pulse':
      return Boolean(
        p.strobeAmp ||
          p.pulseAmp ||
          p.blackFlash ||
          p.whiteFlash ||
          p.duotone ||
          fx.category === 'Color & Pulse'
      );
    default:
      return false;
  }
}

export const EFFECT_PRESETS: EffectPresetDef[] = [
  // ======================== VIDEO EFFECTS (60) ========================
  {id: 'fx-shake-cam', label: 'Shake', tab: 'video', category: 'Shake & Bounce', accent: '#EF4444', desc: 'Kinetic camera shake', previewMotion: 'shake', params: {shakeAmp: 4.2, shakeFreq: 1.15}},
  {id: 'fx-wobbly-flash', label: 'Wobbly Flash', tab: 'video', category: 'Color & Pulse', accent: '#FACC15', desc: 'Wobble drift with light flash', isNew: true, previewMotion: 'wobble', params: {wobbleAmp: 4.0, strobeAmp: 38, strobeHz: 2.2, pulseAmp: 0.08, pulseHz: 2.2}},
  {id: 'fx-rolling-film', label: 'Rolling Film', tab: 'video', category: 'Retro & Film', accent: '#FB923C', desc: 'Vertical film reel roll', previewMotion: 'roll', params: {rollFilm: true, sepia: 18, contrast: 14, vignette: 20}},
  {id: 'fx-mini-zoom', label: 'Mini Zoom', tab: 'video', category: 'Blur & Zoom', accent: '#FF6B00', desc: 'Tight beat micro zoom', previewMotion: 'mini-zoom', params: {pulseAmp: 0.14, pulseHz: 1.8}},
  {id: 'fx-flash-jitter', label: 'Flash Jitter', tab: 'video', category: 'Color & Pulse', accent: '#FACC15', desc: 'Strobe flash camera jitter', isNew: true, previewMotion: 'flash-jitter', params: {shakeAmp: 3.4, shakeFreq: 2.0, strobeAmp: 52, strobeHz: 3.4}},
  {id: 'fx-glass-break', label: 'Glass Break', tab: 'video', category: 'Glitch & VHS', accent: '#38BDF8', desc: 'Shattered prism fracture', isNew: true, previewMotion: 'glass', params: {glassBreak: true, rgbSplit: 36, contrast: 16}},
  {id: 'fx-fisheye-warp', label: 'Fisheye Bend', tab: 'video', category: 'Blur & Zoom', accent: '#8B5CF6', desc: 'Wide convex lens bend', previewMotion: 'fisheye', params: {fisheye: true, zoomPunch: 0.16, vignette: 26}},
  {id: 'fx-earthquake', label: 'Earthquake', tab: 'video', category: 'Shake & Bounce', accent: '#F97316', desc: 'Heavy bass ground tremor', isNew: true, previewMotion: 'earthquake', params: {shakeAmp: 6.5, shakeFreq: 1.65, pulseAmp: 0.09, pulseHz: 2.0}},
  {id: 'fx-club-mood', label: 'Club Mood', tab: 'video', category: 'Glow & Neon', accent: '#FF2E93', desc: 'Neon magenta-cyan club glow', previewMotion: 'club', params: {sat: 28, contrast: 18, colorBeams: true, shadowTint: [16, 44, 148, 0.34], highlightTint: [255, 46, 147, 0.28]}},
  {id: 'fx-pulsing-rays', label: 'Pulsing Rays', tab: 'video', category: 'Light & Prism', accent: '#FDE047', desc: 'Radial rhythmic sun rays', isNew: true, previewMotion: 'rays', params: {pulsingRays: true, bloom: 0.42, pulseAmp: 0.06, pulseHz: 1.5}},
  {id: 'fx-red-light', label: 'Red Light', tab: 'video', category: 'Light & Prism', accent: '#EF4444', desc: 'Deep crimson darkroom pulse', previewMotion: 'red-light', params: {redLight: 0.72, contrast: 18, shadowTint: [150, 12, 24, 0.35]}},
  {id: 'fx-color-beams', label: 'Color Beams', tab: 'video', category: 'Light & Prism', accent: '#22D3EE', desc: 'Sweeping prism beam wash', isNew: true, previewMotion: 'beams', params: {colorBeams: true, sat: 22, bloom: 0.32}},
  {id: 'fx-motion-zoom', label: 'Zoom Lens', tab: 'video', category: 'Blur & Zoom', accent: '#FF2E93', desc: 'Rhythmic optical zoom', isNew: true, previewMotion: 'pulse', params: {pulseAmp: 0.22, pulseHz: 1.25, blur: 1.4}},
  {id: 'fx-astral', label: 'Astral', tab: 'video', category: 'Glow & Neon', accent: '#C084FC', desc: 'Ethereal double-exposure halo', previewMotion: 'astral', params: {astral: true, bloom: 0.62, bright: 10, sat: 16}},
  {id: 'fx-black-flash', label: 'Black Flash', tab: 'video', category: 'Color & Pulse', accent: '#71717A', desc: 'Dramatic dark shutter pulse', previewMotion: 'black-flash', params: {blackFlash: true, strobeAmp: 58, strobeHz: 2.8, contrast: 20}},
  {id: 'fx-rotating-blur', label: 'Rotating Blur', tab: 'video', category: 'Blur & Zoom', accent: '#818CF8', desc: 'Swirling spin focus blur', previewMotion: 'spin-blur', params: {spinBlur: true, blur: 3.4, motionBlur: 65}},
  {id: 'fx-slanted-slice', label: 'Slanted Slice', tab: 'video', category: 'Glitch & VHS', accent: '#EC4899', desc: 'Diagonal split scan slice', previewMotion: 'slice', params: {slantedSlice: true, rgbSplit: 34, contrast: 14}},
  {id: 'fx-jittery-motion', label: 'Jittery Motion', tab: 'video', category: 'Shake & Bounce', accent: '#FB923C', desc: 'Rapid frame micro-jitter', previewMotion: 'shake', params: {shakeAmp: 3.0, shakeFreq: 2.5, motionBlur: 28}},
  {id: 'fx-alarm-glitch', label: 'Alarm Glitch', tab: 'video', category: 'Glitch & VHS', accent: '#F43F5E', desc: 'Red siren RGB tear alert', isNew: true, previewMotion: 'alarm', params: {redLight: 0.55, rgbSplit: 58, vhs: 0.45, shakeAmp: 2.2, shakeFreq: 2.4}},
  {id: 'fx-white-flash', label: 'White Flash', tab: 'video', category: 'Color & Pulse', accent: '#F472B6', desc: 'Clean camera flash pop', previewMotion: 'white-flash', params: {whiteFlash: true, strobeAmp: 75, strobeHz: 3.2}},
  {id: 'fx-dance-flash', label: 'Dance Flash', tab: 'video', category: 'Color & Pulse', accent: '#FACC15', desc: 'Beat-synced flash & zoom', previewMotion: 'flash-jitter', params: {strobeAmp: 62, strobeHz: 2.8, pulseAmp: 0.14, pulseHz: 2.8}},
  {id: 'fx-neon', label: 'Neon', tab: 'video', category: 'Glow & Neon', accent: '#22D3EE', desc: 'Electric neon border aura', previewMotion: 'neon', params: {neonEdge: 0.86, neonColor: [34, 211, 238], sat: 22, bloom: 0.35}},
  {id: 'fx-rainbow-frame', label: 'Rainbow Frame', tab: 'video', category: 'Glow & Neon', accent: '#FF2E93', desc: 'Animated spectrum border', isNew: true, previewMotion: 'rainbow', params: {rainbowFrame: true, sat: 16}},
  {id: 'fx-slash-reveal', label: 'Slash Reveal', tab: 'video', category: 'Light & Prism', accent: '#FF8C38', desc: 'Diagonal light slash sweep', previewMotion: 'slash', params: {slashReveal: true, bright: 8, contrast: 14}},
  {id: 'fx-stage-beams', label: 'Stage Beams', tab: 'video', category: 'Light & Prism', accent: '#A855F7', desc: 'Concert spotlight sweep', previewMotion: 'stage', params: {stageBeams: true, contrast: 14, bloom: 0.3}},
  {id: 'fx-panel-strobe', label: 'Panel Strobe', tab: 'video', category: 'Split & Mirror', accent: '#FF6B00', desc: 'Split-grid rhythm flash', previewMotion: 'panel-strobe', params: {panelStrobe: true, strobeAmp: 40, strobeHz: 2.6}},
  {id: 'fx-vignette-fx', label: 'Vignette', tab: 'video', category: 'Retro & Film', accent: '#A1A1AA', desc: 'Deep cinema corner focus', previewMotion: 'vignette', params: {vignette: 58, contrast: 14}},
  {id: 'fx-aura-fx', label: 'Aura', tab: 'video', category: 'Glow & Neon', accent: '#FF5CAA', desc: 'Warm luminous prism halo', previewMotion: 'glow', params: {bloom: 0.72, bright: 10, sat: 18, edgeGlowColor: 'rgba(255, 92, 170, 0.55)'}},
  {id: 'fx-sharpen-edge', label: 'Sharpen Edge', tab: 'video', category: 'Glow & Neon', accent: '#38BDF8', desc: 'Crisp high-detail contour', previewMotion: 'grade', params: {clarity: 0.65, contrast: 22, sat: 10}},
  {id: 'fx-collision', label: 'Collision', tab: 'video', category: 'Shake & Bounce', accent: '#FF6B00', desc: 'Impact punch zoom slam', previewMotion: 'collision', params: {collision: true, shakeAmp: 4.8, shakeFreq: 1.5, pulseAmp: 0.18, pulseHz: 1.5}},
  {id: 'fx-prism-split', label: '4-Split', tab: 'video', category: 'Split & Mirror', accent: '#A855F7', desc: 'Quad symmetry 4-screen mirror', isNew: true, previewMotion: 'split4', params: {prismSplit: 4, sat: 18, rgbSplit: 18}},
  {id: 'fx-jitter-beat', label: 'Jitter Beat', tab: 'video', category: 'Color & Pulse', accent: '#F43F5E', desc: 'Rhythmic beat pop & shake', previewMotion: 'pulse', params: {pulseAmp: 0.16, pulseHz: 2.2, shakeAmp: 2.4, shakeFreq: 2.2}},
  {id: 'fx-rgb-split', label: 'Chromatic', tab: 'video', category: 'Glitch & VHS', accent: '#22D3EE', desc: 'RGB prism split edge', previewMotion: 'rgb', params: {rgbSplit: 54, contrast: 12, sat: 14}},
  {id: 'fx-light-up-zoom', label: 'Light-Up Zoom', tab: 'video', category: 'Blur & Zoom', accent: '#FF8C38', desc: 'Bright optical push-in glow', previewMotion: 'mini-zoom', params: {pulseAmp: 0.18, pulseHz: 1.4, bright: 12, bloom: 0.45}},
  {id: 'fx-retro-flicker', label: 'Retro Flicker', tab: 'video', category: 'Retro & Film', accent: '#F59E0B', desc: 'Vintage projector grain pulse', previewMotion: 'vhs', params: {sepia: 28, contrast: 14, vhs: 0.78, strobeAmp: 24, strobeHz: 4.5, vignette: 26}},
  {id: 'fx-warm-leak', label: 'Sunset Leak', tab: 'video', category: 'Light & Prism', accent: '#FB923C', desc: 'Warm 35mm film light burn', previewMotion: 'leak', params: {lightLeakColor: [255, 132, 42], lightLeakAlpha: 0.58, bright: 6, sat: 12}},
  {id: 'fx-soft-focus', label: 'Dream Blur', tab: 'video', category: 'Blur & Zoom', accent: '#C084FC', desc: 'Silky soft-focus diffusion', previewMotion: 'blur', params: {blur: 6.0, bright: 8, bloom: 0.35}},
  // 23 Additional Video Effects -> 60 Video Effects total
  {id: 'fx-mini-shake', label: 'Mini Shake', tab: 'video', category: 'Shake & Bounce', accent: '#FB7185', desc: 'Subtle handheld shake', previewMotion: 'shake', params: {shakeAmp: 1.8, shakeFreq: 1.4}},
  {id: 'fx-bass-thump', label: 'Bass Thump', tab: 'video', category: 'Shake & Bounce', accent: '#FF6B00', desc: 'Heavy kick zoom bounce', isNew: true, previewMotion: 'collision', params: {shakeAmp: 3.8, shakeFreq: 1.8, pulseAmp: 0.2, pulseHz: 1.8}},
  {id: 'fx-handheld-drift', label: 'Handheld Drift', tab: 'video', category: 'Shake & Bounce', accent: '#94A3B8', desc: 'Organic float drift', previewMotion: 'wobble', params: {wobbleAmp: 2.6, shakeAmp: 1.2, shakeFreq: 0.8}},
  {id: 'fx-vhs-94', label: 'Camcorder 94', tab: 'video', category: 'Glitch & VHS', accent: '#A855F7', desc: 'Analog tape color bleed', previewMotion: 'vhs', params: {vhs: 0.88, rgbSplit: 26, sepia: 12, contrast: 12}},
  {id: 'fx-tracking-tear', label: 'Tape Tear', tab: 'video', category: 'Glitch & VHS', accent: '#22D3EE', desc: 'VHS tape tracking rip', previewMotion: 'slice', params: {vhs: 0.72, slantedSlice: true, rgbSplit: 44}},
  {id: 'fx-crt-scan', label: 'CRT Tube', tab: 'video', category: 'Glitch & VHS', accent: '#38BDF8', desc: 'Scanline monitor glow', previewMotion: 'vhs', params: {vhs: 0.65, vignette: 34, contrast: 18, bright: -4}},
  {id: 'fx-cyber-glitch', label: 'Cyber Spike', tab: 'video', category: 'Glitch & VHS', accent: '#FF2E93', desc: 'Rapid magenta-cyan slice', isNew: true, previewMotion: 'glitch', params: {rgbSplit: 64, vhs: 0.5, contrast: 22, sat: 20}},
  {id: 'fx-laser-ring', label: 'Laser Halo', tab: 'video', category: 'Glow & Neon', accent: '#EC4899', desc: 'Pink cyber rim aura', previewMotion: 'neon', params: {neonEdge: 0.82, neonColor: [255, 46, 147], bloom: 0.5}},
  {id: 'fx-sunset-bloom', label: 'Sunset Bloom', tab: 'video', category: 'Glow & Neon', accent: '#FF8C38', desc: 'Creamy warm highlight bloom', previewMotion: 'glow', params: {bloom: 0.8, bright: 12, sepia: 14, sat: 18}},
  {id: 'fx-aurora-glow', label: 'Aurora Glow', tab: 'video', category: 'Glow & Neon', accent: '#EC4899', desc: 'Rose-cyan night glow', isNew: true, previewMotion: 'club', params: {bloom: 0.55, shadowTint: [10, 96, 82, 0.3], highlightTint: [56, 224, 208, 0.25]}},
  {id: 'fx-radial-zoom', label: 'Radial Push', tab: 'video', category: 'Blur & Zoom', accent: '#FF6B00', desc: 'Continuous punch zoom blur', previewMotion: 'mini-zoom', params: {zoomPunch: 0.22, blur: 2.2, motionBlur: 48}},
  {id: 'fx-whip-blur', label: 'Whip Pan Blur', tab: 'video', category: 'Blur & Zoom', accent: '#38BDF8', desc: 'Streaked speed motion blur', previewMotion: 'spin-blur', params: {motionBlur: 92, blur: 2.8}},
  {id: 'fx-halo-mist', label: 'Halo Mist', tab: 'video', category: 'Blur & Zoom', accent: '#E2E8F0', desc: 'Soft dream mist diffusion', previewMotion: 'blur', params: {blur: 4.2, bright: 10, bloom: 0.45}},
  {id: 'fx-cyan-beam', label: 'Cyan Beam', tab: 'video', category: 'Light & Prism', accent: '#06B6D4', desc: 'Ice blue prism wash', previewMotion: 'beams', params: {lightLeakColor: [34, 211, 238], lightLeakAlpha: 0.52, colorBeams: true}},
  {id: 'fx-magenta-leak', label: 'Magenta Burn', tab: 'video', category: 'Light & Prism', accent: '#FF2E93', desc: 'Rose 35mm film edge leak', previewMotion: 'leak', params: {lightLeakColor: [255, 46, 147], lightLeakAlpha: 0.58, sat: 16}},
  {id: 'fx-amber-flare', label: 'Amber Flare', tab: 'video', category: 'Light & Prism', accent: '#F59E0B', desc: 'Golden anamorphic flare', previewMotion: 'rays', params: {lightLeakColor: [250, 204, 21], lightLeakAlpha: 0.48, bloom: 0.48}},
  {id: 'fx-spotlight', label: 'Center Spot', tab: 'video', category: 'Light & Prism', accent: '#FACC15', desc: 'Bright key spotlight center', previewMotion: 'vignette', params: {vignette: 64, bright: 14, contrast: 20}},
  {id: 'fx-super-8', label: 'Super 8 Reel', tab: 'video', category: 'Retro & Film', accent: '#D97706', desc: 'Grainy home movie roll', previewMotion: 'roll', params: {rollFilm: true, sepia: 36, contrast: 16, vignette: 32}},
  {id: 'fx-noir-reel', label: 'Noir Reel', tab: 'video', category: 'Retro & Film', accent: '#A1A1AA', desc: '1950s B&W cinema shutter', previewMotion: 'roll', params: {rollFilm: true, gray: 100, contrast: 34, vignette: 36}},
  {id: 'fx-split-2', label: '2-Split Mirror', tab: 'video', category: 'Split & Mirror', accent: '#38BDF8', desc: 'Dual symmetric split view', isNew: true, previewMotion: 'split4', params: {prismSplit: 2, contrast: 14}},
  {id: 'fx-split-rgb', label: 'Prism 4-Way', tab: 'video', category: 'Split & Mirror', accent: '#FF2E93', desc: '4-panel RGB kaleidoscope', previewMotion: 'split4', params: {prismSplit: 4, rgbSplit: 36, sat: 24}},
  {id: 'fx-club-strobe', label: 'Club Strobe', tab: 'video', category: 'Color & Pulse', accent: '#FF2E93', desc: 'Fast beat flash & beam', previewMotion: 'flash-jitter', params: {strobeAmp: 68, strobeHz: 3.8, colorBeams: true}},
  {id: 'fx-heartbeat-fx', label: 'Pulse Glow', tab: 'video', category: 'Color & Pulse', accent: '#F43F5E', desc: 'Warm heart beat zoom glow', previewMotion: 'pulse', params: {pulseAmp: 0.16, pulseHz: 1.6, bloom: 0.35}},

  // ======================== BODY EFFECTS (18) ========================
  {id: 'body-neon-aura', label: 'Neon Aura', tab: 'body', category: 'Aura', accent: '#FF2E93', desc: 'Glowing subject silhouette', previewMotion: 'neon', params: {neonEdge: 0.88, neonColor: [255, 46, 147], bloom: 0.35}},
  {id: 'body-electric-rim', label: 'Electric Rim', tab: 'body', category: 'Outline', accent: '#06B6D4', desc: 'Crisp high-voltage edge', previewMotion: 'neon', params: {neonEdge: 0.92, neonColor: [6, 182, 212], contrast: 14}},
  {id: 'body-gold-halo', label: 'Gold Halo', tab: 'body', category: 'Aura', accent: '#FACC15', desc: 'Warm studio rim shimmer', previewMotion: 'glow', params: {neonEdge: 0.8, neonColor: [250, 204, 21], bright: 6, bloom: 0.4}},
  {id: 'body-motion-trail', label: 'Motion Clone', tab: 'body', category: 'Clone & Trail', accent: '#FF6B00', desc: 'Dynamic multi-echo trail', previewMotion: 'shake', params: {motionBlur: 85, sat: 10}},
  {id: 'body-cyber-outline', label: 'Cyber Contour', tab: 'body', category: 'Outline', accent: '#A855F7', desc: 'Gradient edge contour', previewMotion: 'neon', params: {neonEdge: 0.9, contrast: 16, sat: 18}},
  {id: 'body-flame-edge', label: 'Flame Edge', tab: 'body', category: 'Aura', accent: '#F97316', desc: 'Blazing orange edge flare', isNew: true, previewMotion: 'neon', params: {neonEdge: 0.94, neonColor: [255, 107, 0], bloom: 0.48, sat: 20}},
  {id: 'body-frost-aura', label: 'Frost Aura', tab: 'body', category: 'Clone & Trail', accent: '#38BDF8', desc: 'Icy silhouette echo trail', isNew: true, previewMotion: 'glow', params: {neonEdge: 0.78, neonColor: [125, 211, 252], motionBlur: 55, sat: -10}},
  // 11 More Body Effects
  {id: 'body-emerald-rim', label: 'Neon Rim', tab: 'body', category: 'Outline', accent: '#FF2E93', desc: 'Crisp neon pink outline', previewMotion: 'neon', params: {neonEdge: 0.9, neonColor: [255, 46, 147], bloom: 0.3}},
  {id: 'body-crimson-aura', label: 'Crimson Aura', tab: 'body', category: 'Aura', accent: '#EF4444', desc: 'Fiery red subject outline', isNew: true, previewMotion: 'red-light', params: {neonEdge: 0.86, neonColor: [239, 68, 68], redLight: 0.35}},
  {id: 'body-prism-clone', label: 'Prism Echo', tab: 'body', category: 'Clone & Trail', accent: '#EC4899', desc: 'RGB chromatic shadow echo', previewMotion: 'rgb', params: {rgbSplit: 44, motionBlur: 60, sat: 20}},
  {id: 'body-strobe-body', label: 'Beat Aura', tab: 'body', category: 'Glow & Neon', accent: '#FACC15', desc: 'Strobe silhouette glow', previewMotion: 'flash-jitter', params: {neonEdge: 0.75, neonColor: [255, 107, 0], strobeAmp: 38, strobeHz: 2.5}},
  {id: 'body-violet-halo', label: 'Violet Halo', tab: 'body', category: 'Aura', accent: '#8B5CF6', desc: 'Deep ultraviolet rim aura', previewMotion: 'astral', params: {neonEdge: 0.84, neonColor: [139, 92, 246], astral: true}},
  {id: 'body-white-sketch', label: 'Chalk Outline', tab: 'body', category: 'Outline', accent: '#DB2777', desc: 'High-contrast crisp contour', previewMotion: 'neon', params: {neonEdge: 0.96, neonColor: [255, 255, 255], contrast: 28, gray: 70}},
  {id: 'body-solar-trail', label: 'Solar Trail', tab: 'body', category: 'Clone & Trail', accent: '#FF8C38', desc: 'Warm sunset ghost trail', previewMotion: 'leak', params: {motionBlur: 78, lightLeakColor: [255, 140, 56], lightLeakAlpha: 0.38}},
  {id: 'body-laser-cyan', label: 'Laser Scan', tab: 'body', category: 'Glow & Neon', accent: '#22D3EE', desc: 'Sweeping laser rim scan', isNew: true, previewMotion: 'slash', params: {neonEdge: 0.82, neonColor: [34, 211, 238], slashReveal: true}},
  {id: 'body-rainbow-aura', label: 'Prism Rim', tab: 'body', category: 'Glow & Neon', accent: '#FF2E93', desc: 'Multi-hue neon border glow', previewMotion: 'rainbow', params: {neonEdge: 0.85, rainbowFrame: true, sat: 24}},
  {id: 'body-shadow-trail', label: 'Shadow Ghost', tab: 'body', category: 'Clone & Trail', accent: '#71717A', desc: 'Dark afterimage blur echo', previewMotion: 'spin-blur', params: {motionBlur: 88, contrast: 24, vignette: 24}},
  {id: 'body-sun-rim', label: 'Sun Key Rim', tab: 'body', category: 'Aura', accent: '#FBBF24', desc: 'Bright golden portrait rim', previewMotion: 'rays', params: {bloom: 0.56, pulsingRays: true, bright: 10}},

  // ======================== PHOTO / STYLE EFFECTS (18) ========================
  {id: 'style-anime-cel', label: 'Anime Cel', tab: 'style', category: 'Comic', accent: '#FF6B00', desc: 'Crisp cel-shaded colors', isNew: true, previewMotion: 'comic', params: {contrast: 26, sat: 34, posterize: 5, clarity: 0.35}},
  {id: 'style-halftone-pop', label: 'Comic Pop', tab: 'style', category: 'Comic', accent: '#FF2E93', desc: 'Graphic halftone ink contrast', isNew: true, previewMotion: 'comic', params: {contrast: 24, sat: 28, posterize: 4, halftone: true}},
  {id: 'style-charcoal-sketch', label: 'Ink Sketch', tab: 'style', category: 'Sketch', accent: '#E2E2EC', desc: 'Monochrome pencil line art', isNew: true, previewMotion: 'neon', params: {gray: 100, contrast: 38, neonEdge: 0.85, neonColor: [240, 240, 248]}},
  {id: 'style-neon-noir', label: 'Neon Noir', tab: 'style', category: 'Cinema', accent: '#38BDF8', desc: 'High-contrast cyan-pink grade', isNew: true, previewMotion: 'grade', params: {contrast: 22, sat: 28, hue: 15, vignette: 26, shadowTint: [10, 140, 210, 0.3], highlightTint: [255, 62, 165, 0.25]}},
  {id: 'style-3d-vapor', label: 'Vaporwave', tab: 'style', category: 'Cinema', accent: '#EC4899', desc: 'Sunset duotone dream grade', previewMotion: 'grade', params: {sat: 30, hue: -24, duotone: {dark: [42, 18, 88], light: [255, 168, 107]}}},
  {id: 'style-pop-poster', label: 'Pop Poster', tab: 'style', category: 'Comic', accent: '#FACC15', desc: 'Bold 3-tone posterize art', isNew: true, previewMotion: 'comic', params: {posterize: 3, contrast: 32, sat: 42}},
  {id: 'style-warm-cinema', label: '35mm Anamorphic', tab: 'style', category: 'Cinema', accent: '#F59E0B', desc: 'Rich cinema amber letterbox tint', previewMotion: 'grade', params: {contrast: 18, sat: 12, sepia: 16, vignette: 28, shadowTint: [18, 52, 68, 0.28], highlightTint: [255, 198, 120, 0.26]}},
  // 11 More Photo Effects
  {id: 'style-manga-bw', label: 'Manga Ink', tab: 'style', category: 'Comic', accent: '#F4F4F8', desc: 'High-contrast B&W comic', previewMotion: 'comic', params: {gray: 100, posterize: 4, contrast: 44, halftone: true}},
  {id: 'style-blueprint', label: 'Blueprint', tab: 'style', category: 'Sketch', accent: '#38BDF8', desc: 'Cyan technical line art', isNew: true, previewMotion: 'neon', params: {duotone: {dark: [8, 38, 96], light: [165, 232, 255]}, neonEdge: 0.75, neonColor: [186, 230, 253]}},
  {id: 'style-oil-pastel', label: 'Pastel Brush', tab: 'style', category: 'Comic', accent: '#F9A8D4', desc: 'Soft painted color blocks', previewMotion: 'grade', params: {posterize: 6, sat: 24, bright: 10, blur: 0.9}},
  {id: 'style-cyber-print', label: 'Cyber Halftone', tab: 'style', category: 'Comic', accent: '#22D3EE', desc: 'Cyan-pink dot matrix art', previewMotion: 'comic', params: {halftone: true, duotone: {dark: [16, 24, 68], light: [255, 72, 168]}, contrast: 28}},
  {id: 'style-gold-etch', label: 'Gold Etch', tab: 'style', category: 'Sketch', accent: '#FACC15', desc: 'Warm metallic ink contour', previewMotion: 'neon', params: {sepia: 48, contrast: 32, neonEdge: 0.72, neonColor: [250, 204, 21]}},
  {id: 'style-velvet-film', label: 'Velvet Print', tab: 'style', category: 'Retro & Film', accent: '#FB7185', desc: 'Matte editorial magazine tint', previewMotion: 'grade', params: {contrast: -6, bright: 8, sepia: 14, shadowTint: [72, 24, 52, 0.26], vignette: 20}},
  {id: 'style-teal-block', label: 'Teal Block', tab: 'style', category: 'Cinema', accent: '#14B8A6', desc: 'Crisp teal & amber grade', previewMotion: 'grade', params: {contrast: 22, sat: 18, shadowTint: [10, 128, 138, 0.36], highlightTint: [255, 146, 62, 0.28]}},
  {id: 'style-polaroid-cut', label: 'Instant 80s', tab: 'style', category: 'Retro & Film', accent: '#FBBF24', desc: 'Creamy retro print tint', previewMotion: 'vhs', params: {sepia: 24, bright: 8, contrast: 8, vignette: 22}},
  {id: 'style-neon-mag', label: 'Magazine Pop', tab: 'style', category: 'Cinema', accent: '#FF2E93', desc: 'Bold gloss fashion contrast', previewMotion: 'glow', params: {contrast: 28, sat: 30, clarity: 0.45, highlightTint: [255, 130, 190, 0.18]}},
  {id: 'style-charcoal-soft', label: 'Pencil Soft', tab: 'style', category: 'Sketch', accent: '#A1A1AA', desc: 'Soft graphite drawing edge', previewMotion: 'grade', params: {gray: 100, bright: 10, contrast: 22, neonEdge: 0.52, neonColor: [215, 215, 224]}},
  {id: 'style-crimson-poster', label: 'Crimson Pop', tab: 'style', category: 'Comic', accent: '#EF4444', desc: 'Bold red-black graphic tone', previewMotion: 'comic', params: {duotone: {dark: [18, 8, 12], light: [255, 62, 74]}, posterize: 4, contrast: 26}},

  // ======================== AI EFFECTS (14) ========================
  {id: 'ai-smart-relight', label: 'AI Relight', tab: 'ai', category: 'Lighting', accent: '#FF8C38', desc: 'Adaptive studio key light', previewMotion: 'glow', params: {bright: 14, contrast: 10, clarity: 0.22, bloom: 0.25}},
  {id: 'ai-cinema-clarity', label: 'AI Ultra Crisp', tab: 'ai', category: 'Voomcut AI', accent: '#FF6B00', desc: 'Detail boost & micro-contrast', previewMotion: 'grade', params: {contrast: 18, sat: 10, clarity: 0.48}},
  {id: 'ai-cyber-remix', label: 'AI Cyber Remix', tab: 'ai', category: 'Remix', accent: '#FF2E93', desc: 'Futuristic duotone remix', previewMotion: 'neon', params: {duotone: {dark: [14, 16, 48], light: [255, 62, 165]}, contrast: 20}},
  {id: 'ai-golden-portrait', label: 'AI Golden Glow', tab: 'ai', category: 'Lighting', accent: '#F59E0B', desc: 'Warm skin-tone radiance', previewMotion: 'leak', params: {bright: 8, sepia: 20, sat: 14, bloom: 0.35, lightLeakColor: [255, 196, 108], lightLeakAlpha: 0.32}},
  {id: 'ai-studio-rim', label: 'AI Rim Light', tab: 'ai', category: 'Lighting', accent: '#38BDF8', desc: 'Crisp studio dual rim key', isNew: true, previewMotion: 'neon', params: {bright: 8, contrast: 14, neonEdge: 0.45, neonColor: [56, 189, 248]}},
  {id: 'ai-moonlight-tint', label: 'AI Moonlight', tab: 'ai', category: 'Voomcut AI', accent: '#6366F1', desc: 'Cool midnight depth remix', isNew: true, previewMotion: 'grade', params: {bright: -4, contrast: 20, sat: -10, shadowTint: [22, 34, 96, 0.34], highlightTint: [192, 224, 255, 0.22], vignette: 24}},
  {id: 'ai-sunset-grade', label: 'AI Golden Remix', tab: 'ai', category: 'Remix', accent: '#FB7185', desc: 'Vibrant sunset AI grade', isNew: true, previewMotion: 'leak', params: {bright: 6, contrast: 16, sat: 24, duotone: {dark: [56, 16, 48], light: [255, 164, 88]}}},
  // 7 More AI Effects
  {id: 'ai-studio-fill', label: 'AI Soft Fill', tab: 'ai', category: 'Lighting', accent: '#FDBA74', desc: 'Balanced softbox fill boost', previewMotion: 'glow', params: {bright: 16, contrast: 8, bloom: 0.28, sat: 10}},
  {id: 'ai-night-boost', label: 'AI Low-Light', tab: 'ai', category: 'Voomcut AI', accent: '#38BDF8', desc: 'Clean night shadow lift', isNew: true, previewMotion: 'grade', params: {bright: 20, contrast: 14, sat: 12, clarity: 0.3}},
  {id: 'ai-neon-pop', label: 'AI Neon Pop', tab: 'ai', category: 'Remix', accent: '#FF2E93', desc: 'Electric cyberpunk color', previewMotion: 'club', params: {contrast: 24, sat: 36, colorBeams: true, neonEdge: 0.42, neonColor: [255, 46, 147]}},
  {id: 'ai-portrait-depth', label: 'AI Depth Bloom', tab: 'ai', category: 'Glow & Neon', accent: '#C084FC', desc: 'Dreamy subject highlight', previewMotion: 'astral', params: {bloom: 0.5, clarity: 0.32, vignette: 28, bright: 6}},
  {id: 'ai-film-restyle', label: 'AI 35mm Restyle', tab: 'ai', category: 'Remix', accent: '#F59E0B', desc: 'Authentic film curve grade', previewMotion: 'roll', params: {sepia: 16, contrast: 18, sat: 10, vignette: 24, shadowTint: [24, 42, 58, 0.24]}},
  {id: 'ai-vivid-hdr', label: 'AI Vivid HDR', tab: 'ai', category: 'Voomcut AI', accent: '#FF6B00', desc: 'Dynamic HDR tone clarity', isNew: true, previewMotion: 'grade', params: {contrast: 26, sat: 28, clarity: 0.55}},
  {id: 'ai-prism-relight', label: 'AI Prism Key', tab: 'ai', category: 'Lighting', accent: '#22D3EE', desc: 'Dual cyan-orange studio rim', previewMotion: 'beams', params: {colorBeams: true, clarity: 0.3, contrast: 16, sat: 18}},
];

export function getEffectPresetById(id?: string): EffectPresetDef | undefined {
  if (!id || id === 'none') return undefined;
  return EFFECT_PRESETS.find((e) => e.id === id);
}

export function buildEffectPreviewCssFilter(fx: EffectPresetDef): string {
  const p = fx.params;
  const b = Math.max(40, 100 + (p.bright ?? 0));
  const c = Math.max(50, 100 + (p.contrast ?? 0));
  const s = Math.max(0, 100 + (p.sat ?? 0));
  const sep = p.sepia ?? 0;
  const gray = p.gray ?? (p.duotone ? 75 : 0);
  const hue = p.hue ?? 0;
  const parts = [`brightness(${b}%)`, `contrast(${c}%)`, `saturate(${s}%)`];
  if (sep > 0) parts.push(`sepia(${sep}%)`);
  if (gray > 0) parts.push(`grayscale(${gray}%)`);
  if (hue !== 0) parts.push(`hue-rotate(${hue}deg)`);
  if (p.blur && p.blur > 0) parts.push(`blur(${Math.min(2.5, p.blur * 0.3).toFixed(1)}px)`);
  return parts.join(' ');
}

export const AI_REMIX_STYLES = [
  {id: 'none', label: 'Original'},
  {id: 'cyber-neon', label: 'Cyber Neon'},
  {id: 'sunset-film', label: 'Sunset Film'},
  {id: 'anime-pop', label: 'Anime Pop'},
  {id: 'monochrome-pro', label: 'Noir Studio'},
] as const;

export const BRAND_MUSIC_TRACKS = [
  {id: 'brand-launch', title: 'Voomcut Studio Launch', bpm: 120, duration: 10, rootHz: 220},
  {id: 'brand-luxury', title: 'Creator Showcase Luxe', bpm: 96, duration: 12, rootHz: 196},
  {id: 'brand-tech', title: 'Clean Product Reveal', bpm: 112, duration: 8, rootHz: 246.94},
] as const;
