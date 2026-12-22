import type {EasingType, TimelineClip, TransitionType} from '../types/editor';

export type TransitionCategory =
  | 'Trending'
  | 'Basic'
  | 'Slide & Pull'
  | 'Zoom & Spin'
  | 'Glitch'
  | 'Light & Flash'
  | 'Blur & Shake'
  | '3D'
  | 'Wipe & Mask'
  | 'Stylized';

export type TransitionPreviewKind =
  | 'dissolve'
  | 'fade-black'
  | 'fade-white'
  | 'flash'
  | 'slide-left'
  | 'slide-right'
  | 'slide-up'
  | 'slide-down'
  | 'push-left'
  | 'push-right'
  | 'zoom-in'
  | 'zoom-out'
  | 'spin'
  | 'whip'
  | 'glitch'
  | 'wipe-diag'
  | 'wipe-horiz'
  | 'wipe-vert'
  | 'iris'
  | 'split-h'
  | 'split-v'
  | 'blur'
  | 'shake'
  | 'flip-3d'
  | 'cube-3d'
  | 'light-leak'
  | 'prism'
  | 'blinds'
  | 'pixelate';

export type TransitionRenderMode =
  | 'dissolve'
  | 'dip-color'
  | 'flash-cut'
  | 'slide'
  | 'push'
  | 'zoom'
  | 'spin'
  | 'whip'
  | 'glitch'
  | 'wipe-line'
  | 'wipe-diag'
  | 'iris'
  | 'split'
  | 'blinds'
  | 'clock'
  | 'blur-mix'
  | 'shake-cut'
  | 'flip-3d'
  | 'cube-3d'
  | 'light-leak'
  | 'pixelate'
  | 'prism';

export interface TransitionEngineSpec {
  mode: TransitionRenderMode;
  dirX?: number; // -1, 0, 1
  dirY?: number; // -1, 0, 1
  dipColor?: string;
  flashColor?: string;
  flashPeak?: number;
  zoomA?: number; // delta e.g. 0.85 -> 1 + ease*0.85
  zoomB?: number; // start scale e.g. 0.55 -> scale from 0.55 to 1
  rotDeg?: number;
  blurTaps?: number;
  glitchSlices?: number;
  glitchShift?: number;
  shakeAmp?: number;
  lightColor?: string;
  irisShape?: 'circle' | 'diamond' | 'rect';
  splitAxis?: 'h' | 'v';
  flipAxis?: 'x' | 'y';
  blindsCount?: number;
  pixelBlock?: number;
  prismSplit?: number;
  additive?: boolean;
  easing?: EasingType;
}

export interface TransitionPresetMeta {
  id: TransitionType;
  name: string;
  category: TransitionCategory;
  previewKind: TransitionPreviewKind;
  accent: string;
  engine: TransitionEngineSpec;
  trending?: boolean;
}

export const TRANSITION_CATEGORIES = [
  'All',
  'Trending',
  'Basic',
  'Slide & Pull',
  'Zoom & Spin',
  'Glitch & Flash',
  'Blur & Shake',
  '3D',
  'Wipe & Mask',
  'Stylized',
] as const;

