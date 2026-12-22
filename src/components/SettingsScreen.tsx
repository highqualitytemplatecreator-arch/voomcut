import {useEffect, useState, type FormEvent} from 'react';
import {
  AlertTriangle,
  Ban,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Code2,
  EyeOff,
  Globe,
  HelpCircle,
  Info,
  KeyRound,
  Lock,
  LogOut,
  MessageCircle,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCog,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  APP_LANGUAGES,
  normalizeCreatorPrivacy,
  type AppLanguage,
  type CommentPermission,
  type CreatorPrivacySettings,
  type CreatorProfile,
  type PublishedTemplate,
  type SupportTicket,
  type VoomcutPreferences,
  type VoomcutProject,
} from '../types/editor';
import {
  calculateLocalCacheBytes,
  clearLocalCache,
  loadLocalSupportTickets,
  saveLocalSupportTicket,
} from '../utils/db';
import {
  type DevicePermissionSnapshot,
  getDevicePermissionSnapshot,
} from '../utils/devicePermissions';
import {submitSupportTicket} from '../utils/supabaseData';
import {DevicePermissionModal} from './DevicePermissionModal';
import {ManageAccountsScreen} from './ManageAccountsScreen';

export type SettingsSubPage =
  | 'root'
  | 'manage-account'
  | 'privacy'
  | 'blocked-users'
  | 'language'
  | 'auto-upload'
  | 'help-center'
  | 'trust-center'
  | 'privacy-policy'
  | 'terms-of-service'
  | 'terms-policies'
  | 'oss-notice';

interface SettingsScreenProps {
  authUser: {id: string; email?: string} | null;
  profile: CreatorProfile;
  preferences: VoomcutPreferences;
  projects?: VoomcutProject[];
  templates?: PublishedTemplate[];
  initialSubPage?: SettingsSubPage;
  onBack: () => void;
  onOpenEditProfile: () => void;
  onOpenAuthModal: () => void;
  onOpenSupportChat?: () => void;
  onSignOut: () => Promise<void>;
  onUpdatePreferences: (next: VoomcutPreferences) => Promise<void>;
  onUpdateProfile?: (
    next: CreatorProfile
  ) => Promise<void | {syncedToCloud?: boolean}>;
  onChangePassword: (newPassword: string) => Promise<{error?: string}>;
  onDeleteAccount: () => Promise<{error?: string}>;
  profileHydrated?: boolean;
}

