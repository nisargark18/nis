import { useState } from 'react';
import { MonitorDown, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide once launched inside its installed standalone Windows / mobile app window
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
        onClick={handleClick}
        className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
      >
        <MonitorDown className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{isIOS ? 'Install App' : 'Install Windows App'}</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-6">
            <div className="flex items-start justify-between gap-4">
              <h3 id="install-guide-title" className="font-display text-lg font-bold text-slate-900">
                {isIOS ? 'Install BedFinder on iPhone / iPad' : 'Install BedFinder on Windows'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-slate-600 list-decimal list-inside">
                <li>Tap the <strong>Share</strong> button in Safari.</li>
                <li>Scroll down and choose <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> to open BedFinder like an app.</li>
              </ol>
            ) : (
              <div className="mt-4 space-y-4 text-sm text-slate-600">
                <p>
                  BedFinder can run as a standalone Windows app with its own taskbar icon, Start Menu shortcut, and dedicated window—no browser tabs.
                </p>
                <ol className="space-y-2.5 list-decimal list-inside">
                  <li>Open the BedFinder link in <strong>Microsoft Edge</strong> or <strong>Google Chrome</strong> directly (outside an embedded preview).</li>
                  <li>Click the <strong>Install BedFinder</strong> icon on the right side of the address bar—or open the browser menu (<strong>⋯</strong> / <strong>⋮</strong>) → <strong>Apps</strong> → <strong>Install BedFinder</strong>.</li>
                  <li>Click <strong>Install</strong>. BedFinder opens in its own Windows app window and stays pinned to your Start Menu.</li>
                </ol>
                <p className="text-xs text-slate-500 border-t border-slate-100 pt-3">
                  Prefer an offline desktop launcher? Double-click <code className="font-mono text-slate-700">java-bedfinder\run-windows.bat</code> on Windows to start BedFinder in its own app window, or run <code className="font-mono text-slate-700">build-windows-exe.bat</code> to build a Windows installer.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full h-10 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
