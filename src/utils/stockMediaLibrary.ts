import abstractNeonImg from '../assets/images/stock_abstract_neon_1797804749818.jpg';
import aestheticCafeImg from '../assets/images/stock_aesthetic_cafe_1797805619138.jpg';
import alpineNatureImg from '../assets/images/stock_alpine_nature_1797804746863.jpg';
import amoledGalaxyImg from '../assets/images/stock_amoled_galaxy_1797805607503.jpg';
import animeSunsetImg from '../assets/images/stock_anime_sunset_1797805606388.jpg';
import artisanFoodImg from '../assets/images/stock_artisan_food_1797804764587.jpg';
import audioWaveImg from '../assets/images/stock_audio_wave_1797805634055.jpg';
import carCockpitImg from '../assets/images/stock_car_cockpit_1797805607182.jpg';
import coastalHighwayImg from '../assets/images/coastal_highway_cinema_1796324592446.jpg';
import creatorAvatarImg from '../assets/images/creator_profile_avatar_1796324593080.jpg';
import darkMinimalImg from '../assets/images/stock_dark_minimal_1797805605516.jpg';
import desertDunesImg from '../assets/images/stock_desert_dunes_1797804763752.jpg';
import driftMotionImg from '../assets/images/stock_drift_motion_1797805634188.jpg';
import editorialStudioImg from '../assets/images/editorial_studio_portrait_1796324593540.jpg';
import fashionEditorialImg from '../assets/images/stock_fashion_editorial_1797804765961.jpg';
import fitnessRunImg from '../assets/images/stock_fitness_run_1797804764200.jpg';
import geo3dLoopImg from '../assets/images/stock_geo_3d_loop_1797805618743.jpg';
import jungleWaterfallImg from '../assets/images/stock_jungle_waterfall_1797805621326.jpg';
import lifestylePortraitImg from '../assets/images/stock_lifestyle_portrait_1797804749178.jpg';
import luxuryAestheticImg from '../assets/images/stock_luxury_aesthetic_1797805636489.jpg';
import luxuryVillaImg from '../assets/images/stock_luxury_villa_1797804748393.jpg';
import neonCityImg from '../assets/images/stock_neon_city_1797804749897.jpg';
import neonKeyboardImg from '../assets/images/stock_neon_keyboard_1797805621068.jpg';
import oceanWavesImg from '../assets/images/stock_ocean_waves_1797805633501.jpg';
import pastelLiquidImg from '../assets/images/stock_pastel_liquid_1797805605927.jpg';
import penthouseInteriorImg from '../assets/images/stock_penthouse_interior_1797804763895.jpg';
import poolDeckImg from '../assets/images/stock_pool_deck_1797805619270.jpg';
import rainGlassImg from '../assets/images/stock_rain_glass_1797805607426.jpg';
import redCoupeImg from '../assets/images/stock_red_coupe_1797804764904.jpg';
import streetStyleImg from '../assets/images/stock_street_style_1797805635631.jpg';
import sunsetCloudsImg from '../assets/images/stock_sunset_clouds_1797805632726.jpg';
import supercarNightImg from '../assets/images/stock_supercar_night_1797804746701.jpg';
import techStudioImg from '../assets/images/stock_tech_studio_1797804761908.jpg';
import tokyoNightImg from '../assets/images/tokyo_night_reels_1796324592684.jpg';
import trafficTrailsImg from '../assets/images/stock_traffic_trails_1797805618588.jpg';
import tropicalBeachImg from '../assets/images/stock_tropical_beach_1797804765429.jpg';

export type StockCategory =
  | 'All'
  | 'Wallpapers'
  | 'Cars'
  | 'Houses'
  | 'People'
  | 'Nature'
  | 'City'
  | 'Tech'
  | 'Lifestyle'
  | 'Abstract';

export const STOCK_CATEGORIES: StockCategory[] = [
  'All',
  'Wallpapers',
  'Cars',
  'Houses',
  'People',
  'Nature',
  'City',
  'Tech',
  'Lifestyle',
  'Abstract',
];

export interface StockMediaItem {
  id: string;
  title: string;
  kind: 'video' | 'image';
  category: Exclude<StockCategory, 'All'>;
  /** Seconds: realistic duration for videos (8–30s), default 5s for photos */
  duration: number;
  imageSrc: string;
  cssFilter: string;
  objectPosition: string;
  scale: number;
  tintOverlay?: string;
}

