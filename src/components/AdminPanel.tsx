import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  auth,
  authPersistenceReady,
  db,
  handleFirestoreError,
  isAuthorizedAdmin,
  loadAdminRole,
  signInAdmin,
  signOutAdmin,
} from '../firebase';
import { OperationType, type AnnouncementItem, type IncidentReport, type ReportStatus } from '../types';
import {
  ADMIN_PIN_LIMITS,
  clearPinLockState,
  deriveAdminPinKey,
  maskUsername,
  readPinLockState,
  recordFailedPinAttempt,
  validateAdminPinSetup,
} from '../utils/adminPin';
import { exportReportsToExcel, exportReportsToPdf } from '../utils/exportReports';
import { useLang } from '../utils/i18n';
import {
  filterReports,
  filterReportsByDateRange,
  formatReportDate,
  sortReportsByNewest,
  STATUS_OPTIONS,
  validateIncidentForm,
  type FormErrors,
} from '../utils/incident';
import { useBackHandler } from '../utils/backNavigation';
import {
  DRAWER_WIDTH,
  computeDrawerDragState,
  shouldCompleteDrawerSwipe,
} from '../utils/swipeDrawer';
import { AdminAnnouncementsTab } from './AdminAnnouncementsTab';
import { AdminSettingsTab } from './AdminSettingsTab';
import { Logo } from './Logo';
import { EmailLogin } from './EmailLogin';
import { adminEmailCall } from '../utils/emailNotify';

interface AdminPanelProps {
  open: boolean;
  onClose: () => void;
  announcements: AnnouncementItem[];
  expiredAnnouncements: AnnouncementItem[];
}

const ADMIN_TABS: Array<ReportStatus | 'All'> = ['All', ...STATUS_OPTIONS];

interface MediaEntry {
  url: string;
  videoUrl?: string;
}

function toDate(value: unknown): Date | null {
  if (value && typeof value === 'object' && 'toDate' in value) {
    return (value as Timestamp).toDate();
  }
  return null;
}

const IS_ADMIN_APP = import.meta.env.VITE_APP_MODE === 'admin';

