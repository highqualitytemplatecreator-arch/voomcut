import {useEffect, useRef, useState, type FormEvent} from 'react';
import {
  Award,
  Calendar,
  Camera,
  ChevronLeft,
  Clock,
  Crown,
  Heart,
  History,
  QrCode,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import type {
  CreatorProfile,
  PublishedTemplate,
  SupportTicket,
  VoomcutPreferences,
} from '../types/editor';
import {
  loadLocalSupportTickets,
  saveLocalSupportTicket,
} from '../utils/db';
import {submitSupportTicket} from '../utils/supabaseData';
import {formatRelativeTime, formatTimecode} from '../utils/timecode';
import {MONETIZATION_ENABLED} from '../config/features';
import {HelpCenterContent} from './SettingsScreen';

export type MoreDestination =
  | 'events'
  | 'purchased'
  | 'likes-favorites'
  | 'view-history'
  | 'help-center'
  | 'reward-center'
  | 'scan';

interface MoreFeatureScreenProps {
  destination: MoreDestination;
  authUser: {id: string; email?: string} | null;
  profile: CreatorProfile;
  templates: PublishedTemplate[];
  preferences: VoomcutPreferences;
  onBack: () => void;
  onOpenProModal: () => void;
  onOpenTasksScreen: () => void;
  onUseTemplate: (template: PublishedTemplate) => Promise<void>;
  onUpdatePreferences: (next: VoomcutPreferences) => Promise<void>;
}

export function MoreFeatureScreen({
  destination,
  authUser,
  profile,
  templates,
  preferences,
  onBack,
  onOpenProModal,
  onOpenTasksScreen,
  onUseTemplate,
  onUpdatePreferences,
}: MoreFeatureScreenProps) {
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportEmail, setSupportEmail] = useState(authUser?.email || '');
  const [supportSubmitting, setSupportSubmitting] = useState(false);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>(() =>
    loadLocalSupportTickets()
  );

  // Scan state
  const [scanCode, setScanCode] = useState('');
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (destination !== 'scan' || !cameraActive) return;
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let cancelled = false;

    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {facingMode: 'environment'},
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        const BarcodeDetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts?: {formats: string[]}) => {
              detect: (source: HTMLVideoElement) => Promise<{rawValue: string}[]>;
            };
          }
        ).BarcodeDetector;

        if (BarcodeDetectorCtor && videoRef.current) {
          const detector = new BarcodeDetectorCtor({formats: ['qr_code']});
          timer = window.setInterval(() => {
            if (!videoRef.current) return;
            void detector
              .detect(videoRef.current)
              .then((codes) => {
                if (codes[0]?.rawValue) {
                  setScanCode(codes[0].rawValue);
                  setCameraActive(false);
                }
              })
              .catch(() => {});
          }, 600);
        }
      } catch {
        setCameraActive(false);
        setScanFeedback(
          'Camera unavailable here. Paste a Voomcut template code below.'
        );
      }
    })();

    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [destination, cameraActive]);

  const titles: Record<MoreDestination, string> = {
    events: 'Events',
    purchased: 'Purchased',
    'likes-favorites': 'Likes & Favorites',
    'view-history': 'View history',
    'help-center': 'Help Center',
    'reward-center': 'Reward Center',
    scan: 'Scan',
  };

  const handleSupportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supportSubject.trim() || !supportMessage.trim()) return;
    setSupportSubmitting(true);
    try {
      const ticket = await submitSupportTicket(
        authUser?.id ?? null,
        supportSubject,
        supportMessage,
        supportEmail
      );
      setSupportTickets(saveLocalSupportTicket(ticket));
      setSupportSubject('');
      setSupportMessage('');
    } finally {
      setSupportSubmitting(false);
    }
  };

  const handleLookupScanCode = async (e: FormEvent) => {
    e.preventDefault();
    const q = scanCode.trim();
    if (!q) return;
    const match = templates.find(
      (t) =>
        t.id.toLowerCase() === q.toLowerCase() ||
        t.title.toLowerCase() === q.toLowerCase()
    );
    if (match) {
      setScanFeedback(`Found "${match.title}". Opening template...`);
      await onUseTemplate(match);
      onBack();
    } else {
      setScanFeedback(`No published template matched code "${q}".`);
    }
  };

  const savedTemplates = templates.filter(
    (t) =>
      preferences.favoriteTemplateIds.includes(t.id) ||
      preferences.likedTemplateIds.includes(t.id)
  );

  return (
    <div className="fixed inset-0 z-40 bg-white text-[#831843] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
      {/* Top Bar */}
      <header className="shrink-0 h-12 border-b border-[#FBCFE8] bg-white/95 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Profile"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-[#9D174D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer touch-manipulation"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <h1 className="text-sm sm:text-base font-semibold text-[#831843] truncate px-2">
          {titles[destination]}
        </h1>

        <div className="w-9" aria-hidden="true" />
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 space-y-4 pb-10">
          {/* Events */}
          {destination === 'events' && (
            <div className="rounded-2xl border border-dashed border-[#F9A8D4] bg-[#FFF5FA] p-6 text-center space-y-2.5">
              <Calendar className="w-7 h-7 text-[#FF2E93] mx-auto" />
              <div className="text-sm font-semibold text-[#831843]">
                No live creator events right now
              </div>
              <p className="text-xs text-[#BE185D] max-w-sm mx-auto">
                Check Creation tasks for ongoing monetized template challenges and community drops.
              </p>
              <button
                type="button"
                onClick={onOpenTasksScreen}
                className="voomcut-gradient text-white text-xs font-semibold px-4 py-2 rounded-xl cursor-pointer"
              >
                Open Creation tasks
              </button>
            </div>
          )}

          {/* Purchased */}
          {destination === 'purchased' && (
            <div className="space-y-4">
              {!MONETIZATION_ENABLED ? (
                <div className="rounded-2xl border border-dashed border-[#F9A8D4] bg-[#FFF5FA] p-6 text-center space-y-2.5">
                  <ShoppingBag className="w-7 h-7 text-[#FF2E93] mx-auto" />
                  <div className="text-sm font-semibold text-[#831843]">
                    All studio tools are free
                  </div>
                  <p className="text-xs text-[#BE185D] max-w-sm mx-auto">
                    VoomCut editing, standard exports, and template publishing are included with no subscription required.
                  </p>
                </div>
              ) : profile.isPro ? (
                <div className="rounded-2xl bg-[#FFF5FA] border border-[#FF2E93] p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl voomcut-gradient flex items-center justify-center text-white">
                      <Crown className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#831843]">
                        Voomcut Pro Studio
                      </div>
                      <div className="text-xs text-[#BE185D]">
                        Active membership entitlement
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-[#DB2777]">
                    Active
                  </span>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#F9A8D4] bg-[#FFF5FA] p-6 text-center space-y-2.5">
                  <ShoppingBag className="w-7 h-7 text-[#FF2E93] mx-auto" />
                  <div className="text-sm font-semibold text-[#831843]">
                    No purchases yet
                  </div>
                  <p className="text-xs text-[#BE185D] max-w-sm mx-auto">
                    Your Voomcut Pro memberships and creative pack entitlements will appear here.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenProModal}
                    className="voomcut-gradient text-white text-xs font-semibold px-4 py-2 rounded-xl cursor-pointer"
                  >
                    Explore Voomcut Pro
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Likes & Favorites */}
          {destination === 'likes-favorites' && (
            <>
              {savedTemplates.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#F9A8D4] bg-[#FFF5FA] p-6 text-center space-y-2">
                  <Heart className="w-7 h-7 text-[#FF2E93] mx-auto" />
                  <div className="text-sm font-semibold text-[#831843]">
                    No liked or favorited templates yet
                  </div>
                  <p className="text-xs text-[#BE185D] max-w-sm mx-auto">
                    Tap the heart or bookmark icon on any template to save it here.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {savedTemplates.map((tpl) => (
                    <article
                      key={tpl.id}
                      className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] overflow-hidden"
                    >
                      <div className="aspect-[4/5] bg-[#FFE4F1] relative">
                        {tpl.thumbnailUrl ? (
                          <img
                            src={tpl.thumbnailUrl}
                            alt={tpl.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs font-mono-tabular text-[#BE185D]">
                            {tpl.aspectRatio}
                          </div>
                        )}
                        <span className="absolute bottom-2 right-2 font-mono-tabular text-[10px] text-white bg-[#831843]/75 px-1.5 py-0.5 rounded">
                          {formatTimecode(tpl.duration)}
                        </span>
                      </div>
                      <div className="p-2.5 space-y-2">
                        <div className="text-xs font-semibold text-[#831843] truncate">
                          {tpl.title}
                        </div>
                        <button
                          type="button"
                          onClick={() => void onUseTemplate(tpl)}
                          className="w-full py-1.5 rounded-lg voomcut-gradient text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Use Template
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}

          {/* View History */}
          {destination === 'view-history' && (
            <div className="space-y-3">
              {preferences.viewHistory.length > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdatePreferences({...preferences, viewHistory: []})
                    }
                    className="text-xs font-medium text-[#DB2777] flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear history</span>
                  </button>
                </div>
              )}

              {preferences.viewHistory.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#F9A8D4] bg-[#FFF5FA] p-6 text-center space-y-2">
                  <History className="w-7 h-7 text-[#F472B6] mx-auto" />
                  <div className="text-sm font-semibold text-[#831843]">
                    No view history yet
                  </div>
                  <p className="text-xs text-[#BE185D] max-w-sm mx-auto">
                    Templates you preview or open will be recorded here automatically.
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] divide-y divide-[#FBCFE8]">
                  {preferences.viewHistory.map((item) => {
                    const tpl = templates.find((t) => t.id === item.templateId);
                    return (
                      <div
                        key={`${item.templateId}-${item.viewedAt}`}
                        className="p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#831843] truncate">
                            {item.title}
                          </div>
                          <div className="text-xs text-[#BE185D] font-mono-tabular flex items-center gap-1.5 mt-0.5">
                            <span>{item.aspectRatio}</span>
                            <span aria-hidden="true">·</span>
                            <Clock className="w-3 h-3" />
                            <span>{formatRelativeTime(item.viewedAt)}</span>
                          </div>
                        </div>
                        {tpl && (
                          <button
                            type="button"
                            onClick={() => void onUseTemplate(tpl)}
                            className="px-3 py-1.5 rounded-lg voomcut-gradient text-white text-xs font-semibold shrink-0 cursor-pointer"
                          >
                            Open
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Help Center */}
          {destination === 'help-center' && (
            <HelpCenterContent
              supportSubject={supportSubject}
              supportMessage={supportMessage}
              supportEmail={supportEmail}
              submitting={supportSubmitting}
              tickets={supportTickets}
              onChangeSubject={setSupportSubject}
              onChangeMessage={setSupportMessage}
              onChangeEmail={setSupportEmail}
              onSubmit={handleSupportSubmit}
            />
          )}

          {/* Reward Center */}
          {destination === 'reward-center' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-[#BE185D]">
                      {MONETIZATION_ENABLED ? '30 Days Rewards Balance' : 'Creator Growth Status'}
                    </div>
                    <div className="font-mono-tabular text-3xl font-bold voomcut-gradient-text mt-1">
                      {MONETIZATION_ENABLED
                        ? `$${profile.rewardsUsd30d.toFixed(2)}`
                        : `${templates.length} Templates`}
                    </div>
                  </div>
                  <div className="w-11 h-11 rounded-2xl voomcut-gradient flex items-center justify-center text-white">
                    <Award className="w-5 h-5" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#FBCFE8] text-xs">
                  <div>
                    <span className="text-[#BE185D]">30 days views:</span>{' '}
                    <span className="font-mono-tabular font-semibold text-[#831843]">
                      {profile.views30d}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#BE185D]">30 days uses:</span>{' '}
                    <span className="font-mono-tabular font-semibold text-[#831843]">
                      {profile.uses30d}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenTasksScreen}
                className="w-full py-3 rounded-xl voomcut-gradient text-white text-sm font-semibold cursor-pointer"
              >
                Browse Creation tasks
              </button>
            </div>
          )}

          {/* Scan */}
          {destination === 'scan' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-4 space-y-3 text-center">
                {cameraActive ? (
                  <div className="space-y-3">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full max-h-64 rounded-xl bg-[#FFE4F1] object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setCameraActive(false)}
                      className="px-4 py-2 rounded-xl bg-white border border-[#FBCFE8] text-xs font-semibold text-[#831843] cursor-pointer"
                    >
                      Stop Camera
                    </button>
                  </div>
                ) : (
                  <div className="py-6 space-y-3">
                    <QrCode className="w-10 h-10 text-[#FF2E93] mx-auto" />
                    <div className="text-sm font-semibold text-[#831843]">
                      Scan Voomcut Template QR
                    </div>
                    <p className="text-xs text-[#BE185D] max-w-xs mx-auto">
                      Point your camera at a Voomcut template QR code or enter a
                      template ID below.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setScanFeedback(null);
                        setCameraActive(true);
                      }}
                      className="voomcut-gradient text-white text-xs font-semibold px-4 py-2.5 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Open Camera Scanner</span>
                    </button>
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => void handleLookupScanCode(e)}
                className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-4 space-y-3"
              >
                <label className="block text-xs font-medium text-[#9D174D]">
                  Or Enter Template ID / Title
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={scanCode}
                    onChange={(e) => setScanCode(e.target.value)}
                    placeholder="e.g. tpl_..."
                    className="flex-1 h-10 px-3 rounded-xl bg-white border border-[#FBCFE8] text-xs text-[#831843] placeholder-[#C04A80] focus:outline-none focus:border-[#FF2E93]"
                  />
                  <button
                    type="submit"
                    className="voomcut-gradient text-white text-xs font-semibold px-4 h-10 rounded-xl cursor-pointer"
                  >
                    Open
                  </button>
                </div>
                {scanFeedback && (
                  <p className="text-xs text-[#DB2777]">{scanFeedback}</p>
                )}
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
