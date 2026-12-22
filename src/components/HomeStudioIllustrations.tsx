import React from 'react';
import {
  Activity,
  Award,
  Crown,
  Flame,
  Gem,
  Hexagon,
  Layers,
  Shield,
  Sparkles,
  Star,
} from 'lucide-react';

export function HomeSilkBackdrop() {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden bg-white"
      aria-hidden="true"
    >
      {/* Top Glossy Pink Silk Wave */}
      <svg
        className="absolute top-0 inset-x-0 w-full h-[220px] sm:h-[250px]"
        viewBox="0 0 430 230"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="hcTopBase" x1="0%" y1="0%" x2="100%" y2="85%">
            <stop offset="0%" stopColor="#FF9FD2" />
            <stop offset="48%" stopColor="#FF67B4" />
            <stop offset="100%" stopColor="#FFD8EC" stopOpacity="0.35" />
          </linearGradient>
          <linearGradient id="hcTopRibbon" x1="0%" y1="0%" x2="90%" y2="100%">
            <stop offset="0%" stopColor="#FF2E93" stopOpacity="0.72" />
            <stop offset="55%" stopColor="#FF88C6" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="hcTopGloss" x1="15%" y1="0%" x2="85%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.75" />
            <stop offset="55%" stopColor="#FFE4F2" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0 0 H430 V132 C355 182 268 128 194 166 C120 204 52 178 0 144 Z"
          fill="url(#hcTopBase)"
        />
        <path
          d="M0 0 H430 V96 C360 150 282 108 192 142 C108 174 44 134 0 105 Z"
          fill="url(#hcTopRibbon)"
        />
        <path
          d="M-10 38 C85 88 188 12 276 58 C345 94 398 62 440 34 L440 0 L-10 0 Z"
          fill="url(#hcTopGloss)"
        />
      </svg>

      {/* Subtle Soft Center Halo */}
      <div
        className="absolute inset-x-0 top-[24%] bottom-[16%] opacity-55"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, #FFF7FB 0%, #FFFFFF 70%)',
        }}
      />

      {/* Bottom Glossy Pink Silk Wave */}
      <svg
        className="absolute bottom-0 inset-x-0 w-full h-[175px] sm:h-[195px]"
        viewBox="0 0 430 180"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="hcBotBase" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FF9ED2" />
            <stop offset="48%" stopColor="#FF3B9A" />
            <stop offset="100%" stopColor="#FF7CC2" />
          </linearGradient>
          <linearGradient id="hcBotRibbon" x1="0%" y1="20%" x2="100%" y2="85%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
            <stop offset="45%" stopColor="#FF6AB7" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#FF1E8A" stopOpacity="0.82" />
          </linearGradient>
          <linearGradient id="hcBotSheen" x1="0%" y1="0%" x2="90%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.78" />
            <stop offset="60%" stopColor="#FFC7E5" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0 72 C75 26 154 78 242 46 C318 18 378 24 430 56 V180 H0 Z"
          fill="url(#hcBotBase)"
        />
        <path
          d="M0 94 C88 52 178 102 272 68 C338 44 390 50 430 74 V180 H0 Z"
          fill="url(#hcBotRibbon)"
        />
        <path
          d="M0 112 C95 76 196 124 295 88 C355 66 398 70 430 90 V132 C355 110 278 148 186 128 C108 112 45 126 0 144 Z"
          fill="url(#hcBotSheen)"
        />
      </svg>
    </div>
  );
}

export function HomeClapperLogoMark({size = 44}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-label="Voomcut"
      className="drop-shadow-[0_6px_12px_rgba(255,30,138,0.34)] shrink-0"
    >
      <defs>
        <linearGradient id="hcLogoBody" x1="8" y1="16" x2="54" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF52AD" />
          <stop offset="52%" stopColor="#FF1E8A" />
          <stop offset="100%" stopColor="#D60B6D" />
        </linearGradient>
        <linearGradient id="hcLogoArm" x1="8" y1="12" x2="50" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF6AB8" />
          <stop offset="100%" stopColor="#EC0E7B" />
        </linearGradient>
      </defs>
      <g transform="rotate(-11 32 34)">
        {/* Clapper top hinged bar */}
        <path
          d="M11 19.5 L49 12.5 C51.4 12.1 53.6 13.7 54 16 L55 21.5 L12 27.5 L10 22.6 C9.6 20.9 10 19.7 11 19.5 Z"
          fill="url(#hcLogoArm)"
          stroke="#FFE6F3"
          strokeWidth="1"
          strokeOpacity="0.5"
        />
        {/* Diagonal crisp white stripes on clapper bar */}
        <polygon points="18,18.2 24,17.2 20,26.4 14,27.2" fill="#FFFFFF" fillOpacity="0.92" />
        <polygon points="30,16.1 36,15.0 32,24.8 26,25.6" fill="#FFFFFF" fillOpacity="0.92" />
        <polygon points="42,14.0 48,13.0 44,23.2 38,24.0" fill="#FFFFFF" fillOpacity="0.92" />

        {/* Main rounded clapper body */}
        <rect
          x="11"
          y="25"
          width="43"
          height="29"
          rx="8"
          fill="url(#hcLogoBody)"
          stroke="#FFD4EA"
          strokeWidth="1.2"
          strokeOpacity="0.65"
        />
        {/* Glossy highlight top strip */}
        <path
          d="M15 27.5 H50 C48 31 17 31 15 27.5 Z"
          fill="#FFFFFF"
          fillOpacity="0.35"
        />
        {/* Play Triangle */}
        <path
          d="M27.5 32.8 C27.5 31.6 28.8 30.9 29.8 31.5 L40.5 38.2 C41.5 38.8 41.5 40.2 40.5 40.8 L29.8 47.5 C28.8 48.1 27.5 47.4 27.5 46.2 Z"
          fill="#FFFFFF"
        />
      </g>
    </svg>
  );
}

