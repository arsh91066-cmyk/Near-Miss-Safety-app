import { useEffect, useState, type FormEvent } from 'react';
import { doc, getDoc, serverTimestamp, writeBatch, setDoc } from 'firebase/firestore';
import { KeyRound, Loader2, LogOut, Mail, ShieldCheck } from 'lucide-react';
import { auth, db, handleFirestoreError } from '../firebase';
import { OperationType } from '../types';
import {
  clearPinLockState,
  deriveAdminPinKey,
  maskUsername,
  validateAdminPinSetup,
} from '../utils/adminPin';
import { useLang } from '../utils/i18n';
import { EmailSettings } from './EmailSettings';
import { MailSwitch } from './MailSwitch';
import { AdminList } from './AdminList';

interface AdminSettingsTabProps {
  adminEmail: string;
  pinHint: string;
  pinConfigured: boolean;
  onPinUpdated: (hint: string) => void;
  onSignOut: () => void;
}

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const myEmail = () => auth.currentUser?.email?.toLowerCase() ?? 'unknown';

export function AdminSettingsTab({
  adminEmail,
  pinHint,
  pinConfigured,
  onPinUpdated,
  onSignOut,
}: AdminSettingsTabProps) {
  const { t } = useLang();

  // Admin-only profile state (contact email + current hashed PIN key for safe rotation)
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [currentPinKey, setCurrentPinKey] = useState<string | null>(null);
  const [contactEmail, setContactEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [emailSaved, setEmailSaved] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);

  // Username & 6-digit PIN form state
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinErrors, setPinErrors] = useState<{
    username?: string;
    pin?: string;
    confirmPin?: string;
  }>({});
  const [savingPin, setSavingPin] = useState(false);
  const [pinSaved, setPinSaved] = useState('');

  const [confirmLogout, setConfirmLogout] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingProfile(true);
    getDoc(doc(db, 'adminUserPins', myEmail())).then((p) => {
      if (p.exists()) setCurrentPinKey(String(p.data().key));
    }).catch(() => undefined);
    getDoc(doc(db, 'adminSettings', 'profile'))
      .then((snap) => {
        if (!active || !snap.exists()) return;
        const data = snap.data();
        if (typeof data.contactEmail === 'string') {
          setContactEmail(data.contactEmail);
        }
      })
      .catch(() => {
        // Non-blocking fallback when offline or first-time profile setup.
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSaveEmail(e: FormEvent) {
    e.preventDefault();
    setEmailError('');
    setEmailSaved('');
    const cleanEmail = contactEmail.trim();
    if (cleanEmail && (!EMAIL_PATTERN.test(cleanEmail) || cleanEmail.length > 120)) {
      setEmailError(t.contactEmailInvalid);
      return;
    }
    setSavingEmail(true);
    try {
      const payload: {
        contactEmail: string;
        updatedAt: ReturnType<typeof serverTimestamp>;
      } = {
        contactEmail: cleanEmail,
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'adminSettings', 'profile'), payload);
      setEmailSaved(t.contactEmailSaved);
    } catch (err) {
      if (err instanceof Error && err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.WRITE, 'adminSettings/profile');
      }
      setEmailError('Could not save email. Please try again.');
    } finally {
      setSavingEmail(false);
    }
  }

  async function handleSavePin(e: FormEvent) {
    e.preventDefault();
    setPinSaved('');
    const errs = validateAdminPinSetup(username, pin, confirmPin);
    setPinErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingPin(true);
    try {
      const newKey = await deriveAdminPinKey(username, pin);
      const hint = maskUsername(username);
      const batch = writeBatch(db);

      // Atomically remove previous PIN hash so old credentials stop working immediately.
      if (currentPinKey && currentPinKey !== newKey) {
        batch.delete(doc(db, 'adminPins', currentPinKey));
      }

      batch.set(doc(db, 'adminPins', newKey), {
        active: true,
        usernameHint: hint,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'adminPins', 'status'), {
        active: true,
        usernameHint: '',
        updatedAt: serverTimestamp(),
      });
      // har admin ka PIN uske apne email ke naam se, taaki dusre ka na mite
      batch.set(doc(db, 'adminUserPins', myEmail()), { key: newKey });

      await batch.commit();
      clearPinLockState();
      setCurrentPinKey(newKey);
      onPinUpdated(hint);
      setPin('');
      setConfirmPin('');
      setPinSaved(t.pinSavedMsg);
    } catch (err) {
      if (err instanceof Error && err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.WRITE, 'adminPins/status');
      }
      setPinErrors({ pin: 'Could not save PIN. Please try again.' });
    } finally {
      setSavingPin(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-lg font-bold text-slate-900">{t.settingsTab}</h3>
        <p className="mt-1 text-xs sm:text-sm text-slate-600">{t.settingsDesc}</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
        {/* Card 1: Username & 6-digit PIN */}
        <form
          onSubmit={handleSavePin}
          noValidate
          className="bg-white/90 backdrop-blur-md border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-100 to-teal-100 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5 text-teal-800" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h4 className="text-base font-bold text-slate-900">{t.pinSectionTitle}</h4>
              <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">{t.pinSectionDesc}</p>
            </div>
          </div>

          {pinConfigured && pinHint && (
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2">
              {t.pinUsernameLabel}:{' '}
              <span className="font-mono font-semibold text-slate-900">{pinHint}</span>
            </p>
          )}

          <div className="space-y-3">
            <div>
              <label htmlFor="settings-username" className="block text-xs font-medium text-slate-700 mb-1">
                {t.pinUsernameLabel}
              </label>
              <input
                id="settings-username"
                type="text"
                maxLength={32}
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={t.pinUsernamePh}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-teal-600"
              />
              {pinErrors.username && (
                <p className="mt-1 text-xs text-red-700">{pinErrors.username}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="settings-pin" className="block text-xs font-medium text-slate-700 mb-1">
                  {t.pinCodeLabel}
                </label>
                <input
                  id="settings-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="new-password"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white font-mono text-base tracking-[0.35em] text-center text-slate-900 focus:outline-none focus:border-teal-600"
                />
                {pinErrors.pin && <p className="mt-1 text-xs text-red-700">{pinErrors.pin}</p>}
              </div>

              <div>
                <label htmlFor="settings-confirm-pin" className="block text-xs font-medium text-slate-700 mb-1">
                  {t.pinConfirmLabel}
                </label>
                <input
                  id="settings-confirm-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="new-password"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white font-mono text-base tracking-[0.35em] text-center text-slate-900 focus:outline-none focus:border-teal-600"
                />
                {pinErrors.confirmPin && (
                  <p className="mt-1 text-xs text-red-700">{pinErrors.confirmPin}</p>
                )}
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">{t.pinOldRevokedNote}</p>

          {pinSaved && (
            <p role="status" className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl">
              {pinSaved}
            </p>
          )}

          <button
            type="submit"
            disabled={savingPin}
            className="w-full sm:w-auto h-11 px-5 rounded-xl bg-gradient-to-r from-blue-700 via-teal-600 to-emerald-600 hover:brightness-105 text-white text-sm font-semibold cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            {savingPin && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {savingPin ? t.pinSaving : t.pinSaveBtn}
          </button>
        </form>

        {/* Card 2: Admin Email & Account */}
        <div className="bg-white/90 backdrop-blur-md border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-100 to-sky-100 flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5 text-teal-800" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h4 className="text-base font-bold text-slate-900">{t.emailSectionTitle}</h4>
              <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">{t.emailSectionDesc}</p>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>{t.authEmailLabel}</span>
            </div>
            <p className="font-mono text-sm font-semibold text-slate-900 break-all">
              {adminEmail || '—'}
            </p>
            <p className="text-[11px] text-slate-500 leading-relaxed">{t.authEmailNote}</p>
          </div>

          <form onSubmit={handleSaveEmail} noValidate className="space-y-3">
            <div>
              <label htmlFor="settings-contact-email" className="block text-xs font-medium text-slate-700 mb-1">
                {t.contactEmailLabel}
              </label>
              <input
                id="settings-contact-email"
                type="email"
                maxLength={120}
                disabled={loadingProfile}
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder={t.contactEmailPh}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-teal-600 disabled:bg-slate-50"
              />
              {emailError && <p className="mt-1 text-xs text-red-700">{emailError}</p>}
            </div>

            {emailSaved && (
              <p role="status" className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl">
                {emailSaved}
              </p>
            )}

            <button
              type="submit"
              disabled={savingEmail || loadingProfile}
              className="w-full sm:w-auto h-10 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              {savingEmail && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {savingEmail ? t.contactEmailSaving : t.contactEmailSaveBtn}
            </button>
          </form>

          <div className="pt-4 border-t border-slate-200/75">
            {confirmLogout ? (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 space-y-2.5">
                <p className="text-xs text-red-900 leading-relaxed">{t.pinSignOutGoogleConfirm}</p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmLogout(false)}
                    className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    {t.cancelBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmLogout(false);
                      onSignOut();
                    }}
                    className="h-9 px-3.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    {t.logoutBtn}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmLogout(true)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 hover:bg-red-50 hover:border-red-200 text-xs sm:text-sm font-medium text-slate-700 hover:text-red-700 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                {t.pinSignOutGoogleBtn}
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <MailSwitch email={myEmail()} label="Mujhe email notification" />
      </div>
      <EmailSettings />
      <AdminList />
    </div>
  );
}
