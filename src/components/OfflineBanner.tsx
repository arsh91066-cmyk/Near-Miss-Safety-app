import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { useLang } from '../utils/i18n';

export function OfflineBanner({ pendingCount = 0 }: { pendingCount?: number }) {
  const { t } = useLang();
  const [online, setOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-18 md:bottom-5 left-4 right-4 sm:right-auto z-50 px-3.5 py-2.5 rounded-xl bg-amber-700 text-white text-xs font-medium inline-flex items-center gap-2 shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{pendingCount > 0 ? t.offlinePendingBanner(pendingCount) : t.offlineBanner}</span>
    </div>
  );
}