export function HeroBeatSyncVisual() {
  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      viewBox="0 0 400 220"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="heroCardSilkA" x1="25%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="38%" stopColor="#FFD2EA" stopOpacity="0.48" />
          <stop offset="70%" stopColor="#FF54AC" stopOpacity="0.82" />
          <stop offset="100%" stopColor="#FF1482" stopOpacity="0.96" />
        </linearGradient>
        <linearGradient id="heroCardSilkB" x1="45%" y1="100%" x2="100%" y2="10%">
          <stop offset="0%" stopColor="#FFF0F8" stopOpacity="0.2" />
          <stop offset="55%" stopColor="#FF7EC2" stopOpacity="0.58" />
          <stop offset="100%" stopColor="#FF258F" stopOpacity="0.85" />
        </linearGradient>
        <linearGradient id="heroClapBody" x1="245" y1="75" x2="365" y2="170" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B0B2E" />
          <stop offset="55%" stopColor="#1B0516" />
          <stop offset="100%" stopColor="#6D1048" />
        </linearGradient>
        <linearGradient id="heroClapRim" x1="250" y1="70" x2="375" y2="175" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF8AD0" />
          <stop offset="50%" stopColor="#FF2693" />
          <stop offset="100%" stopColor="#FF9AD6" />
        </linearGradient>
        <linearGradient id="heroReelGrad" x1="208" y1="115" x2="290" y2="195" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFD9EE" />
          <stop offset="45%" stopColor="#FF6AB8" />
          <stop offset="100%" stopColor="#B80C60" />
        </linearGradient>
        <linearGradient id="heroPlayTri" x1="294" y1="98" x2="334" y2="144" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF98D2" />
          <stop offset="100%" stopColor="#FF1C8B" />
        </linearGradient>
        <filter id="heroGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#FF1E8A" floodOpacity="0.52" />
        </filter>
      </defs>

      {/* Flowing Pink Silk Waves across right & bottom edge */}
      <path
        d="M175 0 H400 V220 H10 C115 215 170 165 215 112 C252 68 232 22 175 0 Z"
        fill="url(#heroCardSilkA)"
      />
      <path
        d="M40 220 C145 190 220 140 295 162 C345 176 378 138 400 104 V220 Z"
        fill="url(#heroCardSilkB)"
      />
      <path
        d="M168 214 C236 184 282 146 346 154 C374 158 392 146 400 132"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.5"
        strokeOpacity="0.6"
      />
      <path
        d="M236 12 C275 46 342 36 392 78"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeOpacity="0.45"
      />

      {/* Sparkles */}
      <path d="M226 30 L229 40 L239 43 L229 46 L226 56 L223 46 L213 43 L223 40 Z" fill="#FFFFFF" fillOpacity="0.88" />
      <path d="M376 18 L378 24 L384 26 L378 28 L376 34 L374 28 L368 26 L374 24 Z" fill="#FFFFFF" fillOpacity="0.8" />
      <circle cx="212" cy="70" r="2.2" fill="#FFFFFF" fillOpacity="0.8" />

      {/* Glossy 3D Clapperboard */}
      <g transform="rotate(-11 312 115)" filter="url(#heroGlow)">
        {/* Open Hinged Clapper Bar */}
        <g transform="rotate(-12 246 66)">
          <rect x="246" y="54" width="124" height="19" rx="4" fill="#1C0617" stroke="#FF70BE" strokeWidth="1.2" />
          <polygon points="258,54 272,54 263,73 249,73" fill="#FFFFFF" fillOpacity="0.95" />
          <polygon points="286,54 300,54 291,73 277,73" fill="#FFFFFF" fillOpacity="0.95" />
          <polygon points="314,54 328,54 319,73 305,73" fill="#FFFFFF" fillOpacity="0.95" />
          <polygon points="342,54 356,54 347,73 333,73" fill="#FFFFFF" fillOpacity="0.95" />
        </g>

        {/* Bottom Attached Stripe Bar */}
        <rect x="246" y="75" width="126" height="18" rx="3" fill="#1C0617" stroke="#FF70BE" strokeWidth="1" />
        <polygon points="256,75 268,75 276,93 264,93" fill="#FFFFFF" fillOpacity="0.9" />
        <polygon points="284,75 296,75 304,93 292,93" fill="#FFFFFF" fillOpacity="0.9" />
        <polygon points="312,75 324,75 332,93 320,93" fill="#FFFFFF" fillOpacity="0.9" />
        <polygon points="340,75 352,75 360,93 348,93" fill="#FFFFFF" fillOpacity="0.9" />

        {/* Clapper Main Body */}
        <rect
          x="246"
          y="91"
          width="126"
          height="78"
          rx="12"
          fill="url(#heroClapBody)"
          stroke="url(#heroClapRim)"
          strokeWidth="2.2"
        />
        {/* Inner neon bevel line */}
        <rect
          x="251"
          y="96"
          width="116"
          height="68"
          rx="9"
          fill="none"
          stroke="#FF63B8"
          strokeWidth="1"
          strokeOpacity="0.4"
        />
        {/* Glowing Play Triangle */}
        <path
          d="M298 113 C298 110.2 301.2 108.5 303.6 110 L328 125 C330.3 126.4 330.3 129.6 328 131 L303.6 146 C301.2 147.5 298 145.8 298 143 Z"
          fill="url(#heroPlayTri)"
          stroke="#FFE6F4"
          strokeWidth="1.4"
        />
      </g>

      {/* Glossy Metallic Pink Film Reel Overlapping Lower Left of Clapper */}
      <g filter="url(#heroGlow)">
        {/* Reel 3D depth rim */}
        <ellipse cx="257" cy="156" rx="40" ry="42" fill="#7D0944" />
        <ellipse cx="251" cy="156" rx="40" ry="42" fill="#3B0B2A" stroke="#FF8CD0" strokeWidth="1.5" />
        <circle cx="247" cy="156" r="39" fill="url(#heroReelGrad)" stroke="#FFFFFF" strokeWidth="1.4" strokeOpacity="0.8" />
        <circle cx="247" cy="156" r="32" fill="none" stroke="#9C0B55" strokeWidth="1.5" strokeOpacity="0.55" />
        {/* 6 Reel Cutouts */}
        {[0, 60, 120, 180, 240, 300].map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const cx = 247 + Math.cos(rad) * 19.5;
          const cy = 156 + Math.sin(rad) * 19.5;
          return (
            <circle
              key={deg}
              cx={cx}
              cy={cy}
              r="7.4"
              fill="#5D0838"
              stroke="#FFE4F4"
              strokeWidth="1"
              strokeOpacity="0.7"
            />
          );
        })}
        {/* Center Spindle */}
        <circle cx="247" cy="156" r="6.5" fill="#460528" stroke="#FFD6EC" strokeWidth="1.5" />
        <circle cx="247" cy="156" r="2.5" fill="#FFFFFF" />
      </g>
    </svg>
  );
}

