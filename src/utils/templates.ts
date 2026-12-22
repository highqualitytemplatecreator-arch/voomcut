import {
  type AspectRatio,
  type ColorPreset,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_TRANSFORM,
  type VoomcutProject,
} from '../types/editor';
import {generateId} from './timecode';

export const ASSET_COASTAL_HIGHWAY = '/src/assets/images/coastal_highway_cinema_1796324592446.jpg';

export const COLOR_PRESETS: ColorPreset[] = [
  {
    id: 'reset',
    name: 'Natural',
    swatch: 'linear-gradient(135deg, #2C2C3A 0%, #4A4A5E 100%)',
    adjustments: {...DEFAULT_ADJUSTMENTS},
  },
  {
    id: 'sunset-grade',
    name: 'Golden Sunset',
    swatch: 'linear-gradient(135deg, #FF6B00 0%, #FFB86C 100%)',
    adjustments: {
      brightness: 6,
      contrast: 14,
      saturation: 22,
      exposure: 8,
      temperature: 34,
      hueRotate: 0,
      blur: 0,
      vignette: 25,
    },
  },
  {
    id: 'neon-rose',
    name: 'Neon Rose',
    swatch: 'linear-gradient(135deg, #FF2E93 0%, #7C3AED 100%)',
    adjustments: {
      brightness: 0,
      contrast: 22,
      saturation: 28,
      exposure: 4,
      temperature: -18,
      hueRotate: -10,
      blur: 0,
      vignette: 35,
    },
  },
  {
    id: 'cinema-noir',
    name: 'Cinema Noir',
    swatch: 'linear-gradient(135deg, #18181B 0%, #71717A 100%)',
    adjustments: {
      brightness: -4,
      contrast: 30,
      saturation: -100,
      exposure: -5,
      temperature: 0,
      hueRotate: 0,
      blur: 0,
      vignette: 45,
    },
  },
  {
    id: 'crisp-studio',
    name: 'Crisp Studio',
    swatch: 'linear-gradient(135deg, #E4E4E7 0%, #64748B 100%)',
    adjustments: {
      brightness: 8,
      contrast: 16,
      saturation: 8,
      exposure: 6,
      temperature: -6,
      hueRotate: 0,
      blur: 0,
      vignette: 12,
    },
  },
];

export const TEXT_COLOR_SWATCHES = [
  '#FFFFFF',
  '#FF2E93',
  '#FF5CAA',
  '#DB2777',
  '#FBCFE8',
  '#831843',
];

export const FONT_FAMILIES = [
  {label: 'Plus Jakarta Sans', value: 'Plus Jakarta Sans'},
  {label: 'JetBrains Mono', value: 'JetBrains Mono'},
  {label: 'Editorial Serif', value: 'Georgia'},
  {label: 'Impact Display', value: 'Impact'},
  {label: 'Modern Sans', value: 'Trebuchet MS'},
];

export function createBlankVideoProject(
  aspectRatio: AspectRatio = '9:16',
  name = 'Untitled Video',
  addDefaultEnding = false
): VoomcutProject {
  const endingClips = addDefaultEnding
    ? [
        {
          id: generateId('endcard'),
          track: 'overlay' as const,
          type: 'text' as const,
          name: 'Voomcut End Card',
          startTime: 0,
          duration: 2,
          sourceStart: 0,
          sourceDuration: 2,
          speed: 1,
          volume: 1,
          muted: false,
          transform: {...DEFAULT_TRANSFORM},
          adjustments: {...DEFAULT_ADJUSTMENTS},
          keyframes: [],
          textStyle: {
            text: 'VOOMCUT',
            fontFamily: 'Plus Jakarta Sans',
            fontSize: 72,
            color: '#FF2E93',
            fontWeight: '700' as const,
            shadow: true,
            outline: true,
          },
        },
      ]
    : [];

  return {
    id: generateId('proj'),
    name,
    mode: 'video',
    aspectRatio,
    resolution: '1080p',
    fps: 60,
    watermarkMode: 'outro',
    clips: endingClips,
    mediaLibrary: [],
    updatedAt: Date.now(),
  };
}

export function createPhotoStudioProject(
  aspectRatio: AspectRatio = '4:5',
  name = 'Untitled Photo'
): VoomcutProject {
  return {
    id: generateId('proj'),
    name,
    mode: 'photo',
    aspectRatio,
    resolution: '1080p',
    fps: 60,
    clips: [],
    mediaLibrary: [],
    updatedAt: Date.now(),
  };
}
