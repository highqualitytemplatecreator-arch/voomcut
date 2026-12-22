import {Download, Share, Smartphone, X} from 'lucide-react';
import {useState} from 'react';
import {usePWAInstall} from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const {isInstallable, isInstalled, isIOS, isNative, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled || isNative) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title="Install Voomcut on your device"
        className="h-9 px-3 rounded-lg bg-white border border-[#FBCFE8] hover:border-[#FF2E93] text-xs font-medium text-[#831843] hover:text-[#FF1E8A] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 text-[#FF1E8A]" />
        <span className="hidden sm:inline">Install App</span>
        <span className="sm:hidden">Install</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-[#831843]/30 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-pwa-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white border border-[#FBCFE8] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#FBCFE8] bg-[#FFF5FA] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="Voomcut App Icon"
                  className="w-10 h-10 rounded-xl border border-[#FBCFE8] shadow-md shadow-[#FF2E93]/20"
                />
                <div>
                  <h3 id="install-pwa-title" className="text-sm font-semibold text-[#831843]">
                    Install Voomcut
                  </h3>
                  <p className="text-[11px] text-[#9D174D]">
                    Home screen app · Works offline
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#9D174D] hover:text-[#831843] hover:bg-[#FFE4F1] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-[#9D174D]">
              {isIOS ? (
                <div className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2 text-[#831843] font-semibold">
                    <Share className="w-4 h-4 text-[#FF1E8A]" />
                    <span>iPhone & iPad (Safari)</span>
                  </div>
                  <ol className="list-decimal list-inside space-y-1.5 text-[#9D174D]">
                    <li>
                      Tap the <strong className="text-[#831843]">Share</strong> button in the Safari toolbar.
                    </li>
                    <li>
                      Scroll down and tap <strong className="text-[#831843]">Add to Home Screen</strong>.
                    </li>
                    <li>
                      Tap <strong className="text-[#831843]">Add</strong> to pin the Voomcut icon.
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-3.5 space-y-2">
                    <div className="flex items-center gap-2 text-[#831843] font-semibold">
                      <Smartphone className="w-4 h-4 text-[#FF1E8A]" />
                      <span>Android & Desktop (Chrome / Edge)</span>
                    </div>
                    <p className="text-[#9D174D] leading-relaxed">
                      Open this studio directly in your browser tab, then click the{' '}
                      <strong className="text-[#831843]">Install Voomcut</strong> icon in the address bar or browser menu (<strong className="text-[#831843]">Install App / Add to Home screen</strong>).
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-3.5 space-y-2">
                    <div className="flex items-center gap-2 text-[#831843] font-semibold">
                      <Share className="w-4 h-4 text-[#FF2E93]" />
                      <span>iOS & macOS Safari</span>
                    </div>
                    <p className="text-[#9D174D] leading-relaxed">
                      On iPhone/iPad tap <strong className="text-[#831843]">Share → Add to Home Screen</strong>. On Mac Safari choose <strong className="text-[#831843]">File → Add to Dock</strong>.
                    </p>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full h-10 rounded-xl voomcut-gradient text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