export function CardIllustrationNewVideo() {
  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      viewBox="0 0 240 240"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="nvBg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FF5AB2" />
          <stop offset="48%" stopColor="#FF88C8" />
          <stop offset="100%" stopColor="#FF2E93" />
        </linearGradient>
        <linearGradient id="nvWave" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
          <stop offset="65%" stopColor="#FFD2EA" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#FF4CA7" stopOpacity="0.9" />
        </linearGradient>
        <linearGradient id="nvClap" x1="35" y1="60" x2="145" y2="145" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#420C32" />
          <stop offset="55%" stopColor="#1B0515" />
          <stop offset="100%" stopColor="#7C1252" />
        </linearGradient>
        <filter id="nvDrop" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="8" stdDeviation="6" floodColor="#A80557" floodOpacity="0.45" />
        </filter>
      </defs>
      <rect width="240" height="240" fill="url(#nvBg)" />
      {/* Glossy diagonal silk wave */}
      <path d="M0 138 C56 96 122 146 240 88 V240 H0 Z" fill="url(#nvWave)" />
      <path d="M0 182 C78 148 152 178 240 138 V240 H0 Z" fill="#FFE8F4" fillOpacity="0.68" />

      {/* Curved Translucent Filmstrip */}
      <g transform="rotate(-14 165 110)" opacity="0.5">
        <path
          d="M112 72 Q175 62 246 78 L246 132 Q175 116 112 126 Z"
          fill="#FF1E8A"
          fillOpacity="0.45"
          stroke="#FFE6F4"
          strokeWidth="1.5"
        />
        {[124, 148, 172, 196, 220].map((x) => (
          <g key={x}>
            <rect x={x} y="78" width="12" height="7" rx="1.5" fill="#FFF0F8" fillOpacity="0.8" />
            <rect x={x} y="114" width="12" height="7" rx="1.5" fill="#FFF0F8" fillOpacity="0.8" />
          </g>
        ))}
      </g>

      {/* Glossy 3D Clapperboard */}
      <g transform="rotate(-11 94 98)" filter="url(#nvDrop)">
        <g transform="rotate(-11 36 58)">
          <rect x="34" y="45" width="112" height="17" rx="4" fill="#1C0617" stroke="#FF7BC5" strokeWidth="1.2" />
          <polygon points="44,45 57,45 48,62 35,62" fill="#FFFFFF" />
          <polygon points="69,45 82,45 73,62 60,62" fill="#FFFFFF" />
          <polygon points="94,45 107,45 98,62 85,62" fill="#FFFFFF" />
          <polygon points="119,45 132,45 123,62 110,62" fill="#FFFFFF" />
        </g>
        <rect x="34" y="64" width="112" height="16" rx="2.5" fill="#1C0617" stroke="#FF7BC5" strokeWidth="1" />
        <polygon points="42,64 53,64 60,80 49,80" fill="#FFFFFF" />
        <polygon points="67,64 78,64 85,80 74,80" fill="#FFFFFF" />
        <polygon points="92,64 103,64 110,80 99,80" fill="#FFFFFF" />
        <polygon points="117,64 128,64 135,80 124,80" fill="#FFFFFF" />

        <rect
          x="34"
          y="78"
          width="112"
          height="70"
          rx="12"
          fill="url(#nvClap)"
          stroke="#FF8CD0"
          strokeWidth="2"
        />
        <path
          d="M80 97 C80 94.5 82.8 93 85 94.3 L107 107.3 C109.2 108.6 109.2 111.8 107 113.1 L85 126.1 C82.8 127.4 80 125.9 80 123.4 Z"
          fill="#FF84C9"
          stroke="#FFFFFF"
          strokeWidth="1.5"
        />
      </g>

      {/* Sparkles */}
      <path d="M22 44 L25 51 L32 54 L25 57 L22 64 L19 57 L12 54 L19 51 Z" fill="#FFFFFF" fillOpacity="0.9" />
      <circle cx="170" cy="40" r="2.2" fill="#FFFFFF" fillOpacity="0.85" />
    </svg>
  );
}

