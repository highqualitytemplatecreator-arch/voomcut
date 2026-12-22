import {useEffect, useRef, useState, type FormEvent} from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Keyboard,
  Loader2,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CreatorProfile,
  ProfileGender,
  ProfileSocialLinks,
  SocialPlatformId,
} from '../types/editor';
import {
  formatGenderLabel,
  normalizeSocialInput,
  SOCIAL_PLATFORM_META,
} from '../utils/socialLinks';
import {
  uploadProfileAvatarBlob,
  uploadTemplateMediaBlob,
} from '../utils/supabaseData';
import {
  ProfileImageCropModal,
  type ProfileCropMode,
} from './ProfileImageCropModal';
import {
  QUICK_REACTIONS,
  RichExpressionTray,
} from './RichExpressionTray';
import {SocialPlatformIcon} from './SocialLinkBadges';
import {UnifiedMediaPicker} from './UnifiedMediaPicker';
import {useVisualViewport} from '../utils/useVisualViewport';

interface EditProfileScreenProps {
  authUserId?: string | null;
  profile: CreatorProfile;
  coverUrl?: string | null;
  profileHydrated?: boolean;
  onBack: () => void;
  onUpdateProfile: (
    next: CreatorProfile
  ) => Promise<void | {syncedToCloud?: boolean}>;
  onUpdateCoverUrl?: (nextCoverUrl: string) => Promise<void> | void;
}

type FieldModal =
  | {type: 'nickname'}
  | {type: 'handle'}
  | {type: 'gender'}
  | {type: 'bio'}
  | {type: 'link'; platform: Extract<SocialPlatformId, 'prelisco'>}
  | null;

const EDIT_LINK_PLATFORMS: readonly Extract<SocialPlatformId, 'prelisco'>[] = [
  'prelisco',
];

const FRIENDLY_NET_ERR = 'network unstable please try again later';

