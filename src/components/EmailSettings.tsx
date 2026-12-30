import { useEffect, useState } from 'react';
import { adminEmailCall } from '../utils/emailNotify';

export function EmailSettings() {
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('Loading…');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    adminEmailCall({ action: 'getList' })
      .then((r) => { setText((r.list ?? []).join('\n')); setReady(true); setMsg(''); })
      .catch((e) => setMsg(e.message));
  }, []);

  async function save() {
    setMsg('Saving…');
    try {
      const r = await adminEmailCall({ action: 'saveList', list: text.split(/[\n,;]+/) });
      setText((r.list ?? []).join('\n'));
      setMsg(`Saved: ${r.list?.length ?? 0} email`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Save failed');
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
      <h3 className="text-sm font-semibold text-slate-900">Notification emails</h3>
      <p className="text-xs text-slate-500">Ek line me ek email (max 10).</p>
      <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)}
        className="w-full rounded-xl border border-slate-200 p-2 text-sm" />
      <button type="button" disabled={!ready} onClick={save}
        className="h-10 px-4 rounded-xl bg-slate-900 text-white text-sm font-medium disabled:opacity-50">Save</button>
      {msg && <p className="text-xs text-slate-600">{msg}</p>}
    </div>
  );
}