export function CardIllustrationPhotoStudio() {
  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      viewBox="0 0 240 240"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="psBg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ECEEFF" />
          <stop offset="50%" stopColor="#B4BDFF" />
          <stop offset="100%" stopColor="#7C7BFF" />
        </linearGradient>
        <linearGradient id="psWave" x1="0%" y1="20%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.72" />
          <stop offset="65%" stopColor="#C3C7FF" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#8680FF" stopOpacity="0.92" />
        </linearGradient>
        <linearGradient id="psBody" x1="65" y1="50" x2="175" y2="132" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#524678" />
          <stop offset="55%" stopColor="#1D1A2B" />
          <stop offset="100%" stopColor="#3B3258" />
        </linearGradient>
        <radialGradient id="psLens" cx="45%" cy="42%" r="55%">
          <stop offset="0%" stopColor="#6D9DFF" />
          <stop offset="35%" stopColor="#1E2040" />
          <stop offset="75%" stopColor="#0D0C1D" />
          <stop offset="100%" stopColor="#5A538C" />
        </radialGradient>
        <filter id="psDrop" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#3A357A" floodOpacity="0.35" />
        </filter>
      </defs>
      <rect width="240" height="240" fill="url(#psBg)" />
      <path d="M0 144 C78 106 146 154 240 100 V240 H0 Z" fill="url(#psWave)" />
      <path d="M0 186 C88 158 158 188 240 156 V240 H0 Z" fill="#F1F3FF" fillOpacity="0.78" />

      {/* Left Angled Polaroid Photo */}
      <g transform="rotate(-12 42 92)" filter="url(#psDrop)">
        <rect x="14" y="64" width="54" height="62" rx="4" fill="#FFFFFF" />
        <rect x="19" y="69" width="44" height="40" rx="2" fill="#9BB8FF" />
        <path d="M19 96 Q36 86 63 97 V109 H19 Z" fill="#6357CC" />
        <circle cx="48" cy="79" r="5" fill="#FFCE8A" />
      </g>

      {/* Bottom Mini Polaroid */}
      <g transform="rotate(-8 152 135)" filter="url(#psDrop)">
        <rect x="132" y="116" width="44" height="48" rx="3.5" fill="#FFFFFF" />
        <rect x="136" y="120" width="36" height="31" rx="2" fill="#FFC89E" />
        <path d="M136 141 Q154 134 172 142 V151 H136 Z" fill="#8B5E4A" />
      </g>

      {/* Right Angled Polaroid Photo */}
      <g transform="rotate(14 196 106)" filter="url(#psDrop)">
        <rect x="166" y="72" width="58" height="66" rx="4" fill="#FFFFFF" />
        <rect x="171" y="77" width="48" height="44" rx="2" fill="#FFD17E" />
        <path d="M171 107 Q195 98 219 109 V121 H171 Z" fill="#2A7B64" />
        <path d="M204 108 L207 88 M207 88 Q200 84 195 88 M207 88 Q214 84 217 89" stroke="#184C3C" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      </g>

      {/* Sleek 3D DSLR Camera Centerpiece */}
      <g filter="url(#psDrop)">
        <path d="M88 58 L98 46 H134 L144 58 Z" fill="#27223B" stroke="#C5CEFF" strokeWidth="1" />
        <rect x="64" y="57" width="106" height="66" rx="12" fill="url(#psBody)" stroke="#DCE1FF" strokeWidth="1.2" />
        {/* Grip & shutter button */}
        <rect x="74" y="51" width="16" height="6" rx="2.5" fill="#D5DCFF" />
        <rect x="150" y="64" width="12" height="7" rx="2" fill="#7D88C4" />
        {/* Multi-ring Camera Lens */}
        <circle cx="116" cy="92" r="29" fill="#131020" stroke="#9EA9E6" strokeWidth="2.2" />
        <circle cx="116" cy="92" r="23" fill="#211D36" stroke="#6E78B3" strokeWidth="1.2" />
        <circle cx="116" cy="92" r="18" fill="url(#psLens)" />
        {/* Optical lens glints */}
        <ellipse cx="109" cy="85" rx="6" ry="3.5" transform="rotate(-25 109 85)" fill="#FFFFFF" fillOpacity="0.6" />
        <circle cx="123" cy="99" r="3.2" fill="#98F5FF" fillOpacity="0.55" />
      </g>

      {/* Sparkles */}
      <path d="M46 42 L48 48 L54 50 L48 52 L46 58 L44 52 L38 50 L44 48 Z" fill="#FFFFFF" />
      <path d="M188 46 L190 52 L196 54 L190 56 L188 62 L186 56 L180 54 L186 52 Z" fill="#FFFFFF" />
    </svg>
  );
}