export function SettingsScreen({
  authUser,
  profile,
  preferences,
  projects = [],
  templates = [],
  initialSubPage = 'root',
  onBack,
  onOpenEditProfile,
  onOpenAuthModal,
  onOpenSupportChat,
  onSignOut,
  onUpdatePreferences,
  onUpdateProfile,
  onChangePassword,
  onDeleteAccount,
  profileHydrated = true,
}: SettingsScreenProps) {
  const [subPage, setSubPage] = useState<SettingsSubPage>(initialSubPage);
  const [cacheBytes, setCacheBytes] = useState<number>(0);
  const [clearingCache, setClearingCache] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Manage Account state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletePhrase, setDeletePhrase] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Blocked Users state
  const [blockInput, setBlockInput] = useState('');

  // Support Form state
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportEmail, setSupportEmail] = useState(authUser?.email || '');
  const [supportSubmitting, setSupportSubmitting] = useState(false);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>(() =>
    loadLocalSupportTickets()
  );
  const [showPermModal, setShowPermModal] = useState(false);
  const [permSnapshot, setPermSnapshot] =
    useState<DevicePermissionSnapshot | null>(null);

  useEffect(() => {
    let active = true;
    void calculateLocalCacheBytes().then((bytes) => {
      if (active) setCacheBytes(bytes);
    });
    void getDevicePermissionSnapshot().then((snap) => {
      if (active) setPermSnapshot(snap);
    });
    return () => {
      active = false;
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const formattedCacheSize = `${(cacheBytes / (1024 * 1024)).toFixed(2)}M`;

  const handleClearCache = async () => {
    setClearingCache(true);
    try {
      const remaining = await clearLocalCache();
      setCacheBytes(remaining);
      showToast('Temporary cache cleared (0.00M)');
    } finally {
      setClearingCache(false);
    }
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordStatus(null);
    if (newPassword.length < 6) {
      setPasswordError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }
    setPasswordBusy(true);
    try {
      const res = await onChangePassword(newPassword);
      if (res.error) {
        setPasswordError(res.error);
      } else {
        setNewPassword('');
        setConfirmPassword('');
        setPasswordStatus('Password updated successfully.');
      }
    } finally {
      setPasswordBusy(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    if (deletePhrase.trim().toUpperCase() !== 'DELETE') {
      setDeleteError('Type DELETE to confirm account deletion.');
      return;
    }
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const res = await onDeleteAccount();
      if (res.error) {
        setDeleteError(res.error);
      } else {
        setShowDeleteConfirm(false);
        onBack();
      }
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleBlockCreator = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = blockInput.trim().replace(/^@+/, '');
    if (!cleaned) return;
    const normalizedHandle = `@${cleaned.toLowerCase()}`;
    if (
      preferences.blockedUsers.some(
        (u) => u.handle.toLowerCase() === normalizedHandle
      )
    ) {
      setBlockInput('');
      return;
    }
    const next = {
      ...preferences,
      blockedUsers: [
        {
          id: `blk_${Date.now()}`,
          handle: normalizedHandle,
          displayName: cleaned,
          blockedAt: Date.now(),
        },
        ...preferences.blockedUsers,
      ],
    };
    await onUpdatePreferences(next);
    setBlockInput('');
    showToast(`Blocked ${normalizedHandle}`);
  };

  const handleUnblockCreator = async (id: string) => {
    const next = {
      ...preferences,
      blockedUsers: preferences.blockedUsers.filter((u) => u.id !== id),
    };
    await onUpdatePreferences(next);
    showToast('Creator unblocked');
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
      const updated = saveLocalSupportTicket(ticket);
      setSupportTickets(updated);
      setSupportSubject('');
      setSupportMessage('');
      showToast(
        ticket.syncedToCloud
          ? 'Support request sent to Voomcut Support.'
          : 'Support request saved locally.'
      );
    } finally {
      setSupportSubmitting(false);
    }
  };

  const privacy = normalizeCreatorPrivacy(preferences.privacy);

  const updatePrivacy = (patch: Partial<CreatorPrivacySettings>, message?: string) => {
    const nextPrivacy: CreatorPrivacySettings = {
      ...privacy,
      ...patch,
    };
    void onUpdatePreferences({
      ...preferences,
      privacy: nextPrivacy,
    });
    if (message) showToast(message);
  };

  const headerTitle: Record<SettingsSubPage, string> = {
    root: 'Settings',
    'manage-account': 'Manage Account',
    privacy: 'Privacy',
    'blocked-users': 'Blocked Users',
    language: 'App Language',
    'auto-upload': 'Auto Upload',
    'help-center': 'Help Center',
    'trust-center': 'Trust Center',
    'privacy-policy': 'Privacy Policy',
    'terms-of-service': 'Terms of Service',
    'terms-policies': 'Terms and Policies',
    'oss-notice': 'Open Source Software Notice',
  };

  if (subPage === 'manage-account' && onUpdateProfile) {
    return (
      <ManageAccountsScreen
        authUser={authUser}
        profile={profile}
        preferences={preferences}
        projects={projects}
        templates={templates}
        profileHydrated={profileHydrated}
        onBack={() => setSubPage('root')}
        onUpdateProfile={onUpdateProfile}
        onChangePassword={onChangePassword}
        onDeleteAccount={onDeleteAccount}
        onSignOut={onSignOut}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-40 bg-white text-[#111827] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
      {/* Top Bar: Back Arrow + Centered Title */}
      <header className="shrink-0 h-11 border-b border-[#F3E8EE] bg-white/95 backdrop-blur-md px-3 sm:px-5 flex items-center justify-between">
        <button
          type="button"
          onClick={() => (subPage === 'root' ? onBack() : setSubPage('root'))}
          aria-label={subPage === 'root' ? 'Back to Profile' : 'Back to Settings'}
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#6B7280] hover:text-[#111827] hover:bg-[#FFF5F9] cursor-pointer touch-manipulation"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <h1 className="text-[13px] sm:text-sm font-bold text-[#111827] truncate px-2">
          {headerTitle[subPage]}
        </h1>

        <div className="w-7" aria-hidden="true" />
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll">
        <div className="max-w-2xl mx-auto px-3.5 sm:px-5 py-3 space-y-3 pb-8">
          {toast && (
            <div className="rounded-xl bg-[#FFE4F1] border border-[#FF2E93]/40 px-3 py-2 flex items-center gap-2 text-[11px] text-[#FF2E93]">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{toast}</span>
            </div>
          )}

          {subPage === 'root' && (
            <>
              {/* 1. Account Section */}
              <section className="space-y-1.5">
                <h2 className="px-1 text-[11px] font-semibold text-[#6B7280]">
                  Account
                </h2>
                <div className="rounded-xl bg-[#FFF5F9] border border-[#F3E8EE] divide-y divide-[#F3E8EE] overflow-hidden">
                  <SettingsRow
                    icon={<UserCog className="w-3.5 h-3.5 text-[#FF2E93]" />}
                    label="Edit profile"
                    detail={profile.displayName}
                    onClick={onOpenEditProfile}
                  />
                  <SettingsRow
                    icon={<KeyRound className="w-3.5 h-3.5 text-[#EC4899]" />}
                    label="Manage accounts"
                    detail={authUser?.email || 'Guest mode'}
                    onClick={() => setSubPage('manage-account')}
                  />
                  <SettingsRow
                    icon={<Lock className="w-3.5 h-3.5 text-[#FF2E93]" />}
                    label="Privacy"
                    detail={privacy.privateAccount ? 'Private account' : 'Public'}
                    onClick={() => setSubPage('privacy')}
                  />
                  <SettingsRow
                    icon={<Ban className="w-3.5 h-3.5 text-[#6B7280]" />}
                    label="Blocked Users"
                    detail={`${preferences.blockedUsers.length}`}
                    onClick={() => setSubPage('blocked-users')}
                  />
                  <SettingsRow
                    icon={<Trash2 className="w-3.5 h-3.5 text-[#FF2E93]" />}
                    label="Delete Account"
                    detail="Permanent removal"
                    onClick={() => {
                      setShowDeleteConfirm(true);
                      setDeletePhrase('');
                      setDeleteError(null);
                      setSubPage('manage-account');
                    }}
                  />
                </div>
              </section>

              {/* 2. Preferences Section */}
              <section className="space-y-1.5">
                <h2 className="px-1 text-[11px] font-semibold text-[#6B7280]">
                  Preferences
                </h2>
                <div className="rounded-xl bg-[#FFF5F9] border border-[#F3E8EE] divide-y divide-[#F3E8EE] overflow-hidden">
                  <SettingsRow
                    icon={<Globe className="w-3.5 h-3.5 text-[#FF2E93]" />}
                    label="App language"
                    detail={preferences.language}
                    onClick={() => setSubPage('language')}
                  />

                  {/* Add default ending toggle */}
                  <div className="px-3 min-h-[38px] py-1.5 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-6 h-6 rounded-md bg-[#FFE4F1] flex items-center justify-center text-[#EC4899] shrink-0">
                        <Info className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#111827]">
                          Add default ending
                        </div>
                        <div className="text-[10px] text-[#6B7280] leading-tight">
                          Append a 2s Voomcut end card on new video timelines
                        </div>
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={preferences.addDefaultEnding}
                      label="Add default ending"
                      onChange={(checked) => {
                        void onUpdatePreferences({
                          ...preferences,
                          addDefaultEnding: checked,
                        });
                        showToast(
                          checked
                            ? 'Default Voomcut ending enabled'
                            : 'Default ending disabled'
                        );
                      }}
                    />
                  </div>

                  <SettingsRow
                    icon={<CloudUpload className="w-3.5 h-3.5 text-[#FF2E93]" />}
                    label="Auto upload"
                    detail={preferences.autoUploadCloud ? 'On' : 'Off'}
                    onClick={() => setSubPage('auto-upload')}
                  />

                  <SettingsRow
                    icon={<ShieldCheck className="w-3.5 h-3.5 text-[#FF2E93]" />}
                    label="Device permissions"
                    detail={
                      permSnapshot
                        ? `${
                            [
                              permSnapshot.photosVideos,
                              permSnapshot.microphone,
                              permSnapshot.camera,
                            ].filter((s) => s === 'granted').length
                          }/3 Allowed`
                        : 'Manage'
                    }
                    onClick={() => setShowPermModal(true)}
                  />
                </div>
              </section>

              {/* 3. Feedback & About Section */}
              <section className="space-y-1.5">
                <h2 className="px-1 text-[11px] font-semibold text-[#6B7280]">
                  Feedback &amp; About
                </h2>
                <div className="rounded-xl bg-[#FFF5F9] border border-[#F3E8EE] divide-y divide-[#F3E8EE] overflow-hidden">
                  <SettingsRow
                    icon={<MessageSquare className="w-3.5 h-3.5 text-[#EC4899]" />}
                    label="Support / Message Voomcut"
                    onClick={() =>
                      onOpenSupportChat
                        ? onOpenSupportChat()
                        : setSubPage('help-center')
                    }
                  />
                  <SettingsRow
                    icon={<HelpCircle className="w-3.5 h-3.5 text-[#FF2E93]" />}
                    label="Help Center"
                    onClick={() => setSubPage('help-center')}
                  />
                  <SettingsRow
                    icon={<ShieldCheck className="w-3.5 h-3.5 text-[#EC4899]" />}
                    label="Trust Center"
                    onClick={() => setSubPage('trust-center')}
                  />
                  <SettingsRow
                    icon={<BookOpen className="w-3.5 h-3.5 text-[#FF2E93]" />}
                    label="Privacy Policy"
                    onClick={() => setSubPage('privacy-policy')}
                  />
                  <SettingsRow
                    icon={<BookOpen className="w-3.5 h-3.5 text-[#6B7280]" />}
                    label="Terms of Service"
                    onClick={() => setSubPage('terms-of-service')}
                  />
                  <SettingsRow
                    icon={<Code2 className="w-3.5 h-3.5 text-[#6B7280]" />}
                    label="Open Source Software Notice"
                    onClick={() => setSubPage('oss-notice')}
                  />
                  <button
                    type="button"
                    disabled={clearingCache}
                    onClick={() => void handleClearCache()}
                    className="w-full px-3 min-h-[38px] py-1.5 flex items-center justify-between gap-2.5 text-left hover:bg-[#FFE4F1]/60 transition-colors cursor-pointer touch-manipulation"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-6 h-6 rounded-md bg-[#FFE4F1] flex items-center justify-center text-[#FF2E93] shrink-0">
                        <Trash2 className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-medium text-[#111827]">
                        Clear cache
                      </span>
                    </div>
                    <span className="font-mono-tabular text-[11px] font-medium text-[#6B7280] shrink-0">
                      {clearingCache ? 'Clearing...' : formattedCacheSize}
                    </span>
                  </button>
                  <div className="px-3 min-h-[38px] py-1.5 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-md bg-[#FFE4F1] flex items-center justify-center text-[#6B7280] shrink-0">
                        <Info className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-medium text-[#111827]">
                        Version
                      </span>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-[#6B7280]">
                      1.0.0
                    </span>
                  </div>
                </div>
              </section>

              {/* 4. Bottom Account Controls & Footer */}
              <section className="space-y-1.5 pt-1">
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="w-full h-9 rounded-xl bg-[#FFF5F9] border border-[#F3E8EE] hover:border-[#FF2E93]/55 text-xs font-semibold text-[#111827] flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
                >
                  <UserPlus className="w-3.5 h-3.5 text-[#FF2E93]" />
                  <span>Switch account</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void onSignOut().then(() => onBack());
                  }}
                  className="w-full h-9 rounded-xl bg-[#FFF5F9] border border-[#F3E8EE] hover:border-[#FF2E93]/55 text-xs font-semibold text-[#FF2E93] flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign out</span>
                </button>
              </section>

              <footer className="pt-1 text-center text-[11px] text-[#6B7280]">
                Voomcut version: 1.0.0
              </footer>
            </>
          )}

          {/* Manage Account Sub-page */}
          {subPage === 'manage-account' && (
            <div className="space-y-5">
              <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] p-4 space-y-2">
                <div className="text-xs font-medium text-[#6B7280]">
                  Account Email
                </div>
                <div className="text-sm font-semibold text-[#111827]">
                  {authUser?.email || 'Guest local workspace (not signed in)'}
                </div>
                {!authUser && (
                  <button
                    type="button"
                    onClick={onOpenAuthModal}
                    className="mt-2 voomcut-gradient text-white text-xs font-semibold px-4 py-2 rounded-xl cursor-pointer"
                  >
                    Sign in or Create Account
                  </button>
                )}
              </div>

              {authUser && (
                <form
                  onSubmit={(e) => void handlePasswordSubmit(e)}
                  className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] p-4 space-y-3"
                >
                  <h2 className="text-sm font-semibold text-[#111827]">
                    Change Password
                  </h2>
                  <div className="space-y-1.5">
                    <label className="block text-xs text-[#6B7280]">
                      New Password
                    </label>
                    <input
                      type="password"
                      minLength={6}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full h-10 px-3 rounded-xl bg-white border border-[#F3E8EE] text-xs text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#FF2E93]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs text-[#6B7280]">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      minLength={6}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat new password"
                      className="w-full h-10 px-3 rounded-xl bg-white border border-[#F3E8EE] text-xs text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#FF2E93]"
                    />
                  </div>
                  {passwordError && (
                    <p className="text-xs text-[#FF2E93]">{passwordError}</p>
                  )}
                  {passwordStatus && (
                    <p className="text-xs text-[#FF2E93]">{passwordStatus}</p>
                  )}
                  <button
                    type="submit"
                    disabled={passwordBusy}
                    className="voomcut-gradient text-white text-xs font-semibold px-4 py-2.5 rounded-xl cursor-pointer disabled:opacity-50"
                  >
                    {passwordBusy ? 'Updating...' : 'Update Password'}
                  </button>
                </form>
              )}

              {/* App Store / Play Store compliant Delete Account flow */}
              <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-[#FF2E93] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h2 className="text-sm font-semibold text-[#111827]">
                      Delete Account &amp; Data
                    </h2>
                    <p className="text-xs text-[#6B7280] leading-relaxed">
                      Permanently deletes your Voomcut profile, cloud projects,
                      published templates, and local workspace data. This action
                      cannot be undone.
                    </p>
                  </div>
                </div>

                {!showDeleteConfirm ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDeletePhrase('');
                      setDeleteError(null);
                      setShowDeleteConfirm(true);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-[#FFE4F1] border border-[#FF2E93]/45 text-xs font-semibold text-[#FF2E93] hover:bg-[#F3E8EE]/70 cursor-pointer"
                  >
                    Delete Account
                  </button>
                ) : (
                  <div className="space-y-3 pt-2 border-t border-[#F3E8EE]">
                    <label className="block text-xs text-[#111827]">
                      Type <span className="font-mono-tabular font-bold">DELETE</span>{' '}
                      to confirm permanent removal:
                    </label>
                    <input
                      type="text"
                      value={deletePhrase}
                      onChange={(e) => setDeletePhrase(e.target.value)}
                      placeholder="DELETE"
                      className="w-full h-10 px-3 rounded-xl bg-white border border-[#FF2E93]/50 text-xs text-[#111827] placeholder-[#9CA3AF] focus:outline-none"
                    />
                    {deleteError && (
                      <p className="text-xs text-[#FF2E93]">{deleteError}</p>
                    )}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowDeleteConfirm(false)}
                        className="px-4 py-2 rounded-xl bg-white border border-[#F3E8EE] text-xs font-medium text-[#6B7280] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={deleteBusy}
                        onClick={() => void handleConfirmDeleteAccount()}
                        className="px-4 py-2 rounded-xl bg-[#FF2E93] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {deleteBusy ? 'Deleting...' : 'Confirm Permanent Delete'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Privacy Sub-page (Standard Creator Privacy Controls) */}
          {subPage === 'privacy' && (
            <div className="space-y-4">
              {/* 1. Account Privacy */}
              <section className="space-y-2">
                <h2 className="px-1 text-xs font-semibold text-[#6B7280]">
                  Account privacy
                </h2>
                <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] divide-y divide-[#F3E8EE] overflow-hidden">
                  <PrivacyToggleRow
                    icon={<Lock className="w-4 h-4 text-[#FF2E93]" />}
                    title="Private account"
                    description="Only approved followers can view your published templates. Your analytics, drafts, and settings stay private."
                    checked={privacy.privateAccount}
                    onChange={(checked) =>
                      updatePrivacy(
                        {privateAccount: checked},
                        checked
                          ? 'Private account enabled'
                          : 'Account set to public'
                      )
                    }
                  />
                  <PrivacyToggleRow
                    icon={<Globe className="w-4 h-4 text-[#EC4899]" />}
                    title="Show in Templates discovery"
                    description="Allow your public templates to appear in search and the Templates feed."
                    checked={privacy.allowDiscoveryInFeed}
                    onChange={(checked) =>
                      updatePrivacy(
                        {allowDiscoveryInFeed: checked},
                        checked
                          ? 'Discovery enabled'
                          : 'Hidden from public discovery'
                      )
                    }
                  />
                  <PrivacyToggleRow
                    icon={<ShieldCheck className="w-4 h-4 text-[#FF2E93]" />}
                    title="Show creator level badge"
                    description="Display your Lv. tier sign beside your @handle on your public profile."
                    checked={privacy.showCreatorLevelBadge}
                    onChange={(checked) =>
                      updatePrivacy(
                        {showCreatorLevelBadge: checked},
                        checked ? 'Level badge visible' : 'Level badge hidden'
                      )
                    }
                  />
                  <PrivacyToggleRow
                    icon={<EyeOff className="w-4 h-4 text-[#6B7280]" />}
                    title="Hide activity status"
                    description="Keep your last-active and sync timestamps hidden from other creators."
                    checked={privacy.hideActivityStatus}
                    onChange={(checked) =>
                      updatePrivacy(
                        {hideActivityStatus: checked},
                        checked
                          ? 'Activity status hidden'
                          : 'Activity status visible'
                      )
                    }
                  />
                </div>
              </section>

              {/* 2. Profile Visibility */}
              <section className="space-y-2">
                <h2 className="px-1 text-xs font-semibold text-[#6B7280]">
                  Profile visibility
                </h2>
                <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] divide-y divide-[#F3E8EE] overflow-hidden">
                  <PrivacyToggleRow
                    icon={<Users className="w-4 h-4 text-[#FF2E93]" />}
                    title="Public Likes count"
                    description="Show total likes received on your public profile and share card."
                    checked={privacy.showLikesOnProfile}
                    onChange={(checked) =>
                      updatePrivacy(
                        {showLikesOnProfile: checked},
                        checked ? 'Likes count visible' : 'Likes count hidden'
                      )
                    }
                  />
                  <PrivacyToggleRow
                    icon={<Users className="w-4 h-4 text-[#EC4899]" />}
                    title="Show Following count"
                    description="When off, only you can see how many creators you follow."
                    checked={privacy.showFollowingList}
                    onChange={(checked) =>
                      updatePrivacy(
                        {showFollowingList: checked},
                        checked
                          ? 'Following count visible'
                          : 'Following list kept private'
                      )
                    }
                  />
                  <PrivacyToggleRow
                    icon={<BookOpen className="w-4 h-4 text-[#6B7280]" />}
                    title="Public Favorites tab"
                    description="Off by default. Bookmarked templates remain visible only to you."
                    checked={privacy.showFavoritesOnProfile}
                    onChange={(checked) =>
                      updatePrivacy(
                        {showFavoritesOnProfile: checked},
                        checked
                          ? 'Favorites visibility enabled'
                          : 'Favorites kept private'
                      )
                    }
                  />
                  <PrivacyToggleRow
                    icon={<Globe className="w-4 h-4 text-[#FF2E93]" />}
                    title="Allow Profile Share Card"
                    description="Let visitors generate and share a QR card linking to your public profile."
                    checked={privacy.allowProfileShareCard}
                    onChange={(checked) =>
                      updatePrivacy(
                        {allowProfileShareCard: checked},
                        checked
                          ? 'Share Card allowed'
                          : 'Share Card disabled for visitors'
                      )
                    }
                  />
                </div>
              </section>

              {/* 3. Interactions & Templates */}
              <section className="space-y-2">
                <h2 className="px-1 text-xs font-semibold text-[#6B7280]">
                  Interactions &amp; templates
                </h2>
                <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] divide-y divide-[#F3E8EE] overflow-hidden">
                  <div className="px-3.5 py-3 space-y-2.5">
                    <div className="flex items-start gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-[#FFE4F1] flex items-center justify-center text-[#FF2E93] shrink-0 mt-0.5">
                        <MessageCircle className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] sm:text-sm font-medium text-[#111827]">
                          Who can comment on your templates
                        </div>
                        <div className="text-[11px] text-[#6B7280]">
                          Control who can leave comments on templates you publish
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 pl-9">
                      {(
                        [
                          {id: 'everyone', label: 'Everyone'},
                          {id: 'followers', label: 'Followers'},
                          {id: 'nobody', label: 'No one'},
                        ] as {id: CommentPermission; label: string}[]
                      ).map((opt) => {
                        const active = privacy.allowTemplateComments === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              updatePrivacy(
                                {allowTemplateComments: opt.id},
                                `Comments set to ${opt.label}`
                              )
                            }
                            className={`h-7 rounded-lg text-[10.5px] font-semibold transition-all cursor-pointer touch-manipulation ${
                              active
                                ? 'voomcut-gradient text-white shadow-xs'
                                : 'bg-white border border-[#F3E8EE] text-[#6B7280] hover:border-[#FF2E93]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <PrivacyToggleRow
                    icon={<RefreshCw className="w-4 h-4 text-[#EC4899]" />}
                    title="Allow template remixes"
                    description="Let other users open and edit your published templates."
                    checked={privacy.allowTemplateRemixes}
                    onChange={(checked) =>
                      updatePrivacy(
                        {allowTemplateRemixes: checked},
                        checked
                          ? 'Template remixes enabled'
                          : 'Template remixes disabled'
                      )
                    }
                  />

                  <SettingsRow
                    icon={<Ban className="w-4 h-4 text-[#6B7280]" />}
                    label="Blocked users"
                    detail={`${preferences.blockedUsers.length}`}
                    onClick={() => setSubPage('blocked-users')}
                  />
                </div>
              </section>

              {/* 4. Always Private Creator Protection Card */}
              <section className="rounded-2xl bg-white border border-[#F3E8EE] p-4 space-y-2.5 shadow-[0_3px_12px_rgba(255,30,138,0.06)]">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-[#FFE4F1] flex items-center justify-center text-[#FF2E93] shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-[13px] font-bold text-[#111827] leading-tight">
                      Always private to you
                    </h3>
                    <p className="text-[11px] text-[#6B7280]">
                      These areas are permanently locked and never shown to visitors
                    </p>
                  </div>
                </div>
                <ul className="space-y-1.5 text-xs text-[#6B7280] pl-1">
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
                    <span>Analytics, 30-day views, template uses &amp; rewards</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
                    <span>Settings, account email, password &amp; permissions</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
                    <span>Draft projects, Inspiration notes &amp; notifications</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
                    <span>Your Following list, saved Favorites &amp; blocked users</span>
                  </li>
                </ul>
              </section>
            </div>
          )}

          {/* Blocked Users Sub-page */}
          {subPage === 'blocked-users' && (
            <div className="space-y-4">
              <form
                onSubmit={(e) => void handleBlockCreator(e)}
                className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] p-4 flex items-center gap-2"
              >
                <input
                  type="text"
                  enterKeyHint="send"
                  autoComplete="off"
                  value={blockInput}
                  onChange={(e) => setBlockInput(e.target.value)}
                  placeholder="Block creator by @username..."
                  className="flex-1 h-10 px-3 rounded-xl bg-white border border-[#F3E8EE] text-xs text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#FF2E93]"
                />
                <button
                  type="submit"
                  disabled={!blockInput.trim()}
                  className="bg-[#FF2E93] hover:bg-[#EC4899] text-white text-xs font-semibold px-4 h-10 rounded-xl shrink-0 disabled:opacity-45 cursor-pointer"
                >
                  Block
                </button>
              </form>

              {preferences.blockedUsers.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#F3E8EE] bg-[#FFF5F9] p-6 text-center space-y-2">
                  <Users className="w-7 h-7 text-[#9CA3AF] mx-auto" />
                  <div className="text-sm font-semibold text-[#111827]">
                    No blocked creators
                  </div>
                  <p className="text-xs text-[#6B7280]">
                    Creators you block will appear here so you can review or unblock them anytime.
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] divide-y divide-[#F3E8EE]">
                  {preferences.blockedUsers.map((user) => (
                    <div
                      key={user.id}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#111827] truncate">
                          {user.displayName}
                        </div>
                        <div className="text-xs text-[#6B7280] truncate">
                          {user.handle}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleUnblockCreator(user.id)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#F3E8EE] hover:border-[#FF2E93] text-xs font-medium text-[#111827] shrink-0 cursor-pointer"
                      >
                        Unblock
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* App Language Picker Sub-page */}
          {subPage === 'language' && (
            <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] divide-y divide-[#F3E8EE] overflow-hidden">
              {APP_LANGUAGES.map((lang: AppLanguage) => {
                const selected = preferences.language === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => {
                      void onUpdatePreferences({...preferences, language: lang});
                      showToast(`App language set to ${lang}`);
                    }}
                    className="w-full px-3.5 min-h-[46px] py-2.5 flex items-center justify-between text-left hover:bg-[#FFE4F1]/60 transition-colors cursor-pointer touch-manipulation"
                  >
                    <span
                      className={`text-[13px] sm:text-sm font-medium ${selected ? 'text-[#111827] font-semibold' : 'text-[#6B7280]'}`}
                    >
                      {lang}
                    </span>
                    {selected && (
                      <span className="w-5 h-5 rounded-full voomcut-gradient flex items-center justify-center text-white">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Auto Upload Sub-page */}
          {subPage === 'auto-upload' && (
            <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] divide-y divide-[#F3E8EE] overflow-hidden">
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-[#111827]">
                    Auto-sync projects to Voomcut Cloud
                  </div>
                  <div className="text-xs text-[#6B7280] mt-0.5">
                    Automatically save project edits to your cloud library when signed in
                  </div>
                </div>
                <ToggleSwitch
                  checked={preferences.autoUploadCloud}
                  label="Auto-sync projects to Voomcut Cloud"
                  onChange={(checked) => {
                    void onUpdatePreferences({
                      ...preferences,
                      autoUploadCloud: checked,
                    });
                  }}
                />
              </div>

              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-[#111827]">
                    Sync over Wi-Fi only
                  </div>
                  <div className="text-xs text-[#6B7280] mt-0.5">
                    Pause background cloud uploads when on metered cellular networks
                  </div>
                </div>
                <ToggleSwitch
                  checked={preferences.syncWifiOnly}
                  label="Sync over Wi-Fi only"
                  onChange={(checked) => {
                    void onUpdatePreferences({
                      ...preferences,
                      syncWifiOnly: checked,
                    });
                  }}
                />
              </div>
            </div>
          )}

          {/* Help Center Sub-page */}
          {subPage === 'help-center' && (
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

          {/* Trust Center Sub-page */}
          {subPage === 'trust-center' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#111827]">
                  Voomcut Creator Safety &amp; Community Guidelines
                </h2>
                <p className="text-xs text-[#6B7280] leading-relaxed">
                  Voomcut is built for original visual storytellers, editors, and
                  photographers. Publish templates containing only media and audio
                  assets you created or hold rights to distribute.
                </p>
                <ul className="space-y-2 text-xs text-[#6B7280] list-disc pl-4">
                  <li>
                    Respect copyright, creator attribution, and music licensing across published templates.
                  </li>
                  <li>
                    Zero tolerance for harassment, impersonation, spam, or deceptive media.
                  </li>
                  <li>
                    Use Blocked Users in Settings anytime to hide content from unwanted accounts.
                  </li>
                </ul>
              </div>
            </div>
          )}

          {/* Privacy Policy Sub-page */}
          {subPage === 'privacy-policy' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#111827]">
                  Voomcut Privacy Policy
                </h2>
                <p className="text-xs text-[#6B7280] leading-relaxed">
                  Local media files, voiceover recordings, and timeline renders are
                  processed directly on your device inside your browser or mobile
                  app container.
                </p>
                <p className="text-xs text-[#6B7280] leading-relaxed">
                  Account credentials, creator profile fields, saved cloud projects,
                  and published templates are transmitted over encrypted HTTPS and
                  stored strictly to power Voomcut Cloud sync and creator tools.
                </p>
                <p className="text-xs text-[#6B7280] leading-relaxed">
                  You may permanently delete your account, profile, cloud projects,
                  published templates, and local workspace data at any time from
                  Settings → Delete Account.
                </p>
              </div>
            </div>
          )}

          {/* Terms of Service Sub-page */}
          {subPage === 'terms-of-service' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#111827]">
                  Voomcut Terms of Service
                </h2>
                <p className="text-xs text-[#6B7280] leading-relaxed">
                  You retain full ownership of all original videos, photos, audio,
                  and edited exports you create in Voomcut. Exporting to your
                  device adds zero external watermarks.
                </p>
                <p className="text-xs text-[#6B7280] leading-relaxed">
                  Only approved Voomcut Creators may publish reusable templates to
                  the Templates hub. By publishing a template, you grant Voomcut
                  users a license to remix that template structure while affirming
                  you hold rights to any included assets.
                </p>
                <p className="text-xs text-[#6B7280] leading-relaxed">
                  All VoomCut studio editing tools, standard exports, and template
                  publishing are currently available free with no subscription required.
                </p>
              </div>
            </div>
          )}

          {/* Combined Terms and Policies Sub-page (backwards compatibility) */}
          {subPage === 'terms-policies' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#111827]">
                  Voomcut Terms of Service
                </h2>
                <p className="text-xs text-[#6B7280] leading-relaxed">
                  You retain full ownership of the videos, photos, and timelines you
                  create in Voomcut. Publishing a template grants other Voomcut
                  creators permission to reuse the layout and timing structure.
                </p>
              </div>
              <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#111827]">
                  Voomcut Privacy Policy
                </h2>
                <p className="text-xs text-[#6B7280] leading-relaxed">
                  Local media files are processed on-device in your browser or native
                  container. Account credentials, profile preferences, and synced
                  cloud projects are stored securely with encrypted transport and can
                  be permanently deleted anytime under Manage Account.
                </p>
              </div>
            </div>
          )}

          {/* Open Source Software Notice Sub-page */}
          {subPage === 'oss-notice' && (
            <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] divide-y divide-[#F3E8EE]">
              {[
                {name: 'React & React DOM', license: 'MIT License'},
                {name: 'Vite & Vite Plugin PWA', license: 'MIT License'},
                {name: 'Tailwind CSS', license: 'MIT License'},
                {name: 'Lucide Icons', license: 'ISC License'},
                {name: 'Capacitor Core & Plugins', license: 'MIT License'},
                {name: 'Supabase JS Client', license: 'MIT License'},
                {name: 'Workbox', license: 'MIT License'},
              ].map((lib) => (
                <div
                  key={lib.name}
                  className="px-4 py-3.5 flex items-center justify-between gap-3"
                >
                  <span className="text-sm font-medium text-[#111827]">
                    {lib.name}
                  </span>
                  <span className="text-xs text-[#6B7280]">{lib.license}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {showPermModal && (
        <DevicePermissionModal
          title="Device Permissions"
          onClose={() => {
            setShowPermModal(false);
            void getDevicePermissionSnapshot().then(setPermSnapshot);
          }}
        />
      )}
    </div>
  );
}

export function HelpCenterContent({
  supportSubject,
  supportMessage,
  supportEmail,
  submitting,
  tickets,
  onChangeSubject,
  onChangeMessage,
  onChangeEmail,
  onSubmit,
}: {
  supportSubject: string;
  supportMessage: string;
  supportEmail: string;
  submitting: boolean;
  tickets: SupportTicket[];
  onChangeSubject: (val: string) => void;
  onChangeMessage: (val: string) => void;
  onChangeEmail: (val: string) => void;
  onSubmit: (e: FormEvent) => Promise<void>;
}) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const faqs = [
    {
      q: 'How do I export videos without losing timeline layers?',
      a: 'Tap Export inside the editor toolbar to render your video tracks, overlays, captions, and audio mix directly on-device.',
    },
    {
      q: 'How do I enable or remove the 2-second Voomcut end card?',
      a: 'Go to Settings → Preferences and toggle "Add default ending" ON or OFF for all new video projects.',
    },
    {
      q: 'How does Voomcut Cloud sync work across devices?',
      a: 'Sign in with your email and password in Profile, and keep "Auto-sync projects to Voomcut Cloud" enabled under Settings → Auto upload.',
    },
  ];

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] divide-y divide-[#F3E8EE] overflow-hidden">
        <div className="px-4 py-3 text-xs font-semibold text-[#6B7280]">
          Frequently Asked Questions
        </div>
        {faqs.map((faq, idx) => (
          <div key={faq.q} className="px-4 py-3">
            <button
              type="button"
              onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
              className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <span className="text-sm font-medium text-[#111827]">{faq.q}</span>
              <ChevronRight
                className={`w-4 h-4 text-[#6B7280] shrink-0 transition-transform ${
                  openFaq === idx ? 'rotate-90' : ''
                }`}
              />
            </button>
            {openFaq === idx && (
              <p className="mt-2 text-xs text-[#6B7280] leading-relaxed">
                {faq.a}
              </p>
            )}
          </div>
        ))}
      </div>

      <form
        onSubmit={(e) => void onSubmit(e)}
        className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] p-4 space-y-3"
      >
        <h2 className="text-sm font-semibold text-[#111827]">
          Contact Voomcut Support
        </h2>
        <div className="space-y-1">
          <label className="block text-xs text-[#6B7280]">Reply Email</label>
          <input
            type="email"
            value={supportEmail}
            onChange={(e) => onChangeEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full h-10 px-3 rounded-xl bg-white border border-[#F3E8EE] text-xs text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#FF2E93]"
          />
        </div>
        <div className="space-y-1">
          <label className="block text-xs text-[#6B7280]">Subject</label>
          <input
            type="text"
            required
            value={supportSubject}
            onChange={(e) => onChangeSubject(e.target.value)}
            placeholder="Describe your issue or question..."
            className="w-full h-10 px-3 rounded-xl bg-white border border-[#F3E8EE] text-xs text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#FF2E93]"
          />
        </div>
        <div className="space-y-1">
          <label className="block text-xs text-[#6B7280]">Message</label>
          <textarea
            rows={3}
            required
            enterKeyHint="send"
            autoComplete="off"
            value={supportMessage}
            onChange={(e) => onChangeMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void onSubmit(e);
              }
            }}
            placeholder="Share steps, device info, or template details..."
            className="w-full p-3 rounded-xl bg-white border border-[#F3E8EE] text-xs text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#FF2E93] resize-none"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="voomcut-gradient text-white text-xs font-semibold px-5 py-2.5 rounded-xl cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
        >
          {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
          <span>{submitting ? 'Sending...' : 'Submit Support Request'}</span>
        </button>
      </form>

      {tickets.length > 0 && (
        <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] divide-y divide-[#F3E8EE]">
          <div className="px-4 py-3 text-xs font-semibold text-[#6B7280]">
            Recent Requests
          </div>
          {tickets.map((t) => (
            <div key={t.id} className="px-4 py-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#111827] truncate">
                  {t.subject}
                </span>
                <span className="text-[11px] text-[#FF2E93] shrink-0">
                  {t.syncedToCloud ? 'Synced' : 'Saved'}
                </span>
              </div>
              <p className="text-xs text-[#6B7280] line-clamp-2">{t.message}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SettingsRow({
  icon,
  label,
  detail,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  detail?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full px-3 min-h-[38px] py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[#FFE4F1]/60 transition-colors cursor-pointer touch-manipulation"
    >
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-6 h-6 rounded-md bg-[#FFE4F1] flex items-center justify-center shrink-0">
          {icon}
        </div>
        <span className="text-xs font-medium text-[#111827] truncate">
          {label}
        </span>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {detail && (
          <span className="text-[11px] text-[#6B7280] max-w-[130px] truncate">
            {detail}
          </span>
        )}
        <ChevronRight className="w-3.5 h-3.5 text-[#6B7280]" />
      </div>
    </button>
  );
}

function ToggleSwitch({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative w-9 h-5 rounded-full transition-colors shrink-0 cursor-pointer touch-manipulation ${
        checked ? 'voomcut-gradient' : 'bg-[#F3E8EE]'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-150 ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

function PrivacyToggleRow({
  icon,
  title,
  description,
  checked,
  onChange,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="px-3 py-2 flex items-center justify-between gap-2.5">
      <div className="flex items-start gap-2 min-w-0">
        <div className="w-6 h-6 rounded-md bg-[#FFE4F1] flex items-center justify-center shrink-0 mt-0.5">
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-xs font-medium text-[#111827]">
            {title}
          </div>
          <div className="text-[10px] text-[#6B7280] leading-snug">
            {description}
          </div>
        </div>
      </div>
      <ToggleSwitch checked={checked} label={title} onChange={onChange} />
    </div>
  );
}
