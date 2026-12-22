import {useMemo, useState} from 'react';
import {Check, Copy, Download, Link2, Share2, X} from 'lucide-react';
import type {CreatorProfile} from '../types/editor';
import {CreatorLevelHandleSign} from './HomeStudioIllustrations';

interface CreatorShareCardModalProps {
  profile: CreatorProfile;
  coverUrl?: string | null;
  level: number;
  tierName: string;
  templatesCount: number;
  likesCount: number;
  hideLikesCount?: boolean;
  onClose: () => void;
}

export function buildCreatorDeepLink(handle?: string): string {
  const clean = (handle || 'voomcut.creator').replace(/^@/, '').trim() || 'voomcut.creator';
  const origin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://voomcut.app';
  const params = new URLSearchParams({creator: `@${clean}`});
  return `${origin}/?${params.toString()}`;
}

export function CreatorShareCardModal({
  profile,
  coverUrl,
  level,
  tierName,
  templatesCount,
  likesCount,
  hideLikesCount = false,
  onClose,
}: CreatorShareCardModalProps) {
  const [copied, setCopied] = useState(false);
  const [savingPng, setSavingPng] = useState(false);

  const cleanHandle = (profile.handle || 'voomcut.creator').replace(/^@/, '');
  const handleAt = `@${cleanHandle}`;
  const deepLink = useMemo(() => buildCreatorDeepLink(cleanHandle), [cleanHandle]);

  // Deterministic 9x9 matrix pattern derived from creator handle for a crisp share badge
  const matrixCells = useMemo(() => {
    let seed = 2166136261;
    for (let i = 0; i < cleanHandle.length; i++) {
      seed ^= cleanHandle.charCodeAt(i);
      seed = Math.imul(seed, 16777619);
    }
    const cells: boolean[] = [];
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const isCorner =
          (r < 3 && c < 3) || (r < 3 && c > 5) || (r > 5 && c < 3);
        if (isCorner) {
          const inner =
            (r === 1 && c === 1) ||
            (r === 1 && c === 7) ||
            (r === 7 && c === 1);
          const border =
            r === 0 || r === 2 || r === 6 || r === 8 || c === 0 || c === 2 || c === 6 || c === 8;
          cells.push(inner || border);
        } else {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          cells.push((seed & 1) === 1);
        }
      }
    }
    return cells;
  }, [cleanHandle]);

  const handleCopy = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(deepLink);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard permission denials
    }
  };

  const handleNativeShare = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: `${profile.displayName} · Voomcut Creator`,
          text: `Check out ${profile.displayName} (${handleAt}) on Voomcut`,
          url: deepLink,
        });
        return;
      }
      await handleCopy();
    } catch {
      // Dismissed native share sheet
    }
  };

  const handleSaveCardPng = async () => {
    setSavingPng(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 960;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // White card background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Glossy pink cover header
      const grad = ctx.createLinearGradient(0, 0, 720, 280);
      grad.addColorStop(0, '#FF7CC2');
      grad.addColorStop(0.55, '#FF4DA6');
      grad.addColorStop(1, '#FF1E8A');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 720, 250);

      // Curved white bottom cut
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(0, 250);
      ctx.quadraticCurveTo(360, 185, 720, 250);
      ctx.lineTo(720, 270);
      ctx.lineTo(0, 270);
      ctx.closePath();
      ctx.fill();

      // Avatar circle
      ctx.save();
      ctx.beginPath();
      ctx.arc(360, 235, 86, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(360, 235, 78, 0, Math.PI * 2);
      const avGrad = ctx.createLinearGradient(280, 160, 440, 310);
      avGrad.addColorStop(0, '#FF72BC');
      avGrad.addColorStop(1, '#FF1E8A');
      ctx.fillStyle = avGrad;
      ctx.fill();
      ctx.clip();

      if (profile.avatarUrl) {
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            ctx.drawImage(img, 282, 157, 156, 156);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = profile.avatarUrl!;
        });
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 64px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          (profile.displayName || 'V').slice(0, 2).toUpperCase(),
          360,
          238
        );
      }
      ctx.restore();

      // Display name & handle + level
      ctx.fillStyle = '#111118';
      ctx.font = '800 38px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(profile.displayName || 'Voomcut Creator', 360, 368);

      ctx.fillStyle = '#4B5563';
      ctx.font = '600 24px sans-serif';
      ctx.fillText(`${handleAt}  ·  Lv.${level} ${tierName}`, 360, 412);

      // Stats box
      ctx.fillStyle = '#FFF5FA';
      ctx.strokeStyle = '#FBCFE8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(72, 462, 576, 118, 22);
      ctx.fill();
      ctx.stroke();

      const stats = [
        {label: 'Followers', val: String(profile.followersCount)},
        {label: 'Templates', val: String(templatesCount)},
        {label: 'Likes', val: hideLikesCount ? '—' : String(likesCount)},
      ];
      stats.forEach((st, idx) => {
        const cx = 168 + idx * 192;
        ctx.fillStyle = '#111118';
        ctx.font = '800 34px sans-serif';
        ctx.fillText(st.val, cx, 515);
        ctx.fillStyle = '#9D174D';
        ctx.font = '600 18px sans-serif';
        ctx.fillText(st.label, cx, 548);
      });

      // QR badge grid
      const qrSize = 162;
      const qrX = (720 - qrSize) / 2;
      const qrY = 620;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#FBCFE8';
      ctx.beginPath();
      ctx.roundRect(qrX - 18, qrY - 18, qrSize + 36, qrSize + 36, 20);
      ctx.fill();
      ctx.stroke();

      const cell = qrSize / 9;
      ctx.fillStyle = '#831843';
      matrixCells.forEach((on, idx) => {
        if (!on) return;
        const r = Math.floor(idx / 9);
        const c = idx % 9;
        ctx.fillRect(qrX + c * cell + 1, qrY + r * cell + 1, cell - 2, cell - 2);
      });

      ctx.fillStyle = '#FF1E8A';
      ctx.font = '700 22px sans-serif';
      ctx.fillText('Voomcut Creator Card', 360, 868);
      ctx.fillStyle = '#6B7280';
      ctx.font = '500 18px sans-serif';
      ctx.fillText(`voomcut.app/creator/${handleAt}`, 360, 904);

      const link = document.createElement('a');
      link.download = `voomcut-${cleanHandle}-card.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } finally {
      setSavingPng(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#831843]/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-[#F9A8D4] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]">
        <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between bg-[#FFF5FA]">
          <span className="text-xs font-extrabold text-[#831843]">
            Creator Profile Share Card
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share card"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#831843] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5 max-h-[82vh] overflow-y-auto voomcut-scroll">
          {/* Rendered Pink & White Creator Card Preview */}
          <div className="rounded-2xl border border-[#FBCFE8] bg-white shadow-[0_10px_28px_rgba(255,30,138,0.16)] overflow-hidden">
            <div className="relative h-20 bg-gradient-to-r from-[#FF7CC2] via-[#FF4DA6] to-[#FF1E8A] overflow-hidden">
              {coverUrl && (
                <img
                  src={coverUrl}
                  alt=""
                  className="w-full h-full object-cover opacity-85"
                />
              )}
              <svg
                className="absolute bottom-0 inset-x-0 w-full h-5 pointer-events-none"
                viewBox="0 0 400 24"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path d="M0 24 Q200 -8 400 24 Z" fill="#FFFFFF" />
              </svg>
            </div>

            <div className="px-4 pb-4 -mt-10 relative z-20 overflow-visible text-center space-y-2">
              <div className="w-20 h-20 shrink-0 aspect-square mx-auto rounded-full border-4 border-white bg-white shadow-md overflow-hidden">
                <div className="w-full h-full aspect-square rounded-full bg-gradient-to-br from-[#FF72BC] to-[#FF1E8A] overflow-hidden flex items-center justify-center text-white font-extrabold text-lg">
                  {profile.avatarUrl ? (
                    <img
                      src={profile.avatarUrl}
                      alt={profile.displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full aspect-square rounded-full object-cover object-center"
                    />
                  ) : (
                    (profile.displayName || 'VC').slice(0, 2).toUpperCase()
                  )}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-extrabold text-[#111118]">
                  {profile.displayName}
                </h3>
                <div className="flex items-center justify-center gap-1.5 flex-wrap mt-0.5">
                  <span className="text-[11px] font-medium text-[#4B5563]">
                    {handleAt}
                  </span>
                  <CreatorLevelHandleSign level={level} tierName={tierName} />
                </div>
              </div>

              <div className="grid grid-cols-3 rounded-xl bg-[#FFF5FA] border border-[#FDE2EF] py-2 px-1 text-center divide-x divide-[#FBCFE8]">
                <div>
                  <div className="font-mono-tabular text-xs font-extrabold text-[#111118]">
                    {profile.followersCount}
                  </div>
                  <div className="text-[9.5px] text-[#9D174D]">Followers</div>
                </div>
                <div>
                  <div className="font-mono-tabular text-xs font-extrabold text-[#111118]">
                    {templatesCount}
                  </div>
                  <div className="text-[9.5px] text-[#9D174D]">Templates</div>
                </div>
                <div>
                  <div className="font-mono-tabular text-xs font-extrabold text-[#111118]">
                    {hideLikesCount ? '—' : likesCount}
                  </div>
                  <div className="text-[9.5px] text-[#9D174D]">Likes</div>
                </div>
              </div>

              {/* QR Matrix + Deep Link Badge */}
              <div className="flex items-center justify-center gap-3 pt-1">
                <div className="p-1.5 rounded-xl bg-white border border-[#FBCFE8] shadow-xs">
                  <div className="grid grid-cols-9 gap-[1.5px] w-14 h-14">
                    {matrixCells.map((on, idx) => (
                      <span
                        key={idx}
                        className={`rounded-[1px] ${on ? 'bg-[#831843]' : 'bg-transparent'}`}
                      />
                    ))}
                  </div>
                </div>
                <div className="text-left min-w-0">
                  <div className="text-[10px] font-bold text-[#FF1E8A] flex items-center gap-1">
                    <Link2 className="w-3 h-3 shrink-0" />
                    <span>Voomcut Deep Link</span>
                  </div>
                  <div className="text-[10px] font-mono-tabular text-[#4B5563] truncate max-w-[170px]">
                    voomcut.app/creator/{handleAt}
                  </div>
                  <div className="text-[9.5px] text-[#9D174D] mt-0.5">
                    Opens full creator profile directly
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="h-9 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF1E8A] text-[#831843] text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#FF1E8A]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#FF1E8A]" />
                  <span>Copy Link</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleSaveCardPng()}
              disabled={savingPng}
              className="h-9 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF1E8A] text-[#831843] text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-[#FF1E8A]" />
              <span>{savingPng ? 'Saving...' : 'Save PNG'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="h-9 rounded-xl voomcut-gradient text-white text-[11px] font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