interface LookVariant {
  label: string;
  filter: string;
  position: string;
  scale: number;
  tint?: string;
}

const LOOK_VARIANTS: LookVariant[] = [
  {label: 'Cinema', filter: 'contrast(1.05) saturate(1.08)', position: '50% 50%', scale: 1},
  {label: 'Amber', filter: 'sepia(0.18) saturate(1.24) contrast(1.06) brightness(1.02)', position: '32% 42%', scale: 1.09, tint: 'rgba(255,107,0,0.12)'},
  {label: 'Neon', filter: 'contrast(1.16) saturate(1.38) hue-rotate(-14deg)', position: '66% 44%', scale: 1.13, tint: 'rgba(255,46,147,0.14)'},
  {label: 'Noir', filter: 'grayscale(0.92) contrast(1.25) brightness(0.96)', position: '50% 28%', scale: 1.1},
  {label: 'Teal', filter: 'contrast(1.12) saturate(1.2) hue-rotate(18deg) brightness(0.96)', position: '38% 62%', scale: 1.14, tint: 'rgba(18,165,190,0.13)'},
  {label: 'Film', filter: 'contrast(0.94) brightness(1.06) saturate(0.92) sepia(0.08)', position: '62% 36%', scale: 1.06, tint: 'rgba(255,220,190,0.08)'},
  {label: 'Vivid', filter: 'contrast(1.14) saturate(1.42) brightness(1.03)', position: '50% 68%', scale: 1.16},
  {label: 'Dusk', filter: 'brightness(0.84) contrast(1.22) saturate(1.2) hue-rotate(-10deg)', position: '26% 52%', scale: 1.15, tint: 'rgba(42,18,92,0.16)'},
  {label: 'Sunset', filter: 'sepia(0.24) hue-rotate(-20deg) saturate(1.32) contrast(1.08)', position: '74% 56%', scale: 1.14, tint: 'rgba(255,107,0,0.15)'},
  {label: 'Arctic', filter: 'contrast(1.1) brightness(1.05) saturate(0.86) hue-rotate(12deg)', position: '46% 24%', scale: 1.12, tint: 'rgba(110,180,255,0.11)'},
  {label: 'Violet', filter: 'contrast(1.15) saturate(1.28) hue-rotate(-28deg)', position: '58% 64%', scale: 1.18, tint: 'rgba(145,45,220,0.14)'},
  {label: 'Chrome', filter: 'grayscale(0.35) contrast(1.26) brightness(1.02) saturate(0.8)', position: '40% 34%', scale: 1.12},
  {label: 'Rose', filter: 'saturate(1.22) contrast(1.08) hue-rotate(-8deg)', position: '68% 30%', scale: 1.16, tint: 'rgba(255,90,150,0.12)'},
  {label: 'Deep', filter: 'brightness(0.78) contrast(1.28) saturate(1.18)', position: '50% 58%', scale: 1.11, tint: 'rgba(10,10,20,0.16)'},
  {label: 'Gold', filter: 'sepia(0.28) brightness(1.05) contrast(1.1) saturate(1.26)', position: '24% 40%', scale: 1.14, tint: 'rgba(255,180,60,0.11)'},
  {label: 'Emerald', filter: 'contrast(1.14) saturate(1.22) hue-rotate(36deg) brightness(0.95)', position: '70% 60%', scale: 1.15, tint: 'rgba(16,185,129,0.12)'},
];

interface Blueprint {
  category: Exclude<StockCategory, 'All'>;
  count: number;
  videoDurations: number[];
  sources: {src: string; titles: string[]}[];
}