export function CardIllustrationAutoCut() {
  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      viewBox="0 0 240 240"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="acBg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#6AF5A2" />
          <stop offset="50%" stopColor="#2CD66C" />
          <stop offset="100%" stopColor="#A6FFD0" />
        </linearGradient>
        <linearGradient id="acWave" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#D6FFE7" stopOpacity="0.68" />
          <stop offset="60%" stopColor="#5BE98E" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#14B852" stopOpacity="0.92" />
        </linearGradient>
        <linearGradient id="acMetal" x1="80" y1="35" x2="155" y2="145" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="48%" stopColor="#DCE6EA" />
          <stop offset="100%" stopColor="#7C96A3" />
        </linearGradient>
        <filter id="acDrop" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#0B5F2B" floodOpacity="0.4" />
        </filter>
      </defs>
      <rect width="240" height="240" fill="url(#acBg)" />
      <path d="M0 142 C68 106 140 156 240 100 V240 H0 Z" fill="url(#acWave)" />
      <path d="M0 184 C82 152 158 186 240 148 V240 H0 Z" fill="#E3FFF0" fillOpacity="0.72" />

      {/* Curved Dark-Emerald Filmstrip */}
      <g filter="url(#acDrop)">
        <path
          d="M-6 76 C68 38 148 36 220 76 L204 114 C138 78 72 80 6 116 Z"
          fill="#073D1E"
          stroke="#6AF5A2"
          strokeWidth="1.5"
        />
        {[12, 36, 60, 84, 108, 132, 156, 180].map((x, idx) => (
          <g key={x} transform={`translate(${x}, ${62 - Math.sin((idx / 7) * Math.PI) * 14})`}>
            <rect width="12" height="7" rx="1.5" fill="#46DF81" fillOpacity="0.85" />
            <rect y="26" width="12" height="7" rx="1.5" fill="#46DF81" fillOpacity="0.85" />
          </g>
        ))}
      </g>

      {/* Glossy Metallic Silver Scissors */}
      <g filter="url(#acDrop)">
        {/* Left Blade */}
        <path
          d="M114 96 L80 42 C78 39 81 36 84 39 L126 92 Z"
          fill="url(#acMetal)"
          stroke="#FFFFFF"
          strokeWidth="1"
        />
        {/* Right Blade */}
        <path
          d="M126 96 L156 42 C158 39 155 36 152 39 L114 92 Z"
          fill="url(#acMetal)"
          stroke="#FFFFFF"
          strokeWidth="1"
        />
        {/* Shanks + Finger Rings */}
        <path d="M115 95 L98 128" stroke="#DCE8EE" strokeWidth="7" strokeLinecap="round" />
        <path d="M125 95 L142 128" stroke="#DCE8EE" strokeWidth="7" strokeLinecap="round" />
        <circle cx="94" cy="136" r="14" fill="none" stroke="url(#acMetal)" strokeWidth="6.5" />
        <circle cx="146" cy="136" r="14" fill="none" stroke="url(#acMetal)" strokeWidth="6.5" />
        {/* Pivot Bolt */}
        <circle cx="120" cy="92" r="4" fill="#6F8A96" stroke="#FFFFFF" strokeWidth="1.2" />
      </g>

      {/* Sparkles */}
      <path d="M196 36 L198 42 L204 44 L198 46 L196 52 L194 46 L188 44 L194 42 Z" fill="#FFFFFF" />
      <path d="M62 126 L65 133 L72 136 L65 139 L62 146 L59 139 L52 136 L59 133 Z" fill="#FFFFFF" />
    </svg>
  );
}

