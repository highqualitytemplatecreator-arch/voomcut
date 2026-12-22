import {useState, type FormEvent} from 'react';
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  KeyRound,
  Loader2,
  Mail,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CreatorProfile,
  ProfileSocialLinks,
  PublishedTemplate,
  SocialPlatformId,
  VoomcutPreferences,
  VoomcutProject,
} from '../types/editor';
import {
  maskEmail,
  normalizeSocialInput,
  SOCIAL_PLATFORM_META,
  SOCIAL_PLATFORM_ORDER,
} from '../utils/socialLinks';
import {
  sendPasswordResetEmail,
  updateUserEmail,
} from '../utils/supabaseData';
import {SocialPlatformIcon} from './SocialLinkBadges';

interface ManageAccountsScreenProps {
  authUser: {id: string; email?: string} | null;
  profile: CreatorProfile;
  preferences: VoomcutPreferences;
  projects?: VoomcutProject[];
  templates?: PublishedTemplate[];
  profileHydrated?: boolean;
  onBack: () => void;
  onUpdateProfile: (
    next: CreatorProfile
  ) => Promise<void | {syncedToCloud?: boolean}>;
  onChangePassword: (newPassword: string) => Promise<{error?: string}>;
  onDeleteAccount: () => Promise<{error?: string}>;
  onSignOut: () => Promise<void>;
}

const FRIENDLY_NET_ERR = 'network unstable please try again later';