// Total EXACTLY 300 unique items (150 videos + 150 photos):
// 60 + 34 + 32 + 32 + 34 + 32 + 28 + 24 + 24 = 300
const BLUEPRINTS: Blueprint[] = [
  {
    category: 'Wallpapers',
    count: 60,
    videoDurations: [8, 12, 15, 20, 30],
    sources: [
      {
        src: amoledGalaxyImg,
        titles: [
          'AMOLED Nebula',
          'Cosmic Void',
          'Starlight Drift',
          'Magenta Galaxy',
          'Deep Space Glow',
          'Astral Dust',
          'Orion Horizon',
          'Solar Pulse',
        ],
      },
      {
        src: animeSunsetImg,
        titles: [
          'Coastal Rail Sky',
          'Anime Dusk',
          'Golden Track',
          'Coral Cloudline',
          'Quiet Horizon',
          'Twilight Sea',
          'Sunset Breeze',
          'Skyline Dream',
        ],
      },
      {
        src: pastelLiquidImg,
        titles: [
          'Pastel Silk',
          'Peach Wave',
          'Lavender Glass',
          'Rose Flow',
          'Soft Chrome',
          'Prism Fold',
          'Velvet Satin',
          'Cloud Ribbon',
        ],
      },
      {
        src: darkMinimalImg,
        titles: [
          'Obsidian Arch',
          'Amber Rim Light',
          'Minimal Curve',
          'Shadow Pillar',
          'Matte Marble',
          'Noir Geometry',
          'Dark Sanctuary',
          'Glow Corridor',
        ],
      },
      {
        src: sunsetCloudsImg,
        titles: [
          'Above Clouds',
          'Amber Skyway',
          'Pink Stratosphere',
          'Twilight Flight',
          'Cotton Horizon',
          'Golden Cumulus',
          'Cloud Sea',
          'Skyline Glow',
        ],
      },
      {
        src: luxuryAestheticImg,
        titles: [
          'Amber Flacon',
          'Smoked Glass',
          'Travertine Mood',
          'Luxury Shadow',
          'Velvet Scent',
          'Warm Podium',
          'Minimal Still',
        ],
      },
      {
        src: geo3dLoopImg,
        titles: [
          'Neon Halo 4K',
          'Obsidian Rings',
          'Orbit Loop',
          'Pulse Spiral',
          'Glass Vortex',
          'Dark Prism',
          'Signal Ring',
        ],
      },
      {
        src: rainGlassImg,
        titles: [
          'Raindrop Bokeh',
          'Night Window',
          'Amber Rain',
          'Storm Glass',
          'Quiet Downpour',
          'Lofi Mist',
        ],
      },
    ],
  },
  {
    category: 'Cars',
    count: 34,
    videoDurations: [8, 12, 15, 20, 30],
    sources: [
      {
        src: supercarNightImg,
        titles: [
          'Midnight Supercar',
          'Neon Roll Shot',
          'Rainy Coupe',
          'Night Turbo',
          'Wet Apex',
          'Street Shadow',
          'V12 Glow',
        ],
      },
      {
        src: carCockpitImg,
        titles: [
          'Carbon Cockpit',
          'Night Dash POV',
          'Speed Gauge',
          'Highway Driver',
          'Alcantara Wheel',
          'Turbo Meter',
          'Midnight Drive',
        ],
      },
      {
        src: driftMotionImg,
        titles: [
          'Smoke Drift',
          'Neon Underglow',
          'Track Slide',
          'Wet Asphalt Run',
          'Tail Light Burn',
          'Apex Power',
          'Midnight Drift',
        ],
      },
      {
        src: redCoupeImg,
        titles: [
          'Crimson Coupe',
          'Track Day Red',
          'Sunset Hood',
          'Gloss GT',
          'Redline Curve',
          'Ruby Finish',
          'Speedway Run',
        ],
      },
      {
        src: coastalHighwayImg,
        titles: [
          'Coastal Cruise',
          'Cliff Highway',
          'Ocean Drive',
          'Golden Coast',
          'Scenic Route',
          'Sunset Road',
        ],
      },
    ],
  },
  {
    category: 'Houses',
    count: 32,
    videoDurations: [8, 12, 15, 20, 30],
    sources: [
      {
        src: luxuryVillaImg,
        titles: [
          'Glass Cliff Villa',
          'Poolside Estate',
          'Modern Terrace',
          'Infinity Home',
          'Villa Dusk',
          'Cantilever View',
          'Warm Facade',
          'Luxury Retreat',
        ],
      },
      {
        src: poolDeckImg,
        titles: [
          'Twilight Pool',
          'Slate Deck',
          'Mirror Water',
          'LED Edge Pool',
          'Cliffside Patio',
          'Sunset Poolside',
          'Resort Lounge',
          'Calm Horizon',
        ],
      },
      {
        src: penthouseInteriorImg,
        titles: [
          'Skyline Penthouse',
          'Minimal Loft',
          'Marble Lounge',
          'Evening Suite',
          'Designer Living',
          'Glass Corner',
          'Warm Fireplace',
          'Highrise View',
        ],
      },
      {
        src: darkMinimalImg,
        titles: [
          'Sculpted Hall',
          'Stone Staircase',
          'Minimal Atrium',
          'Ambient Arch',
          'Slate Gallery',
          'Modern Foyer',
          'Quiet Interior',
          'Linear Glow',
        ],
      },
    ],
  },
  {
    category: 'People',
    count: 32,
    videoDurations: [8, 12, 15, 20, 30],
    sources: [
      {
        src: lifestylePortraitImg,
        titles: [
          'Golden Walk',
          'Warm Portrait',
          'Soft Sun Frame',
          'Afternoon Glow',
          'Candid Smile',
          'Park Stroll',
          'Natural Light',
          'Easy Moment',
        ],
      },
      {
        src: streetStyleImg,
        titles: [
          'Crosswalk Coat',
          'Night Fashion',
          'City Stride',
          'Neon Walk',
          'Wet Street Pose',
          'Trench Look',
          'Urban Icon',
          'Rainy Runway',
        ],
      },
      {
        src: fashionEditorialImg,
        titles: [
          'Runway Look',
          'Editorial Pose',
          'Studio Street',
          'Bold Frame',
          'High Contrast',
          'Flash Cut',
          'Vogue Silhouette',
          'Chic Profile',
        ],
      },
      {
        src: editorialStudioImg,
        titles: [
          'Key Light Look',
          'Studio Portrait',
          'Moody Close',
          'Creator Focus',
        ],
      },
      {
        src: creatorAvatarImg,
        titles: [
          'Backstage Glow',
          'Portrait Tone',
          'Clean Headshot',
          'Profile Cut',
        ],
      },
    ],
  },
  {
    category: 'Nature',
    count: 34,
    videoDurations: [8, 12, 15, 20, 30],
    sources: [
      {
        src: oceanWavesImg,
        titles: [
          'Volcanic Waves',
          'Golden Foam',
          'Basalt Coast',
          'Turquoise Surf',
          'Tide Crash',
          'Sea Spray',
          'Coast Power',
        ],
      },
      {
        src: jungleWaterfallImg,
        titles: [
          'Emerald Falls',
          'Misty Canyon',
          'Jungle Sunbeam',
          'Cascade Drop',
          'Tropical Spray',
          'Lagoon Mist',
          'Wild Falls',
        ],
      },
      {
        src: alpineNatureImg,
        titles: [
          'Alpine Mist',
          'Pine Valley',
          'Mountain Peak',
          'Glacier Ridge',
          'Highland Dawn',
          'Forest Fog',
          'Summit Air',
        ],
      },
      {
        src: tropicalBeachImg,
        titles: [
          'Palm Cove',
          'Lagoon Shore',
          'Island Tide',
          'Clear Reef',
          'Azure Bay',
          'Sunlit Water',
          'Tropical Drift',
        ],
      },
      {
        src: desertDunesImg,
        titles: [
          'Golden Dunes',
          'Sahara Ridge',
          'Desert Wind',
          'Warm Mirage',
          'Amber Sand',
          'Sunset Slope',
        ],
      },
    ],
  },
  {
    category: 'City',
    count: 32,
    videoDurations: [8, 12, 15, 20, 30],
    sources: [
      {
        src: trafficTrailsImg,
        titles: [
          'Traffic Trails',
          'Highway Glow',
          'Aerial Loop',
          'Skyscraper Web',
          'Night Transit',
          'Amber Streams',
          'City Pulse',
          'Overpass Rush',
        ],
      },
      {
        src: neonCityImg,
        titles: [
          'Neon Downtown',
          'Cyber Crossing',
          'Rainy Avenue',
          'Electric Alley',
          'Midnight Block',
          'City Reflections',
          'Neon Towers',
          'After Rain',
        ],
      },
      {
        src: tokyoNightImg,
        titles: [
          'Shinjuku Glow',
          'Lantern Street',
          'Tokyo Walk',
          'Tower Lights',
          'Metro Dark',
          'Skyline Dusk',
          'Night District',
          'Urban Haze',
        ],
      },
      {
        src: rainGlassImg,
        titles: [
          'Rainy Skyline',
          'City Window',
          'Traffic Bokeh',
          'Stormy Avenue',
          'Neon Drops',
          'Lofi Street',
          'Dusk Drizzle',
          'Wet Pane View',
        ],
      },
    ],
  },
  {
    category: 'Tech',
    count: 28,
    videoDurations: [8, 12, 15, 20, 30],
    sources: [
      {
        src: neonKeyboardImg,
        titles: [
          'RGB Keyboard',
          'Creator Desk',
          'Custom Keys',
          'Glow Setup',
          'Mechanical Hit',
          'Desk Ambient',
          'Night Coding',
        ],
      },
      {
        src: audioWaveImg,
        titles: [
          'Audio Wave 3D',
          'Beat Ribbon',
          'Sound Pulse',
          'Synth Spectrum',
          'Bass Particles',
          'Studio EQ',
          'Sonic Flow',
        ],
      },
      {
        src: geo3dLoopImg,
        titles: [
          '3D Glass Loop',
          'Cyber Ring',
          'Render Sphere',
          'Neon Matrix',
          'Digital Coil',
          'Prism Arc',
          'Future Loop',
        ],
      },
      {
        src: techStudioImg,
        titles: [
          'Editing Suite',
          'Acoustic Loft',
          'LED Desk Room',
          'Dual Monitor',
          'Podcast Mic',
          'Studio Rig',
          'Smart Office',
        ],
      },
    ],
  },
  {
    category: 'Lifestyle',
    count: 24,
    videoDurations: [8, 12, 15, 20, 30],
    sources: [
      {
        src: aestheticCafeImg,
        titles: [
          'Rainy Cafe',
          'Latte Morning',
          'Walnut Table',
          'Warm Espresso',
          'Cozy Corner',
          'Window Brew',
        ],
      },
      {
        src: artisanFoodImg,
        titles: [
          'Artisan Plate',
          'Chef Drizzle',
          'Rustic Bistro',
          'Gourmet Dish',
          'Fine Dining',
          'Fresh Table',
        ],
      },
      {
        src: fitnessRunImg,
        titles: [
          'Dawn Sprint',
          'Cardio Pace',
          'Track Warmup',
          'Peak Stride',
          'Energy Run',
          'Active Glow',
        ],
      },
      {
        src: luxuryAestheticImg,
        titles: [
          'Scent Ritual',
          'Morning Calm',
          'Minimal Desk',
          'Evening Mood',
          'Warm Glass',
          'Soft Shadow',
        ],
      },
    ],
  },
  {
    category: 'Abstract',
    count: 24,
    videoDurations: [8, 12, 15, 20, 30],
    sources: [
      {
        src: abstractNeonImg,
        titles: [
          'Plasma Wave',
          'Electric Silk',
          'Liquid Color',
          'Prism Ripple',
          'Spectrum Flow',
          'Neon Drift',
        ],
      },
      {
        src: pastelLiquidImg,
        titles: [
          'Gloss Ribbon',
          'Silky Gradient',
          'Soft Liquid',
          'Pearl Wave',
          'Fluid Fold',
          'Satin Glow',
        ],
      },
      {
        src: audioWaveImg,
        titles: [
          'Particle Arc',
          'Luminous Wave',
          'Frequency Line',
          'Glow Field',
          'Sound Drift',
          'Pulse Mesh',
        ],
      },
      {
        src: geo3dLoopImg,
        titles: [
          'Chrome Coil',
          'Neon Torus',
          'Glass Helix',
          'Dark Orbit',
          'Light Ring',
          'Void Curve',
        ],
      },
    ],
  },
];

