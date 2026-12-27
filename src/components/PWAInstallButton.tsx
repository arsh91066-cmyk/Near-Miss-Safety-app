import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useBackHandler } from '../utils/backNavigation';
import { useLang } from '../utils/i18n';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInAppBrowser, install } = usePWAInstall();
  const { t } = useLang();
  const [showGuide, setShowGuide] = useState(false);

  useBackHandler(showGuide, () => setShowGuide(false));

  // APK (Android WebView) ke andar Install button ki zarurat nahi.
  if (isInstalled || /; wv\)/i.test(navigator.userAgent)) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (isInstallable) install().catch(() => {});
          else setShowGuide(true);
        }}
        className="ml-auto h-8 px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        {t.pwaInstallBtn}
      </button>

      {showGuide && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="bg-white/95 backdrop-blur-2xl border border-white w-full max-w-md rounded-3xl p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="pwa-install-title" className="text-base font-bold text-slate-900">
                  {t.pwaGuideTitle}
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">{t.pwaDesc}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInAppBrowser && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-950 leading-relaxed">
                {t.pwaInAppWarning}
              </div>
            )}

            <div className="space-y-3 text-xs sm:text-sm text-slate-700">
              <div className={`rounded-2xl p-3.5 border ${isAndroid ? 'bg-teal-50 border-teal-200' : 'bg-slate-50/90 border-slate-200/80'}`}>
                <p className="font-semibold text-slate-900 mb-1.5">{t.pwaAndroidHeading}</p>
                <ol className="space-y-1 text-slate-700 list-decimal list-inside">
                  <li>{t.pwaAndroidStep1}</li>
                  <li>{t.pwaAndroidStep2}</li>
                  <li>{t.pwaAndroidStep3}</li>
                </ol>
              </div>

              <div className={`rounded-2xl p-3.5 border ${isIOS ? 'bg-sky-50 border-sky-200' : 'bg-slate-50/90 border-slate-200/80'}`}>
                <p className="font-semibold text-slate-900 mb-1.5">{t.pwaIOSTitle}</p>
                <ol className="space-y-1 text-slate-700 list-decimal list-inside">
                  <li>{t.pwaIOSStep1}</li>
                  <li>{t.pwaIOSStep2}</li>
                  <li>{t.pwaIOSStep3}</li>
                </ol>
              </div>

              {!isAndroid && !isIOS && (
                <div className="rounded-2xl p-3.5 border bg-sky-50/90 border-sky-200">
                  <p className="font-semibold text-slate-900 mb-1">{t.pwaDesktopHeading}</p>
                  <p className="text-slate-700">{t.pwaDesktopSteps}</p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-blue-600 to-teal-600 hover:from-blue-700 hover:to-teal-700 text-white text-sm font-semibold cursor-pointer shadow-sm"
            >
              {t.pwaGotIt}
            </button>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
