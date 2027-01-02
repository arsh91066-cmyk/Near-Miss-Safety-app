import { useEffect, useState } from 'react';
import { adminEmailCall } from '../utils/emailNotify';

export function MailSwitch({ email, label }: { email: string; label?: string }) {
  const [on, setOn] = useState<boolean | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    adminEmailCall({ action: 'getPref', email })
      .then((r) => setOn(Boolean((r as { on?: boolean }).on)))
      .catch((e) => setError(e.message));
  }, [email]);

  async function toggle() {
    const next = !on;
    setOn(null);
    try {
      await adminEmailCall({ action: 'setPref', email, on: next });
      setOn(next);
      setError('');
    } catch (e) {
      setOn(!next);
      setError(e instanceof Error ? e.message : 'Save nahi hua');
    }
  }

  return (
    <span className="inline-flex items-center gap-2 text-xs">
      {label && <span className="text-slate-700">{label}</span>}
      <button type="button" role="switch" aria-checked={on === true} disabled={on === null} onClick={toggle}
        className={`h-8 min-w-20 rounded-full px-3 font-semibold disabled:opacity-50 ${on ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'}`}>
        {on === null ? '…' : on ? 'Mail ON' : 'Mail OFF'}
      </button>
      {error && <span className="text-red-700">{error}</span>}
    </span>
  );
}