export function CardIllustrationSpace() {
  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      viewBox="0 0 240 240"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="spBg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFE173" />
          <stop offset="52%" stopColor="#FFBA3B" />
          <stop offset="100%" stopColor="#FF961A" />
        </linearGradient>
        <linearGradient id="spWave" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF5CE" stopOpacity="0.82" />
          <stop offset="65%" stopColor="#FFCE5E" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#FF9D1C" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id="spCloud" x1="60" y1="45" x2="180" y2="135" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF7A2F" />
          <stop offset="55%" stopColor="#FF4F17" />
          <stop offset="100%" stopColor="#E62B0C" />
        </linearGradient>
        <filter id="spDrop" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="7" stdDeviation="6" floodColor="#B85100" floodOpacity="0.35" />
        </filter>
      </defs>
      <rect width="240" height="240" fill="url(#spBg)" />
      <path d="M0 144 C76 108 148 156 240 104 V240 H0 Z" fill="url(#spWave)" />
      <path d="M0 184 C88 154 162 186 240 152 V240 H0 Z" fill="#FFF7DA" fillOpacity="0.8" />

      {/* Glossy 3D Orange Cloud with Thick White Rim & Upward Arrow */}
      <g filter="url(#spDrop)">
        <path
          d="M72 132 H166 C181 132 192 121 192 106 C192 92 182 81 168 79 C165 56 146 40 122 40 C99 40 80 55 76 76 C59 78 46 91 46 107 C46 121 58 132 72 132 Z"
          fill="url(#spCloud)"
          stroke="#FFFFFF"
          strokeWidth="3.5"
        />
        {/* Inner White Upload Arrow */}
        <path
          d="M120 70 L103 90 H113 V114 H127 V90 H137 Z"
          fill="#FFFFFF"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </g>

      {/* Left Floating Purple Video Tile */}
      <g transform="rotate(-12 36 86)" filter="url(#spDrop)">
        <rect x="20" y="72" width="32" height="28" rx="7" fill="#A535FF" stroke="#FFFFFF" strokeWidth="1.5" />
        <polygon points="33,80 33,92 43,86" fill="#FFFFFF" />
      </g>

      {/* Right Floating Green Music Note Tile */}
      <g transform="rotate(14 198 106)" filter="url(#spDrop)">
        <rect x="182" y="92" width="32" height="28" rx="7" fill="#2DC937" stroke="#FFFFFF" strokeWidth="1.5" />
        <path
          d="M196 111 V100 L205 98 V109"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="193.5" cy="111.5" r="2.6" fill="#FFFFFF" />
        <circle cx="202.5" cy="109.5" r="2.6" fill="#FFFFFF" />
      </g>

      {/* Bottom-Right Soft Blossom / Badge */}
      <g transform="translate(178, 140)" opacity="0.9">
        <circle cx="0" cy="-6" r="5" fill="#FF9C38" stroke="#FFFFFF" strokeWidth="1" />
        <circle cx="6" cy="-2" r="5" fill="#FF9C38" stroke="#FFFFFF" strokeWidth="1" />
        <circle cx="4" cy="5" r="5" fill="#FF9C38" stroke="#FFFFFF" strokeWidth="1" />
        <circle cx="-4" cy="5" r="5" fill="#FF9C38" stroke="#FFFFFF" strokeWidth="1" />
        <circle cx="-6" cy="-2" r="5" fill="#FF9C38" stroke="#FFFFFF" strokeWidth="1" />
        <circle cx="0" cy="0" r="3.5" fill="#FFFFFF" />
      </g>

      {/* Sparkles */}
      <path d="M52 126 L55 133 L62 136 L55 139 L52 146 L49 139 L42 136 L49 133 Z" fill="#FFFFFF" />
      <circle cx="196" cy="64" r="2.2" fill="#FFFFFF" />
    </svg>
  );
}

export function ProfileSilkBackdrop() {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden bg-white"
      aria-hidden="true"
    >
      {/* Top Soft Pastel-Pink Silk Wave */}
      <svg
        className="absolute top-0 inset-x-0 w-full h-[210px]"
        viewBox="0 0 430 210"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="pfTopWave" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFEBF5" />
            <stop offset="55%" stopColor="#FFD2EA" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0 0 H430 V118 C345 162 248 96 156 144 C78 184 32 162 0 132 Z"
          fill="url(#pfTopWave)"
        />
        <path
          d="M0 0 H430 V66 C332 114 234 52 140 94 C72 124 24 108 0 88 Z"
          fill="#FFFFFF"
          fillOpacity="0.45"
        />
      </svg>

      {/* Bottom-Right Glowing Pink Silk Corner Accent */}
      <svg
        className="absolute bottom-0 right-0 w-[260px] h-[180px]"
        viewBox="0 0 260 180"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="pfBotCorner" x1="20%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="45%" stopColor="#FFC0E1" stopOpacity="0.62" />
            <stop offset="100%" stopColor="#FF52AC" stopOpacity="0.88" />
          </linearGradient>
        </defs>
        <path
          d="M20 180 C95 148 158 104 260 18 V180 Z"
          fill="url(#pfBotCorner)"
        />
        <path
          d="M84 180 C150 152 204 126 260 68 V180 Z"
          fill="#FFE4F2"
          fillOpacity="0.65"
        />
      </svg>
    </div>
  );
}

