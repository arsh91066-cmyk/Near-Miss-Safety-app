import { useEffect, useRef } from 'react';
import { Logo } from './Logo';
import { useLang } from '../utils/i18n';

interface SplashScreenProps {
  onContinue: () => void;
}

export function SplashScreen({ onContinue }: SplashScreenProps) {
  const { t } = useLang();
  const onContinueRef = useRef(onContinue);
  const doneRef = useRef(false);

  useEffect(() => {
    onContinueRef.current = onContinue;
  }, [onContinue]);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onContinueRef.current();
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (doneRef.current) return;
      doneRef.current = true;
      onContinueRef.current();
    }, 2400);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      data-testid="splash-screen"
      onClick={finish}
      onContextMenu={(e) => e.preventDefault()}
      className="splash-brand-surface fixed inset-0 z-[90] overflow-hidden touch-none text-slate-900 flex flex-col justify-between items-center px-6 py-10 cursor-pointer select-none"
    >
      <div className="h-6" aria-hidden="true" />

      <div className="flex flex-col items-center justify-center pb-3 animate-logo-scale pointer-events-none select-none">
        <Logo className="w-64 h-64 sm:w-80 sm:h-80" />
      </div>

      <footer className="text-center animate-splash-caption select-none">
        <p className="text-sm sm:text-base font-medium tracking-wide text-slate-700">
          {t.splashCaption}
        </p>
      </footer>
    </div>
  );
}