function buildStockCatalog(): StockMediaItem[] {
  const items: StockMediaItem[] = [];
  const usedTitles = new Set<string>();
  let globalIdx = 0;

  for (const bp of BLUEPRINTS) {
    const flatEntries: {src: string; title: string}[] = [];
    for (const group of bp.sources) {
      for (const title of group.titles) {
        flatEntries.push({src: group.src, title});
      }
    }

    for (let i = 0; i < bp.count; i++) {
      const entry = flatEntries[i % flatEntries.length];
      const variant = LOOK_VARIANTS[(globalIdx + i * 5) % LOOK_VARIANTS.length];
      const isVideo = globalIdx % 2 === 0;
      const duration = isVideo
        ? bp.videoDurations[i % bp.videoDurations.length]
        : 5;

      // Guarantee 100% unique clean short titles across all 300 assets
      let cleanTitle = entry.title;
      if (usedTitles.has(cleanTitle)) {
        cleanTitle = `${entry.title} ${variant.label}`;
      }
      if (usedTitles.has(cleanTitle)) {
        cleanTitle = `${entry.title} ${i + 1}`;
      }
      usedTitles.add(cleanTitle);

      items.push({
        id: `stk-${bp.category.toLowerCase()}-${String(i + 1).padStart(2, '0')}`,
        title: cleanTitle,
        kind: isVideo ? 'video' : 'image',
        category: bp.category,
        duration,
        imageSrc: entry.src,
        cssFilter: variant.filter,
        objectPosition: variant.position,
        scale: variant.scale,
        tintOverlay: variant.tint,
      });
      globalIdx++;
    }
  }

  // Interleave categories so the "All" tab starts with maximum visual variety
  const byCategory = new Map<string, StockMediaItem[]>();
  for (const item of items) {
    const arr = byCategory.get(item.category) ?? [];
    arr.push(item);
    byCategory.set(item.category, arr);
  }
  const order = Array.from(byCategory.keys());
  const interleaved: StockMediaItem[] = [];
  let round = 0;
  while (interleaved.length < items.length) {
    let added = false;
    for (const cat of order) {
      const arr = byCategory.get(cat);
      if (arr && round < arr.length) {
        interleaved.push(arr[round]);
        added = true;
      }
    }
    if (!added) break;
    round++;
  }

  return interleaved;
}