export function ProfileCreatorCrestBadge({size = 56}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_4px_10px_rgba(255,30,138,0.25)]"
    >
      <defs>
        <linearGradient id="pfCrestShield" x1="16" y1="10" x2="48" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF9ED2" />
          <stop offset="50%" stopColor="#FF54AC" />
          <stop offset="100%" stopColor="#FF1E8A" />
        </linearGradient>
        <linearGradient id="pfCrownGold" x1="22" y1="22" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE67A" />
          <stop offset="55%" stopColor="#FFB82E" />
          <stop offset="100%" stopColor="#F5820D" />
        </linearGradient>
      </defs>

      {/* Left & Right Laurel Leaves */}
      <path
        d="M17 50 C9 44 7 32 13 20 M14 44 L8 42 M12 37 L6 34 M12 30 L8 26"
        stroke="#FF2E93"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M47 50 C55 44 57 32 51 20 M50 44 L56 42 M52 37 L58 34 M52 30 L56 26"
        stroke="#FF2E93"
        strokeWidth="2.4"
        strokeLinecap="round"
      />

      {/* Hexagon Crest Frame */}
      <polygon
        points="32,8 50,18 50,42 32,53 14,42 14,18"
        fill="#FFF5FA"
        stroke="url(#pfCrestShield)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <polygon
        points="32,12 46,20 46,40 32,48.5 18,40 18,20"
        fill="#FFDDF0"
        fillOpacity="0.65"
      />

      {/* 3D Golden Crown */}
      <path
        d="M21 38 L19 25 L26.5 30.5 L32 22 L37.5 30.5 L45 25 L43 38 Z"
        fill="url(#pfCrownGold)"
        stroke="#D96B08"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <rect x="21" y="38.5" width="22" height="3.2" rx="1.5" fill="#F5820D" />
      <circle cx="19" cy="24" r="1.8" fill="#FFE67A" />
      <circle cx="32" cy="21" r="2" fill="#FFE67A" />
      <circle cx="45" cy="24" r="1.8" fill="#FFE67A" />
    </svg>
  );
}

export function ProfileClapperPromptVisual({
  width = 62,
  height = 48,
}: {
  width?: number;
  height?: number;
} = {}) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 84 66"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_6px_12px_rgba(255,30,138,0.28)]"
    >
      <defs>
        <linearGradient id="pfClapG" x1="16" y1="22" x2="66" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF72BD" />
          <stop offset="55%" stopColor="#FF1E8A" />
          <stop offset="100%" stopColor="#C40663" />
        </linearGradient>
      </defs>
      {/* Sparkles */}
      <path d="M12 22 L14 26 L18 28 L14 30 L12 34 L10 30 L6 28 L10 26 Z" fill="#FF7EC4" />
      <path d="M72 34 L74 38 L78 40 L74 42 L72 46 L70 42 L66 40 L70 38 Z" fill="#FF52AD" />
      {/* Clapperboard */}
      <g transform="rotate(-10 42 36)">
        <g transform="rotate(-14 18 21)">
          <rect x="18" y="13" width="46" height="9" rx="2.5" fill="#4A0A35" />
          <polygon points="24,13 30,13 26,22 20,22" fill="#FFFFFF" />
          <polygon points="36,13 42,13 38,22 32,22" fill="#FFFFFF" />
          <polygon points="48,13 54,13 50,22 44,22" fill="#FFFFFF" />
        </g>
        <rect x="18" y="23" width="46" height="31" rx="6" fill="url(#pfClapG)" stroke="#FFE4F2" strokeWidth="1.2" />
        <path
          d="M36 32 C36 30.8 37.3 30.1 38.3 30.7 L48.5 36.8 C49.5 37.4 49.5 38.8 48.5 39.4 L38.3 45.5 C37.3 46.1 36 45.4 36 44.2 Z"
          fill="#FFFFFF"
        />
      </g>
    </svg>
  );
}