export function EditProfileScreen({
  authUserId,
  profile,
  coverUrl,
  profileHydrated = true,
  onBack,
  onUpdateProfile,
  onUpdateCoverUrl,
}: EditProfileScreenProps) {
  const [activeModal, setActiveModal] = useState<FieldModal>(null);
  const [fieldValue, setFieldValue] = useState('');
  const [genderDraft, setGenderDraft] = useState<ProfileGender>(
    profile.gender ?? 'unspecified'
  );
  const [displayToggleDraft, setDisplayToggleDraft] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveBadge, setSaveBadge] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [toast, setToast] = useState<{text: string; tone: 'ok' | 'err'} | null>(
    null
  );
  const [bioEmojiOpen, setBioEmojiOpen] = useState(false);
  const bioTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const modalVp = useVisualViewport(Boolean(activeModal));

  // Avatar & Cover Picker + Crop modal
  const [pickerMode, setPickerMode] = useState<ProfileCropMode | null>(null);
  const [cropTarget, setCropTarget] = useState<{
    mode: ProfileCropMode;
    src: string;
  } | null>(null);
  const [mediaBusy, setMediaBusy] = useState<ProfileCropMode | null>(null);

  useEffect(() => {
    return () => {
      if (cropTarget?.src?.startsWith('blob:')) {
        URL.revokeObjectURL(cropTarget.src);
      }
    };
  }, [cropTarget]);

  const showToast = (text: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({text, tone});
    window.setTimeout(() => setToast(null), 2600);
  };

  const pulseSaved = () => {
    setSaveBadge('saved');
    window.setTimeout(() => setSaveBadge('idle'), 1800);
  };

  const openFieldModal = (modal: Exclude<FieldModal, null>) => {
    if (!profileHydrated) return;
    setFieldError(null);
    if (modal.type === 'nickname') {
      setFieldValue(profile.displayName || '');
    } else if (modal.type === 'handle') {
      setFieldValue((profile.handle || '').replace(/^@+/, ''));
    } else if (modal.type === 'gender') {
      setGenderDraft(profile.gender ?? 'unspecified');
    } else if (modal.type === 'bio') {
      setFieldValue(profile.bio || '');
    } else if (modal.type === 'link') {
      const existing = profile.socialLinks?.[modal.platform];
      setFieldValue(existing?.url || existing?.handle || '');
      setDisplayToggleDraft(existing?.displayOnProfile ?? true);
    }
    setBioEmojiOpen(false);
    setActiveModal(modal);
  };

  const handleSaveField = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeModal || !profileHydrated) return;
    setSaving(true);
    setSaveBadge('saving');
    setFieldError(null);

    try {
      const nextProfile: CreatorProfile = {...profile};

      if (activeModal.type === 'nickname') {
        const cleaned = fieldValue.trim();
        if (!cleaned) {
          setFieldError('Please enter a nickname.');
          setSaving(false);
          setSaveBadge('idle');
          return;
        }
        nextProfile.displayName = cleaned.slice(0, 40);
      } else if (activeModal.type === 'handle') {
        const clean = fieldValue
          .trim()
          .replace(/^@+/, '')
          .toLowerCase()
          .replace(/[^a-z0-9_.]/g, '');
        if (clean.length < 2) {
          setFieldError('VoomCut ID must be at least 2 characters.');
          setSaving(false);
          setSaveBadge('idle');
          return;
        }
        nextProfile.handle = `@${clean.slice(0, 28)}`;
      } else if (activeModal.type === 'gender') {
        nextProfile.gender = genderDraft;
      } else if (activeModal.type === 'bio') {
        nextProfile.bio = fieldValue.trim().slice(0, 160);
      } else if (activeModal.type === 'link') {
        const nextLinks: ProfileSocialLinks = {...(profile.socialLinks ?? {})};
        if (!fieldValue.trim()) {
          delete nextLinks[activeModal.platform];
        } else {
          const parsed = normalizeSocialInput(activeModal.platform, fieldValue);
          if (!parsed) {
            setFieldError('Please enter a valid profile link or username.');
            setSaving(false);
            setSaveBadge('idle');
            return;
          }
          nextLinks[activeModal.platform] = {
            handle: parsed.handle,
            url: parsed.url,
            displayOnProfile: displayToggleDraft,
            linkedAt: Date.now(),
          };
        }
        nextProfile.socialLinks =
          Object.keys(nextLinks).length > 0 ? nextLinks : undefined;
      }

      const res = await onUpdateProfile(nextProfile);
      const synced =
        res && typeof res === 'object' && 'syncedToCloud' in res
          ? Boolean(res.syncedToCloud)
          : true;
      setActiveModal(null);
      if (synced || !authUserId) {
        pulseSaved();
        showToast('Saved');
      } else {
        setSaveBadge('idle');
        showToast(FRIENDLY_NET_ERR, 'err');
      }
    } catch {
      setSaveBadge('idle');
      setFieldError(FRIENDLY_NET_ERR);
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoPicked = (files: File[]) => {
    const mode = pickerMode;
    setPickerMode(null);
    const file = files[0];
    if (!file || !mode) return;
    if (cropTarget?.src?.startsWith('blob:')) {
      URL.revokeObjectURL(cropTarget.src);
    }
    const objUrl = URL.createObjectURL(file);
    setCropTarget({mode, src: objUrl});
  };

  const handleConfirmCroppedImage = async ({
    blob,
    dataUrl,
  }: {
    blob: Blob;
    dataUrl: string;
  }) => {
    const active = cropTarget;
    if (!active) return;
    setCropTarget(null);
    setMediaBusy(active.mode);
    setSaveBadge('saving');
    try {
      let finalUrl: string | null = null;
      if (active.mode === 'avatar') {
        if (authUserId) {
          finalUrl = await uploadProfileAvatarBlob(authUserId, blob, 'jpg');
        }
        // Only persist permanent Supabase Storage URL or compact dataUrl fallback (never blob:)
        const resolved =
          finalUrl || (!dataUrl.startsWith('blob:') ? dataUrl : '');
        if (!resolved) {
          setSaveBadge('idle');
          showToast(FRIENDLY_NET_ERR, 'err');
          return;
        }
        const res = await onUpdateProfile({...profile, avatarUrl: resolved});
        const synced =
          res && typeof res === 'object' && 'syncedToCloud' in res
            ? Boolean(res.syncedToCloud)
            : true;
        if (authUserId && (!finalUrl || !synced)) {
          setSaveBadge('idle');
          showToast(FRIENDLY_NET_ERR, 'err');
        } else {
          pulseSaved();
          showToast('Profile picture updated.');
        }
      } else {
        if (authUserId) {
          const safeId = authUserId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
          finalUrl = await uploadTemplateMediaBlob(
            `covers/${safeId}-${Date.now()}.jpg`,
            blob,
            blob.type || 'image/jpeg'
          );
        }
        const resolved =
          finalUrl || (!dataUrl.startsWith('blob:') ? dataUrl : '');
        if (!resolved) {
          setSaveBadge('idle');
          showToast(FRIENDLY_NET_ERR, 'err');
          return;
        }
        if (onUpdateCoverUrl) {
          await onUpdateCoverUrl(resolved);
        }
        const res = await onUpdateProfile({...profile, coverUrl: resolved});
        const synced =
          res && typeof res === 'object' && 'syncedToCloud' in res
            ? Boolean(res.syncedToCloud)
            : true;
        if (authUserId && (!finalUrl || !synced)) {
          setSaveBadge('idle');
          showToast(FRIENDLY_NET_ERR, 'err');
        } else {
          pulseSaved();
          showToast('Cover photo updated.');
        }
      }
    } catch {
      setSaveBadge('idle');
      showToast(FRIENDLY_NET_ERR, 'err');
    } finally {
      if (active.src.startsWith('blob:')) {
        URL.revokeObjectURL(active.src);
      }
      setMediaBusy(null);
    }
  };

  const handleRemoveCover = async () => {
    setMediaBusy('cover');
    setSaveBadge('saving');
    try {
      if (onUpdateCoverUrl) {
        await onUpdateCoverUrl('');
      }
      await onUpdateProfile({...profile, coverUrl: undefined});
      pulseSaved();
      showToast('Cover photo removed.');
    } catch {
      setSaveBadge('idle');
      showToast(FRIENDLY_NET_ERR, 'err');
    } finally {
      setMediaBusy(null);
    }
  };

  const socialLinks = profile.socialLinks ?? {};
  const cleanHandle = profile.handle?.startsWith('@')
    ? profile.handle
    : `@${profile.handle || 'voomcut.creator'}`;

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
          Edit profile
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

      {/* Scrollable Content */}
      <main className="flex-1 min-h-0 overflow-y-auto px-4 py-5 pb-[calc(24px+env(safe-area-inset-bottom,0px))]">
        <div className="max-w-lg mx-auto space-y-6">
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
              <span>Loading your profile...</span>
            </div>
          )}

          {/* Cover Preview + Overlapping Circular Avatar */}
          <div className="space-y-3">
            <div className="relative rounded-2xl overflow-hidden bg-[#FFF5F9] border border-[#F3E8EE] h-28 sm:h-32">
              {coverUrl ? (
                <img
                  src={coverUrl}
                  alt="Cover photo"
                  className="w-full h-full object-cover object-center"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#FF2E93]/18 via-[#FFF5F9] to-[#EC4899]/20 flex items-center justify-center">
                  <span className="text-[11px] font-medium text-[#6B7280]">
                    Add a cover photo
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={() => setPickerMode('cover')}
                disabled={mediaBusy === 'cover'}
                className="absolute bottom-2 right-2 h-7 px-2.5 rounded-full bg-[#FFFFFF]/95 backdrop-blur-md border border-[#F3E8EE] text-[10.5px] font-semibold text-[#111827] flex items-center gap-1.5 cursor-pointer hover:border-[#FF2E93]/50 active:scale-95 transition shadow-sm"
              >
                {mediaBusy === 'cover' ? (
                  <Loader2 className="w-3 h-3 animate-spin text-[#FF2E93]" />
                ) : (
                  <ImageIcon className="w-3 h-3 text-[#FF2E93]" />
                )}
                <span>{coverUrl ? 'Edit cover' : 'Add cover'}</span>
              </button>
            </div>

            <div className="flex flex-col items-center gap-1.5 -mt-12 relative z-10">
              <button
                type="button"
                onClick={() => setPickerMode('avatar')}
                disabled={mediaBusy === 'avatar'}
                className="relative w-20 h-20 rounded-full p-[2.5px] bg-gradient-to-br from-[#FF2E93] to-[#EC4899] shadow-lg shadow-[#FF2E93]/20 cursor-pointer active:scale-95 transition"
              >
                <div className="w-full h-full rounded-full overflow-hidden bg-[#FFF5F9] flex items-center justify-center">
                  {profile.avatarUrl ? (
                    <img
                      src={profile.avatarUrl}
                      alt={profile.displayName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xl font-extrabold text-[#FF2E93]">
                      {(profile.displayName || 'VC').slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <span className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-[#FF2E93] border-2 border-[#FFFFFF] flex items-center justify-center text-white shadow">
                  {mediaBusy === 'avatar' ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Camera className="w-3 h-3" />
                  )}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPickerMode('avatar')}
                className="text-[11px] font-semibold text-[#FF2E93] hover:text-[#EC4899] transition cursor-pointer"
              >
                Change photo
              </button>
            </div>
          </div>

          {/* Profile Info Rows */}
          <section className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] overflow-hidden divide-y divide-[#F3E8EE]">
            <ProfileEditRow
              label="Nickname"
              value={profile.displayName || 'Add nickname'}
              disabled={!profileHydrated}
              onClick={() => openFieldModal({type: 'nickname'})}
            />
            <ProfileEditRow
              label="VoomCut ID"
              value={cleanHandle}
              disabled={!profileHydrated}
              onClick={() => openFieldModal({type: 'handle'})}
            />
            <ProfileEditRow
              label="Gender"
              value={formatGenderLabel(profile.gender)}
              disabled={!profileHydrated}
              onClick={() => openFieldModal({type: 'gender'})}
            />
            <ProfileEditRow
              label="Bio"
              value={profile.bio?.trim() || 'Add a short bio'}
              muted={!profile.bio?.trim()}
              disabled={!profileHydrated}
              onClick={() => openFieldModal({type: 'bio'})}
            />
          </section>

          {/* Links Section */}
          <section className="space-y-1.5">
            <h2 className="px-1 text-[11px] font-semibold text-[#6B7280]">
              Links
            </h2>
            <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] overflow-hidden divide-y divide-[#F3E8EE]">
              {EDIT_LINK_PLATFORMS.map((platform) => {
                const entry = socialLinks[platform];
                const meta = SOCIAL_PLATFORM_META[platform];
                return (
                  <button
                    key={platform}
                    type="button"
                    disabled={!profileHydrated}
                    onClick={() => openFieldModal({type: 'link', platform})}
                    className="w-full px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-[#FFFFFF]/70 transition cursor-pointer text-left disabled:opacity-60"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <SocialPlatformIcon platform={platform} size={22} />
                      <span className="text-xs font-semibold text-[#111827]">
                        {meta.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`text-xs truncate max-w-[170px] ${
                          entry ? 'text-[#111827] font-medium' : 'text-[#6B7280]'
                        }`}
                      >
                        {entry ? entry.handle : 'Add'}
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#6B7280]/70 shrink-0" />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Bottom Profile & Cover Photo Controls */}
          <section className="space-y-1.5 pb-4">
            <h2 className="px-1 text-[11px] font-semibold text-[#6B7280]">
              Profile &amp; cover media
            </h2>
            <div className="rounded-2xl bg-[#FFF5F9] border border-[#F3E8EE] overflow-hidden divide-y divide-[#F3E8EE]">
              <button
                type="button"
                onClick={() => setPickerMode('avatar')}
                disabled={mediaBusy === 'avatar'}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-[#FFFFFF]/70 transition cursor-pointer text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Camera className="w-4 h-4 text-[#FF2E93] shrink-0" />
                  <span className="text-xs font-semibold text-[#111827]">
                    Change profile picture
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-[#6B7280]/70 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setPickerMode('cover')}
                disabled={mediaBusy === 'cover'}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-[#FFFFFF]/70 transition cursor-pointer text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ImageIcon className="w-4 h-4 text-[#EC4899] shrink-0" />
                  <span className="text-xs font-semibold text-[#111827]">
                    Change cover photo
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-[#6B7280]/70 shrink-0" />
              </button>

              {coverUrl && (
                <button
                  type="button"
                  onClick={() => void handleRemoveCover()}
                  disabled={mediaBusy === 'cover'}
                  className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-[#FF2E93]/[0.06] transition cursor-pointer text-left text-xs font-semibold text-[#FF2E93]"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Remove cover photo</span>
                </button>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* Media Picker for Avatar or Cover Photo */}
      {pickerMode && (
        <UnifiedMediaPicker
          title={
            pickerMode === 'cover'
              ? 'Choose cover photo'
              : 'Choose profile picture'
          }
          multiple={false}
          allowedKinds="photo"
          initialTab="photos"
          confirmLabel="Next"
          showStockLibrary={false}
          onConfirmFiles={handlePhotoPicked}
          onClose={() => setPickerMode(null)}
        />
      )}

      {/* Interactive Zoom & Drag Crop Modal for Profile Picture & Cover Photo */}
      {cropTarget && (
        <ProfileImageCropModal
          mode={cropTarget.mode}
          imageSrc={cropTarget.src}
          onCancel={() => {
            if (cropTarget.src.startsWith('blob:')) {
              URL.revokeObjectURL(cropTarget.src);
            }
            setCropTarget(null);
          }}
          onConfirm={(res) => void handleConfirmCroppedImage(res)}
        />
      )}

      {/* Inline Editor Modal (Pink & White) */}
      {activeModal && (
        <div
          className="fixed inset-x-0 z-[60] bg-[#111827]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          style={
            modalVp
              ? {top: `${modalVp.offsetTop}px`, height: `${modalVp.height}px`}
              : {top: 0, bottom: 0}
          }
          onClick={() => setActiveModal(null)}
          role="dialog"
          aria-modal="true"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleSaveField(e)}
            className={`w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#FFFFFF] border border-[#F3E8EE] shadow-2xl overflow-hidden max-h-[95%] overflow-y-auto ${
              modalVp?.keyboardOpen ? 'pb-0' : 'pb-[env(safe-area-inset-bottom,0px)]'
            }`}
          >
            <div className="px-4 py-3 border-b border-[#F3E8EE] bg-[#FFF5F9] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#111827]">
                {activeModal.type === 'nickname' && 'Nickname'}
                {activeModal.type === 'handle' && 'VoomCut ID'}
                {activeModal.type === 'gender' && 'Gender'}
                {activeModal.type === 'bio' && 'Bio'}
                {activeModal.type === 'link' &&
                  SOCIAL_PLATFORM_META[activeModal.platform].label}
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Close"
                className="w-8 h-8 rounded-full bg-[#FFFFFF] border border-[#F3E8EE] flex items-center justify-center text-[#6B7280] hover:text-[#111827] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {activeModal.type === 'nickname' && (
                <input
                  type="text"
                  enterKeyHint="send"
                  autoComplete="off"
                  maxLength={40}
                  value={fieldValue}
                  onChange={(e) => setFieldValue(e.target.value)}
                  placeholder="Enter display name"
                  autoFocus
                  className="w-full h-10 px-3 rounded-xl bg-[#FFF5F9] border border-[#F3E8EE] text-xs text-[#111827] placeholder-[#6B7280]/70 focus:outline-none focus:border-[#FF2E93]"
                />
              )}

              {activeModal.type === 'handle' && (
                <div className="flex items-center h-10 px-3 rounded-xl bg-[#FFF5F9] border border-[#F3E8EE] focus-within:border-[#FF2E93]">
                  <span className="text-xs font-bold text-[#FF2E93] mr-1">
                    @
                  </span>
                  <input
                    type="text"
                    enterKeyHint="send"
                    autoComplete="off"
                    maxLength={28}
                    value={fieldValue}
                    onChange={(e) => setFieldValue(e.target.value)}
                    placeholder="voomcut.creator"
                    autoFocus
                    className="flex-1 bg-transparent text-xs text-[#111827] placeholder-[#6B7280]/70 focus:outline-none"
                  />
                </div>
              )}

              {activeModal.type === 'gender' && (
                <div className="space-y-1.5">
                  {(
                    [
                      {id: 'male', label: 'Male'},
                      {id: 'female', label: 'Female'},
                      {id: 'unspecified', label: "Don't display"},
                    ] as const
                  ).map((opt) => {
                    const selected = genderDraft === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setGenderDraft(opt.id)}
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer transition ${
                          selected
                            ? 'bg-[#FF2E93]/10 border-[#FF2E93] text-[#111827]'
                            : 'bg-[#FFF5F9] border-[#F3E8EE] text-[#6B7280] hover:border-[#FF2E93]/40'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {selected && (
                          <Check className="w-4 h-4 text-[#FF2E93]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeModal.type === 'bio' && (
                <div className="space-y-2">
                  <textarea
                    ref={bioTextareaRef}
                    rows={3}
                    enterKeyHint="send"
                    autoComplete="off"
                    maxLength={160}
                    value={fieldValue}
                    onFocus={() => setBioEmojiOpen(false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSaveField(e);
                      }
                    }}
                    onChange={(e) => setFieldValue(e.target.value)}
                    placeholder="Tell creators about your edits..."
                    autoFocus
                    className="w-full p-3 rounded-xl bg-[#FFF5F9] border border-[#F3E8EE] text-xs text-[#111827] placeholder-[#6B7280]/70 focus:outline-none focus:border-[#FF2E93] resize-none"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
                      {QUICK_REACTIONS.slice(0, 6).map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() =>
                            setFieldValue((prev) => `${prev}${em}`.slice(0, 160))
                          }
                          className="w-7 h-7 rounded-full hover:bg-[#FFF5F9] active:scale-90 transition flex items-center justify-center text-base cursor-pointer shrink-0"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (bioEmojiOpen) {
                            setBioEmojiOpen(false);
                            bioTextareaRef.current?.focus();
                          } else {
                            setBioEmojiOpen(true);
                          }
                        }}
                        aria-label={
                          bioEmojiOpen
                            ? 'Switch to keyboard'
                            : 'Open emoji keyboard'
                        }
                        className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition ${
                          bioEmojiOpen
                            ? 'bg-[#FF2E93] text-white'
                            : 'bg-[#FFF5F9] text-[#FF2E93] border border-[#F3E8EE]'
                        }`}
                      >
                        {bioEmojiOpen ? (
                          <Keyboard className="w-3.5 h-3.5" />
                        ) : (
                          <Smile className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <span className="text-[10px] text-[#6B7280] tabular-nums">
                        {fieldValue.length}/160
                      </span>
                    </div>
                  </div>
                  {bioEmojiOpen && (
                    <div className="-mx-4">
                      <RichExpressionTray
                        compact
                        allowMedia={false}
                        activeTab="emoji"
                        onChangeTab={() => {}}
                        onSelectEmoji={(em) =>
                          setFieldValue((prev) => `${prev}${em}`.slice(0, 160))
                        }
                        onSwitchToKeyboard={() => {
                          setBioEmojiOpen(false);
                          bioTextareaRef.current?.focus();
                        }}
                      />
                    </div>
                  )}
                </div>
              )}

              {activeModal.type === 'link' && (
                <div className="space-y-3">
                  <p className="text-[11px] text-[#6B7280]">
                    {SOCIAL_PLATFORM_META[activeModal.platform].helper}
                  </p>
                  <input
                    type="text"
                    enterKeyHint="send"
                    autoComplete="off"
                    value={fieldValue}
                    onChange={(e) => setFieldValue(e.target.value)}
                    placeholder={
                      SOCIAL_PLATFORM_META[activeModal.platform].placeholder
                    }
                    autoFocus
                    className="w-full h-10 px-3 rounded-xl bg-[#FFF5F9] border border-[#F3E8EE] text-xs text-[#111827] placeholder-[#6B7280]/70 focus:outline-none focus:border-[#FF2E93]"
                  />
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] text-[#111827] font-medium">
                      {activeModal.platform === 'prelisco'
                        ? 'Display Prelisco profile'
                        : 'Display on profile'}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={displayToggleDraft}
                      onClick={() => setDisplayToggleDraft((v) => !v)}
                      className={`relative w-10 h-5.5 rounded-full transition-colors cursor-pointer ${
                        displayToggleDraft ? 'bg-[#FF2E93]' : 'bg-[#F3E8EE]'
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                          displayToggleDraft
                            ? 'translate-x-[21px]'
                            : 'translate-x-[3px]'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              )}

              {fieldError && (
                <p className="text-[11px] text-[#FF2E93]">{fieldError}</p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full h-10 rounded-full bg-[#FF2E93] hover:bg-[#EC4899] text-xs font-bold text-white disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{saving ? 'Saving...' : 'Save'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function ProfileEditRow({
  label,
  value,
  muted,
  disabled,
  onClick,
}: {
  label: string;
  value: string;
  muted?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="w-full px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-[#FFFFFF]/70 transition cursor-pointer text-left disabled:opacity-60"
    >
      <span className="text-xs font-semibold text-[#111827] shrink-0">
        {label}
      </span>
      <div className="flex items-center gap-1.5 min-w-0">
        <span
          className={`text-xs truncate max-w-[200px] ${
            muted ? 'text-[#6B7280]/80' : 'text-[#6B7280]'
          }`}
        >
          {value}
        </span>
        <ChevronRight className="w-4 h-4 text-[#6B7280]/70 shrink-0" />
      </div>
    </button>
  );
}
