import {type FormEvent, useState} from 'react';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  Clock,
  ExternalLink,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  CreatorApplication,
  CreatorProfile,
  CreatorSpecialty,
} from '../types/editor';
import {submitCreatorApplication} from '../utils/supabaseData';

const SPECIALTIES: {id: CreatorSpecialty; desc: string}[] = [
  {id: 'Video Templates', desc: 'Reels, cuts & beat edits'},
  {id: 'Photo & Preset Templates', desc: 'Color LUTs & studio frames'},
  {id: 'Transitions & Effects', desc: 'Motion & compositing packs'},
  {id: 'AI Edit Templates', desc: 'Captions & smart pacing'},
];

interface CreatorApplicationScreenProps {
  authUser: {id: string; email?: string} | null;
  profile: CreatorProfile;
  creatorApplicationsEnabled?: boolean;
  onBack: () => void;
  onUpdateProfile: (next: CreatorProfile) => Promise<void>;
}

export function CreatorApplicationScreen({
  authUser,
  profile,
  creatorApplicationsEnabled = true,
  onBack,
  onUpdateProfile,
}: CreatorApplicationScreenProps) {
  const applicationsPaused =
    !profile.isCreator && creatorApplicationsEnabled === false;
  const initialSpecialty: CreatorSpecialty = SPECIALTIES.some(
    (s) => s.id === profile.specialty
  )
    ? (profile.specialty as CreatorSpecialty)
    : 'Video Templates';

  const [displayName, setDisplayName] = useState(profile.displayName || '');
  const [handle, setHandle] = useState(profile.handle || '@voomcut.creator');
  const [specialty, setSpecialty] =
    useState<CreatorSpecialty>(initialSpecialty);
  const [portfolioUrl, setPortfolioUrl] = useState(profile.portfolioUrl || '');
  const [bio, setBio] = useState(profile.bio || '');
  const [agreedTerms, setAgreedTerms] = useState(
    profile.isCreator || profile.creatorStatus === 'applied'
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedNote, setSubmittedNote] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmittedNote(null);

    if (applicationsPaused) {
      setErrorMsg('Creator applications are currently paused by Voomcut Admin.');
      return;
    }

    const trimmedName = displayName.trim();
    const rawHandle = handle.trim().replace(/^@+/, '');
    const normalizedHandle = `@${rawHandle || 'voomcut.creator'}`;
    const trimmedBio = bio.trim();

    if (!trimmedName) {
      setErrorMsg('Enter your creator display name.');
      return;
    }
    if (!trimmedBio || trimmedBio.length < 10) {
      setErrorMsg('Write a short bio (at least 10 characters) about your style.');
      return;
    }
    if (!agreedTerms) {
      setErrorMsg('Please accept the Voomcut Creator originality terms.');
      return;
    }

    setIsSubmitting(true);
    try {
      const now = Date.now();
      const application: CreatorApplication = {
        id: `capp_${now}`,
        userId: authUser?.id ?? null,
        displayName: trimmedName,
        handle: normalizedHandle,
        specialty,
        portfolioUrl: portfolioUrl.trim() || undefined,
        bio: trimmedBio,
        agreedTerms,
        status: profile.isCreator ? 'approved' : 'pending',
        createdAt: now,
      };

      const res = await submitCreatorApplication(
        authUser?.id ?? null,
        application
      );

      await onUpdateProfile({
        ...profile,
        displayName: trimmedName,
        handle: normalizedHandle,
        bio: trimmedBio,
        specialty,
        portfolioUrl: portfolioUrl.trim() || undefined,
        appliedAt: profile.appliedAt ?? now,
        creatorStatus: profile.isCreator ? 'verified' : 'applied',
        isCreator: Boolean(profile.isCreator),
      });

      setSubmittedNote(
        profile.isCreator
          ? 'Creator profile details updated.'
          : res.synced
            ? 'Application submitted to Voomcut Cloud! Status: Under Review.'
            : 'Application saved! Status: Pending Review.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-white text-[#831843] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
      {/* Compact Header */}
      <header className="shrink-0 h-12 border-b border-[#FBCFE8] bg-white/95 px-3 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="w-9 h-9 rounded-xl hover:bg-[#FFF5FA] flex items-center justify-center text-[#9D174D] hover:text-[#831843] cursor-pointer touch-manipulation"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-sm font-semibold text-[#831843]">
          Apply to be a Voomcut Creator
        </h1>
        <div className="w-9" />
      </header>

      {/* Scrollable Application Body */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex-1 min-h-0 overflow-y-auto voomcut-scroll"
      >
        <div className="max-w-xl mx-auto px-3.5 sm:px-5 py-3.5 space-y-3">
          {/* Status Banner */}
          {applicationsPaused && (
            <div className="rounded-xl bg-[#FFE4F1] border border-[#FF2E93] p-3 flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-[#DB2777] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#DB2777]">
                  Creator Applications Paused
                </div>
                <div className="text-[11px] text-[#831843]">
                  New Voomcut Creator applications are temporarily paused. Check back soon.
                </div>
              </div>
            </div>
          )}

          {profile.isCreator ? (
            <div className="rounded-xl bg-[#FFE4F1] border border-[#FF2E93] p-3 flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#FF2E93] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#DB2777]">
                  Verified Voomcut Creator
                </div>
                <div className="text-[11px] text-[#831843]">
                  You can publish reusable Voomcut Templates directly from Projects.
                </div>
              </div>
            </div>
          ) : profile.creatorStatus === 'applied' ? (
            <div className="rounded-xl bg-[#FFF5FA] border border-[#F9A8D4] p-3 flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-[#FF2E93] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#DB2777]">
                  Application Under Review
                </div>
                <div className="text-[11px] text-[#9D174D]">
                  Your Voomcut Creator application was received. You can update your details below anytime.
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-3 flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg voomcut-gradient flex items-center justify-center text-white shrink-0">
                <Award className="w-4 h-4" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="text-xs font-semibold text-[#831843]">
                  Publish Official Voomcut Templates
                </div>
                <p className="text-[11px] text-[#9D174D] leading-relaxed">
                  Exporting videos and photos to your device is free for everyone. Approved Creators can publish reusable template blueprints to the Templates hub.
                </p>
              </div>
            </div>
          )}

          {/* Display Name & Handle */}
          <div className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-3 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#831843]">
                  Creator Display Name
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your studio name"
                  className="w-full h-9 px-3 rounded-lg bg-white border border-[#FBCFE8] text-xs text-[#831843] placeholder-[#C04A80] focus:outline-none focus:border-[#FF2E93]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#831843]">
                  Creator Handle
                </label>
                <input
                  type="text"
                  required
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="@voomcut.creator"
                  className="w-full h-9 px-3 rounded-lg bg-white border border-[#FBCFE8] text-xs text-[#831843] placeholder-[#C04A80] focus:outline-none focus:border-[#FF2E93]"
                />
              </div>
            </div>

            {/* Template Specialty */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium text-[#831843]">
                Template Specialty
              </label>
              <div className="grid grid-cols-2 gap-2">
                {SPECIALTIES.map((item) => {
                  const active = specialty === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSpecialty(item.id)}
                      className={`p-2 rounded-lg border text-left transition-colors cursor-pointer touch-manipulation ${
                        active
                          ? 'bg-[#FFE4F1] border-[#FF2E93] text-[#831843]'
                          : 'bg-white border-[#FBCFE8] text-[#9D174D] hover:text-[#831843]'
                      }`}
                    >
                      <div className="text-[11px] font-semibold leading-tight">
                        {item.id}
                      </div>
                      <div className="text-[10px] text-[#9D174D] mt-0.5 leading-tight">
                        {item.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Portfolio / Sample Link */}
            <div className="space-y-1">
              <label className="flex items-center gap-1 text-[11px] font-medium text-[#831843]">
                <span>Portfolio or Social Link</span>
                <span className="text-[#BE185D]">(optional)</span>
              </label>
              <div className="relative">
                <ExternalLink className="w-3.5 h-3.5 text-[#BE185D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="url"
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full h-9 pl-8 pr-3 rounded-lg bg-white border border-[#FBCFE8] text-xs text-[#831843] placeholder-[#C04A80] focus:outline-none focus:border-[#FF2E93]"
                />
              </div>
            </div>

            {/* Bio / Experience */}
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[#831843]">
                Creator Bio &amp; Editing Experience
              </label>
              <textarea
                rows={3}
                required
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Describe your editing style, pacing, color LUTs, or templates you plan to create..."
                className="w-full p-2.5 rounded-lg bg-white border border-[#FBCFE8] text-xs text-[#831843] placeholder-[#C04A80] focus:outline-none focus:border-[#FF2E93] resize-none"
              />
            </div>

            {/* Terms & Originality */}
            <label className="flex items-start gap-2 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={agreedTerms}
                onChange={(e) => setAgreedTerms(e.target.checked)}
                className="mt-0.5 accent-[#FF2E93] w-4 h-4 rounded cursor-pointer"
              />
              <span className="text-[11px] text-[#9D174D] leading-snug">
                I confirm that templates I publish are original Voomcut layouts and comply with creator quality guidelines.
              </span>
            </label>
          </div>

          {errorMsg && (
            <div className="rounded-lg bg-[#FFE4F1] border border-[#FF2E93] px-3 py-2 text-xs text-[#DB2777]">
              {errorMsg}
            </div>
          )}

          {submittedNote && (
            <div className="rounded-lg bg-[#FFE4F1] border border-[#F9A8D4] px-3 py-2 text-xs text-[#831843] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#FF2E93] shrink-0" />
              <span>{submittedNote}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || applicationsPaused}
            className="w-full h-10 rounded-xl voomcut-gradient text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-lg shadow-[#FF2E93]/25 disabled:opacity-50 cursor-pointer touch-manipulation"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {applicationsPaused
                ? 'Applications Temporarily Paused'
                : isSubmitting
                  ? 'Submitting...'
                  : profile.isCreator
                    ? 'Update Creator Details'
                    : profile.creatorStatus === 'applied'
                      ? 'Update Application'
                      : 'Submit Creator Application'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