export function AdminPanel({
  open,
  onClose,
  announcements,
  expiredAnnouncements,
}: AdminPanelProps) {
  const { t } = useLang();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [adminSection, setAdminSection] = useState<'reports' | 'announcements' | 'settings'>('reports');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [drawerDragOffset, setDrawerDragOffset] = useState<number | null>(null);
  const drawerGestureRef = useRef<{
    startX: number;
    startY: number;
    lastX: number;
    startTime: number;
    isOpen: boolean;
    intent: 'pending' | 'horizontal' | 'vertical';
  } | null>(null);
  const [purgedCount, setPurgedCount] = useState(0);
  const purgedIdsRef = useRef<Set<string>>(new Set());
  const purgingRef = useRef(false);

  // Admin Username + 6-digit PIN gate state
  const [pinStatusReady, setPinStatusReady] = useState(false);
  const [pinConfigured, setPinConfigured] = useState(false);
  const [pinHint, setPinHint] = useState('');
  // Refresh par PIN dobara na maange: tab band karne tak yaad rakho.
  const [pinUnlocked, setPinUnlocked] = useState(() => {
    try {
      return sessionStorage.getItem('nm-admin-unlocked') === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      if (pinUnlocked) sessionStorage.setItem('nm-admin-unlocked', '1');
      else sessionStorage.removeItem('nm-admin-unlocked');
    } catch {
      // storage band ho to PIN dobara maang lega
    }
  }, [pinUnlocked]);
  const [pinVerifiedNeedGoogle, setPinVerifiedNeedGoogle] = useState(false);
  const [authTab, setAuthTab] = useState<'pin' | 'google'>('pin');
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPin, setLoginPin] = useState('');
  const [pinChecking, setPinChecking] = useState(false);
  const [pinError, setPinError] = useState('');

  // PIN setup dialog state
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [setupUsername, setSetupUsername] = useState('');
  const [setupPin, setSetupPin] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [setupErrors, setSetupErrors] = useState<{ username?: string; pin?: string; confirmPin?: string }>({});
  const [setupSaving, setSetupSaving] = useState(false);
  const [setupMessage, setSetupMessage] = useState('');
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const [reports, setReports] = useState<IncidentReport[]>([]);
  const [mediaMap, setMediaMap] = useState<Record<string, MediaEntry>>({});
  const fetchedMediaRef = useRef<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusFilter, setStatusFilter] = useState<ReportStatus | 'All'>('All');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDateFilter, setToDateFilter] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editing, setEditing] = useState<IncidentReport | null>(null);
  const [editForm, setEditForm] = useState({
    empName: '',
    empId: '',
    department: '',
    mobileNo: '',
    location: '',
    machineName: '',
    description: '',
    status: 'Submitted' as ReportStatus,
  });
  const [editErrors, setEditErrors] = useState<FormErrors>({});
  const [lightbox, setLightbox] = useState<{ report: IncidentReport; media: MediaEntry } | null>(null);

  const isAdmin = isAuthorizedAdmin(user);
  // myKey: null = load ho raha hai, '' = is admin ne abhi apna PIN nahi banaya
  const [myKey, setMyKey] = useState<string | null>(null);
  const typedKey = useRef('');
  useEffect(() => {
    setMyKey(null);
    const email = user?.email?.toLowerCase();
    if (!isAdmin || !email) return;
    getDoc(doc(db, 'adminUserPins', email))
      .then((s) => setMyKey(s.exists() ? String(s.data().key) : ''))
      .catch(() => setMyKey(null));
  }, [isAdmin, user?.email]);
  const panelUnlocked = isAdmin && (pinUnlocked || !pinConfigured || myKey === '');

  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (next) => {
      await loadAdminRole(next);
      if (!active) return;
      setUser(next);
      setAuthReady(true);
    });
    authPersistenceReady.then(() => {
      if (!active) return;
      return auth.authStateReady().then(async () => {
        await loadAdminRole(auth.currentUser);
        if (!active) return;
        setUser(auth.currentUser);
        setAuthReady(true);
      });
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Lock background document scrolling so the standalone Admin app never scrolls the page behind it.
  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyOverscroll = body.style.overscrollBehavior;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';
    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [open]);

  // Close the topmost dialog layer on Escape.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (lightbox) {
        setLightbox(null);
      } else if (editing) {
        setEditing(null);
      } else if (pinModalOpen) {
        setPinModalOpen(false);
      } else if (mobileMenuOpen) {
        setMobileMenuOpen(false);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, lightbox, editing, pinModalOpen, mobileMenuOpen, onClose]);

  useEffect(() => {
    if (!open) {
      setMobileMenuOpen(false);
      setDrawerDragOffset(null);
      drawerGestureRef.current = null;
    }
  }, [open]);

  // Native swipe-right to open and swipe-left to close the mobile Admin side menu.
  useEffect(() => {
    if (!open || !panelUnlocked || pinModalOpen || editing || lightbox) return;

    const isInteractiveOrHorizontalScroll = (target: EventTarget | null): boolean => {
      let el = target instanceof HTMLElement ? target : null;
      while (el && el !== document.body) {
        const tag = el.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.hasAttribute('data-no-drawer-swipe')) {
          return true;
        }
        const style = window.getComputedStyle(el);
        const overflowX = style.overflowX;
        if ((overflowX === 'auto' || overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 4) {
          return true;
        }
        el = el.parentElement;
      }
      return false;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (window.innerWidth >= 1024 || e.touches.length !== 1) return;
      const touch = e.touches[0];
      if (!mobileMenuOpen && isInteractiveOrHorizontalScroll(e.target)) return;
      drawerGestureRef.current = {
        startX: touch.clientX,
        startY: touch.clientY,
        lastX: touch.clientX,
        startTime: performance.now(),
        isOpen: mobileMenuOpen,
        intent: 'pending',
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      const gesture = drawerGestureRef.current;
      if (!gesture || e.touches.length !== 1) return;
      const touch = e.touches[0];
      gesture.lastX = touch.clientX;

      if (gesture.intent === 'vertical') return;

      const state = computeDrawerDragState({
        startX: gesture.startX,
        startY: gesture.startY,
        currentX: touch.clientX,
        currentY: touch.clientY,
        isOpen: gesture.isOpen,
        drawerWidth: DRAWER_WIDTH,
      });

      if (state.intent === 'vertical') {
        gesture.intent = 'vertical';
        setDrawerDragOffset(null);
        return;
      }

      if (state.intent === 'horizontal') {
        gesture.intent = 'horizontal';
        setDrawerDragOffset(state.offsetPx);
      }
    };

    const finishGesture = () => {
      const gesture = drawerGestureRef.current;
      drawerGestureRef.current = null;
      if (!gesture) return;
      if (gesture.intent === 'horizontal') {
        const dx = gesture.lastX - gesture.startX;
        const elapsed = Math.max(16, performance.now() - gesture.startTime);
        const velocityX = dx / elapsed;
        const shouldToggle = shouldCompleteDrawerSwipe({
          dx,
          velocityX,
          isOpen: gesture.isOpen,
          drawerWidth: DRAWER_WIDTH,
        });
        if (shouldToggle) {
          setMobileMenuOpen(!gesture.isOpen);
        }
      }
      setDrawerDragOffset(null);
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', finishGesture, { passive: true });
    window.addEventListener('touchcancel', finishGesture, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', finishGesture);
      window.removeEventListener('touchcancel', finishGesture);
    };
  }, [open, panelUnlocked, pinModalOpen, editing, lightbox, mobileMenuOpen]);

  // Wire device/browser Back button in strict topmost-layer order.
  useBackHandler(open, onClose);
  useBackHandler(open && adminSection !== 'reports', () => setAdminSection('reports'));
  useBackHandler(open && mobileMenuOpen, () => setMobileMenuOpen(false));
  useBackHandler(open && pinModalOpen, () => setPinModalOpen(false));
  useBackHandler(open && editing !== null, () => setEditing(null));
  useBackHandler(open && lightbox !== null, () => setLightbox(null));

  useEffect(() => {
    if (!open) return;
    let active = true;
    setPinStatusReady(false);
    getDoc(doc(db, 'adminPins', 'status'))
      .then((snap) => {
        if (!active) return;
        const exists = snap.exists() && Boolean(snap.data()?.active);
        setPinConfigured(exists);
        setPinHint('');
        setAuthTab(exists ? 'pin' : 'google');
      })
      .catch(() => {
        if (!active) return;
        setPinConfigured(false);
        setAuthTab('google');
      })
      .finally(() => {
        if (active) setPinStatusReady(true);
      });
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (isAdmin && pinVerifiedNeedGoogle && myKey !== null) {
      if (myKey && typedKey.current !== myKey) {
        setPinVerifiedNeedGoogle(false);
        setPinError('Ye PIN is Google account ka nahi hai.');
        void signOutAdmin();
        return;
      }
      setPinUnlocked(true);
      setPinVerifiedNeedGoogle(false);
    }
  }, [isAdmin, pinVerifiedNeedGoogle, myKey]);

  // Automatically purge announcements older than 15 days (plus attached media) from Firestore.
  useEffect(() => {
    if (!isAdmin || purgingRef.current || expiredAnnouncements.length === 0) return;
    const pending = expiredAnnouncements.filter((item) => !purgedIdsRef.current.has(item.id));
    if (pending.length === 0) return;

    purgingRef.current = true;
    const toDelete = pending.slice(0, 100);
    toDelete.forEach((item) => purgedIdsRef.current.add(item.id));

    (async () => {
      try {
        const batch = writeBatch(db);
        for (const item of toDelete) {
          if (item.hasMedia) {
            batch.delete(doc(db, 'announcements', item.id, 'media', 'primary'));
          }
          batch.delete(doc(db, 'announcements', item.id));
        }
        await batch.commit();
        setPurgedCount((prev) => prev + toDelete.length);
      } catch (err) {
        toDelete.forEach((item) => purgedIdsRef.current.delete(item.id));
        if (err instanceof Error && err.message.includes('permission')) {
          handleFirestoreError(err, OperationType.DELETE, 'announcements');
        }
      } finally {
        purgingRef.current = false;
      }
    })();
  }, [isAdmin, expiredAnnouncements]);

  const pullStart = useRef<{ x: number; y: number } | null>(null);
  const loadAllReports = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setErrorMsg('');
    try {
      let indexMissing = false;
      const snap = await getDocs(
        query(collectionGroup(db, 'reports'), orderBy('createdAt', 'desc'), limit(250))
      ).catch((err) => {
        if (err?.code !== 'failed-precondition') throw err;
        // Firestore index abhi nahi bana: purana tareeka chalao aur console me link dikhao.
        console.warn(err.message);
        indexMissing = true;
        return getDocs(query(collectionGroup(db, 'reports'), limit(250)));
      });
      if (indexMissing) {
        setErrorMsg('Firestore index missing: newest reports may not all be shown.');
      }
      const rows = sortReportsByNewest(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            deviceKey: String(data.deviceKey ?? ''),
            deviceLabel: String(data.deviceLabel ?? ''),
            referenceId: String(data.referenceId ?? ''),
            empName: String(data.empName ?? ''),
            empId: String(data.empId ?? ''),
            department: String(data.department ?? ''),
            mobileNo: String(data.mobileNo ?? ''),
            location: String(data.location ?? ''),
            machineName: String(data.machineName ?? ''),
            description: String(data.description ?? ''),
            status: (STATUS_OPTIONS.includes(data.status) ? data.status : 'Submitted') as ReportStatus,
            hasMedia: Boolean(data.hasMedia),
            mediaKind: data.mediaKind ?? 'none',
            mediaName: String(data.mediaName ?? ''),
            originalBytes: Number(data.originalBytes ?? 0),
            compressedBytes: Number(data.compressedBytes ?? 0),
            createdAt: toDate(data.createdAt),
            updatedAt: toDate(data.updatedAt),
          };
        })
      );
      setReports(rows);

      rows
        .filter((r) => r.hasMedia && r.deviceKey && !fetchedMediaRef.current.has(r.id))
        .slice(0, 40)
        .forEach((r) => {
          fetchedMediaRef.current.add(r.id);
          getDoc(doc(db, 'devices', r.deviceKey, 'reports', r.id, 'media', 'primary'))
            .then((mediaSnap) => {
              if (mediaSnap.exists()) {
                const md = mediaSnap.data();
                const url = String(md.dataUrl || '');
                const videoUrl = md.videoDataUrl ? String(md.videoDataUrl) : undefined;
                if (url) {
                  setMediaMap((prev) => ({ ...prev, [r.id]: { url, videoUrl } }));
                }
              }
            })
            .catch(() => {
              fetchedMediaRef.current.delete(r.id);
            });
        });
    } catch (err) {
      if (err instanceof Error && err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.LIST, 'collectionGroup/reports');
      }
      setErrorMsg('Could not load reports. Please try refreshing.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (open && panelUnlocked && adminSection === 'reports') {
      loadAllReports();
    }
  }, [open, panelUnlocked, adminSection, loadAllReports]);

  async function handlePinUnlock(e: FormEvent) {
    e.preventDefault();
    setPinError('');

    const lock = readPinLockState();
    const now = Date.now();
    if (lock.lockedUntil > now) {
      setPinError(t.pinLockedError(Math.ceil((lock.lockedUntil - now) / 1000)));
      return;
    }

    const cleanUser = loginUsername.trim();
    const cleanPin = loginPin.trim();
    if (!cleanUser || !ADMIN_PIN_LIMITS.pinPattern.test(cleanPin)) {
      const next = recordFailedPinAttempt(now);
      if (next.lockedUntil > now) {
        setPinError(t.pinLockedError(Math.ceil((next.lockedUntil - now) / 1000)));
      } else {
        setPinError(t.pinWrongError(Math.max(0, ADMIN_PIN_LIMITS.maxAttempts - next.attempts)));
      }
      return;
    }

    setPinChecking(true);
    try {
      await authPersistenceReady;
      await auth.authStateReady();
      const liveUser = auth.currentUser ?? user;
      await loadAdminRole(liveUser);
      const liveIsAdmin = isAuthorizedAdmin(liveUser);

      const pinKey = await deriveAdminPinKey(cleanUser, cleanPin);
      const snap = await getDoc(doc(db, 'adminPins', pinKey));
      typedKey.current = pinKey;
      let mine = '';
      if (liveIsAdmin && liveUser?.email) {
        const own = await getDoc(doc(db, 'adminUserPins', liveUser.email.toLowerCase()));
        mine = own.exists() ? String(own.data().key) : '';
      }
      if (snap.exists() && snap.data()?.active === true && (!mine || mine === pinKey)) {
        clearPinLockState();
        setLoginPin('');
        if (liveIsAdmin) {
          setUser(liveUser);
          setPinUnlocked(true);
          setPinVerifiedNeedGoogle(false);
        } else {
          setPinVerifiedNeedGoogle(true);
        }
      } else {
        const next = recordFailedPinAttempt();
        if (next.lockedUntil > Date.now()) {
          setPinError(t.pinLockedError(Math.ceil((next.lockedUntil - Date.now()) / 1000)));
        } else {
          setPinError(t.pinWrongError(Math.max(0, ADMIN_PIN_LIMITS.maxAttempts - next.attempts)));
        }
      }
    } catch {
      setPinError('Could not verify PIN. Please check your internet connection.');
    } finally {
      setPinChecking(false);
    }
  }

  async function handleGoogleAdminSignIn() {
    setErrorMsg('');
    try {
      const cred = await signInAdmin();
      await loadAdminRole(cred.user);
      if (isAuthorizedAdmin(cred.user)) {
        setUser(cred.user);
        setPinUnlocked(true);
        setPinVerifiedNeedGoogle(false);
      }
    } catch (err) {
      setErrorMsg(`${t.signInFailed} (${(err as { code?: string })?.code || 'unknown'})`);
    }
  }

  async function handleSavePinSetup(e: FormEvent) {
    e.preventDefault();
    setSetupMessage('');
    const errs = validateAdminPinSetup(setupUsername, setupPin, setupConfirm);
    setSetupErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSetupSaving(true);
    try {
      const newKey = await deriveAdminPinKey(setupUsername, setupPin);
      const hint = maskUsername(setupUsername);
      const batch = writeBatch(db);
      batch.set(doc(db, 'adminPins', newKey), {
        active: true,
        usernameHint: hint,
        updatedAt: serverTimestamp(),
      });
      const myEmail = auth.currentUser?.email?.toLowerCase();
      if (myEmail) batch.set(doc(db, 'adminUserPins', myEmail), { key: newKey });
      batch.set(doc(db, 'adminPins', 'status'), {
        active: true,
        usernameHint: '',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setMyKey(newKey);
      clearPinLockState();
      setPinConfigured(true);
      setPinHint(hint);
      setPinUnlocked(true);
      setSetupPin('');
      setSetupConfirm('');
      setSetupMessage(t.pinSavedMsg);
    } catch (err) {
      if (err instanceof Error && err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.WRITE, 'adminPins/status');
      }
      setSetupErrors({ pin: 'Could not save PIN. Please try again.' });
    } finally {
      setSetupSaving(false);
    }
  }

  const dateFiltered = useMemo(
    () => filterReportsByDateRange(reports, fromDate, toDateFilter),
    [reports, fromDate, toDateFilter]
  );

  const filtered = useMemo(
    () => filterReports(dateFiltered, statusFilter, search),
    [dateFiltered, statusFilter, search]
  );

  const counts = useMemo(
    () => ({
      total: reports.length,
      submitted: reports.filter((r) => r.status === 'Submitted').length,
      working: reports.filter((r) => r.status === 'Working').length,
      resolved: reports.filter((r) => r.status === 'Resolved').length,
    }),
    [reports]
  );

  const [draftStatus, setDraftStatus] = useState<Record<string, ReportStatus>>({});

  function sendResolvedMail(path: string) {
    adminEmailCall({ action: 'resolved', path }).catch((e) =>
      setErrorMsg(`Status save ho gaya, par email nahi gaya: ${e.message}`)
    );
  }

  async function handleStatusChange(report: IncidentReport, nextStatus: ReportStatus) {
    if (nextStatus === report.status) return;
    setBusyId(report.id);
    setErrorMsg('');
    const path = `devices/${report.deviceKey}/reports/${report.id}`;
    try {
      await updateDoc(doc(db, 'devices', report.deviceKey, 'reports', report.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setReports((prev) =>
        prev.map((r) => (r.id === report.id ? { ...r, status: nextStatus, updatedAt: new Date() } : r))
      );
      sendResolvedMail(path);
    } catch (err) {
      if (err instanceof Error && err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.UPDATE, path, report.deviceKey);
      }
      setErrorMsg('Could not update status.');
    } finally {
      setBusyId(null);
    }
  }

  function startEdit(report: IncidentReport) {
    setEditing(report);
    setEditForm({
      empName: report.empName,
      empId: report.empId,
      department: report.department,
      mobileNo: report.mobileNo,
      location: report.location,
      machineName: report.machineName,
      description: report.description,
      status: report.status,
    });
    setEditErrors({});
  }

  async function saveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const errs = validateIncidentForm(editForm, { allowLegacyEmpty: true });
    setEditErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setBusyId(editing.id);
    setErrorMsg('');
    const path = `devices/${editing.deviceKey}/reports/${editing.id}`;
    try {
      const updates = {
        empName: editForm.empName.trim(),
        empId: editForm.empId.trim(),
        department: editForm.department.trim(),
        mobileNo: editForm.mobileNo.trim(),
        location: editForm.location.trim(),
        machineName: editForm.machineName.trim(),
        description: editForm.description.trim(),
        status: editForm.status,
        updatedAt: serverTimestamp(),
      };
      await updateDoc(doc(db, 'devices', editing.deviceKey, 'reports', editing.id), updates);
      if (updates.status && updates.status !== editing.status) sendResolvedMail(path);
      setReports((prev) =>
        prev.map((r) =>
          r.id === editing.id
            ? {
                ...r,
                ...updates,
                updatedAt: new Date(),
              }
            : r
        )
      );
      setEditing(null);
    } catch (err) {
      if (err instanceof Error && err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.UPDATE, path, editing.deviceKey);
      }
      setErrorMsg('Could not save changes.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(report: IncidentReport) {
    setBusyId(report.id);
    setErrorMsg('');
    const path = `devices/${report.deviceKey}/reports/${report.id}`;
    try {
      const batch = writeBatch(db);
      if (report.hasMedia) {
        batch.delete(doc(db, 'devices', report.deviceKey, 'reports', report.id, 'media', 'primary'));
      }
      batch.delete(doc(db, 'devices', report.deviceKey, 'reports', report.id));
      await batch.commit();
      setReports((prev) => prev.filter((r) => r.id !== report.id));
      setConfirmDeleteId(null);
    } catch (err) {
      if (err instanceof Error && err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.DELETE, path, report.deviceKey);
      }
      setErrorMsg('Could not delete report.');
    } finally {
      setBusyId(null);
    }
  }

  if (!open) return null;

  const activeSectionTitle =
    adminSection === 'reports'
      ? t.annAdminTabReports
      : adminSection === 'announcements'
      ? t.annAdminTabPosts
      : t.settingsTab;

  const navigateSection = (section: 'reports' | 'announcements' | 'settings') => {
    setAdminSection(section);
    setMobileMenuOpen(false);
  };

  const handleLogout = () => {
    setMobileMenuOpen(false);
    setPinUnlocked(false);
    setPinVerifiedNeedGoogle(false);
    signOutAdmin();
  };

  return (
    <div
      className="fixed inset-0 z-50 h-dvh w-screen overflow-hidden overscroll-none bg-[linear-gradient(145deg,#eaf5ff_0%,#f1fbfb_46%,#ebf9f3_100%)] flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-panel-title"
    >
      {/* Subtle fixed ambient glows matching the app palette so background never bleeds through */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            'radial-gradient(920px 560px at 8% -4%, rgba(14,165,233,0.18), transparent 62%), radial-gradient(860px 520px at 94% 6%, rgba(20,184,166,0.16), transparent 60%), radial-gradient(700px 520px at 20% 92%, rgba(52,211,153,0.14), transparent 66%)',
        }}
      />

      <div className="h-[3px] w-full brand-accent-bar shrink-0" aria-hidden="true" />

      {!authReady || !pinStatusReady ? (
        <div className="flex-1 flex flex-col min-h-0">
          <header className="h-16 px-4 sm:px-6 bg-white/80 backdrop-blur-xl border-b border-slate-200/75 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <Logo className="h-9 w-9 shrink-0" padded />
              <h2 id="admin-panel-title" className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {t.adminTitle}
              </h2>
            </div>
            {!IS_ADMIN_APP && (
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white/80 hover:bg-white text-xs font-medium text-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.backToApp}</span>
            </button>
            )}
          </header>
          <div className="flex-1 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            {t.checkingSession}
          </div>
        </div>
      ) : !panelUnlocked ? (
        <div className="flex-1 flex flex-col min-h-0">
          <header className="h-16 px-4 sm:px-6 bg-white/80 backdrop-blur-xl border-b border-slate-200/75 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <Logo className="h-9 w-9 shrink-0" padded />
              <div className="min-w-0">
                <h2 id="admin-panel-title" className="text-base sm:text-lg font-bold text-slate-900 truncate">
                  {t.adminTitle}
                </h2>
                {isAdmin && user?.email && (
                  <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
                )}
              </div>
            </div>
            {!IS_ADMIN_APP && (
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white/80 hover:bg-white text-xs font-medium text-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.backToApp}</span>
            </button>
            )}
          </header>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain flex items-center justify-center p-5 sm:p-8">
            <div className="max-w-sm w-full bg-white/95 backdrop-blur-xl border border-white rounded-2xl p-6 shadow-[0_18px_46px_-24px_rgba(14,116,144,0.28)] space-y-5">
              <div className="text-center">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-100 to-teal-100 flex items-center justify-center mx-auto">
                  <ShieldCheck className="w-6 h-6 text-teal-800" aria-hidden="true" />
                </div>
                <h3 className="mt-3 text-lg font-bold text-slate-900">{t.adminSignInTitle}</h3>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{t.adminSignInDesc}</p>
              </div>

              <div
                role="tablist"
                aria-label="Admin authentication method"
                className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authTab === 'pin'}
                  onClick={() => {
                    setAuthTab('pin');
                    setErrorMsg('');
                  }}
                  className={`h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap px-2 ${
                    authTab === 'pin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.pinLoginTab}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authTab === 'google'}
                  onClick={() => {
                    setAuthTab('google');
                    setPinError('');
                  }}
                  className={`h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap px-2 ${
                    authTab === 'google' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.pinGoogleTab}
                </button>
              </div>

              {pinVerifiedNeedGoogle && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2.5">
                  <p className="leading-relaxed">{t.pinVerifiedNeedGoogle}</p>
                  <button
                    type="button"
                    onClick={handleGoogleAdminSignIn}
                    className="w-full h-10 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    {t.signInGoogle}
                  </button>
                </div>
              )}

              {authTab === 'pin' ? (
                <form onSubmit={handlePinUnlock} noValidate className="space-y-3">
                  {!pinConfigured ? (
                    <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 leading-relaxed">
                      {t.pinNotSetHint}
                    </p>
                  ) : isAdmin ? (
                    <p className="text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 leading-relaxed">
                      {t.pinGoogleLinked}
                    </p>
                  ) : (
                    <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 leading-relaxed">
                      {t.pinGoogleNotLinked}
                    </p>
                  )}
                  <div>
                    <label htmlFor="pin-login-user" className="block text-xs font-medium text-slate-700 mb-1">
                      {t.pinUsernameLabel}
                      {pinHint && (
                        <span className="ml-1.5 font-mono text-[10px] text-slate-400">({pinHint})</span>
                      )}
                    </label>
                    <input
                      id="pin-login-user"
                      type="text"
                      autoComplete="username"
                      value={loginUsername}
                      onChange={(e) => setLoginUsername(e.target.value)}
                      placeholder={t.pinUsernamePh}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-teal-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="pin-login-code" className="block text-xs font-medium text-slate-700 mb-1">
                      {t.pinCodeLabel}
                    </label>
                    <input
                      id="pin-login-code"
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      autoComplete="current-password"
                      value={loginPin}
                      onChange={(e) => setLoginPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 font-mono text-base tracking-[0.35em] text-center text-slate-900 focus:outline-none focus:border-teal-600"
                    />
                  </div>
                  {pinError && (
                    <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
                      {pinError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={pinChecking || !pinConfigured}
                    className="w-full h-11 rounded-xl bg-gradient-to-r from-blue-700 via-teal-600 to-emerald-600 hover:brightness-105 text-white text-sm font-semibold cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
                  >
                    {pinChecking && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                    {pinChecking ? t.pinVerifying : t.pinUnlockBtn}
                  </button>
                </form>
              ) : user && !isAdmin ? (
                <div className="text-center space-y-3">
                  <AlertCircle className="w-8 h-8 text-red-700 mx-auto" aria-hidden="true" />
                  <h4 className="text-sm font-bold text-slate-900">{t.accessRestricted}</h4>
                  <p className="text-xs text-slate-600">
                    <span className="font-medium">{user.email}</span> {t.notAuthorized}
                  </p>
                  <button
                    type="button"
                    onClick={() => signOutAdmin()}
                    className="w-full h-10 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-900 text-xs font-semibold cursor-pointer"
                  >
                    {t.switchAccount}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={handleGoogleAdminSignIn}
                    className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
                  >
                    {t.signInGoogle}
                  </button>
                  <EmailLogin />
                  {errorMsg && <p className="text-xs text-red-700 text-center">{errorMsg}</p>}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Desktop left sidebar — individual standalone app layout */}
          <aside className="hidden lg:flex lg:w-64 xl:w-72 shrink-0 flex-col bg-white/80 backdrop-blur-xl border-r border-slate-200/80">
            <div className="h-16 px-5 border-b border-slate-200/70 flex items-center gap-3 shrink-0">
              <Logo className="h-9 w-9 shrink-0" padded />
              <div className="min-w-0">
                <h2 id="admin-panel-title" className="text-base font-bold text-slate-900 truncate leading-tight">
                  {t.adminTitle}
                </h2>
              </div>
            </div>

            <nav aria-label="Admin sections" className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
              <button
                type="button"
                aria-current={adminSection === 'reports' ? 'page' : undefined}
                onClick={() => setAdminSection('reports')}
                data-testid="admin-nav-reports"
                className={`w-full px-4 py-3 rounded-xl border text-sm font-semibold transition-all cursor-pointer flex items-center justify-between gap-3 whitespace-nowrap ${
                  adminSection === 'reports'
                    ? 'bg-gradient-to-r from-sky-50 to-teal-50 border-teal-300/90 text-teal-950 shadow-[0_6px_18px_-12px_rgba(13,148,136,0.45)]'
                    : 'bg-white/75 border-slate-200/80 text-slate-700 hover:bg-white hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <FileText
                    className={`w-4 h-4 shrink-0 ${adminSection === 'reports' ? 'text-teal-700' : 'text-slate-500'}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{t.annAdminTabReports}</span>
                </span>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    adminSection === 'reports' ? 'text-teal-800 font-semibold' : 'text-slate-500'
                  }`}
                >
                  {counts.total}
                </span>
              </button>

              <button
                type="button"
                aria-current={adminSection === 'announcements' ? 'page' : undefined}
                onClick={() => navigateSection('announcements')}
                data-testid="admin-nav-announcements"
                className={`w-full px-4 py-3 rounded-xl border text-sm font-semibold transition-all cursor-pointer flex items-center justify-between gap-3 whitespace-nowrap ${
                  adminSection === 'announcements'
                    ? 'bg-gradient-to-r from-sky-50 to-teal-50 border-teal-300/90 text-teal-950 shadow-[0_6px_18px_-12px_rgba(13,148,136,0.45)]'
                    : 'bg-white/75 border-slate-200/80 text-slate-700 hover:bg-white hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Megaphone
                    className={`w-4 h-4 shrink-0 ${adminSection === 'announcements' ? 'text-teal-700' : 'text-slate-500'}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{t.annAdminTabPosts}</span>
                </span>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    adminSection === 'announcements' ? 'text-teal-800 font-semibold' : 'text-slate-500'
                  }`}
                >
                  {announcements.length}
                </span>
              </button>

              <button
                type="button"
                aria-current={adminSection === 'settings' ? 'page' : undefined}
                onClick={() => navigateSection('settings')}
                data-testid="admin-nav-settings"
                className={`w-full px-4 py-3 rounded-xl border text-sm font-semibold transition-all cursor-pointer flex items-center justify-between gap-3 whitespace-nowrap ${
                  adminSection === 'settings'
                    ? 'bg-gradient-to-r from-sky-50 to-teal-50 border-teal-300/90 text-teal-950 shadow-[0_6px_18px_-12px_rgba(13,148,136,0.45)]'
                    : 'bg-white/75 border-slate-200/80 text-slate-700 hover:bg-white hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Settings
                    className={`w-4 h-4 shrink-0 ${adminSection === 'settings' ? 'text-teal-700' : 'text-slate-500'}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{t.settingsTab}</span>
                </span>
              </button>
            </nav>

            <div className="p-4 border-t border-slate-200/75 space-y-2 shrink-0">
              {isAdmin && user?.email && (
                <p className="text-xs text-slate-500 truncate px-1 pb-1">{user.email}</p>
              )}
              {pinConfigured && (
                <button
                  type="button"
                  onClick={() => {
                    setPinUnlocked(false);
                    setAuthTab('pin');
                    setPinError('');
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-amber-200 bg-amber-50/70 hover:bg-amber-100 text-xs font-medium text-amber-900 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  {t.pinLockBtn}
                </button>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="w-full h-9 px-3 rounded-lg border border-red-200/80 bg-red-50/60 hover:bg-red-100/80 text-xs font-medium text-red-800 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                {t.logoutBtn}
              </button>
              {!IS_ADMIN_APP && (
              <button
                type="button"
                onClick={onClose}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white/70 hover:bg-white text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                {t.backToApp}
              </button>
              )}
            </div>
          </aside>

          {/* Main standalone workspace column */}
          <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
            {/* Desktop workspace header */}
            <header className="hidden lg:flex h-16 px-8 bg-white/72 backdrop-blur-xl border-b border-slate-200/75 items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="text-slate-500 whitespace-nowrap">{t.adminTitle}</span>
                <span className="text-slate-300" aria-hidden="true">/</span>
                <h3 className="text-base font-bold text-slate-900 truncate">
                  {activeSectionTitle}
                </h3>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {adminSection === 'reports' && (
                  <button
                    type="button"
                    onClick={loadAllReports}
                    disabled={loading}
                    aria-label={t.refresh}
                    className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white/85 hover:bg-white text-xs font-medium text-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                    <span>{t.refresh}</span>
                  </button>
                )}
                {!IS_ADMIN_APP && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close admin panel"
                  className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white/85 hover:bg-white text-xs font-medium text-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.backToApp}</span>
                </button>
                )}
              </div>
            </header>

            {/* Mobile / Tablet compact header — navigation lives in slide-out side pane */}
            <header className="lg:hidden h-14 px-3.5 bg-white/85 backdrop-blur-xl border-b border-slate-200/75 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label={t.openMenuAria}
                  aria-expanded={mobileMenuOpen}
                  data-testid="admin-mobile-menu-btn"
                  className="min-w-[40px] min-h-[40px] rounded-xl border border-slate-200/90 bg-white/90 hover:bg-white text-slate-800 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                >
                  <Menu className="w-5 h-5" aria-hidden="true" />
                </button>
                <Logo className="h-8 w-8 shrink-0" padded />
                <h2 className="text-sm font-bold text-slate-900 truncate">
                  {activeSectionTitle}
                </h2>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {adminSection === 'reports' && (
                  <button
                    type="button"
                    onClick={loadAllReports}
                    disabled={loading}
                    aria-label={t.refresh}
                    className="min-w-[38px] min-h-[38px] rounded-xl border border-slate-200 bg-white/90 text-slate-800 flex items-center justify-center cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                )}
                {!IS_ADMIN_APP && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close admin panel"
                  className="min-w-[38px] min-h-[38px] rounded-xl text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
                )}
              </div>
            </header>

            {/* Mobile slide-out left side pane (swipe right to open, swipe left to close) */}
            {(() => {
              const isDraggingDrawer = drawerDragOffset !== null;
              const drawerOffset = isDraggingDrawer
                ? drawerDragOffset
                : mobileMenuOpen
                ? DRAWER_WIDTH
                : 0;
              const drawerProgress = drawerOffset / DRAWER_WIDTH;
              const isDrawerVisible = mobileMenuOpen || isDraggingDrawer;

              return (
                <div
                  aria-hidden={!isDrawerVisible}
                  className={`lg:hidden fixed inset-0 z-[55] flex ${
                    isDrawerVisible ? '' : 'pointer-events-none'
                  }`}
                  style={{
                    backgroundColor: `rgba(2, 6, 23, ${(0.4 * drawerProgress).toFixed(3)})`,
                    backdropFilter: drawerProgress > 0.02 ? 'blur(2px)' : 'none',
                    transition: isDraggingDrawer ? 'none' : 'background-color 220ms ease-out',
                  }}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <aside
                    role="navigation"
                    aria-label="Admin mobile menu"
                    aria-hidden={!isDrawerVisible}
                    data-testid="admin-mobile-sidepane"
                    data-open={mobileMenuOpen ? 'true' : 'false'}
                    className={`w-[280px] max-w-[84vw] h-full bg-white/95 backdrop-blur-2xl border-r border-slate-200/80 shadow-2xl flex flex-col will-change-transform ${
                      isDrawerVisible ? '' : 'pointer-events-none'
                    }`}
                    style={{
                      transform: `translate3d(${drawerOffset - DRAWER_WIDTH}px, 0, 0)`,
                      transition: isDraggingDrawer
                        ? 'none'
                        : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="h-[3px] w-full brand-accent-bar shrink-0" aria-hidden="true" />
                  <div className="h-14 px-4 border-b border-slate-200/75 flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Logo className="h-8 w-8 shrink-0" padded />
                      <span className="text-sm font-bold text-slate-900 truncate">
                        {t.adminTitle}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileMenuOpen(false)}
                      aria-label={t.closeMenuAria}
                      className="min-w-[36px] min-h-[36px] rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2.5">
                    <button
                      type="button"
                      aria-current={adminSection === 'reports' ? 'page' : undefined}
                      onClick={() => navigateSection('reports')}
                      className={`w-full px-4 py-3 rounded-xl border text-sm font-semibold transition-all cursor-pointer flex items-center justify-between gap-3 whitespace-nowrap ${
                        adminSection === 'reports'
                          ? 'bg-gradient-to-r from-sky-50 to-teal-50 border-teal-300/90 text-teal-950 shadow-xs'
                          : 'bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 min-w-0">
                        <FileText
                          className={`w-4 h-4 shrink-0 ${adminSection === 'reports' ? 'text-teal-700' : 'text-slate-500'}`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{t.annAdminTabReports}</span>
                      </span>
                      <span className="font-mono text-xs text-slate-500 tabular-nums">
                        {counts.total}
                      </span>
                    </button>

                    <button
                      type="button"
                      aria-current={adminSection === 'announcements' ? 'page' : undefined}
                      onClick={() => navigateSection('announcements')}
                      className={`w-full px-4 py-3 rounded-xl border text-sm font-semibold transition-all cursor-pointer flex items-center justify-between gap-3 whitespace-nowrap ${
                        adminSection === 'announcements'
                          ? 'bg-gradient-to-r from-sky-50 to-teal-50 border-teal-300/90 text-teal-950 shadow-xs'
                          : 'bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 min-w-0">
                        <Megaphone
                          className={`w-4 h-4 shrink-0 ${adminSection === 'announcements' ? 'text-teal-700' : 'text-slate-500'}`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{t.annAdminTabPosts}</span>
                      </span>
                      <span className="font-mono text-xs text-slate-500 tabular-nums">
                        {announcements.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      aria-current={adminSection === 'settings' ? 'page' : undefined}
                      onClick={() => navigateSection('settings')}
                      className={`w-full px-4 py-3 rounded-xl border text-sm font-semibold transition-all cursor-pointer flex items-center justify-between gap-3 whitespace-nowrap ${
                        adminSection === 'settings'
                          ? 'bg-gradient-to-r from-sky-50 to-teal-50 border-teal-300/90 text-teal-950 shadow-xs'
                          : 'bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 min-w-0">
                        <Settings
                          className={`w-4 h-4 shrink-0 ${adminSection === 'settings' ? 'text-teal-700' : 'text-slate-500'}`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{t.settingsTab}</span>
                      </span>
                    </button>
                  </div>

                  <div className="p-4 border-t border-slate-200/75 space-y-2 shrink-0">
                    {isAdmin && user?.email && (
                      <p className="text-xs text-slate-500 truncate px-1 pb-1">{user.email}</p>
                    )}
                    {pinConfigured && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          setPinUnlocked(false);
                          setAuthTab('pin');
                          setPinError('');
                        }}
                        className="w-full h-10 px-3 rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-100 text-xs font-semibold text-amber-900 inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                      >
                        <Lock className="w-4 h-4" aria-hidden="true" />
                        {t.pinLockBtn}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full h-10 px-3 rounded-xl border border-red-200/90 bg-red-50/70 hover:bg-red-100 text-xs font-semibold text-red-800 inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <LogOut className="w-4 h-4" aria-hidden="true" />
                      {t.logoutBtn}
                    </button>
                    {!IS_ADMIN_APP && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onClose();
                      }}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                      {t.backToApp}
                    </button>
                    )}
                  </div>
                </aside>
              </div>
              );
            })()}

            <main
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 lg:p-8"
              onTouchStart={(e) => {
                const t0 = e.touches[0];
                pullStart.current =
                  e.currentTarget.scrollTop <= 0 ? { x: t0.clientX, y: t0.clientY } : null;
              }}
              onTouchEnd={(e) => {
                const start = pullStart.current;
                pullStart.current = null;
                if (!start || loading || e.currentTarget.scrollTop > 0) return;
                const dy = e.changedTouches[0].clientY - start.y;
                const dx = Math.abs(e.changedTouches[0].clientX - start.x);
                if (dy > 90 && dy > dx * 2) loadAllReports();
              }}
            >
              {loading && (
                <p role="status" className="mb-3 text-center text-xs text-slate-500">
                  Refreshing…
                </p>
              )}
              <div className="max-w-[1400px] w-full mx-auto space-y-5">
            {adminSection === 'settings' ? (
              <AdminSettingsTab
                adminEmail={user?.email ?? ''}
                pinHint={pinHint}
                pinConfigured={pinConfigured}
                onPinUpdated={(hint) => {
                  setPinConfigured(true);
                  setPinHint(hint);
                }}
                onSignOut={handleLogout}
              />
            ) : adminSection === 'announcements' ? (
              <AdminAnnouncementsTab
                announcements={announcements}
                purgedCount={purgedCount}
              />
            ) : (
              <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-gradient-to-br from-white to-sky-50 border border-sky-100 p-4 shadow-xs">
                <p className="text-2xl font-bold text-slate-900 tabular-nums">{counts.total}</p>
                <p className="text-xs text-slate-600 mt-0.5">{t.statTotal}</p>
              </div>
              <div className="rounded-2xl bg-gradient-to-br from-white to-indigo-50 border border-indigo-100 p-4 shadow-xs">
                <p className="text-2xl font-bold text-slate-700 tabular-nums">{counts.submitted}</p>
                <p className="text-xs text-slate-600 mt-0.5">{t.submittedCount}</p>
              </div>
              <div className="rounded-2xl bg-gradient-to-br from-white to-cyan-50 border border-cyan-100 p-4 shadow-xs">
                <p className="text-2xl font-bold text-blue-700 tabular-nums">{counts.working}</p>
                <p className="text-xs text-slate-600 mt-0.5">{t.workingCount}</p>
              </div>
              <div className="rounded-2xl bg-gradient-to-br from-white to-emerald-50 border border-emerald-100 p-4 shadow-xs">
                <p className="text-2xl font-bold text-emerald-700 tabular-nums">{counts.resolved}</p>
                <p className="text-xs text-slate-600 mt-0.5">{t.resolvedCount}</p>
              </div>
            </div>

            <div className="bg-gradient-to-r from-sky-50/75 via-white to-teal-50/75 border border-sky-200/70 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label htmlFor="export-from" className="block text-[11px] font-medium text-slate-500 mb-1">
                    {t.exportLabel} · {t.fromDate}
                  </label>
                  <input
                    id="export-from"
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-slate-900 bg-slate-50 focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="export-to" className="block text-[11px] font-medium text-slate-500 mb-1">
                    {t.toDate}
                  </label>
                  <input
                    id="export-to"
                    type="date"
                    value={toDateFilter}
                    onChange={(e) => setToDateFilter(e.target.value)}
                    className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-slate-900 bg-slate-50 focus:outline-none focus:border-slate-900"
                  />
                </div>
                <span className="h-9 inline-flex items-center text-xs text-slate-500 tabular-nums">
                  {t.reportsInRange(filtered.length)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={filtered.length === 0}
                  onClick={() => exportReportsToExcel(filtered, fromDate, toDateFilter)}
                  className="h-9 px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                  {t.exportExcel}
                </button>
                <button
                  type="button"
                  disabled={filtered.length === 0}
                  onClick={() => exportReportsToPdf(filtered, fromDate, toDateFilter)}
                  className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  {t.exportPdf}
                </button>
              </div>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div
                role="tablist"
                aria-label="Filter admin reports by status"
                className="grid grid-cols-5 sm:inline-flex sm:w-auto w-full items-center gap-1 p-1 bg-gradient-to-r from-sky-100/70 via-slate-100/80 to-teal-100/70 border border-sky-200/60 rounded-xl"
              >
                {ADMIN_TABS.map((tab) => {
                  const active = statusFilter === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-label={t.statusLabels[tab]}
                      onClick={() => setStatusFilter(tab)}
                      className={`px-1.5 sm:px-3 py-1.5 min-h-[34px] text-[11px] sm:text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap text-center ${
                        active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span className="sm:hidden">{t.mobileStatusLabels[tab]}</span>
                      <span className="hidden sm:inline">{t.statusLabels[tab]}</span>
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full lg:w-72">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.adminSearchPh}
                  aria-label={t.adminSearchPh}
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>

            {errorMsg && (
              <div role="alert" className="px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                {errorMsg}
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              {loading && reports.length === 0 ? (
                <div className="p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t.loadingAllReports}
                </div>
              ) : filtered.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-sm font-medium text-slate-900">{t.noReportsFound}</p>
                  <p className="mt-1 text-xs text-slate-500">{t.tryAnotherFilter}</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                        <th className="py-3 px-4 whitespace-nowrap">{t.colRefDate}</th>
                        <th className="py-3 px-4 whitespace-nowrap">{t.colEmployee}</th>
                        <th className="py-3 px-4 min-w-[300px]">{t.colDetailsMedia}</th>
                        <th className="py-3 px-4 whitespace-nowrap">{t.colStatus}</th>
                        <th className="py-3 px-4 whitespace-nowrap text-right">{t.colActions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 align-top">
                      {filtered.map((r) => {
                        const mediaEntry = mediaMap[r.id];
                        const isConfirming = confirmDeleteId === r.id;
                        const isBusy = busyId === r.id;

                        return (
                          <tr key={r.id} className="hover:bg-slate-50/60 transition-colors">
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <p className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                                {r.referenceId}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                                {formatReportDate(r.createdAt)}
                              </p>
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <p className="text-sm font-medium text-slate-900">{r.empName || '—'}</p>
                              <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                                {r.empId || '—'}
                              </p>
                              {r.department && (
                                <p className="mt-0.5 text-[11px] text-slate-600">
                                  {t.deptShort}: {r.department}
                                </p>
                              )}
                              {r.mobileNo && (
                                <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                                  {r.mobileNo}
                                </p>
                              )}
                            </td>

                            <td className="py-3.5 px-4">
                              <div className="flex items-start gap-3">
                                {r.hasMedia && (
                                  <button
                                    type="button"
                                    disabled={!mediaEntry}
                                    onClick={() => mediaEntry && setLightbox({ report: r, media: mediaEntry })}
                                    aria-label={`Preview media for ${r.referenceId}`}
                                    className="relative w-20 h-16 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0 cursor-pointer disabled:cursor-default"
                                  >
                                    {mediaEntry?.url ? (
                                      <img
                                        src={mediaEntry.url}
                                        alt={`Media for ${r.referenceId}`}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <span className="w-full h-full flex items-center justify-center text-[10px] text-slate-400">
                                        …
                                      </span>
                                    )}
                                    {r.mediaKind === 'video' && (
                                      <span className="absolute inset-0 bg-slate-950/35 flex items-center justify-center">
                                        <Play className="w-4 h-4 text-white fill-white" aria-hidden="true" />
                                      </span>
                                    )}
                                  </button>
                                )}
                                <div className="min-w-0">
                                  {(r.location || r.machineName) && (
                                    <p className="text-[11px] text-slate-500 mb-1">
                                      {r.location && `${t.locShort}: ${r.location}`}
                                      {r.location && r.machineName && ' · '}
                                      {r.machineName && `${t.machineShort}: ${r.machineName}`}
                                    </p>
                                  )}
                                  <p className="text-sm text-slate-800 leading-snug break-words">
                                    {r.description || '—'}
                                  </p>
                                  {r.hasMedia && (
                                    <p className="mt-1 text-[11px] font-medium text-slate-500">
                                      {r.mediaKind === 'video'
                                        ? mediaEntry?.videoUrl
                                          ? t.videoAttachedLabel
                                          : t.videoFrameLabel
                                        : t.photoAttachedLabel}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <select
                                aria-label={`Status for ${r.referenceId}`}
                                value={draftStatus[r.id] ?? r.status}
                                disabled={isBusy}
                                onChange={(e) => setDraftStatus((p) => ({ ...p, [r.id]: e.target.value as ReportStatus }))}
                                className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-900 cursor-pointer"
                              >
                                {STATUS_OPTIONS.map((st) => (
                                  <option key={st} value={st}>
                                    {t.statusLabels[st]}
                                  </option>
                                ))}
                              </select>
                              {draftStatus[r.id] && draftStatus[r.id] !== r.status && (
                                <button type="button" disabled={isBusy}
                                  onClick={() => handleStatusChange(r, draftStatus[r.id])}
                                  className="ml-2 h-9 px-3 rounded-lg bg-slate-900 text-white text-xs font-medium cursor-pointer">
                                  Submit
                                </button>
                              )}
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap text-right">
                              {isConfirming ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleDelete(r)}
                                    className="h-8 px-2.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-medium cursor-pointer"
                                  >
                                    {t.deleteBtn}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="h-8 px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
                                  >
                                    {t.cancelBtn}
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => startEdit(r)}
                                    aria-label={`Edit ${r.referenceId}`}
                                    className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(r.id)}
                                    aria-label={`Delete ${r.referenceId}`}
                                    className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-600 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
              </>
            )}
              </div>
              <footer className="max-w-[1400px] w-full mx-auto mt-6 border-t border-slate-300/45 pt-4 pb-1 text-center">
                <p className="text-[11px] sm:text-xs font-medium tracking-[0.06em] text-slate-500">
                  Designed and Developed by SURAJ GUPTA
                </p>
              </footer>
            </main>
          </div>
        </div>
      )}

      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-report-title"
          className="fixed inset-0 z-[60] bg-slate-950/60 flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setEditing(null);
          }}
        >
          <form
            onSubmit={saveEdit}
            noValidate
            className="bg-white w-full max-w-lg rounded-2xl p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 id="edit-report-title" className="text-lg font-bold text-slate-900">
                {t.editPrefix} {editing.referenceId}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close edit dialog"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-name" className="block text-xs font-medium text-slate-700 mb-1">
                  {t.empName}
                </label>
                <input
                  id="edit-name"
                  type="text"
                  value={editForm.empName}
                  onChange={(e) => setEditForm((p) => ({ ...p, empName: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-slate-900"
                />
                {editErrors.empName && <p className="mt-1 text-xs text-red-700">{editErrors.empName}</p>}
              </div>
              <div>
                <label htmlFor="edit-id" className="block text-xs font-medium text-slate-700 mb-1">
                  {t.empId}
                </label>
                <input
                  id="edit-id"
                  type="text"
                  value={editForm.empId}
                  onChange={(e) => setEditForm((p) => ({ ...p, empId: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 font-mono text-sm focus:outline-none focus:border-slate-900"
                />
                {editErrors.empId && <p className="mt-1 text-xs text-red-700">{editErrors.empId}</p>}
              </div>
              <div>
                <label htmlFor="edit-dept" className="block text-xs font-medium text-slate-700 mb-1">
                  {t.department}
                </label>
                <input
                  id="edit-dept"
                  type="text"
                  value={editForm.department}
                  onChange={(e) => setEditForm((p) => ({ ...p, department: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-slate-900"
                />
                {editErrors.department && <p className="mt-1 text-xs text-red-700">{editErrors.department}</p>}
              </div>
              <div>
                <label htmlFor="edit-mobile" className="block text-xs font-medium text-slate-700 mb-1">
                  {t.mobileNo}
                </label>
                <input
                  id="edit-mobile"
                  type="tel"
                  value={editForm.mobileNo}
                  onChange={(e) => setEditForm((p) => ({ ...p, mobileNo: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 font-mono text-sm focus:outline-none focus:border-slate-900"
                />
                {editErrors.mobileNo && <p className="mt-1 text-xs text-red-700">{editErrors.mobileNo}</p>}
              </div>
              <div>
                <label htmlFor="edit-loc" className="block text-xs font-medium text-slate-700 mb-1">
                  {t.location}
                </label>
                <input
                  id="edit-loc"
                  type="text"
                  value={editForm.location}
                  onChange={(e) => setEditForm((p) => ({ ...p, location: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-slate-900"
                />
                {editErrors.location && <p className="mt-1 text-xs text-red-700">{editErrors.location}</p>}
              </div>
              <div>
                <label htmlFor="edit-machine" className="block text-xs font-medium text-slate-700 mb-1">
                  {t.machineName}
                </label>
                <input
                  id="edit-machine"
                  type="text"
                  value={editForm.machineName}
                  onChange={(e) => setEditForm((p) => ({ ...p, machineName: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-slate-900"
                />
                {editErrors.machineName && <p className="mt-1 text-xs text-red-700">{editErrors.machineName}</p>}
              </div>
            </div>

            <div>
              <label htmlFor="edit-status" className="block text-xs font-medium text-slate-700 mb-1">
                {t.colStatus}
              </label>
              <select
                id="edit-status"
                value={editForm.status}
                onChange={(e) => setEditForm((p) => ({ ...p, status: e.target.value as ReportStatus }))}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:border-slate-900"
              >
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {t.statusLabels[st]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="edit-desc" className="block text-xs font-medium text-slate-700 mb-1">
                {t.description}
              </label>
              <textarea
                id="edit-desc"
                rows={4}
                value={editForm.description}
                onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-slate-900"
              />
              {editErrors.description && (
                <p className="mt-1 text-xs text-red-700">{editErrors.description}</p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="h-10 px-4 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {t.cancelBtn}
              </button>
              <button
                type="submit"
                disabled={busyId === editing.id}
                className="h-10 px-5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {t.saveChanges}
              </button>
            </div>
          </form>
        </div>
      )}

      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Full media preview for ${lightbox.report.referenceId}`}
          className="fixed inset-0 z-[70] bg-slate-950/85 flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setLightbox(null);
          }}
        >
          <div className="max-w-3xl w-full bg-white rounded-2xl p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <p className="font-mono text-xs font-semibold text-slate-900">
                {lightbox.report.referenceId} · {lightbox.report.mediaName}
              </p>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Close preview"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {lightbox.media.videoUrl ? (
              <video
                src={lightbox.media.videoUrl}
                poster={lightbox.media.url}
                controls
                playsInline
                autoPlay
                className="w-full max-h-[70vh] rounded-xl bg-slate-950"
              />
            ) : (
              <img
                src={lightbox.media.url}
                alt={`Full preview for ${lightbox.report.referenceId}`}
                referrerPolicy="no-referrer"
                className="w-full max-h-[70vh] object-contain rounded-xl bg-slate-100"
              />
            )}
          </div>
        </div>
      )}
      {pinModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pin-setup-title"
          className="fixed inset-0 z-[65] bg-slate-950/60 flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setPinModalOpen(false);
          }}
        >
          <form
            onSubmit={handleSavePinSetup}
            noValidate
            className="bg-white w-full max-w-md rounded-2xl p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="pin-setup-title" className="text-base font-bold text-slate-900">
                  {t.pinSetupTitle}
                </h3>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{t.pinSetupDesc}</p>
              </div>
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                aria-label="Close PIN setup"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="setup-user" className="block text-xs font-medium text-slate-700 mb-1">
                  {t.pinUsernameLabel}
                </label>
                <input
                  id="setup-user"
                  type="text"
                  maxLength={32}
                  value={setupUsername}
                  onChange={(e) => setSetupUsername(e.target.value)}
                  placeholder={t.pinUsernamePh}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
                />
                {setupErrors.username && (
                  <p className="mt-1 text-xs text-red-700">{setupErrors.username}</p>
                )}
              </div>

              <div>
                <label htmlFor="setup-pin" className="block text-xs font-medium text-slate-700 mb-1">
                  {t.pinCodeLabel}
                </label>
                <input
                  id="setup-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={setupPin}
                  onChange={(e) => setSetupPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 font-mono text-base tracking-[0.35em] text-center focus:outline-none focus:border-teal-600"
                />
                {setupErrors.pin && <p className="mt-1 text-xs text-red-700">{setupErrors.pin}</p>}
              </div>

              <div>
                <label htmlFor="setup-confirm" className="block text-xs font-medium text-slate-700 mb-1">
                  {t.pinConfirmLabel}
                </label>
                <input
                  id="setup-confirm"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={setupConfirm}
                  onChange={(e) => setSetupConfirm(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 font-mono text-base tracking-[0.35em] text-center focus:outline-none focus:border-teal-600"
                />
                {setupErrors.confirmPin && (
                  <p className="mt-1 text-xs text-red-700">{setupErrors.confirmPin}</p>
                )}
              </div>
            </div>

            {setupMessage && (
              <p role="status" className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl">
                {setupMessage}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="h-10 px-4 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {t.cancelBtn}
              </button>
              <button
                type="submit"
                disabled={setupSaving}
                className="h-10 px-5 rounded-xl bg-gradient-to-r from-blue-700 via-teal-600 to-emerald-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
              >
                {setupSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                {setupSaving ? t.pinSaving : t.pinSaveBtn}
              </button>
            </div>

            <div className="pt-3 border-t border-slate-100">
              {confirmSignOut ? (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 space-y-2">
                  <p className="text-[11px] text-red-900 leading-relaxed">{t.pinSignOutGoogleConfirm}</p>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmSignOut(false)}
                      className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 cursor-pointer"
                    >
                      {t.cancelBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmSignOut(false);
                        setPinModalOpen(false);
                        setPinUnlocked(false);
                        setPinVerifiedNeedGoogle(false);
                        signOutAdmin();
                      }}
                      className="h-8 px-3 rounded-lg bg-red-700 hover:bg-red-800 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      {t.signOut}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmSignOut(true)}
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 hover:bg-red-50 hover:border-red-200 text-xs font-medium text-slate-600 hover:text-red-700 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  {t.pinSignOutGoogleBtn}
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
