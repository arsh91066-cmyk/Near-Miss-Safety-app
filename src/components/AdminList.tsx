import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore';
import { adminEmailCall } from '../utils/emailNotify';
import { MailSwitch } from './MailSwitch';
import { ADMIN_EMAIL, auth, db } from '../firebase';

// Sirf main admin ko dikhta hai
export function AdminList() {
  const isMain = auth.currentUser?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
  const [list, setList] = useState<string[]>([]);
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');

  const load = () =>
    getDocs(collection(db, 'adminEmails'))
      .then((s) => setList(s.docs.map((d) => d.id)))
      .catch(() => setMsg('List load nahi hui (rules publish kiye?)'));

  useEffect(() => { if (isMain) void load(); }, [isMain]);
  if (!isMain) return null;

  async function change(value: string, add: boolean) {
    const id = value.trim().toLowerCase();
    if (!/^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/.test(id)) return setMsg('Email sahi nahi hai');
    try {
      if (add) await setDoc(doc(db, 'adminEmails', id), { added: true });
      else {
        await deleteDoc(doc(db, 'adminEmails', id));
        await adminEmailCall({ action: 'setPref', email: id, on: null }).catch(() => undefined);
      }
      setEmail('');
      setMsg(add ? 'Admin add ho gaya' : 'Admin hata diya');
      await load();
    } catch {
      setMsg('Save nahi hua');
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
      <h3 className="text-sm font-semibold text-slate-900">Admins</h3>
      {list.map((a) => (
        <div key={a} className="flex items-center justify-between gap-2 text-sm">
          <span className="truncate">{a}</span>
          <MailSwitch email={a} />
          <button type="button" onClick={() => change(a, false)} className="text-xs text-red-700">Remove</button>
        </div>
      ))}
      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
        placeholder="Admin ka email" className="w-full rounded-xl border border-slate-200 p-2 text-sm" />
      <button type="button" onClick={() => change(email, true)}
        className="h-10 px-4 rounded-xl bg-slate-900 text-white text-sm font-medium">Add admin</button>
      {msg && <p className="text-xs text-slate-600">{msg}</p>}
    </div>
  );
}