export const TRANSITION_PRESETS: TransitionPresetMeta[] = [
  // ================= SIGNATURE CATALOG =================
  {id: 'matte-snap', name: 'Matte Snap', category: 'Basic', previewKind: 'fade-black', accent: '#E4E4E7', trending: true, engine: {mode: 'dip-color', dipColor: '#0A0A0C', easing: 'ease-out'}},
  {id: 'vibration', name: 'Vibration', category: 'Blur & Shake', previewKind: 'shake', accent: '#FF2E93', trending: true, engine: {mode: 'shake-cut', shakeAmp: 22, blurTaps: 4, easing: 'ease-out'}},
  {id: 'dynamic-smooth', name: 'Dynamic Smooth', category: 'Basic', previewKind: 'dissolve', accent: '#FF6B00', trending: true, engine: {mode: 'dissolve', zoomB: 0.92, easing: 'ease-in-out'}},
  {id: 'slight-jitter', name: 'Slight Jitter', category: 'Blur & Shake', previewKind: 'shake', accent: '#FFB800', trending: true, engine: {mode: 'shake-cut', shakeAmp: 12, easing: 'linear'}},
  {id: 'ghost-glow', name: 'Ghost Glow', category: 'Light & Flash', previewKind: 'light-leak', accent: '#A855F7', trending: true, engine: {mode: 'light-leak', lightColor: '#C084FC', zoomA: 0.25, easing: 'ease-in-out'}},
  {id: 'snap-back', name: 'Snap Back', category: 'Slide & Pull', previewKind: 'push-right', accent: '#FF6B00', trending: true, engine: {mode: 'push', dirX: -1, dirY: 0, easing: 'bounce'}},
  {id: 'dof-twirl', name: 'DOF Twirl', category: 'Zoom & Spin', previewKind: 'spin', accent: '#38BDF8', trending: true, engine: {mode: 'spin', rotDeg: 180, blurTaps: 6, easing: 'ease-in-out'}},
  {id: 'negative-flash', name: 'Negative', category: 'Glitch', previewKind: 'glitch', accent: '#EC4899', trending: true, engine: {mode: 'prism', prismSplit: 0.14, flashColor: '#FFFFFF', flashPeak: 0.35}},
  {id: 'blurry-shock', name: 'Blurry Shock', category: 'Blur & Shake', previewKind: 'blur', accent: '#F97316', trending: true, engine: {mode: 'blur-mix', blurTaps: 14, zoomA: 0.55, easing: 'ease-out'}},
  {id: 'off-color-burst', name: 'Off-color Burst', category: 'Glitch', previewKind: 'prism', accent: '#22D3EE', trending: true, engine: {mode: 'prism', prismSplit: 0.12, zoomA: 0.35, easing: 'ease-out'}},
  {id: 'bw-ghost', name: 'B&W Ghost', category: 'Stylized', previewKind: 'dissolve', accent: '#D4D4D8', trending: true, engine: {mode: 'blur-mix', blurTaps: 8, zoomB: 1.15, easing: 'ease-in-out'}},
  {id: 'burned-portal', name: 'Burned Portal', category: 'Light & Flash', previewKind: 'iris', accent: '#FF6B00', trending: true, engine: {mode: 'iris', irisShape: 'circle', flashColor: '#FF6B00', flashPeak: 0.45}},
  {id: 'beehive-morph', name: 'Beehive Morph', category: 'Stylized', previewKind: 'pixelate', accent: '#FFB800', engine: {mode: 'pixelate', pixelBlock: 14, easing: 'ease-in-out'}},
  {id: 'zip-flip', name: 'Zip Flip', category: '3D', previewKind: 'flip-3d', accent: '#FF2E93', trending: true, engine: {mode: 'flip-3d', flipAxis: 'y', zoomA: 0.25, easing: 'ease-out'}},
  {id: 'twisted-pixels', name: 'Twisted Pixels', category: 'Glitch', previewKind: 'pixelate', accent: '#06B6D4', engine: {mode: 'pixelate', pixelBlock: 18, rotDeg: 45}},
  {id: 'dof-wiggle', name: 'DOF Wiggle', category: 'Blur & Shake', previewKind: 'blur', accent: '#8B5CF6', engine: {mode: 'shake-cut', shakeAmp: 14, blurTaps: 8}},
  {id: 'dust-flurry', name: 'Dust Flurry', category: 'Light & Flash', previewKind: 'light-leak', accent: '#FCD34D', engine: {mode: 'light-leak', lightColor: '#FDE68A', flashPeak: 0.32}},
  {id: 'clap-and-pull', name: 'Clap & Pull', category: 'Slide & Pull', previewKind: 'split-v', accent: '#FF8C38', engine: {mode: 'split', splitAxis: 'v', zoomB: 0.8, easing: 'ease-out'}},
  {id: 'dive-and-bounce', name: 'Dive & Bounce', category: 'Zoom & Spin', previewKind: 'zoom-in', accent: '#FF2E93', trending: true, engine: {mode: 'zoom', zoomA: 1.1, zoomB: 0.65, easing: 'bounce'}},
  {id: 'tremble-and-shake', name: 'Tremble & Shake', category: 'Blur & Shake', previewKind: 'shake', accent: '#EF4444', engine: {mode: 'shake-cut', shakeAmp: 28}},
  {id: 'elastic-rush', name: 'Elastic Rush', category: 'Slide & Pull', previewKind: 'push-left', accent: '#38BDF8', engine: {mode: 'push', dirX: 1, dirY: 0, easing: 'bounce'}},
  {id: 'red-laser', name: 'Red Laser', category: 'Glitch', previewKind: 'glitch', accent: '#F43F5E', trending: true, engine: {mode: 'glitch', glitchSlices: 10, glitchShift: 0.14, flashColor: '#F43F5E', flashPeak: 0.4}},
  {id: 'shutter-flash', name: 'Shutter Flash', category: 'Light & Flash', previewKind: 'flash', accent: '#FFFFFF', trending: true, engine: {mode: 'flash-cut', flashColor: '#FFFFFF', flashPeak: 0.85}},
  {id: 'shake-and-flash', name: 'Shake & Flash', category: 'Light & Flash', previewKind: 'shake', accent: '#FFB800', engine: {mode: 'shake-cut', shakeAmp: 24, flashColor: '#FFFFFF', flashPeak: 0.65}},
  {id: 'sphere-album', name: 'Sphere Album', category: '3D', previewKind: 'iris', accent: '#60A5FA', engine: {mode: 'iris', irisShape: 'circle', zoomA: 0.35}},
  {id: 'wavy-memory', name: 'Wavy Memory', category: 'Stylized', previewKind: 'blur', accent: '#A855F7', engine: {mode: 'blur-mix', blurTaps: 9, easing: 'ease-in-out'}},
  {id: '3d-scroll-down', name: '3D Scroll-Down', category: '3D', previewKind: 'slide-down', accent: '#FF6B00', engine: {mode: 'cube-3d', dirX: 0, dirY: 1, easing: 'ease-in-out'}},
  {id: 'shift-down', name: 'Shift Down', category: 'Slide & Pull', previewKind: 'push-left', accent: '#22D3EE', engine: {mode: 'push', dirX: 0, dirY: 1, easing: 'ease-out'}},
  {id: 'pull-snap', name: 'Pull Snap', category: 'Slide & Pull', previewKind: 'zoom-out', accent: '#FF2E93', engine: {mode: 'zoom', zoomA: -0.3, zoomB: 1.5, easing: 'ease-out'}},
  {id: 'glass-cutting', name: 'Glass-cutting', category: 'Wipe & Mask', previewKind: 'wipe-diag', accent: '#E0F2FE', engine: {mode: 'wipe-diag', dirX: 1, dirY: 1, prismSplit: 0.05}},
  {id: 'blur-focus', name: 'Blur Focus', category: 'Blur & Shake', previewKind: 'blur', accent: '#93C5FD', trending: true, engine: {mode: 'blur-mix', blurTaps: 14, easing: 'ease-in-out'}},
  {id: 'snow-cleared', name: 'Snow Cleared', category: 'Wipe & Mask', previewKind: 'wipe-horiz', accent: '#F8FAFC', engine: {mode: 'wipe-line', dirX: 1, dirY: 0, flashColor: '#FFFFFF', flashPeak: 0.2}},
  {id: 'nightclub', name: 'Nightclub', category: 'Light & Flash', previewKind: 'flash', accent: '#FF2E93', trending: true, engine: {mode: 'flash-cut', flashColor: '#FF2E93', flashPeak: 0.72, shakeAmp: 10}},
  {id: 'silky-switch', name: 'Silky Switch', category: 'Basic', previewKind: 'dissolve', accent: '#FFB800', trending: true, engine: {mode: 'dissolve', blurTaps: 4, easing: 'ease-in-out'}},
  {id: 'cube-folds', name: 'Cube Folds', category: '3D', previewKind: 'cube-3d', accent: '#38BDF8', engine: {mode: 'cube-3d', dirX: -1, dirY: 0, easing: 'ease-in-out'}},
  {id: 'dazzle-blur', name: 'Dazzle Blur', category: 'Blur & Shake', previewKind: 'blur', accent: '#FBBF24', engine: {mode: 'blur-mix', blurTaps: 12, flashColor: '#FDE047', flashPeak: 0.45}},
  {id: 'quick-dazzle', name: 'Quick Dazzle', category: 'Light & Flash', previewKind: 'flash', accent: '#FACC15', engine: {mode: 'flash-cut', flashColor: '#FEF08A', flashPeak: 0.78}},
  {id: 'pull-blur', name: 'Pull Blur', category: 'Blur & Shake', previewKind: 'zoom-out', accent: '#FF8C38', engine: {mode: 'blur-mix', blurTaps: 11, zoomA: -0.35, zoomB: 1.45}},
  {id: 'flashy-spin', name: 'Flashy Spin', category: 'Zoom & Spin', previewKind: 'spin', accent: '#FF2E93', trending: true, engine: {mode: 'spin', rotDeg: 360, flashColor: '#FFFFFF', flashPeak: 0.5}},
  {id: 'retro-dream', name: 'Retro Dream', category: 'Stylized', previewKind: 'light-leak', accent: '#F59E0B', engine: {mode: 'light-leak', lightColor: '#F59E0B', blurTaps: 6}},
  {id: 'rainbow-scan', name: 'Rainbow Scan', category: 'Glitch', previewKind: 'prism', accent: '#EC4899', engine: {mode: 'prism', prismSplit: 0.14, dirX: 1}},
  {id: 'snapshot-cut', name: 'Snapshot', category: 'Light & Flash', previewKind: 'flash', accent: '#FFFFFF', engine: {mode: 'flash-cut', flashColor: '#FFFFFF', flashPeak: 0.9}},
  {id: 'heatwave', name: 'Heatwave', category: 'Stylized', previewKind: 'light-leak', accent: '#FB7185', engine: {mode: 'light-leak', lightColor: '#FF6B00', blurTaps: 8}},
  {id: 'halved-scroll', name: 'Halved Scroll', category: 'Slide & Pull', previewKind: 'split-h', accent: '#38BDF8', engine: {mode: 'split', splitAxis: 'h', easing: 'ease-in-out'}},
  {id: 'wavy-surf', name: 'Wavy Surf', category: 'Slide & Pull', previewKind: 'whip', accent: '#06B6D4', engine: {mode: 'whip', dirX: -1, dirY: 0, blurTaps: 8}},
  {id: 'rotate-fault', name: 'Rotate Fault', category: 'Glitch', previewKind: 'spin', accent: '#F43F5E', engine: {mode: 'spin', rotDeg: -90, glitchSlices: 8, glitchShift: 0.1}},
  {id: 'ghost-impact', name: 'Ghost Impact', category: 'Blur & Shake', previewKind: 'zoom-in', accent: '#C084FC', engine: {mode: 'zoom', zoomA: 0.9, zoomB: 1.25, blurTaps: 9}},
  {id: 'layer-rotation', name: 'Layer Rotation', category: 'Zoom & Spin', previewKind: 'spin', accent: '#FF6B00', engine: {mode: 'spin', rotDeg: 120, zoomB: 0.75}},
  {id: 'stack-and-rotate', name: 'Stack & Rotate', category: '3D', previewKind: 'flip-3d', accent: '#A855F7', engine: {mode: 'flip-3d', flipAxis: 'y', rotDeg: 90}},
  {id: 'lens-down', name: 'Lens Down', category: 'Slide & Pull', previewKind: 'slide-down', accent: '#60A5FA', engine: {mode: 'slide', dirX: 0, dirY: 1, blurTaps: 7}},
  {id: 'snap-away', name: 'Snap Away', category: 'Slide & Pull', previewKind: 'slide-left', accent: '#FF2E93', engine: {mode: 'slide', dirX: -1, dirY: 0, easing: 'ease-in'}},
  {id: 'star-slice', name: 'Star Slice', category: 'Wipe & Mask', previewKind: 'iris', accent: '#FFB800', engine: {mode: 'iris', irisShape: 'diamond'}},
  {id: 'flashing-down', name: 'Flashing Down', category: 'Light & Flash', previewKind: 'slide-down', accent: '#FFFFFF', engine: {mode: 'slide', dirX: 0, dirY: 1, flashColor: '#FFFFFF', flashPeak: 0.6}},
  {id: 'pull-down', name: 'Pull Down', category: 'Slide & Pull', previewKind: 'slide-down', accent: '#38BDF8', engine: {mode: 'push', dirX: 0, dirY: 1, easing: 'ease-in-out'}},
  {id: 'star-screen', name: 'Star Screen', category: 'Wipe & Mask', previewKind: 'iris', accent: '#FACC15', engine: {mode: 'iris', irisShape: 'diamond', flashColor: '#FDE047', flashPeak: 0.3}},
  {id: 'dream-light', name: 'Dream Light', category: 'Light & Flash', previewKind: 'light-leak', accent: '#F472B6', engine: {mode: 'light-leak', lightColor: '#F472B6', blurTaps: 6}},
  {id: 'punch-hole', name: 'Punch-hole', category: 'Wipe & Mask', previewKind: 'iris', accent: '#FF6B00', engine: {mode: 'iris', irisShape: 'circle', easing: 'ease-out'}},
  {id: 'velocity-stretch', name: 'Velocity Stretch', category: 'Zoom & Spin', previewKind: 'whip', accent: '#22D3EE', trending: true, engine: {mode: 'whip', dirX: -1, dirY: 0, zoomA: 0.65, blurTaps: 12}},
  {id: 'turning-blocks', name: 'Turning Blocks', category: '3D', previewKind: 'blinds', accent: '#A855F7', engine: {mode: 'blinds', splitAxis: 'h', blindsCount: 5}},
  {id: 'cubic-dance', name: 'Cubic Dance', category: '3D', previewKind: 'cube-3d', accent: '#FF2E93', engine: {mode: 'cube-3d', dirX: 1, dirY: 0, easing: 'bounce'}},
  {id: 'vertical-cut', name: 'Vertical Cut', category: 'Wipe & Mask', previewKind: 'split-v', accent: '#E4E4E7', engine: {mode: 'split', splitAxis: 'v', easing: 'ease-out'}},
  {id: 'white-strobe', name: 'White Strobe', category: 'Light & Flash', previewKind: 'flash', accent: '#FFFFFF', engine: {mode: 'flash-cut', flashColor: '#FFFFFF', flashPeak: 0.95}},
  {id: 'laser-rain', name: 'Laser Rain', category: 'Glitch', previewKind: 'blinds', accent: '#38BDF8', engine: {mode: 'blinds', splitAxis: 'h', blindsCount: 9, flashColor: '#38BDF8', flashPeak: 0.3}},
  {id: 'light-graffiti', name: 'Light Graffiti', category: 'Light & Flash', previewKind: 'light-leak', accent: '#FF6B00', engine: {mode: 'light-leak', lightColor: '#FF2E93', flashPeak: 0.42}},
  {id: 'cross-expand', name: 'Cross Expand', category: 'Wipe & Mask', previewKind: 'iris', accent: '#FFB800', engine: {mode: 'iris', irisShape: 'rect', easing: 'ease-out'}},
  {id: 'scene-flash', name: 'Scene Flash', category: 'Light & Flash', previewKind: 'flash', accent: '#F8FAFC', engine: {mode: 'flash-cut', flashColor: '#FFFFFF', flashPeak: 0.68}},
  {id: 'twist-and-glow', name: 'Twist & Glow', category: 'Zoom & Spin', previewKind: 'spin', accent: '#C084FC', engine: {mode: 'spin', rotDeg: 220, flashColor: '#E879F9', flashPeak: 0.35}},
  {id: 'three-split-slide', name: '3-split Slide', category: 'Slide & Pull', previewKind: 'blinds', accent: '#FF8C38', engine: {mode: 'blinds', splitAxis: 'h', blindsCount: 3}},
  {id: 'bw-smear', name: 'B&W Smear', category: 'Blur & Shake', previewKind: 'whip', accent: '#A1A1AA', engine: {mode: 'whip', dirX: -1, dirY: 0, blurTaps: 14}},
  {id: 'shake-and-pass', name: 'Shake & Pass', category: 'Blur & Shake', previewKind: 'shake', accent: '#FF2E93', engine: {mode: 'shake-cut', shakeAmp: 20, dirX: -1}},
  {id: 'camera-right', name: 'Camera Right', category: 'Slide & Pull', previewKind: 'whip', accent: '#38BDF8', engine: {mode: 'whip', dirX: 1, dirY: 0, blurTaps: 9}},
  {id: 'deck-spotlight', name: 'Deck Spotlight', category: 'Light & Flash', previewKind: 'light-leak', accent: '#FFB800', engine: {mode: 'light-leak', lightColor: '#FFB800', zoomB: 0.9}},
  {id: 'shedded-pan', name: 'Shedded Pan', category: 'Slide & Pull', previewKind: 'blinds', accent: '#EC4899', engine: {mode: 'blinds', splitAxis: 'v', blindsCount: 4}},
  {id: 'gum-stretch', name: 'Gum Stretch', category: 'Zoom & Spin', previewKind: 'zoom-in', accent: '#F472B6', engine: {mode: 'zoom', zoomA: 1.25, zoomB: 0.55, easing: 'bounce'}},
  {id: 'neon-scuffling', name: 'Neon Scuffling', category: 'Glitch', previewKind: 'glitch', accent: '#00F0FF', engine: {mode: 'glitch', glitchSlices: 11, glitchShift: 0.13, flashColor: '#00F0FF', flashPeak: 0.25}},
  {id: 'washer-disco', name: 'Washer Disco', category: 'Zoom & Spin', previewKind: 'spin', accent: '#EC4899', engine: {mode: 'spin', rotDeg: 540, flashColor: '#FF2E93', flashPeak: 0.3}},
  {id: 'cut-and-flash', name: 'Cut & Flash', category: 'Light & Flash', previewKind: 'flash', accent: '#FFFFFF', engine: {mode: 'flash-cut', flashColor: '#FFFFFF', flashPeak: 0.8}},
  {id: 'box-shut', name: 'Box Shut', category: 'Wipe & Mask', previewKind: 'split-h', accent: '#94A3B8', engine: {mode: 'split', splitAxis: 'h', easing: 'ease-in'}},
  {id: 'green-pulse', name: 'Rose Pulse', category: 'Light & Flash', previewKind: 'flash', accent: '#FF2E93', engine: {mode: 'flash-cut', flashColor: '#FF2E93', flashPeak: 0.55}},
  {id: 'flash-blast', name: 'Flash Blast', category: 'Light & Flash', previewKind: 'flash', accent: '#FFB800', engine: {mode: 'flash-cut', flashColor: '#FFEDD5', flashPeak: 0.92, zoomA: 0.4}},
  {id: 'three-d-card', name: '3D Card', category: '3D', previewKind: 'flip-3d', accent: '#FF6B00', trending: true, engine: {mode: 'flip-3d', flipAxis: 'y', easing: 'ease-in-out'}},
  {id: 'nesting-box', name: 'Nesting Box', category: '3D', previewKind: 'iris', accent: '#8B5CF6', engine: {mode: 'iris', irisShape: 'rect', zoomB: 0.65}},
  {id: 'bounce-chase', name: 'Bounce Chase', category: 'Slide & Pull', previewKind: 'push-right', accent: '#FF2E93', engine: {mode: 'push', dirX: 1, dirY: 0, easing: 'bounce'}},
  {id: 'shake-snap', name: 'Shake Snap', category: 'Blur & Shake', previewKind: 'shake', accent: '#F97316', engine: {mode: 'shake-cut', shakeAmp: 25, easing: 'ease-out'}},
  {id: 'overlap-swipe', name: 'Overlap Swipe', category: 'Slide & Pull', previewKind: 'slide-left', accent: '#38BDF8', engine: {mode: 'slide', dirX: -1, dirY: 0, easing: 'ease-in-out'}},
  {id: 'switch-flick', name: 'Switch Flick', category: 'Glitch', previewKind: 'glitch', accent: '#FFB800', engine: {mode: 'glitch', glitchSlices: 7, glitchShift: 0.1}},
  {id: 'scene-flash-2', name: 'Scene Flash 2', category: 'Light & Flash', previewKind: 'flash', accent: '#F472B6', engine: {mode: 'flash-cut', flashColor: '#FFE4E6', flashPeak: 0.75}},
  {id: 'winter-star', name: 'Winter Star', category: 'Wipe & Mask', previewKind: 'iris', accent: '#BAE6FD', engine: {mode: 'iris', irisShape: 'diamond', flashColor: '#FFFFFF', flashPeak: 0.35}},
  {id: 'neon-burn', name: 'Neon Burn', category: 'Light & Flash', previewKind: 'light-leak', accent: '#FF2E93', engine: {mode: 'light-leak', lightColor: '#FF2E93', flashColor: '#FF6B00', flashPeak: 0.45}},
  {id: 'seesaw-blur', name: 'Seesaw Blur', category: 'Blur & Shake', previewKind: 'spin', accent: '#A855F7', engine: {mode: 'spin', rotDeg: -22, blurTaps: 10}},
  {id: 'slanted-cut', name: 'Slanted Cut', category: 'Wipe & Mask', previewKind: 'wipe-diag', accent: '#FF8C38', engine: {mode: 'wipe-diag', dirX: 1, dirY: -1}},
  {id: 'paper-skip', name: 'Paper Skip', category: '3D', previewKind: 'flip-3d', accent: '#E4E4E7', engine: {mode: 'flip-3d', flipAxis: 'x', easing: 'ease-out'}},
  {id: 'card-shuffle', name: 'Card Shuffle', category: '3D', previewKind: 'slide-right', accent: '#F59E0B', engine: {mode: 'flip-3d', flipAxis: 'y', dirX: 1}},
  {id: 'squishy-cube', name: 'Squishy Cube', category: '3D', previewKind: 'cube-3d', accent: '#FF2E93', engine: {mode: 'cube-3d', dirX: -1, dirY: 0, easing: 'bounce'}},
  {id: 'pop-up-note', name: 'Pop-up Note', category: 'Stylized', previewKind: 'zoom-in', accent: '#FACC15', engine: {mode: 'zoom', zoomA: 0.25, zoomB: 0.45, easing: 'bounce'}},
  {id: 'slow-dance', name: 'Slow-dance', category: 'Basic', previewKind: 'dissolve', accent: '#F472B6', engine: {mode: 'dissolve', rotDeg: 6, easing: 'ease-in-out'}},
  {id: 'dotted-bling', name: 'Dotted Bling', category: 'Stylized', previewKind: 'pixelate', accent: '#FFB800', engine: {mode: 'pixelate', pixelBlock: 12, flashColor: '#FACC15', flashPeak: 0.28}},
  {id: 'horizontal-slide', name: 'Horizontal Slide', category: 'Slide & Pull', previewKind: 'slide-left', accent: '#38BDF8', engine: {mode: 'slide', dirX: 1, dirY: 0, easing: 'ease-in-out'}},
  {id: 'block-slides', name: 'Block Slides', category: 'Wipe & Mask', previewKind: 'blinds', accent: '#FF6B00', engine: {mode: 'blinds', splitAxis: 'h', blindsCount: 4}},
  {id: 'wave-bling', name: 'Wave Bling', category: 'Stylized', previewKind: 'light-leak', accent: '#22D3EE', engine: {mode: 'light-leak', lightColor: '#22D3EE', flashPeak: 0.3}},
  {id: 'blurry-tremble', name: 'Blurry Tremble', category: 'Blur & Shake', previewKind: 'shake', accent: '#FB7185', engine: {mode: 'shake-cut', shakeAmp: 18, blurTaps: 9}},
  {id: 'right-scroll', name: 'Right Scroll', category: 'Slide & Pull', previewKind: 'push-right', accent: '#FF8C38', engine: {mode: 'push', dirX: 1, dirY: 0, easing: 'ease-in-out'}},
  {id: 'three-way-split', name: '3-way Split', category: 'Wipe & Mask', previewKind: 'blinds', accent: '#A855F7', engine: {mode: 'blinds', splitAxis: 'v', blindsCount: 3}},
  {id: 'center-clasp', name: 'Center Clasp', category: 'Wipe & Mask', previewKind: 'split-h', accent: '#FF2E93', engine: {mode: 'split', splitAxis: 'h', easing: 'ease-out'}},
  {id: 'sns-turn', name: 'SNS Turn', category: '3D', previewKind: 'flip-3d', accent: '#38BDF8', engine: {mode: 'flip-3d', flipAxis: 'x', easing: 'ease-in-out'}},
  {id: 'tv-curly-lines', name: 'TV Curly Lines', category: 'Glitch', previewKind: 'glitch', accent: '#94A3B8', engine: {mode: 'glitch', glitchSlices: 14, glitchShift: 0.1}},
  {id: 'clipping-spiral', name: 'Clipping Spiral', category: 'Zoom & Spin', previewKind: 'spin', accent: '#FF6B00', engine: {mode: 'clock', rotDeg: 180}},
  {id: 'quartered-slide', name: 'Quartered Slide', category: 'Slide & Pull', previewKind: 'blinds', accent: '#EC4899', engine: {mode: 'blinds', splitAxis: 'h', blindsCount: 4}},
  {id: 'intrusive-slide', name: 'Intrusive Slide', category: 'Slide & Pull', previewKind: 'push-left', accent: '#F43F5E', engine: {mode: 'push', dirX: -1, dirY: 0, easing: 'ease-in'}},
  {id: 'hypnotic-shake', name: 'Hypnotic Shake', category: 'Blur & Shake', previewKind: 'shake', accent: '#A855F7', engine: {mode: 'shake-cut', shakeAmp: 22, rotDeg: 8}},
  {id: 'phone-camera', name: 'Phone Camera', category: 'Stylized', previewKind: 'flash', accent: '#E4E4E7', engine: {mode: 'flash-cut', flashColor: '#FFFFFF', flashPeak: 0.85, irisShape: 'rect'}},
  {id: 'pink-envelope', name: 'Pink Envelope', category: 'Stylized', previewKind: 'split-v', accent: '#FF2E93', engine: {mode: 'split', splitAxis: 'v', flashColor: '#FF2E93', flashPeak: 0.25}},
  {id: 'instant-polaroid', name: 'Instant Polaroid', category: 'Stylized', previewKind: 'fade-white', accent: '#F8FAFC', engine: {mode: 'dip-color', dipColor: '#F8FAFC', flashPeak: 0.5}},
  {id: 'dealing-cards', name: 'Dealing Cards', category: '3D', previewKind: 'slide-left', accent: '#FFB800', engine: {mode: 'slide', dirX: -1, dirY: 0, rotDeg: -10}},
  {id: 'horizontal-cut', name: 'Horizontal Cut', category: 'Wipe & Mask', previewKind: 'split-h', accent: '#38BDF8', engine: {mode: 'split', splitAxis: 'h', easing: 'ease-out'}},
  {id: 'sliced-ripple', name: 'Sliced Ripple', category: 'Glitch', previewKind: 'prism', accent: '#22D3EE', engine: {mode: 'blinds', splitAxis: 'h', blindsCount: 7, prismSplit: 0.08}},
  {id: 'layered-glass', name: 'Layered Glass', category: 'Stylized', previewKind: 'prism', accent: '#E0F2FE', trending: true, engine: {mode: 'prism', prismSplit: 0.06, blurTaps: 6, easing: 'ease-in-out'}},

  // ================= BASIC (12) =================
  {
    id: 'cross-dissolve',
    name: 'Cross Dissolve',
    category: 'Basic',
    previewKind: 'dissolve',
    accent: '#FF8C38',
    trending: true,
    engine: {mode: 'dissolve', easing: 'ease-in-out'},
  },
  {
    id: 'mix-blend',
    name: 'Soft Mix',
    category: 'Basic',
    previewKind: 'dissolve',
    accent: '#FF6B00',
    trending: true,
    engine: {mode: 'dissolve', easing: 'linear'},
  },
  {
    id: 'fade-black',
    name: 'Fade to Black',
    category: 'Basic',
    previewKind: 'fade-black',
    accent: '#71717A',
    trending: true,
    engine: {mode: 'dip-color', dipColor: '#000000'},
  },
  {
    id: 'fade-white',
    name: 'Fade to White',
    category: 'Basic',
    previewKind: 'fade-white',
    accent: '#F4F4F5',
    engine: {mode: 'dip-color', dipColor: '#FFFFFF'},
  },
  {
    id: 'additive-dissolve',
    name: 'Additive Mix',
    category: 'Basic',
    previewKind: 'flash',
    accent: '#FACC15',
    engine: {mode: 'dissolve', additive: true, easing: 'ease-in-out'},
  },
  {
    id: 'warm-dip',
    name: 'Warm Dip',
    category: 'Basic',
    previewKind: 'light-leak',
    accent: '#F97316',
    engine: {mode: 'dip-color', dipColor: '#3B1805'},
  },
  {
    id: 'cool-dip',
    name: 'Cool Slate Dip',
    category: 'Basic',
    previewKind: 'fade-black',
    accent: '#38BDF8',
    engine: {mode: 'dip-color', dipColor: '#091526'},
  },
  {
    id: 'rose-dip',
    name: 'Velvet Rose Dip',
    category: 'Basic',
    previewKind: 'fade-black',
    accent: '#FF2E93',
    engine: {mode: 'dip-color', dipColor: '#29081A'},
  },
  {
    id: 'film-dissolve',
    name: 'Film Dissolve',
    category: 'Basic',
    previewKind: 'dissolve',
    accent: '#D97706',
    engine: {mode: 'dissolve', easing: 'ease-out', flashColor: '#F59E0B', flashPeak: 0.16},
  },
  {
    id: 'gentle-fade',
    name: 'Slow Float Mix',
    category: 'Basic',
    previewKind: 'dissolve',
    accent: '#94A3B8',
    engine: {mode: 'dissolve', zoomB: 0.94, easing: 'ease-in-out'},
  },
  {
    id: 'dip-violet',
    name: 'Dusk Violet Dip',
    category: 'Basic',
    previewKind: 'fade-black',
    accent: '#8B5CF6',
    engine: {mode: 'dip-color', dipColor: '#190D2E'},
  },
  {
    id: 'noir-dip',
    name: 'Cinema Curtain',
    category: 'Basic',
    previewKind: 'split-v',
    accent: '#52525B',
    engine: {mode: 'split', splitAxis: 'v', easing: 'ease-in-out'},
  },

  // ================= SLIDE & PULL (14) =================
  {
    id: 'slide-left',
    name: 'Slide Left',
    category: 'Slide & Pull',
    previewKind: 'slide-left',
    accent: '#FF6B00',
    trending: true,
    engine: {mode: 'slide', dirX: -1, dirY: 0, easing: 'ease-out'},
  },
  {
    id: 'slide-right',
    name: 'Slide Right',
    category: 'Slide & Pull',
    previewKind: 'slide-right',
    accent: '#EC4899',
    engine: {mode: 'slide', dirX: 1, dirY: 0, easing: 'ease-out'},
  },
  {
    id: 'slide-up',
    name: 'Slide Up',
    category: 'Slide & Pull',
    previewKind: 'slide-up',
    accent: '#F59E0B',
    engine: {mode: 'slide', dirX: 0, dirY: -1, easing: 'ease-out'},
  },
  {
    id: 'slide-down',
    name: 'Slide Down',
    category: 'Slide & Pull',
    previewKind: 'slide-down',
    accent: '#38BDF8',
    engine: {mode: 'slide', dirX: 0, dirY: 1, easing: 'ease-out'},
  },
  {
    id: 'push-left',
    name: 'Push Left',
    category: 'Slide & Pull',
    previewKind: 'push-left',
    accent: '#FF8C38',
    trending: true,
    engine: {mode: 'push', dirX: -1, dirY: 0, easing: 'ease-in-out'},
  },
  {
    id: 'push-right',
    name: 'Push Right',
    category: 'Slide & Pull',
    previewKind: 'push-right',
    accent: '#FF2E93',
    engine: {mode: 'push', dirX: 1, dirY: 0, easing: 'ease-in-out'},
  },
  {
    id: 'push-up',
    name: 'Push Up',
    category: 'Slide & Pull',
    previewKind: 'slide-up',
    accent: '#DB2777',
    engine: {mode: 'push', dirX: 0, dirY: -1, easing: 'ease-in-out'},
  },
  {
    id: 'push-down',
    name: 'Push Down',
    category: 'Slide & Pull',
    previewKind: 'slide-down',
    accent: '#06B6D4',
    engine: {mode: 'push', dirX: 0, dirY: 1, easing: 'ease-in-out'},
  },
  {
    id: 'pull-in',
    name: 'Pull In',
    category: 'Slide & Pull',
    previewKind: 'zoom-in',
    accent: '#FF6B00',
    trending: true,
    engine: {mode: 'zoom', zoomA: 1.25, zoomB: 0.45, blurTaps: 4, easing: 'ease-out'},
  },
  {
    id: 'pull-out',
    name: 'Pull Out',
    category: 'Slide & Pull',
    previewKind: 'zoom-out',
    accent: '#A855F7',
    engine: {mode: 'zoom', zoomA: -0.55, zoomB: 1.85, blurTaps: 4, easing: 'ease-out'},
  },
  {
    id: 'snap-left',
    name: 'Snap Slide L',
    category: 'Slide & Pull',
    previewKind: 'whip',
    accent: '#FB923C',
    engine: {mode: 'whip', dirX: -1, dirY: 0, blurTaps: 5, easing: 'ease-in-out'},
  },
  {
    id: 'snap-right',
    name: 'Snap Slide R',
    category: 'Slide & Pull',
    previewKind: 'whip',
    accent: '#F43F5E',
    engine: {mode: 'whip', dirX: 1, dirY: 0, blurTaps: 5, easing: 'ease-in-out'},
  },
  {
    id: 'diag-push-tr',
    name: 'Diagonal Top R',
    category: 'Slide & Pull',
    previewKind: 'slide-up',
    accent: '#22D3EE',
    engine: {mode: 'push', dirX: 1, dirY: -1, easing: 'ease-out'},
  },
  {
    id: 'diag-push-bl',
    name: 'Diagonal Bot L',
    category: 'Slide & Pull',
    previewKind: 'slide-down',
    accent: '#818CF8',
    engine: {mode: 'push', dirX: -1, dirY: 1, easing: 'ease-out'},
  },

  // ================= ZOOM & SPIN (14) =================
  {
    id: 'zoom-in',
    name: 'Zoom In',
    category: 'Zoom & Spin',
    previewKind: 'zoom-in',
    accent: '#FF6B00',
    trending: true,
    engine: {mode: 'zoom', zoomA: 0.85, zoomB: 0.65, easing: 'ease-in-out'},
  },
  {
    id: 'zoom-out',
    name: 'Zoom-out',
    category: 'Zoom & Spin',
    previewKind: 'zoom-out',
    accent: '#FF2E93',
    trending: true,
    engine: {mode: 'zoom', zoomA: -0.45, zoomB: 1.6, easing: 'ease-in-out'},
  },
  {
    id: 'spin-360',
    name: 'Spin 360°',
    category: 'Zoom & Spin',
    previewKind: 'spin',
    accent: '#A855F7',
    trending: true,
    engine: {mode: 'spin', rotDeg: 360, zoomA: -0.35, zoomB: 0.65},
  },
  {
    id: 'whip-pan',
    name: 'Whip Pan',
    category: 'Zoom & Spin',
    previewKind: 'whip',
    accent: '#FF8C38',
    trending: true,
    engine: {mode: 'whip', dirX: -1, dirY: 0, blurTaps: 5},
  },
  {
    id: 'whip-pan-right',
    name: 'Whip Pan R',
    category: 'Zoom & Spin',
    previewKind: 'whip',
    accent: '#EC4899',
    engine: {mode: 'whip', dirX: 1, dirY: 0, blurTaps: 5},
  },
  {
    id: 'whip-pan-up',
    name: 'Whip Tilt Up',
    category: 'Zoom & Spin',
    previewKind: 'slide-up',
    accent: '#38BDF8',
    engine: {mode: 'whip', dirX: 0, dirY: -1, blurTaps: 5},
  },
  {
    id: 'whip-pan-down',
    name: 'Whip Tilt Down',
    category: 'Zoom & Spin',
    previewKind: 'slide-down',
    accent: '#F59E0B',
    engine: {mode: 'whip', dirX: 0, dirY: 1, blurTaps: 5},
  },
  {
    id: 'spin-left-90',
    name: 'Twist Left 90°',
    category: 'Zoom & Spin',
    previewKind: 'spin',
    accent: '#06B6D4',
    engine: {mode: 'spin', rotDeg: -90, zoomA: 0.25, zoomB: 0.85},
  },
  {
    id: 'spin-right-90',
    name: 'Twist Right 90°',
    category: 'Zoom & Spin',
    previewKind: 'spin',
    accent: '#8B5CF6',
    engine: {mode: 'spin', rotDeg: 90, zoomA: 0.25, zoomB: 0.85},
  },
  {
    id: 'spin-ccw-180',
    name: 'Swirl Counter',
    category: 'Zoom & Spin',
    previewKind: 'spin',
    accent: '#EC4899',
    engine: {mode: 'spin', rotDeg: -180, zoomA: -0.25, zoomB: 0.72},
  },
  {
    id: 'crash-zoom',
    name: 'Crash Zoom',
    category: 'Zoom & Spin',
    previewKind: 'zoom-in',
    accent: '#EF4444',
    trending: true,
    engine: {mode: 'zoom', zoomA: 1.75, zoomB: 0.25, easing: 'bounce'},
  },
  {
    id: 'hyper-tunnel',
    name: 'Hyper Tunnel',
    category: 'Zoom & Spin',
    previewKind: 'zoom-in',
    accent: '#22D3EE',
    engine: {mode: 'spin', rotDeg: 180, zoomA: 1.4, zoomB: 0.35},
  },
  {
    id: 'orbit-spin',
    name: 'Orbit Swirl',
    category: 'Zoom & Spin',
    previewKind: 'spin',
    accent: '#F43F5E',
    engine: {mode: 'spin', rotDeg: 270, zoomA: 0.45, zoomB: 1.35},
  },
  {
    id: 'snap-zoom-out',
    name: 'Rebound Zoom',
    category: 'Zoom & Spin',
    previewKind: 'zoom-out',
    accent: '#FF5CAA',
    engine: {mode: 'zoom', zoomA: -0.55, zoomB: 1.45, easing: 'bounce'},
  },

  // ================= GLITCH (12) =================
  {
    id: 'glitch-rgb',
    name: 'Glitch RGB Split',
    category: 'Glitch',
    previewKind: 'glitch',
    accent: '#22D3EE',
    trending: true,
    engine: {mode: 'glitch', glitchSlices: 10, glitchShift: 0.08},
  },
  {
    id: 'cyber-tear',
    name: 'Cyber Tear',
    category: 'Glitch',
    previewKind: 'glitch',
    accent: '#FF2E93',
    trending: true,
    engine: {mode: 'glitch', glitchSlices: 16, glitchShift: 0.14},
  },
  {
    id: 'signal-drop',
    name: 'Signal Drop',
    category: 'Glitch',
    previewKind: 'glitch',
    accent: '#06B6D4',
    engine: {mode: 'glitch', glitchSlices: 6, glitchShift: 0.12, flashColor: '#00F0FF', flashPeak: 0.35},
  },
  {
    id: 'crt-collapse',
    name: 'CRT TV Shutoff',
    category: 'Glitch',
    previewKind: 'split-v',
    accent: '#38BDF8',
    engine: {mode: 'split', splitAxis: 'v', dipColor: '#FFFFFF', flashPeak: 0.5},
  },
  {
    id: 'vhs-tracking',
    name: 'VHS Tracking',
    category: 'Glitch',
    previewKind: 'glitch',
    accent: '#FACC15',
    engine: {mode: 'glitch', glitchSlices: 22, glitchShift: 0.06},
  },
  {
    id: 'neon-slice',
    name: 'Neon Slice',
    category: 'Glitch',
    previewKind: 'glitch',
    accent: '#EC4899',
    engine: {mode: 'glitch', glitchSlices: 12, glitchShift: 0.16, flashColor: '#FF2E93', flashPeak: 0.3},
  },
  {
    id: 'digital-static',
    name: 'Digital Static',
    category: 'Glitch',
    previewKind: 'pixelate',
    accent: '#94A3B8',
    engine: {mode: 'glitch', glitchSlices: 26, glitchShift: 0.11},
  },
  {
    id: 'chroma-pulse',
    name: 'Chroma Jolt',
    category: 'Glitch',
    previewKind: 'prism',
    accent: '#8B5CF6',
    engine: {mode: 'prism', prismSplit: 0.06, blurTaps: 4},
  },
  {
    id: 'data-corrupt',
    name: 'Data Corrupt',
    category: 'Glitch',
    previewKind: 'glitch',
    accent: '#FF2E93',
    engine: {mode: 'glitch', glitchSlices: 18, glitchShift: 0.18},
  },
  {
    id: 'arcade-warp',
    name: 'Arcade Warp',
    category: 'Glitch',
    previewKind: 'pixelate',
    accent: '#F59E0B',
    engine: {mode: 'pixelate', pixelBlock: 22},
  },
  {
    id: 'glitch-shake',
    name: 'Error Tremor',
    category: 'Glitch',
    previewKind: 'shake',
    accent: '#F43F5E',
    engine: {mode: 'shake-cut', shakeAmp: 0.09, glitchSlices: 8},
  },
  {
    id: 'rgb-wipe',
    name: 'RGB Scan Wipe',
    category: 'Glitch',
    previewKind: 'wipe-horiz',
    accent: '#22D3EE',
    engine: {mode: 'wipe-line', dirX: 1, flashColor: '#22D3EE', flashPeak: 0.4},
  },

  // ================= LIGHT & FLASH (12) =================
  {
    id: 'flash',
    name: 'Flash',
    category: 'Light & Flash',
    previewKind: 'flash',
    accent: '#FFFFFF',
    trending: true,
    engine: {mode: 'flash-cut', flashColor: '#FFFFFF', flashPeak: 1.0},
  },
  {
    id: 'camera-strobe',
    name: 'Camera Strobe',
    category: 'Light & Flash',
    previewKind: 'flash',
    accent: '#FDE047',
    engine: {mode: 'flash-cut', flashColor: '#FFFBEB', flashPeak: 0.95, shakeAmp: 0.03},
  },
  {
    id: 'golden-flare',
    name: 'Golden Flare',
    category: 'Light & Flash',
    previewKind: 'light-leak',
    accent: '#FF8C38',
    trending: true,
    engine: {mode: 'light-leak', lightColor: '#FF8C38'},
  },
  {
    id: 'sunset-leak',
    name: 'Sunset Leak',
    category: 'Light & Flash',
    previewKind: 'light-leak',
    accent: '#FF2E93',
    engine: {mode: 'light-leak', lightColor: '#FF2E93'},
  },
  {
    id: 'prism-leak',
    name: 'Prism Ray Leak',
    category: 'Light & Flash',
    previewKind: 'prism',
    accent: '#FACC15',
    engine: {mode: 'light-leak', lightColor: '#38BDF8'},
  },
  {
    id: 'ember-burn',
    name: 'Ember Burn',
    category: 'Light & Flash',
    previewKind: 'light-leak',
    accent: '#EF4444',
    engine: {mode: 'light-leak', lightColor: '#EF4444'},
  },
  {
    id: 'magenta-flash',
    name: 'Neon Flash',
    category: 'Light & Flash',
    previewKind: 'flash',
    accent: '#EC4899',
    engine: {mode: 'flash-cut', flashColor: '#FF2E93', flashPeak: 0.9},
  },
  {
    id: 'cyan-spark',
    name: 'Electric Spark',
    category: 'Light & Flash',
    previewKind: 'flash',
    accent: '#22D3EE',
    engine: {mode: 'flash-cut', flashColor: '#22D3EE', flashPeak: 0.9},
  },
  {
    id: 'sun-bloom',
    name: 'Sun Bloom',
    category: 'Light & Flash',
    previewKind: 'light-leak',
    accent: '#FDE047',
    engine: {mode: 'light-leak', lightColor: '#FDE047'},
  },
  {
    id: 'overexpose-cut',
    name: 'Overexpose',
    category: 'Light & Flash',
    previewKind: 'fade-white',
    accent: '#E2E8F0',
    engine: {mode: 'flash-cut', flashColor: '#FFFFFF', flashPeak: 1.0, zoomA: 0.25},
  },
  {
    id: 'amber-bloom',
    name: 'Amber Glow',
    category: 'Light & Flash',
    previewKind: 'light-leak',
    accent: '#D97706',
    engine: {mode: 'light-leak', lightColor: '#F59E0B'},
  },
  {
    id: 'violet-beam',
    name: 'Ultraviolet Glow',
    category: 'Light & Flash',
    previewKind: 'light-leak',
    accent: '#A855F7',
    engine: {mode: 'light-leak', lightColor: '#A855F7'},
  },

  // ================= BLUR & SHAKE (12) =================
  {
    id: 'motion-blur-cut',
    name: 'Motion Blur',
    category: 'Blur & Shake',
    previewKind: 'blur',
    accent: '#94A3B8',
    trending: true,
    engine: {mode: 'blur-mix', blurTaps: 6, zoomA: 0.18, zoomB: 0.88},
  },
  {
    id: 'defocus-blend',
    name: 'Lens Defocus',
    category: 'Blur & Shake',
    previewKind: 'blur',
    accent: '#60A5FA',
    engine: {mode: 'blur-mix', blurTaps: 7},
  },
  {
    id: 'bass-shake',
    name: 'Bass Shake',
    category: 'Blur & Shake',
    previewKind: 'shake',
    accent: '#FF6B00',
    trending: true,
    engine: {mode: 'shake-cut', shakeAmp: 0.08, zoomA: 0.15},
  },
  {
    id: 'camera-jolt',
    name: 'Camera Jolt',
    category: 'Blur & Shake',
    previewKind: 'shake',
    accent: '#F43F5E',
    engine: {mode: 'shake-cut', shakeAmp: 0.12},
  },
  {
    id: 'tremor-cut',
    name: 'Tremor Cut',
    category: 'Blur & Shake',
    previewKind: 'shake',
    accent: '#F59E0B',
    engine: {mode: 'shake-cut', shakeAmp: 0.06, blurTaps: 4},
  },
  {
    id: 'earthquake-cut',
    name: 'Earthquake',
    category: 'Blur & Shake',
    previewKind: 'shake',
    accent: '#EF4444',
    engine: {mode: 'shake-cut', shakeAmp: 0.16, rotDeg: 4},
  },
  {
    id: 'radial-blur',
    name: 'Radial Zoom Blur',
    category: 'Blur & Shake',
    previewKind: 'blur',
    accent: '#A855F7',
    engine: {mode: 'blur-mix', blurTaps: 6, zoomA: 0.45, zoomB: 0.7},
  },
  {
    id: 'dream-blur',
    name: 'Dream Soft Blur',
    category: 'Blur & Shake',
    previewKind: 'blur',
    accent: '#FDA4AF',
    engine: {mode: 'blur-mix', blurTaps: 8, flashColor: '#FFFFFF', flashPeak: 0.25},
  },
  {
    id: 'whip-blur-v',
    name: 'Vertical Whip Blur',
    category: 'Blur & Shake',
    previewKind: 'slide-up',
    accent: '#38BDF8',
    engine: {mode: 'whip', dirX: 0, dirY: -1, blurTaps: 7},
  },
  {
    id: 'tilt-shake',
    name: 'Tilt Rock',
    category: 'Blur & Shake',
    previewKind: 'shake',
    accent: '#EC4899',
    engine: {mode: 'shake-cut', shakeAmp: 0.05, rotDeg: 9},
  },
  {
    id: 'snap-jitter',
    name: 'Snap Jitter',
    category: 'Blur & Shake',
    previewKind: 'shake',
    accent: '#22D3EE',
    engine: {mode: 'shake-cut', shakeAmp: 0.07, zoomB: 1.15},
  },
  {
    id: 'drift-blur',
    name: 'Cinema Drift',
    category: 'Blur & Shake',
    previewKind: 'blur',
    accent: '#818CF8',
    engine: {mode: 'blur-mix', blurTaps: 5, dirX: -1},
  },

  // ================= 3D (10) =================
  {
    id: 'flip-3d-y',
    name: '3D Flip H',
    category: '3D',
    previewKind: 'flip-3d',
    accent: '#FF6B00',
    trending: true,
    engine: {mode: 'flip-3d', flipAxis: 'y'},
  },
  {
    id: 'flip-3d-x',
    name: '3D Flip V',
    category: '3D',
    previewKind: 'flip-3d',
    accent: '#FF2E93',
    engine: {mode: 'flip-3d', flipAxis: 'x'},
  },
  {
    id: 'cube-left',
    name: 'Cube Turn Left',
    category: '3D',
    previewKind: 'cube-3d',
    accent: '#A855F7',
    trending: true,
    engine: {mode: 'cube-3d', dirX: -1, dirY: 0},
  },
  {
    id: 'cube-right',
    name: 'Cube Turn Right',
    category: '3D',
    previewKind: 'cube-3d',
    accent: '#38BDF8',
    engine: {mode: 'cube-3d', dirX: 1, dirY: 0},
  },
  {
    id: 'cube-up',
    name: 'Cube Roll Up',
    category: '3D',
    previewKind: 'cube-3d',
    accent: '#EC4899',
    engine: {mode: 'cube-3d', dirX: 0, dirY: -1},
  },
  {
    id: 'cube-down',
    name: 'Cube Roll Down',
    category: '3D',
    previewKind: 'cube-3d',
    accent: '#F59E0B',
    engine: {mode: 'cube-3d', dirX: 0, dirY: 1},
  },
  {
    id: 'card-flip',
    name: 'Card Swap',
    category: '3D',
    previewKind: 'flip-3d',
    accent: '#FB7185',
    engine: {mode: 'flip-3d', flipAxis: 'y', zoomA: -0.2},
  },
  {
    id: 'swing-door',
    name: 'Swing Door',
    category: '3D',
    previewKind: 'cube-3d',
    accent: '#6366F1',
    engine: {mode: 'cube-3d', dirX: -1, rotDeg: 6},
  },
  {
    id: 'page-turn',
    name: 'Page Turn',
    category: '3D',
    previewKind: 'wipe-horiz',
    accent: '#D97706',
    engine: {mode: 'cube-3d', dirX: -1, flipAxis: 'y'},
  },
  {
    id: 'tilt-3d-cut',
    name: '3D Depth Tilt',
    category: '3D',
    previewKind: 'flip-3d',
    accent: '#8B5CF6',
    engine: {mode: 'flip-3d', flipAxis: 'x', zoomB: 0.78},
  },

  // ================= WIPE & MASK (12) =================
  {
    id: 'wipe-diagonal',
    name: 'Wipe Diagonal',
    category: 'Wipe & Mask',
    previewKind: 'wipe-diag',
    accent: '#FF6B00',
    trending: true,
    engine: {mode: 'wipe-diag', dirX: 1, dirY: 1},
  },
  {
    id: 'circle-iris',
    name: 'Circle Iris',
    category: 'Wipe & Mask',
    previewKind: 'iris',
    accent: '#FF2E93',
    trending: true,
    engine: {mode: 'iris', irisShape: 'circle'},
  },
  {
    id: 'diamond-iris',
    name: 'Diamond Iris',
    category: 'Wipe & Mask',
    previewKind: 'iris',
    accent: '#22D3EE',
    engine: {mode: 'iris', irisShape: 'diamond'},
  },
  {
    id: 'rect-iris',
    name: 'Box Expand',
    category: 'Wipe & Mask',
    previewKind: 'iris',
    accent: '#FACC15',
    engine: {mode: 'iris', irisShape: 'rect'},
  },
  {
    id: 'wipe-left',
    name: 'Wipe Left',
    category: 'Wipe & Mask',
    previewKind: 'wipe-horiz',
    accent: '#38BDF8',
    engine: {mode: 'wipe-line', dirX: -1, dirY: 0},
  },
  {
    id: 'wipe-right',
    name: 'Wipe Right',
    category: 'Wipe & Mask',
    previewKind: 'wipe-horiz',
    accent: '#EC4899',
    engine: {mode: 'wipe-line', dirX: 1, dirY: 0},
  },
  {
    id: 'wipe-up',
    name: 'Wipe Up',
    category: 'Wipe & Mask',
    previewKind: 'wipe-vert',
    accent: '#DB2777',
    engine: {mode: 'wipe-line', dirX: 0, dirY: -1},
  },
  {
    id: 'wipe-down',
    name: 'Wipe Down',
    category: 'Wipe & Mask',
    previewKind: 'wipe-vert',
    accent: '#F59E0B',
    engine: {mode: 'wipe-line', dirX: 0, dirY: 1},
  },
  {
    id: 'barn-door-h',
    name: 'Split Open H',
    category: 'Wipe & Mask',
    previewKind: 'split-h',
    accent: '#FF8C38',
    engine: {mode: 'split', splitAxis: 'h'},
  },
  {
    id: 'barn-door-v',
    name: 'Split Open V',
    category: 'Wipe & Mask',
    previewKind: 'split-v',
    accent: '#8B5CF6',
    engine: {mode: 'split', splitAxis: 'v'},
  },
  {
    id: 'blinds-vertical',
    name: 'Venetian Blinds V',
    category: 'Wipe & Mask',
    previewKind: 'blinds',
    accent: '#06B6D4',
    engine: {mode: 'blinds', splitAxis: 'h', blindsCount: 6},
  },
  {
    id: 'clock-wipe',
    name: 'Clock Sweep',
    category: 'Wipe & Mask',
    previewKind: 'iris',
    accent: '#FB923C',
    engine: {mode: 'clock'},
  },

  // ================= STYLIZED (10) =================
  {
    id: 'mosaic-pixel',
    name: 'Mosaic Pixelate',
    category: 'Stylized',
    previewKind: 'pixelate',
    accent: '#22D3EE',
    trending: true,
    engine: {mode: 'pixelate', pixelBlock: 16},
  },
  {
    id: 'prism-split',
    name: 'Prism RGB Split',
    category: 'Stylized',
    previewKind: 'prism',
    accent: '#FF2E93',
    engine: {mode: 'prism', prismSplit: 0.08},
  },
  {
    id: 'blinds-horizontal',
    name: 'Slat Wipe H',
    category: 'Stylized',
    previewKind: 'blinds',
    accent: '#A855F7',
    engine: {mode: 'blinds', splitAxis: 'v', blindsCount: 6},
  },
  {
    id: 'diagonal-rev',
    name: 'Slash Wipe',
    category: 'Stylized',
    previewKind: 'wipe-diag',
    accent: '#FACC15',
    engine: {mode: 'wipe-diag', dirX: -1, dirY: 1},
  },
  {
    id: 'film-gate',
    name: 'Cinema Gate',
    category: 'Stylized',
    previewKind: 'split-v',
    accent: '#D97706',
    engine: {mode: 'blinds', splitAxis: 'v', blindsCount: 3},
  },
  {
    id: 'mirror-slice',
    name: 'Dual Band Cut',
    category: 'Stylized',
    previewKind: 'split-h',
    accent: '#EC4899',
    engine: {mode: 'blinds', splitAxis: 'h', blindsCount: 2},
  },
  {
    id: 'pixel-burst',
    name: 'Retro Block Cut',
    category: 'Stylized',
    previewKind: 'pixelate',
    accent: '#FF2E93',
    engine: {mode: 'pixelate', pixelBlock: 10, zoomA: 0.2},
  },
  {
    id: 'ink-splice',
    name: 'Ink Burn',
    category: 'Stylized',
    previewKind: 'fade-black',
    accent: '#3F3F46',
    engine: {mode: 'dip-color', dipColor: '#050507', zoomA: 0.3},
  },
  {
    id: 'neon-prism',
    name: 'Neon Prism',
    category: 'Stylized',
    previewKind: 'prism',
    accent: '#00F0FF',
    engine: {mode: 'prism', prismSplit: 0.11, flashColor: '#FF2E93', flashPeak: 0.25},
  },
  {
    id: 'shutter-cut',
    name: 'Shutter Snap',
    category: 'Stylized',
    previewKind: 'blinds',
    accent: '#F43F5E',
    engine: {mode: 'blinds', splitAxis: 'h', blindsCount: 10},
  },
];

