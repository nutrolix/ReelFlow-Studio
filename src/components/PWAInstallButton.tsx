import { useState } from 'react';
import { Download, Monitor, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide completely once running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-blue-600 to-violet-600 rounded-xl hover:from-blue-700 hover:to-violet-700 shadow-sm cursor-pointer transition-all whitespace-nowrap shrink-0 active:scale-95"
        title="Install ReelFlow Studio as an app"
      >
        <Download className="w-3.5 h-3.5" />
        Install App
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 bg-gradient-to-r from-blue-600 via-violet-600 to-fuchsia-600 text-white">
              <div>
                <h2 id="pwa-guide-title" className="text-base font-bold font-display">
                  Install ReelFlow Studio App
                </h2>
                <p className="text-xs text-white/85 mt-0.5 font-hindi">
                  एक क्लिक में मोबाइल या कंप्यूटर पर ऐप जैसा इंस्टॉल करें
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm text-slate-700">
              {isIOS ? (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 font-semibold text-slate-900">
                    <Smartphone className="w-4 h-4 text-blue-600" />
                    iPhone / iPad (Safari)
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600">
                    1. Safari टूलबार में नीचे <strong className="inline-flex items-center gap-1"><Share className="w-3 h-3" /> Share</strong> बटन पर टैप करें।
                    <br />
                    2. थोड़ा नीचे स्क्रॉल करें और <strong>Add to Home Screen</strong> चुनें।
                    <br />
                    3. ऊपर दाईं ओर <strong>Add</strong> पर टैप करें — ReelFlow आइकन होम स्क्रीन पर आ जाएगा।
                  </p>
                </div>
              ) : (
                <>
                  <div className="rounded-xl bg-blue-50/70 border border-blue-200/80 p-3.5 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-blue-900">
                      <Monitor className="w-4 h-4 text-blue-600" />
                      Computer / Laptop (Chrome, Edge, Brave)
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700">
                      अपने ब्राउज़र के एड्रेस बार (URL बॉक्स) के दाईं ओर <strong>Install</strong> आइकन पर क्लिक करें, या मेनू (<strong>⋮</strong>) → <strong>Save and Share / Apps → Install ReelFlow Studio</strong> चुनें।
                    </p>
                  </div>

                  <div className="rounded-xl bg-violet-50/70 border border-violet-200/80 p-3.5 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-violet-900">
                      <Smartphone className="w-4 h-4 text-violet-600" />
                      Android (Chrome)
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700">
                      ब्राउज़र में ऊपर दाईं ओर <strong>⋮</strong> मेनू खोलें और <strong>Install app</strong> या <strong>Add to Home screen</strong> पर टैप करें।
                    </p>
                  </div>

                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                      <Share className="w-4 h-4 text-slate-600" />
                      iPhone / iPad (Safari)
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">
                      Safari में <strong>Share</strong> बटन दबाएँ → <strong>Add to Home Screen</strong> → <strong>Add</strong>।
                    </p>
                  </div>
                </>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full py-2 text-xs font-bold text-white bg-slate-900 rounded-xl hover:bg-slate-800 cursor-pointer transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