export function ManageAccountsScreen({
  authUser,
  profile,
  preferences,
  projects = [],
  templates = [],
  profileHydrated = true,
  onBack,
  onUpdateProfile,
  onChangePassword,
  onDeleteAccount,
  onSignOut,
}: ManageAccountsScreenProps) {
  const [toast, setToast] = useState<{text: string; tone: 'ok' | 'err'} | null>(
    null
  );
  const [saveBadge, setSaveBadge] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [busy, setBusy] = useState(false);

  // Email modal
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailDraft, setEmailDraft] = useState(
    authUser?.email || profile.email || ''
  );
  const [emailError, setEmailError] = useState<string | null>(null);

  // Password modal
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Social Link modal
  const [linkingPlatform, setLinkingPlatform] =
    useState<SocialPlatformId | null>(null);
  const [linkInput, setLinkInput] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  // Deactivate / Delete modal
  const [showAccountDangerModal, setShowAccountDangerModal] = useState(false);
  const [dangerMode, setDangerMode] = useState<'choose' | 'delete'>('choose');
  const [deletePhrase, setDeletePhrase] = useState('');
  const [dangerError, setDangerError] = useState<string | null>(null);

  const showToast = (text: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({text, tone});
    window.setTimeout(() => setToast(null), 2800);
  };

  const pulseSaved = () => {
    setSaveBadge('saved');
    window.setTimeout(() => setSaveBadge('idle'), 1800);
  };

  const persistProfile = async (
    next: CreatorProfile
  ): Promise<{syncedToCloud: boolean}> => {
    setSaveBadge('saving');
    const res = await onUpdateProfile(next);
    const synced =
      res && typeof res === 'object' && 'syncedToCloud' in res
        ? Boolean(res.syncedToCloud)
        : true;
    if (synced || !authUser) {
      pulseSaved();
    } else {
      setSaveBadge('idle');
      showToast(FRIENDLY_NET_ERR, 'err');
    }
    return {syncedToCloud: synced};
  };

  const effectiveEmail = authUser?.email || profile.email;
  const socialLinks: ProfileSocialLinks = profile.socialLinks ?? {};

  const handleSaveEmail = async (e: FormEvent) => {
    e.preventDefault();
    if (!profileHydrated) return;
    const cleaned = emailDraft.trim();
    if (!cleaned || !cleaned.includes('@')) {
      setEmailError('Please enter a valid email address.');
      return;
    }
    setBusy(true);
    setEmailError(null);
    try {
      if (authUser) {
        const res = await updateUserEmail(cleaned);
        if (res.error) {
          setEmailError(FRIENDLY_NET_ERR);
          return;
        }
      }
      const {syncedToCloud} = await persistProfile({
        ...profile,
        email: cleaned,
      });
      setShowEmailModal(false);
      if (syncedToCloud || !authUser) {
        showToast(
          authUser
            ? 'Email update requested. Check your inbox to confirm.'
            : 'Email saved.'
        );
      }
    } catch {
      setEmailError(FRIENDLY_NET_ERR);
    } finally {
      setBusy(false);
    }
  };

  const handleSavePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setPasswordError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }
    setBusy(true);
    setSaveBadge('saving');
    setPasswordError(null);
    try {
      const res = await onChangePassword(newPassword);
      if (res.error) {
        setSaveBadge('idle');
        setPasswordError(FRIENDLY_NET_ERR);
        return;
      }
      setNewPassword('');
      setConfirmPassword('');
      setShowPasswordModal(false);
      pulseSaved();
      showToast('Password updated.');
    } catch {
      setSaveBadge('idle');
      setPasswordError(FRIENDLY_NET_ERR);
    } finally {
      setBusy(false);
    }
  };

  const handleSendResetLink = async () => {
    if (!effectiveEmail) {
      setPasswordError('Add an email address first to receive a reset link.');
      return;
    }
    setBusy(true);
    setPasswordError(null);
    try {
      const res = await sendPasswordResetEmail(effectiveEmail);
      if (res.error) {
        setPasswordError(FRIENDLY_NET_ERR);
        return;
      }
      setShowPasswordModal(false);
      showToast('Password reset link sent.');
    } catch {
      setPasswordError(FRIENDLY_NET_ERR);
    } finally {
      setBusy(false);
    }
  };

  const openLinkModal = (platform: SocialPlatformId) => {
    if (!profileHydrated) return;
    setLinkingPlatform(platform);
    setLinkInput(
      socialLinks[platform]?.url || socialLinks[platform]?.handle || ''
    );
    setLinkError(null);
  };

  const handleSaveSocialLink = async (e: FormEvent) => {
    e.preventDefault();
    if (!linkingPlatform || !profileHydrated) return;
    const parsed = normalizeSocialInput(linkingPlatform, linkInput);
    if (!parsed) {
      setLinkError('Please enter a valid profile link or username.');
      return;
    }
    setBusy(true);
    setLinkError(null);
    try {
      const nextLinks: ProfileSocialLinks = {
        ...socialLinks,
        [linkingPlatform]: {
          handle: parsed.handle,
          url: parsed.url,
          displayOnProfile: socialLinks[linkingPlatform]?.displayOnProfile ?? true,
          linkedAt: Date.now(),
        },
      };
      const {syncedToCloud} = await persistProfile({
        ...profile,
        socialLinks: nextLinks,
      });
      const label = SOCIAL_PLATFORM_META[linkingPlatform].label;
      setLinkingPlatform(null);
      if (syncedToCloud || !authUser) {
        showToast(`${label} linked.`);
      }
    } catch {
      setLinkError(FRIENDLY_NET_ERR);
    } finally {
      setBusy(false);
    }
  };

  const handleUnlinkSocial = async (platform: SocialPlatformId) => {
    if (!profileHydrated) return;
    setBusy(true);
    try {
      const nextLinks: ProfileSocialLinks = {...socialLinks};
      delete nextLinks[platform];
      const {syncedToCloud} = await persistProfile({
        ...profile,
        socialLinks: Object.keys(nextLinks).length > 0 ? nextLinks : undefined,
      });
      if (syncedToCloud || !authUser) {
        showToast(`${SOCIAL_PLATFORM_META[platform].label} unlinked.`);
      }
    } catch {
      showToast(FRIENDLY_NET_ERR, 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleDisplay = async (platform: SocialPlatformId) => {
    if (!profileHydrated) return;
    const existing = socialLinks[platform];
    if (!existing) return;
    const nextLinks: ProfileSocialLinks = {
      ...socialLinks,
      [platform]: {
        ...existing,
        displayOnProfile: !existing.displayOnProfile,
      },
    };
    try {
      await persistProfile({...profile, socialLinks: nextLinks});
    } catch {
      showToast(FRIENDLY_NET_ERR, 'err');
    }
  };

  const handleDownloadData = () => {
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        app: 'VoomCut',
        profile: {
          id: profile.id,
          displayName: profile.displayName,
          handle: profile.handle,
          bio: profile.bio,
          gender: profile.gender ?? 'unspecified',
          email: effectiveEmail ?? null,
          socialLinks: profile.socialLinks ?? {},
          creatorLevel: profile.creatorLevel,
          creatorXp: profile.creatorXp,
        },
        preferences,
        projectsCount: projects.length,
        projects: projects.map((p) => ({
          id: p.id,
          name: p.name,
          aspectRatio: p.aspectRatio,
          updatedAt: p.updatedAt,
        })),
        templatesCount: templates.length,
        templates: templates.map((t) => ({
          id: t.id,
          title: t.title,
          aspectRatio: t.aspectRatio,
          usesCount: t.usesCount,
          publishedAt: t.publishedAt,
        })),
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `voomcut-data-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast('Your VoomCut data copy has been downloaded.');
    } catch {
      showToast(FRIENDLY_NET_ERR, 'err');
    }
  };

  const handleDeactivateAccount = async () => {
    setBusy(true);
    setDangerError(null);
    try {
      await persistProfile({...profile, deactivated: true});
      await onSignOut();
      setShowAccountDangerModal(false);
      onBack();
    } catch {
      setDangerError(FRIENDLY_NET_ERR);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async (e: FormEvent) => {
    e.preventDefault();
    if (deletePhrase.trim().toUpperCase() !== 'DELETE') {
      setDangerError('Type DELETE to confirm permanent removal.');
      return;
    }
    setBusy(true);
    setDangerError(null);
    try {
      const res = await onDeleteAccount();
      if (res.error) {
        setDangerError(FRIENDLY_NET_ERR);
        return;
      }
      setShowAccountDangerModal(false);
      onBack();
    } catch {
      setDangerError(FRIENDLY_NET_ERR);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#FFFFFF] text-[#111827] flex flex-col overflow-hidden select-none">
      {/* Header */}
      <header className="shrink-0 h-14 px-3 pt-[env(safe-area-inset-top,0px)] flex items-center justify-between bg-[#FFFFFF] border-b border-[#F3E8EE]">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="w-9 h-9 rounded-full bg-[#FFF5F9] border border-[#F3E8EE] flex items-center justify-center text-[#111827] hover:border-[#FF2E93]/40 active:scale-95 transition cursor-pointer shrink-0"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-sm font-bold tracking-tight text-[#111827]">
          Manage accounts
        </h1>
        <div className="min-w-[44px] flex justify-end shrink-0">
          {saveBadge === 'saving' && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6B7280]">
              <Loader2 className="w-3 h-3 animate-spin text-[#FF2E93]" />
              Saving...
            </span>
          )}
          {saveBadge === 'saved' && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#FF2E93]">
              <Check className="w-3 h-3" />
              Saved
            </span>
          )}
        </div>
      </header>

      {/* Scrollable Body */}
      <main className="flex-1 min-h-0 overflow-y-auto px-4 py-4 pb-[calc(24px+env(safe-area-inset-bottom,0px))]">
        <div className="max-w-lg mx-auto space-y-5">
          {toast && (
            <div
              className={`rounded-xl border px-3 py-2 flex items-center gap-2 text-xs font-medium ${
                toast.tone === 'err'
                  ? 'bg-[#FFF5F9] border-[#FF2E93]/40 text-[#FF2E93]'
                  : 'bg-[#FFF5F9] border-[#F3E8EE] text-[#111827]'
              }`}
            >
              {toast.tone === 'err' ? (
                <AlertTriangle className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
              ) : (
                <Check className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
              )}
              <span>{toast.text}</span>
            </div>
          )}

          {!profileHydrated && (
            <div className="rounded-xl bg-[#FFF5F9] border border-[#F3E8EE] px-3 py-2 flex items-center gap-2 text-xs text-[#6B7280]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF2E93]" />
              <span>Loading your account details...</span>
            </div>
          )}

          {/* Contact Information */}
          <section className="space-y-1.5">
            <h2 className="px-1 text-[11px] font-semibold text-[#6B7280]">
              Contact information
            </h2>
            <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] overflow-hidden divide-y divide-[#F3E8EE]">
              <button
                type="button"
                disabled={!profileHydrated}
                onClick={() => {
                  setEmailDraft(effectiveEmail || '');
                  setEmailError(null);
                  setShowEmailModal(true);
                }}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-[#FFFFFF]/70 transition cursor-pointer text-left disabled:opacity-60"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Mail className="w-4 h-4 text-[#FF2E93] shrink-0" />
                  <span className="text-xs font-semibold text-[#111827]">
                    Email
                  </span>
                </div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs text-[#6B7280] truncate">
                    {maskEmail(effectiveEmail)}
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#6B7280]/70 shrink-0" />
                </div>
              </button>
            </div>
          </section>

          {/* Security */}
          <section className="space-y-1.5">
            <h2 className="px-1 text-[11px] font-semibold text-[#6B7280]">
              Security
            </h2>
            <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] overflow-hidden divide-y divide-[#F3E8EE]">
              <button
                type="button"
                onClick={() => {
                  setNewPassword('');
                  setConfirmPassword('');
                  setPasswordError(null);
                  setShowPasswordModal(true);
                }}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-[#FFFFFF]/70 transition cursor-pointer text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <KeyRound className="w-4 h-4 text-[#EC4899] shrink-0" />
                  <span className="text-xs font-semibold text-[#111827]">
                    Password
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-[#6B7280]">Change</span>
                  <ChevronRight className="w-4 h-4 text-[#6B7280]/70 shrink-0" />
                </div>
              </button>
            </div>
          </section>

          {/* Connected Accounts */}
          <section className="space-y-1.5">
            <h2 className="px-1 text-[11px] font-semibold text-[#6B7280]">
              Connected accounts
            </h2>
            <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] overflow-hidden divide-y divide-[#F3E8EE]">
              {SOCIAL_PLATFORM_ORDER.map((platform) => {
                const meta = SOCIAL_PLATFORM_META[platform];
                const entry = socialLinks[platform];
                const isPrelisco = platform === 'prelisco';
                const displayLabel = isPrelisco
                  ? 'Display Prelisco profile'
                  : 'Display on profile';

                return (
                  <div
                    key={platform}
                    className={`px-3.5 py-3 space-y-2.5 ${
                      isPrelisco ? 'bg-[#FF2E93]/[0.04]' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <SocialPlatformIcon platform={platform} size={28} />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#111827] truncate">
                            {meta.label}
                          </div>
                          <div className="text-[11px] text-[#6B7280] truncate">
                            {entry ? entry.handle : 'Not linked'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {entry ? (
                          <button
                            type="button"
                            disabled={busy || !profileHydrated}
                            onClick={() => void handleUnlinkSocial(platform)}
                            className="h-7 px-3 rounded-full bg-[#FFFFFF] border border-[#F3E8EE] text-[11px] font-semibold text-[#111827] hover:border-[#FF2E93]/45 transition cursor-pointer disabled:opacity-50"
                          >
                            Unlink
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy || !profileHydrated}
                            onClick={() => openLinkModal(platform)}
                            className={`h-7 px-3.5 rounded-full text-[11px] font-bold transition cursor-pointer disabled:opacity-50 ${
                              isPrelisco
                                ? 'bg-[#FF2E93] text-white shadow-sm shadow-[#FF2E93]/25 hover:bg-[#EC4899]'
                                : 'bg-[#FFFFFF] border border-[#F3E8EE] text-[#FF2E93] hover:border-[#FF2E93]/50'
                            }`}
                          >
                            Link
                          </button>
                        )}
                      </div>
                    </div>

                    {entry && (
                      <div className="flex items-center justify-between gap-3 pl-[38px]">
                        <span className="text-[11px] text-[#6B7280]">
                          {displayLabel}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={entry.displayOnProfile}
                          aria-label={displayLabel}
                          disabled={!profileHydrated}
                          onClick={() => void handleToggleDisplay(platform)}
                          className={`relative w-10 h-5.5 rounded-full transition-colors cursor-pointer shrink-0 disabled:opacity-50 ${
                            entry.displayOnProfile
                              ? 'bg-[#FF2E93]'
                              : 'bg-[#F3E8EE]'
                          }`}
                        >
                          <span
                            className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                              entry.displayOnProfile
                                ? 'translate-x-[21px]'
                                : 'translate-x-[3px]'
                            }`}
                          />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Management */}
          <section className="space-y-1.5">
            <h2 className="px-1 text-[11px] font-semibold text-[#6B7280]">
              Management
            </h2>
            <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] overflow-hidden divide-y divide-[#F3E8EE]">
              <button
                type="button"
                onClick={handleDownloadData}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-[#FFFFFF]/70 transition cursor-pointer text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Download className="w-4 h-4 text-[#FF2E93] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#111827]">
                      Download your data
                    </div>
                    <div className="text-[11px] text-[#6B7280]">
                      Get a copy of your data from VoomCut
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#6B7280]/70 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setDangerMode('choose');
                  setDeletePhrase('');
                  setDangerError(null);
                  setShowAccountDangerModal(true);
                }}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-[#FF2E93]/[0.06] transition cursor-pointer text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Trash2 className="w-4 h-4 text-[#FF2E93] shrink-0" />
                  <span className="text-xs font-semibold text-[#FF2E93]">
                    Deactivate or delete account
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-[#6B7280]/70 shrink-0" />
              </button>
            </div>
          </section>
        </div>
      </main>

      {/* Update Email Modal */}
      {showEmailModal && (
        <LightPinkModal
          title="Update email"
          onClose={() => setShowEmailModal(false)}
        >
          <form onSubmit={(e) => void handleSaveEmail(e)} className="space-y-3">
            <input
              type="email"
              enterKeyHint="send"
              autoComplete="off"
              value={emailDraft}
              onChange={(e) => setEmailDraft(e.target.value)}
              placeholder="name@example.com"
              className="w-full h-10 px-3 rounded-xl bg-[#FFF5F9] border border-[#F3E8EE] text-xs text-[#111827] placeholder-[#6B7280]/70 focus:outline-none focus:border-[#FF2E93]"
            />
            {emailError && (
              <p className="text-[11px] text-[#FF2E93]">{emailError}</p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full h-10 rounded-full bg-[#FF2E93] hover:bg-[#EC4899] text-xs font-bold text-white disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{busy ? 'Saving...' : 'Save'}</span>
            </button>
          </form>
        </LightPinkModal>
      )}

      {/* Password Modal */}
      {showPasswordModal && (
        <LightPinkModal
          title="Change password"
          onClose={() => setShowPasswordModal(false)}
        >
          <form
            onSubmit={(e) => void handleSavePassword(e)}
            className="space-y-3"
          >
            <input
              type="password"
              enterKeyHint="next"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 6 characters)"
              className="w-full h-10 px-3 rounded-xl bg-[#FFF5F9] border border-[#F3E8EE] text-xs text-[#111827] placeholder-[#6B7280]/70 focus:outline-none focus:border-[#FF2E93]"
            />
            <input
              type="password"
              enterKeyHint="send"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              className="w-full h-10 px-3 rounded-xl bg-[#FFF5F9] border border-[#F3E8EE] text-xs text-[#111827] placeholder-[#6B7280]/70 focus:outline-none focus:border-[#FF2E93]"
            />
            {passwordError && (
              <p className="text-[11px] text-[#FF2E93]">{passwordError}</p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full h-10 rounded-full bg-[#FF2E93] hover:bg-[#EC4899] text-xs font-bold text-white disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{busy ? 'Saving...' : 'Update password'}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSendResetLink()}
              className="w-full h-9 rounded-full bg-[#FFF5F9] border border-[#F3E8EE] text-[11px] font-semibold text-[#111827] hover:border-[#FF2E93]/45 cursor-pointer disabled:opacity-50"
            >
              Send password reset email instead
            </button>
          </form>
        </LightPinkModal>
      )}

      {/* Link Connected Account Modal */}
      {linkingPlatform && (
        <LightPinkModal
          title={`Link ${SOCIAL_PLATFORM_META[linkingPlatform].label}`}
          onClose={() => setLinkingPlatform(null)}
        >
          <form
            onSubmit={(e) => void handleSaveSocialLink(e)}
            className="space-y-3"
          >
            <div className="flex items-center gap-2.5 text-[11px] text-[#6B7280]">
              <SocialPlatformIcon platform={linkingPlatform} size={22} />
              <span>{SOCIAL_PLATFORM_META[linkingPlatform].helper}</span>
            </div>
            <input
              type="text"
              enterKeyHint="send"
              autoComplete="off"
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              placeholder={SOCIAL_PLATFORM_META[linkingPlatform].placeholder}
              autoFocus
              className="w-full h-10 px-3 rounded-xl bg-[#FFF5F9] border border-[#F3E8EE] text-xs text-[#111827] placeholder-[#6B7280]/70 focus:outline-none focus:border-[#FF2E93]"
            />
            {linkError && (
              <p className="text-[11px] text-[#FF2E93]">{linkError}</p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full h-10 rounded-full bg-[#FF2E93] hover:bg-[#EC4899] text-xs font-bold text-white disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{busy ? 'Saving...' : 'Save & link'}</span>
            </button>
          </form>
        </LightPinkModal>
      )}

      {/* Deactivate or Delete Account Confirmation Modal */}
      {showAccountDangerModal && (
        <LightPinkModal
          title="Deactivate or delete account"
          onClose={() => setShowAccountDangerModal(false)}
        >
          {dangerMode === 'choose' ? (
            <div className="space-y-3">
              <p className="text-xs text-[#6B7280] leading-relaxed">
                Deactivating hides your account until you sign back in.
                Deleting permanently removes your VoomCut profile and cloud
                data.
              </p>
              {dangerError && (
                <p className="text-[11px] text-[#FF2E93]">{dangerError}</p>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDeactivateAccount()}
                className="w-full h-10 rounded-full bg-[#FFF5F9] border border-[#F3E8EE] text-xs font-semibold text-[#111827] hover:border-[#FF2E93]/45 cursor-pointer disabled:opacity-50"
              >
                Deactivate account
              </button>
              <button
                type="button"
                onClick={() => {
                  setDangerMode('delete');
                  setDangerError(null);
                }}
                className="w-full h-10 rounded-full bg-[#FF2E93]/10 border border-[#FF2E93]/40 text-xs font-bold text-[#FF2E93] hover:bg-[#FF2E93]/15 cursor-pointer"
              >
                Delete account permanently
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleConfirmDelete(e)}
              className="space-y-3"
            >
              <div className="rounded-xl bg-[#FFF5F9] border border-[#FF2E93]/35 p-3 flex items-start gap-2.5 text-[11px] text-[#111827]">
                <AlertTriangle className="w-4 h-4 text-[#FF2E93] shrink-0 mt-0.5" />
                <span>
                  This action cannot be undone. Type <strong>DELETE</strong>{' '}
                  below to permanently delete your VoomCut account.
                </span>
              </div>
              <input
                type="text"
                enterKeyHint="send"
                autoComplete="off"
                value={deletePhrase}
                onChange={(e) => setDeletePhrase(e.target.value)}
                placeholder="Type DELETE"
                className="w-full h-10 px-3 rounded-xl bg-[#FFF5F9] border border-[#F3E8EE] text-xs text-[#111827] placeholder-[#6B7280]/70 focus:outline-none focus:border-[#FF2E93]"
              />
              {dangerError && (
                <p className="text-[11px] text-[#FF2E93]">{dangerError}</p>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDangerMode('choose')}
                  className="flex-1 h-10 rounded-full bg-[#FFF5F9] border border-[#F3E8EE] text-xs font-semibold text-[#111827] cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 h-10 rounded-full bg-[#FF2E93] hover:bg-[#EC4899] text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Deleting...' : 'Confirm delete'}
                </button>
              </div>
            </form>
          )}
        </LightPinkModal>
      )}
    </div>
  );
}

function LightPinkModal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-[60] bg-[#111827]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#FFFFFF] border border-[#F3E8EE] shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom,0px)]"
      >
        <div className="px-4 py-3 border-b border-[#F3E8EE] bg-[#FFF5F9] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#111827]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="w-8 h-8 rounded-full bg-[#FFFFFF] border border-[#F3E8EE] flex items-center justify-center text-[#6B7280] hover:text-[#111827] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}