export const STOCK_MEDIA_ITEMS: StockMediaItem[] = buildStockCatalog();

// Track realistic stock clip durations when imported into the editing timeline
const stockFileDurationMap = new WeakMap<File, number>();

export function getStockFileDuration(file: File): number | undefined {
  return stockFileDurationMap.get(file);
}

/**
 * Identifies old/cached personal or test filenames that should never pollute
 * the default VoomCut New Video stock grid.
 */
export function isJunkFilename(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) return true;
  if (/^file_0{4,}/i.test(trimmed)) return true;
  if (/^Screenshot[_ -]/i.test(trimmed)) return true;
  if (/^IMG_\d{8}_\d{4,}/i.test(trimmed)) return true;
  if (/^[0-9a-f]{24,}\.(jpe?g|png|webp|mp4|mov)$/i.test(trimmed)) return true;
  return false;
}

function parseObjectPosition(pos: string): {px: number; py: number} {
  const parts = pos.trim().split(/\s+/);
  const px = parseFloat(parts[0] ?? '50') / 100;
  const py = parseFloat(parts[1] ?? '50') / 100;
  return {
    px: Number.isFinite(px) ? Math.min(1, Math.max(0, px)) : 0.5,
    py: Number.isFinite(py) ? Math.min(1, Math.max(0, py)) : 0.5,
  };
}

