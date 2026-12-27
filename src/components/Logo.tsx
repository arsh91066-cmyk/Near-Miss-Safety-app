import { useEffect, useState } from 'react';

export const LOGO_SRC = '/assets/aistudio/oswal_logo_small_8830d457.png';

interface LogoProps {
  className?: string;
  padded?: boolean;
}

export function Logo({ className = 'h-10 w-10', padded = false }: LogoProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const probe = new Image();
    probe.onerror = () => {
      if (active) setFailed(true);
    };
    probe.src = LOGO_SRC;
    return () => {
      active = false;
    };
  }, []);

  if (failed) {
    return (
      <span className="font-bold tracking-tight text-base whitespace-nowrap text-slate-900 select-none">
        Oswal Cables
      </span>
    );
  }

  return (
    <span
      onContextMenu={(e) => e.preventDefault()}
      className={`logo-safe-surface inline-flex items-center justify-center rounded-lg select-none pointer-events-none ${
        padded ? 'p-1' : ''
      }`}
    >
      <span
        role="img"
        aria-label="Oswal Cables"
        className={`block bg-contain bg-center bg-no-repeat select-none pointer-events-none ${className}`}
        style={{ backgroundImage: `url("${LOGO_SRC}")` }}
      />
    </span>
  );
}
