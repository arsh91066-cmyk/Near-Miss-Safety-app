import { useState } from 'react';
import { sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth, authPersistenceReady } from '../firebase';

// Company email wale admins ke liye (Google account ki zarurat nahi)
export function EmailLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');

  async function login() {
    setMsg('Checking…');
    try {
      await authPersistenceReady;
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (!cred.user.emailVerified) {
        await sendEmailVerification(cred.user);
        await signOut(auth);
        setMsg('Verify link email par bheja hai. Click karke dobara login karein.');
        return;
      }
      setMsg('');
    } catch {
      setMsg('Email ya password galat hai.');
    }
  }

  async function reset() {
    if (!email.trim()) return setMsg('Pehle email likhein.');
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setMsg('Password set karne ka link bheja hai. Inbox aur Junk check karein.');
    } catch {
      setMsg('Link nahi bheja ja saka.');
    }
  }

  const box = 'w-full h-11 rounded-xl border border-slate-200 px-3 text-sm';
  return (
    <div className="space-y-2 border-t border-slate-200 pt-3">
      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
        placeholder="Company email" autoComplete="username" className={box} />
      <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && login()}
        placeholder="Password" autoComplete="current-password" className={box} />
      <button type="button" onClick={login}
        className="w-full h-11 rounded-xl border border-slate-900 text-sm font-semibold">Login with email</button>
      <button type="button" onClick={reset} className="w-full text-xs text-blue-700">Password set karein / bhool gaye</button>
      {msg && <p className="text-xs text-slate-600 text-center">{msg}</p>}
    </div>
  );
}
