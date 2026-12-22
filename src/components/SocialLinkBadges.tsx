import type {ProfileSocialLinks, SocialPlatformId} from '../types/editor';
import {getVisibleSocialLinks} from '../utils/socialLinks';

export const PRELISCO_ICON_SRC =
  '/assets/aistudio/file_000000001b5481f49043a126e13b6d60_28809d51.png';

export function SocialPlatformIcon({
  platform,
  size = 20,
}: {
  platform: SocialPlatformId;
  size?: number;
}) {
  if (platform === 'tiktok') {
    return (
      <span
        style={{width: size, height: size}}
        className="rounded-md bg-[#0B0B0F] border border-white/15 flex items-center justify-center shrink-0"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]" fill="none">
          <path
            d="M14.2 4v9.4a3.4 3.4 0 1 1-2.4-3.25"
            stroke="#25F4EE"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            transform="translate(-0.7, -0.5)"
          />
          <path
            d="M14.2 4v9.4a3.4 3.4 0 1 1-2.4-3.25"
            stroke="#FF2E93"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            transform="translate(0.7, 0.5)"
          />
          <path
            d="M14.2 4c.4 2.1 1.9 3.6 4.2 3.9M14.2 4v9.4a3.4 3.4 0 1 1-2.4-3.25"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  if (platform === 'youtube') {
    return (
      <span
        style={{width: size, height: size}}
        className="rounded-md bg-[#FF0033] flex items-center justify-center shrink-0 shadow-sm"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-[58%] h-[58%]" fill="#FFFFFF">
          <path d="M8.2 6.6c0-.8.9-1.3 1.6-.9l8.6 5.4c.6.4.6 1.4 0 1.8l-8.6 5.4c-.7.4-1.6-.1-1.6-.9V6.6Z" />
        </svg>
      </span>
    );
  }

  if (platform === 'facebook') {
    return (
      <span
        style={{width: size, height: size}}
        className="rounded-md bg-[#1877F2] flex items-center justify-center shrink-0 shadow-sm"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]" fill="#FFFFFF">
          <path d="M13.8 20v-7.2h2.4l.4-2.8h-2.8V8.2c0-.8.2-1.4 1.4-1.4h1.5V4.3c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8V10H8.3v2.8h2.5V20h3Z" />
        </svg>
      </span>
    );
  }

  if (platform === 'stories') {
    return (
      <span
        style={{width: size, height: size}}
        className="rounded-full bg-gradient-to-tr from-[#F58529] via-[#FF2E93] to-[#8134AF] p-[2px] flex items-center justify-center shrink-0 shadow-sm"
        aria-hidden="true"
      >
        <span className="w-full h-full rounded-full bg-[#14141C] flex items-center justify-center">
          <svg viewBox="0 0 24 24" className="w-[56%] h-[56%]" fill="none">
            <path
              d="M12 5v14M5 12h14"
              stroke="#FF85C0"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
        </span>
      </span>
    );
  }

  if (platform === 'whatsapp') {
    return (
      <span
        style={{width: size, height: size}}
        className="rounded-md bg-[#25D366] flex items-center justify-center shrink-0 shadow-sm"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]" fill="#FFFFFF">
          <path d="M12 3.5a8.4 8.4 0 0 0-7.2 12.7L4 20.5l4.4-.8A8.5 8.5 0 1 0 12 3.5Zm4.7 11.8c-.2.5-1.1 1-1.6 1.1-.4.1-1 .1-1.6-.1-1.4-.4-3-1.4-4-2.8-.9-1.1-1.5-2.4-1.5-3.3 0-.8.4-1.3.8-1.6.2-.2.5-.2.7-.2h.5c.2 0 .4 0 .5.4l.7 1.6c.1.2.1.4-.1.6l-.4.5c-.1.1-.2.3-.1.5.2.4.7 1.2 1.4 1.8.8.7 1.5 1 1.8 1.1.2.1.4.1.5-.1l.6-.7c.2-.2.3-.2.6-.1l1.5.7c.2.1.4.2.4.4 0 .2 0 .7-.2 1.1Z" />
        </svg>
      </span>
    );
  }

  if (platform === 'instagram') {
    return (
      <span
        style={{width: size, height: size}}
        className="rounded-md bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] flex items-center justify-center shrink-0 shadow-sm"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]" fill="none">
          <rect
            x="4"
            y="4"
            width="16"
            height="16"
            rx="4.6"
            stroke="#FFFFFF"
            strokeWidth="2.1"
          />
          <circle cx="12" cy="12" r="3.4" stroke="#FFFFFF" strokeWidth="2.1" />
          <circle cx="16.8" cy="7.3" r="1.2" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }

  return (
    <img
      src={PRELISCO_ICON_SRC}
      alt="Prelisco"
      style={{width: size, height: size}}
      className="rounded-md object-cover shrink-0 ring-1 ring-white/10"
      draggable={false}
    />
  );
}

export function SocialLinkBadges({
  links,
  tone = 'light',
  className = '',
}: {
  links?: ProfileSocialLinks;
  tone?: 'dark' | 'light';
  className?: string;
}) {
  const visible = getVisibleSocialLinks(links).filter(
    (item) => item.platform === 'prelisco'
  );
  if (visible.length === 0) return null;

  const prelisco = visible[0];
  const textClass = tone === 'dark' ? 'text-white' : 'text-[#111827]';

  return (
    <div className={`flex items-center justify-center ${className}`}>
      <a
        href={prelisco.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Open Prelisco profile"
        className={`inline-flex items-center gap-1.5 bg-transparent border-0 shadow-none p-0 text-[12px] font-semibold transition-opacity hover:opacity-80 active:opacity-65 ${textClass}`}
      >
        <img
          src={PRELISCO_ICON_SRC}
          alt="Prelisco"
          className="w-5 h-5 rounded-[5px] object-cover shrink-0"
          draggable={false}
        />
        <span>Prelisco</span>
      </a>
    </div>
  );
}