export type EasingCategory = 'Basic' | 'Ease In' | 'Ease Out' | 'Bounce';

export interface EasingCurvePreset {
  id: EasingType;
  label: string;
  category: EasingCategory;
  bezier?: [number, number, number, number];
}

export const EASING_CURVES: EasingCurvePreset[] = [
  {id: 'linear', label: 'Linear', category: 'Basic', bezier: [0, 0, 1, 1]},
  {id: 'ease-in-out', label: 'In-Out', category: 'Basic', bezier: [0.42, 0, 0.58, 1]},
  {id: 'bezier', label: 'Custom', category: 'Basic', bezier: [0.22, 1, 0.36, 1]},
  {id: 'ease-in-quad', label: 'In Gentle', category: 'Ease In', bezier: [0.11, 0, 0.5, 0]},
  {id: 'ease-in', label: 'Ease In', category: 'Ease In', bezier: [0.42, 0, 1, 1]},
  {id: 'ease-in-expo', label: 'In Snap', category: 'Ease In', bezier: [0.7, 0, 0.84, 0]},
  {id: 'ease-out-quad', label: 'Out Gentle', category: 'Ease Out', bezier: [0.5, 1, 0.89, 1]},
  {id: 'ease-out', label: 'Ease Out', category: 'Ease Out', bezier: [0, 0, 0.58, 1]},
  {id: 'ease-out-expo', label: 'Out Snap', category: 'Ease Out', bezier: [0.16, 1, 0.3, 1]},
  {id: 'ease-back-out', label: 'Overshoot', category: 'Bounce', bezier: [0.34, 1.56, 0.64, 1]},
  {id: 'bounce-soft', label: 'Soft Bounce', category: 'Bounce'},
  {id: 'bounce', label: 'Bounce', category: 'Bounce'},
  {id: 'elastic-bounce', label: 'Elastic', category: 'Bounce'},
];

