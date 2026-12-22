import {Camera, Check, FolderOpen, Mic, ShieldCheck, X} from 'lucide-react';
import {useEffect, useState} from 'react';
import {
  type DevicePermissionSnapshot,
  type DevicePermState,
  getDevicePermissionSnapshot,
  markDevicePermissionsPrompted,
  requestAllDevicePermissions,
  requestSingleDevicePermission,
} from '../utils/devicePermissions';

interface DevicePermissionModalProps {
  onClose: () => void;
  title?: string;
}

function StatusPill({state}: {state: DevicePermState}) {
  if (state === 'granted') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFE4F1] border border-[#FF2E93]/40 text-[10px] font-semibold text-[#DB2777]">
        <Check className="w-2.5 h-2.5" />
        <span>Allowed</span>
      </span>
    );
  }
  if (state === 'denied') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FFE4F1] border border-[#FF2E93] text-[10px] font-semibold text-[#9D174D]">
        Blocked
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white border border-[#FBCFE8] text-[10px] font-medium text-[#FF2E93]">
      Tap Allow
    </span>
  );
}

export function DevicePermissionModal({
  onClose,
  title = 'Enable Device Access',
}: DevicePermissionModalProps) {
  const [snapshot, setSnapshot] = useState<DevicePermissionSnapshot | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void getDevicePermissionSnapshot().then((snap) => {
      if (active) setSnapshot(snap);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleAllowAll = async () => {
    setBusy(true);
    try {
      const updated = await requestAllDevicePermissions();
      setSnapshot(updated);
      if (
        updated.photosVideos === 'granted' &&
        (updated.microphone === 'granted' || updated.camera === 'granted')
      ) {
        window.setTimeout(onClose, 280);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAllowOne = async (
    target: 'photosVideos' | 'microphone' | 'camera'
  ) => {
    setBusy(true);
    try {
      const updated = await requestSingleDevicePermission(target);
      setSnapshot(updated);
    } finally {
      setBusy(false);
    }
  };

  const handleLater = () => {
    markDevicePermissionsPrompted(true);
    onClose();
  };

  const allReady =
    snapshot &&
    snapshot.photosVideos === 'granted' &&
    snapshot.microphone === 'granted' &&
    snapshot.camera === 'granted';

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="device-perm-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-[#F9A8D4] shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom,0px)]">
        <div className="px-4 py-3.5 border-b border-[#FBCFE8] bg-[#FFF5FA] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl voomcut-gradient flex items-center justify-center text-white shrink-0 shadow-md shadow-[#FF2E93]/25">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="device-perm-title"
                className="text-sm font-semibold text-[#831843] truncate"
              >
                {title}
              </h2>
              <p className="text-[11px] text-[#BE185D] truncate">
                Quick setup for video upload, audio extract &amp; export
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLater}
            aria-label="Close permissions dialog"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#831843] hover:bg-[#FFE4F1] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAllowOne('photosVideos')}
            className="w-full rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93]/60 p-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#FFE4F1] flex items-center justify-center text-[#FF2E93] shrink-0">
                <FolderOpen className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#831843]">
                  Photos, Videos &amp; Files
                </div>
                <div className="text-[11px] text-[#BE185D] truncate">
                  Upload videos, extract audio &amp; save exports fast
                </div>
              </div>
            </div>
            <StatusPill state={snapshot?.photosVideos ?? 'prompt'} />
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAllowOne('microphone')}
            className="w-full rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93]/60 p-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#FFE4F1] flex items-center justify-center text-[#FF5CAA] shrink-0">
                <Mic className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#831843]">Microphone</div>
                <div className="text-[11px] text-[#BE185D] truncate">
                  Record voiceovers &amp; capture synced sound
                </div>
              </div>
            </div>
            <StatusPill state={snapshot?.microphone ?? 'prompt'} />
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAllowOne('camera')}
            className="w-full rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93]/60 p-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#FFE4F1] flex items-center justify-center text-[#DB2777] shrink-0">
                <Camera className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#831843]">Camera</div>
                <div className="text-[11px] text-[#BE185D] truncate">
                  Shoot clips &amp; capture cover frames directly
                </div>
              </div>
            </div>
            <StatusPill state={snapshot?.camera ?? 'prompt'} />
          </button>

          {snapshot &&
            (snapshot.photosVideos === 'denied' ||
              snapshot.microphone === 'denied' ||
              snapshot.camera === 'denied') && (
              <p className="text-[11px] text-[#9D174D] bg-[#FFE4F1] border border-[#FF2E93]/40 rounded-xl px-3 py-2 leading-snug">
                If a permission is marked Blocked, open your phone Settings → Apps → Voomcut → Permissions to enable it anytime.
              </p>
            )}

          <div className="pt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={handleLater}
              className="h-11 px-4 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] hover:text-[#831843] text-xs font-medium text-[#9D174D] cursor-pointer"
            >
              {allReady ? 'Done' : 'Not now'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => (allReady ? handleLater() : void handleAllowAll())}
              className="flex-1 h-11 rounded-xl voomcut-gradient text-white text-xs sm:text-sm font-semibold shadow-lg shadow-[#FF2E93]/25 hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {busy
                ? 'Requesting Access...'
                : allReady
                  ? 'All Permissions Enabled ✓'
                  : 'Allow All & Continue'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