export function PublicProfileCoverVisual() {
  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      viewBox="0 0 430 190"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ppCoverBg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FF7CC2" />
          <stop offset="50%" stopColor="#FFA7D7" />
          <stop offset="100%" stopColor="#FF2E93" />
        </linearGradient>
        <linearGradient id="ppCoverWave" x1="0%" y1="20%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFE9F4" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#FF6AB8" stopOpacity="0.52" />
          <stop offset="100%" stopColor="#FF1482" stopOpacity="0.92" />
        </linearGradient>
        <linearGradient id="ppClapBody" x1="40" y1="55" x2="125" y2="135" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#5C0D3E" />
          <stop offset="60%" stopColor="#2A051D" />
          <stop offset="100%" stopColor="#7C1150" />
        </linearGradient>
      </defs>
      <rect width="430" height="190" fill="url(#ppCoverBg)" />
      <path d="M0 112 C96 72 194 128 292 78 C348 50 394 58 430 82 V190 H0 Z" fill="url(#ppCoverWave)" />
      <path d="M0 138 C118 96 226 146 336 96 C380 76 410 82 430 98 V190 H0 Z" fill="#FFFFFF" fillOpacity="0.22" />

      {/* Curved Pink Filmstrip on Right */}
      <g opacity="0.72">
        <path
          d="M236 106 Q326 120 436 42 L436 96 Q326 172 236 154 Z"
          fill="#FF1E8A"
          fillOpacity="0.52"
          stroke="#FFE6F4"
          strokeWidth="1.6"
        />
        {[256, 286, 316, 346, 376, 406].map((x, idx) => (
          <g key={x} transform={`translate(${x}, ${112 - idx * 9})`}>
            <rect width="14" height="8" rx="1.5" fill="#FFF0F8" fillOpacity="0.88" />
            <rect y="33" width="14" height="8" rx="1.5" fill="#FFF0F8" fillOpacity="0.88" />
          </g>
        ))}
      </g>

      {/* Tilted Clapperboard on Left */}
      <g transform="rotate(-14 96 86)">
        <g transform="rotate(-14 40 44)">
          <rect x="38" y="30" width="96" height="14" rx="3" fill="#2A051D" stroke="#FF8CD0" strokeWidth="1" />
          <polygon points="48,30 58,30 52,44 42,44" fill="#FFFFFF" />
          <polygon points="70,30 80,30 74,44 64,44" fill="#FFFFFF" />
          <polygon points="92,30 102,30 96,44 86,44" fill="#FFFFFF" />
          <polygon points="114,30 124,30 118,44 108,44" fill="#FFFFFF" />
        </g>
        <rect x="38" y="48" width="96" height="13" rx="2" fill="#2A051D" />
        <polygon points="46,48 56,48 62,61 52,61" fill="#FFFFFF" />
        <polygon points="68,48 78,48 84,61 74,61" fill="#FFFFFF" />
        <polygon points="90,48 100,48 106,61 96,61" fill="#FFFFFF" />
        <polygon points="112,48 122,48 128,61 118,61" fill="#FFFFFF" />
        <rect x="38" y="61" width="96" height="58" rx="10" fill="url(#ppClapBody)" stroke="#FF8CD0" strokeWidth="1.6" />
        <path
          d="M78 76 C78 73.8 80.5 72.5 82.4 73.6 L101 85 C102.8 86.1 102.8 88.9 101 90 L82.4 101.4 C80.5 102.5 78 101.2 78 99 Z"
          fill="#FFFFFF"
        />
      </g>
    </svg>
  );
}

export function PublicProfileBottomWave() {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 h-[92px] overflow-hidden z-0"
      aria-hidden="true"
    >
      <svg
        className="w-full h-full"
        viewBox="0 0 430 130"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="ppBotGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFC0E1" stopOpacity="0.65" />
            <stop offset="52%" stopColor="#FF5AB2" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#FF1E8A" stopOpacity="0.92" />
          </linearGradient>
        </defs>
        <path
          d="M0 44 C82 14 176 74 274 42 C345 18 395 24 430 48 V130 H0 Z"
          fill="url(#ppBotGrad)"
        />
        <path
          d="M0 78 C98 44 196 92 302 58 C360 39 402 48 430 68 V130 H0 Z"
          fill="#FFFFFF"
          fillOpacity="0.28"
        />
      </svg>
    </div>
  );
}

const LEVEL_NAMES: Record<number, string> = {
  1: 'Spark',
  2: 'Pulse',
  3: 'Prism',
  4: 'Alloy',
  5: 'Quartz',
  6: 'Cobalt',
  7: 'Amber',
  8: 'Obsidian',
  9: 'Nova',
  10: 'Zenith',
};

export function CreatorLevelHandleSign({
  level,
  tierName,
  onClick,
}: {
  level: number;
  tierName?: string;
  onClick?: () => void;
}) {
  const safeLevel = Math.min(10, Math.max(1, Math.floor(level || 1)));
  const label = tierName || LEVEL_NAMES[safeLevel] || 'Spark';

  const Icon =
    safeLevel === 1
      ? Sparkles
      : safeLevel === 2
        ? Activity
        : safeLevel === 3
          ? Gem
          : safeLevel === 4
            ? Shield
            : safeLevel === 5
              ? Hexagon
              : safeLevel === 6
                ? Layers
                : safeLevel === 7
                  ? Flame
                  : safeLevel === 8
                    ? Award
                    : safeLevel === 9
                      ? Star
                      : Crown;

  const badgeStyle =
    safeLevel >= 8
      ? 'bg-gradient-to-r from-[#FF4DA6] to-[#DB0F72] text-white border-[#FF1E8A] shadow-[0_2px_8px_rgba(255,30,138,0.28)]'
      : safeLevel >= 4
        ? 'bg-[#FFE0F0] text-[#9D174D] border-[#F472B6]'
        : 'bg-[#FFF0F8] text-[#BE185D] border-[#FBCFE8]';

  const iconColor = safeLevel >= 8 ? 'text-white' : 'text-[#FF1E8A]';

  const content = (
    <>
      <Icon className={`w-2.5 h-2.5 shrink-0 ${iconColor}`} />
      <span>
        Lv.{safeLevel} {label}
      </span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={`Creator Level ${safeLevel} · ${label}`}
        className={`inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-full border text-[9px] font-bold leading-tight tracking-tight shrink-0 cursor-pointer hover:opacity-90 active:scale-95 transition-all touch-manipulation ${badgeStyle}`}
      >
        {content}
      </button>
    );
  }

  return (
    <span
      title={`Creator Level ${safeLevel} · ${label}`}
      className={`inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-full border text-[9px] font-bold leading-tight tracking-tight shrink-0 ${badgeStyle}`}
    >
      {content}
    </span>
  );
}