export function getDefaultBezierHandles(
  easing: EasingType = 'ease-in-out'
): [number, number, number, number] {
  switch (easing) {
    case 'linear':
      return [0, 0, 1, 1];
    case 'ease-in-quad':
      return [0.11, 0, 0.5, 0];
    case 'ease-in':
      return [0.42, 0, 1, 1];
    case 'ease-in-expo':
      return [0.7, 0, 0.84, 0];
    case 'ease-out-quad':
      return [0.5, 1, 0.89, 1];
    case 'ease-out':
      return [0, 0, 0.58, 1];
    case 'ease-out-expo':
      return [0.16, 1, 0.3, 1];
    case 'ease-back-out':
      return [0.34, 1.56, 0.64, 1];
    case 'bezier':
      return [0.22, 1, 0.36, 1];
    case 'ease-in-out':
    default:
      return [0.42, 0, 0.58, 1];
  }
}

export function solveCubicBezier(
  x: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const clampedX = Math.max(0, Math.min(1, x));
  if (clampedX <= 0) return 0;
  if (clampedX >= 1) return 1;

  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;

  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const sampleDX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;

  let t = clampedX;
  for (let i = 0; i < 6; i++) {
    const err = sampleX(t) - clampedX;
    if (Math.abs(err) < 1e-5) break;
    const d = sampleDX(t);
    if (Math.abs(d) < 1e-6) break;
    t -= err / d;
  }

  if (t < 0 || t > 1 || Number.isNaN(t)) {
    let lo = 0;
    let hi = 1;
    t = clampedX;
    for (let i = 0; i < 12; i++) {
      const midVal = sampleX(t);
      if (Math.abs(midVal - clampedX) < 1e-5) break;
      if (clampedX > midVal) lo = t;
      else hi = t;
      t = 0.5 * (lo + hi);
    }
  }

  return sampleY(Math.max(0, Math.min(1, t)));
}