/**
 * Converts a built-in VoomCut stock clip or wallpaper into a crisp full-quality
 * 1080×1440 JPEG File ready to drop straight onto the VoomCut editing timeline.
 * Preserves realistic video durations via `getStockFileDuration(file)`.
 */
export async function stockItemToFile(item: StockMediaItem): Promise<File> {
  const outW = 1080;
  const outH = 1440;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('timeout')), 10000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve();
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('load failed'));
    };
    img.src = item.imageSrc;
  });

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('canvas unavailable');
  }

  ctx.save();
  ctx.filter = item.cssFilter || 'none';

  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const targetRatio = outW / outH;
  let drawW = outW;
  let drawH = outH;

  if (imgRatio > targetRatio) {
    drawH = outH * item.scale;
    drawW = drawH * imgRatio;
  } else {
    drawW = outW * item.scale;
    drawH = drawW / imgRatio;
  }

  const {px, py} = parseObjectPosition(item.objectPosition);
  const dx = (outW - drawW) * px;
  const dy = (outH - drawH) * py;
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();

  if (item.tintOverlay) {
    ctx.fillStyle = item.tintOverlay;
    ctx.fillRect(0, 0, outW, outH);
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9)
  );
  if (!blob) {
    throw new Error('encode failed');
  }

  const safeTitle =
    item.title.replace(/[^a-zA-Z0-9 -]/g, '').trim() || 'VoomCut Clip';
  const file = new File([blob], `${safeTitle}.jpg`, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  });

  stockFileDurationMap.set(file, item.duration);
  return file;
}