export function evaluateEasing(
  t: number,
  easing: EasingType = 'linear',
  bezier?: [number, number, number, number]
): number {
  const x = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'ease-in-quad':
      return x * x;
    case 'ease-in':
      return x * x * x;
    case 'ease-in-expo':
      return x === 0 ? 0 : Math.pow(2, 10 * x - 10);
    case 'ease-out-quad':
      return 1 - (1 - x) * (1 - x);
    case 'ease-out':
      return 1 - Math.pow(1 - x, 3);
    case 'ease-out-expo':
      return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
    case 'ease-in-out':
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'ease-back-out': {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    }
    case 'bezier': {
      const [x1, y1, x2, y2] = bezier ?? [0.22, 1, 0.36, 1];
      return solveCubicBezier(
        x,
        Math.max(0, Math.min(1, x1)),
        y1,
        Math.max(0, Math.min(1, x2)),
        y2
      );
    }
    case 'bounce-soft': {
      const n1 = 7.5625;
      const d1 = 2.75;
      let rawBounce: number;
      if (x < 1 / d1) {
        rawBounce = n1 * x * x;
      } else if (x < 2 / d1) {
        const y = x - 1.5 / d1;
        rawBounce = n1 * y * y + 0.75;
      } else if (x < 2.5 / d1) {
        const y = x - 2.25 / d1;
        rawBounce = n1 * y * y + 0.9375;
      } else {
        const y = x - 2.625 / d1;
        rawBounce = n1 * y * y + 0.984375;
      }
      const smoothOut = 1 - Math.pow(1 - x, 3);
      return smoothOut * 0.45 + rawBounce * 0.55;
    }
    case 'elastic-bounce': {
      if (x === 0) return 0;
      if (x === 1) return 1;
      const c4 = (2 * Math.PI) / 3;
      return Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * c4) + 1;
    }
    case 'bounce': {
      const n1 = 7.5625;
      const d1 = 2.75;
      if (x < 1 / d1) {
        return n1 * x * x;
      } else if (x < 2 / d1) {
        const y = x - 1.5 / d1;
        return n1 * y * y + 0.75;
      } else if (x < 2.5 / d1) {
        const y = x - 2.25 / d1;
        return n1 * y * y + 0.9375;
      } else {
        const y = x - 2.625 / d1;
        return n1 * y * y + 0.984375;
      }
    }
    case 'linear':
    default:
      return x;
  }
}

export function getTransitionMeta(id?: TransitionType): TransitionPresetMeta | undefined {
  if (!id) return undefined;
  return TRANSITION_PRESETS.find((t) => t.id === id);
}

export function matchesTransitionCategory(
  preset: TransitionPresetMeta,
  category: string
): boolean {
  if (category === 'All') return true;
  if (category === 'Trending') return Boolean(preset.trending);
  if (category === 'Glitch & Flash') {
    return preset.category === 'Glitch' || preset.category === 'Light & Flash';
  }
  return preset.category === category;
}

export interface ClipTransitionSeam {
  from: TimelineClip;
  to: TimelineClip;
  seamTime: number;
  track: 'main' | 'overlay';
}

/**
 * Finds the best adjacent clip seam on main/overlay tracks for applying a transition
 * such as Cross-Fade (`cross-dissolve`). Prefers the outgoing seam of the selected
 * clip, then its incoming seam, then the seam closest to the playhead.
 */
export function findClipTransitionSeam(
  clips: TimelineClip[],
  selectedClipId: string | null,
  playhead = 0
): ClipTransitionSeam | null {
  const seams: ClipTransitionSeam[] = [];
  for (const track of ['main', 'overlay'] as const) {
    const ordered = clips
      .filter((c) => c.track === track && !c.hidden)
      .sort((a, b) => a.startTime - b.startTime);

    for (let i = 0; i < ordered.length - 1; i++) {
      const a = ordered[i];
      const b = ordered[i + 1];
      const seamTime = a.startTime + a.duration;
      if (Math.abs(seamTime - b.startTime) <= 0.12) {
        seams.push({from: a, to: b, seamTime, track});
      }
    }
  }

  if (seams.length === 0) return null;

  if (selectedClipId) {
    const outgoing = seams.find((s) => s.from.id === selectedClipId);
    if (outgoing) return outgoing;
    const incoming = seams.find((s) => s.to.id === selectedClipId);
    if (incoming) return incoming;
  }

  let closest = seams[0];
  let bestDist = Math.abs(closest.seamTime - playhead);
  for (let i = 1; i < seams.length; i++) {
    const dist = Math.abs(seams[i].seamTime - playhead);
    if (dist < bestDist) {
      bestDist = dist;
      closest = seams[i];
    }
  }
  return closest;
}
