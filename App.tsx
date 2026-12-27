import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { BellRing, ClipboardList, FilePlus2, Languages, Megaphone, Shield, X } from 'lucide-react';
import { db, handleFirestoreError, testConnection } from './firebase';
import {
  OperationType,
  type AnnouncementItem,
  type DeviceInfo,
  type IncidentReport,
  type PendingOfflineReport,
} from './types';
import {
  countUnreadAnnouncements,
  loadReadAnnouncementIds,
  saveReadAnnouncementIds,
  sortAnnouncements,
  splitExpiredAnnouncements,
} from './utils/adminPin';
import {
  buildNotificationBody,
  detectNewAnnouncements,
  getNotificationPermission,
  loadAlertPrefs,
  loadNotifiedState,
  playAnnouncementSound,
  requestNotificationPermission,
  saveAlertPrefs,
  saveNotifiedIds,
  showSystemAnnouncementNotification,
  triggerDeviceVibration,
  unlockAnnouncementAudio,
} from './utils/announcementAlerts';
import { registerCurrentDevice, verifyDevice } from './utils/device';
import { initBackNavigation, subscribeExitHint, useBackHandler } from './utils/backNavigation';
import { useLang } from './utils/i18n';
import {
  listPendingReports,
  removePendingReport,
  updatePendingReportState,
} from './utils/offlineQueue';
import { commitIncidentReport } from './utils/submitReport';
import { Logo } from './components/Logo';
import { SplashScreen } from './components/SplashScreen';
import { ReportForm } from './components/ReportForm';
import { HistorySection } from './components/HistorySection';
import { AnnouncementsView } from './components/AnnouncementsView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineBanner } from './components/OfflineBanner';

function toDate(value: unknown): Date | null {
  if (value && typeof value === 'object' && 'toDate' in value) {
    return (value as Timestamp).toDate();
  }
  return null;
}

const SPLASH_SESSION_KEY = 'oswal_splash_shown_v1';

function shouldShowSplashOnBoot(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1' || params.get('tab') === 'announcements') {
    return false;
  }
  try {
    return window.sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1';
  } catch {
    return true;
  }
}

function getInitialTab(): 'report' | 'history' | 'announcements' {
  if (typeof window === 'undefined') return 'report';
  const params = new URLSearchParams(window.location.search);
  return params.get('tab') === 'announcements' ? 'announcements' : 'report';
}

// Admin website: Cloudflare me VITE_APP_MODE=admin set karo.
// Users wali website ke build me admin panel ka code shamil hi nahi hota.
const IS_ADMIN_APP = import.meta.env.VITE_APP_MODE === 'admin';
const AdminPanel = import.meta.env.VITE_APP_MODE === 'admin'
  ? lazy(() => import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel })))
  : null;

export default function App() {
  const { t, toggleLang } = useLang();
  const [showSplash, setShowSplash] = useState(shouldShowSplashOnBoot);

  const handleSplashDone = useCallback(() => {
    try {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors in restricted browsing modes.
    }
    setShowSplash(false);
  }, []);

  useEffect(() => {
    if (!showSplash) return;
    try {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors in restricted browsing modes.
    }
  }, [showSplash]);
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [reports, setReports] = useState<IncidentReport[]>([]);
  const [pendingReports, setPendingReports] = useState<PendingOfflineReport[]>([]);
  const [syncingPending, setSyncingPending] = useState(false);
  const syncingRef = useRef(false);
  const [loadingReports, setLoadingReports] = useState(true);
  const [activeTab, setActiveTab] = useState<'report' | 'history' | 'announcements'>(getInitialTab);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [readAnnouncementIds, setReadAnnouncementIds] = useState<string[]>(() =>
    loadReadAnnouncementIds()
  );
  const [adminOpen] = useState(IS_ADMIN_APP);
  const adminOpenRef = useRef(false);
  const [showExitHint, setShowExitHint] = useState(false);
  const [banner, setBanner] = useState<{ text: string; tone: 'success' | 'warning' } | null>(null);
  const [annToast, setAnnToast] = useState<AnnouncementItem | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => getNotificationPermission());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => loadAlertPrefs().soundEnabled);
  const soundEnabledRef = useRef(soundEnabled);
  const readIdsRef = useRef<Set<string>>(new Set(readAnnouncementIds));
  const notifiedIdsRef = useRef<Set<string>>(new Set(loadNotifiedState().ids));
  const hasBaselineRef = useRef<boolean>(loadNotifiedState().hasBaseline);
  const annToastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    adminOpenRef.current = adminOpen;
  }, [adminOpen]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    readIdsRef.current = new Set(readAnnouncementIds);
  }, [readAnnouncementIds]);

  useEffect(() => {
    const unlock = () => {
      unlockAnnouncementAudio();
    };
    window.addEventListener('pointerdown', unlock, { passive: true, once: true });
    window.addEventListener('keydown', unlock, { passive: true, once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'OPEN_ANNOUNCEMENTS') {
        setShowSplash(false);
        setActiveTab('announcements');
        setAnnToast(null);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (annToastTimerRef.current !== null) {
        window.clearTimeout(annToastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const cleanupNav = initBackNavigation();
    const unsubHint = subscribeExitHint(setShowExitHint);
    return () => {
      unsubHint();
      cleanupNav();
    };
  }, []);

  useBackHandler(!showSplash && activeTab !== 'report', () => {
    setActiveTab('report');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  useEffect(() => {
    testConnection();
    let active = true;
    verifyDevice().then((info) => {
      if (active) setDevice(info);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'announcements'), limit(50));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const items: AnnouncementItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title ?? ''),
            message: String(data.message ?? ''),
            authorLabel: String(data.authorLabel ?? 'Admin Team'),
            pinned: Boolean(data.pinned),
            hasMedia: Boolean(data.hasMedia),
            mediaKind: data.mediaKind ?? 'none',
            mediaName: String(data.mediaName ?? ''),
            originalBytes: Number(data.originalBytes ?? 0),
            compressedBytes: Number(data.compressedBytes ?? 0),
            createdAt: toDate(data.createdAt),
            expiresAt: toDate(data.expiresAt),
          };
        });
        const sorted = sortAnnouncements(items);
        setAnnouncements(sorted);

        const { active: activeOnly } = splitExpiredAnnouncements(sorted);
        const activeIds = activeOnly.map((a) => a.id);

        if (!hasBaselineRef.current) {
          for (const id of activeIds) notifiedIdsRef.current.add(id);
          saveNotifiedIds(notifiedIdsRef.current);
          hasBaselineRef.current = true;
          return;
        }

        const newlyArrived = detectNewAnnouncements(
          activeOnly,
          notifiedIdsRef.current,
          readIdsRef.current,
          true
        );

        if (newlyArrived.length > 0) {
          for (const item of activeOnly) {
            notifiedIdsRef.current.add(item.id);
          }
          saveNotifiedIds(notifiedIdsRef.current);

          if (!adminOpenRef.current) {
            const latest = newlyArrived[0];
            setAnnToast(latest);
            if (annToastTimerRef.current !== null) {
              window.clearTimeout(annToastTimerRef.current);
            }
            annToastTimerRef.current = window.setTimeout(() => {
              setAnnToast(null);
            }, 10000);

            if (soundEnabledRef.current) {
              playAnnouncementSound().catch(() => {});
              triggerDeviceVibration();
            }

            showSystemAnnouncementNotification({
              id: latest.id,
              title: latest.title || 'New announcement',
              message: latest.message,
              onClick: () => {
                setActiveTab('announcements');
                setAnnToast(null);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              },
            }).catch(() => {});
          }
        }
      },
      () => {
        // Keep existing list silently on transient offline/network error.
      }
    );
    return () => unsubscribe();
  }, []);

  const refreshPending = useCallback(async (deviceKey?: string) => {
    const items = await listPendingReports(deviceKey);
    setPendingReports(items);
    return items;
  }, []);

  const syncPendingReports = useCallback(async () => {
    if (!device || device.status !== 'verified' || syncingRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const queued = await listPendingReports(device.deviceKey);
    if (queued.length === 0) {
      setPendingReports([]);
      return;
    }

    syncingRef.current = true;
    setSyncingPending(true);
    let uploaded = 0;

    try {
      for (const item of queued) {
        await updatePendingReportState(item.localId, 'syncing');
        setPendingReports((prev) =>
          prev.map((p) => (p.localId === item.localId ? { ...p, syncState: 'syncing' } : p))
        );
        try {
          await commitIncidentReport({
            deviceKey: item.deviceKey,
            deviceLabel: item.deviceLabel,
            fingerprintHash: item.fingerprintHash,
            referenceId: item.referenceId,
            empName: item.empName,
            empId: item.empId,
            department: item.department,
            mobileNo: item.mobileNo,
            location: item.location,
            machineName: item.machineName,
            description: item.description,
            media: item.media,
          });
          await removePendingReport(item.localId);
          uploaded += 1;
        } catch (err) {
          await updatePendingReportState(
            item.localId,
            'failed',
            err instanceof Error ? err.message : 'Upload failed'
          );
        }
      }
      await refreshPending(device.deviceKey);
      if (uploaded > 0) {
        setBanner({ text: t.syncedBanner(uploaded), tone: 'success' });
      }
    } finally {
      syncingRef.current = false;
      setSyncingPending(false);
    }
  }, [device, refreshPending, t]);

  useEffect(() => {
    if (!device || device.status !== 'verified') {
      setReports([]);
      setLoadingReports(false);
      return;
    }

    refreshPending(device.deviceKey).then((items) => {
      if (items.length > 0 && navigator.onLine) {
        syncPendingReports();
      }
    });

    const onOnline = () => {
      syncPendingReports();
    };
    window.addEventListener('online', onOnline);

    setLoadingReports(true);
    const reportsPath = `devices/${device.deviceKey}/reports`;
    const q = query(
      collection(db, 'devices', device.deviceKey, 'reports'),
      where('deviceKey', '==', device.deviceKey),
      orderBy('createdAt', 'desc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setReports(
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
              status: data.status ?? 'Submitted',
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
        setLoadingReports(false);
      },
      (err) => {
        setLoadingReports(false);
        handleFirestoreError(err, OperationType.LIST, reportsPath, device.deviceKey);
      }
    );

    return () => {
      unsubscribe();
      window.removeEventListener('online', onOnline);
    };
  }, [device, refreshPending, syncPendingReports]);

  async function handleReverifyDevice() {
    const fresh = await registerCurrentDevice();
    setDevice(fresh);
  }

  async function handleRemovePending(localId: string) {
    await removePendingReport(localId);
    if (device) {
      await refreshPending(device.deviceKey);
    }
  }

  function jumpTo(section: 'report' | 'history') {
    setActiveTab(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openAnnouncements() {
    setActiveTab('announcements');
    setAnnToast(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleEnableNotifications() {
    unlockAnnouncementAudio();
    const perm = await requestNotificationPermission();
    setNotificationPermission(perm);
    if (perm === 'granted' && soundEnabledRef.current) {
      playAnnouncementSound().catch(() => {});
    }
  }

  function handleToggleSound() {
    unlockAnnouncementAudio();
    setSoundEnabled((prev) => {
      const next = !prev;
      saveAlertPrefs({ soundEnabled: next });
      if (next) {
        playAnnouncementSound().catch(() => {});
      }
      return next;
    });
  }

  function handleTestSound() {
    unlockAnnouncementAudio();
    playAnnouncementSound().catch(() => {});
    triggerDeviceVibration();
  }

  function handleMarkAnnouncementRead(id: string) {
    setReadAnnouncementIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      saveReadAnnouncementIds(next);
      return next;
    });
  }

  const { active: activeAnnouncements, expired: expiredAnnouncements } = useMemo(
    () => splitExpiredAnnouncements(announcements),
    [announcements]
  );

  function handleMarkAllAnnouncementsRead() {
    const allIds = activeAnnouncements.map((a) => a.id);
    setReadAnnouncementIds((prev) => {
      const next = Array.from(new Set([...prev, ...allIds]));
      saveReadAnnouncementIds(next);
      return next;
    });
  }

  const readAnnouncementSet = useMemo(() => new Set(readAnnouncementIds), [readAnnouncementIds]);
  const unreadAnnouncementCount = useMemo(
    () =>
      countUnreadAnnouncements(
        activeAnnouncements.map((a) => a.id),
        readAnnouncementIds
      ),
    [activeAnnouncements, readAnnouncementIds]
  );

  const counts = useMemo(
    () => ({
      total: reports.length,
      open: reports.filter((r) => r.status !== 'Resolved').length,
      resolved: reports.filter((r) => r.status === 'Resolved').length,
    }),
    [reports]
  );

  if (showSplash) {
    return <SplashScreen onContinue={handleSplashDone} />;
  }

  return (
    <div className="min-h-screen flex flex-col text-slate-900 pb-20 md:pb-6">
      <header className="sticky top-0 z-30 bg-white/68 backdrop-blur-xl border-b border-white/75 shadow-[0_6px_24px_-16px_rgba(14,116,144,0.22)]">
        <div className="h-[3px] w-full brand-accent-bar" aria-hidden="true" />
        <div className="max-w-5xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-3 sm:gap-8">
          <a
            href="#report"
            onClick={(e) => {
              e.preventDefault();
              jumpTo('report');
            }}
            aria-label="Oswal Cables home"
            className="inline-flex items-center shrink-0 whitespace-nowrap"
          >
            <Logo className="h-10 w-10 sm:h-11 sm:w-11" padded />
          </a>

          <PWAInstallButton />

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => jumpTo('report')}
              className={`hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'report' ? 'text-teal-700 font-semibold' : ''
              }`}
            >
              {t.navReport}
            </button>
            <button
              type="button"
              onClick={() => jumpTo('history')}
              className={`hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'history' ? 'text-teal-700 font-semibold' : ''
              }`}
            >
              {t.navHistory}
            </button>
            <button
              type="button"
              onClick={openAnnouncements}
              className={`hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                activeTab === 'announcements' ? 'text-teal-700 font-semibold' : ''
              }`}
            >
              {t.navAnnouncements}
              {unreadAnnouncementCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 text-white text-[10px] font-bold leading-none tabular-nums">
                  {unreadAnnouncementCount > 9 ? '9+' : unreadAnnouncementCount}
                </span>
              )}
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleLang}
              aria-label={t.langToggleAria}
              data-testid="lang-toggle"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg border border-sky-200/80 bg-gradient-to-r from-sky-50 to-teal-50 hover:from-sky-100 hover:to-teal-100 text-xs font-semibold text-slate-900 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <Languages className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
              {t.langToggle}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 sm:space-y-8">

        {banner && (
          <div
            role="status"
            className={`flex items-center justify-between gap-4 px-4 py-3 rounded-xl border text-sm shadow-xs ${
              banner.tone === 'warning'
                ? 'bg-gradient-to-r from-amber-50 to-orange-50/80 border-amber-300 text-amber-950'
                : 'bg-gradient-to-r from-emerald-50 to-teal-50/80 border-emerald-200 text-emerald-900'
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs font-medium underline cursor-pointer shrink-0"
            >
              {t.dismiss}
            </button>
          </div>
        )}

        {activeTab === 'announcements' ? (
          <AnnouncementsView
            announcements={activeAnnouncements}
            readIds={readAnnouncementSet}
            unreadCount={unreadAnnouncementCount}
            notificationPermission={notificationPermission}
            soundEnabled={soundEnabled}
            onEnableNotifications={handleEnableNotifications}
            onToggleSound={handleToggleSound}
            onTestSound={handleTestSound}
            onMarkRead={handleMarkAnnouncementRead}
            onMarkAllRead={handleMarkAllAnnouncementsRead}
          />
        ) : activeTab === 'history' ? (
          <HistorySection
            device={device}
            reports={reports}
            pendingReports={pendingReports}
            syncingPending={syncingPending}
            loading={loadingReports}
            onReverifyDevice={handleReverifyDevice}
            onSyncPending={syncPendingReports}
            onRemovePending={handleRemovePending}
          />
        ) : (
          <section id="report">
            <ReportForm
              device={device}
              counts={counts}
              onSubmitted={(refId) => setBanner({ text: t.submittedBanner(refId), tone: 'success' })}
              onQueuedOffline={(refId) => {
                setBanner({ text: t.queuedBanner(refId), tone: 'warning' });
                if (device) refreshPending(device.deviceKey);
              }}
              onJumpToHistory={() => jumpTo('history')}
            />
          </section>
        )}
      </main>

      <footer className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-3 pb-5">
        <div className="border-t border-slate-300/45 pt-4 text-center">
          <p className="text-[11px] sm:text-xs font-medium tracking-[0.06em] text-slate-500">
            Designed and Developed by SURAJ GUPTA
          </p>
        </div>
      </footer>

      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/75 backdrop-blur-xl border-t border-white/80 shadow-[0_-8px_28px_-16px_rgba(14,116,144,0.22)]"
      >
        <div className="h-[2px] w-full brand-accent-bar opacity-70" aria-hidden="true" />
        <div className="h-14 grid grid-cols-3">
          <button
            type="button"
            onClick={() => jumpTo('report')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer whitespace-nowrap px-1 ${
              activeTab === 'report' ? 'text-teal-700' : 'text-slate-500'
            }`}
          >
            <FilePlus2 className="w-5 h-5" aria-hidden="true" />
            {t.navReport}
          </button>
          <button
            type="button"
            onClick={() => jumpTo('history')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer whitespace-nowrap px-1 ${
              activeTab === 'history' ? 'text-teal-700' : 'text-slate-500'
            }`}
          >
            <ClipboardList className="w-5 h-5" aria-hidden="true" />
            {t.navHistory}
          </button>
          <button
            type="button"
            onClick={openAnnouncements}
            aria-label={
              unreadAnnouncementCount > 0
                ? `${t.navAnnouncements} (${t.annUnreadBadge(unreadAnnouncementCount)})`
                : t.navAnnouncements
            }
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer whitespace-nowrap px-1 ${
              activeTab === 'announcements' ? 'text-teal-700' : 'text-slate-500'
            }`}
          >
            <span className="relative inline-flex">
              <Megaphone className="w-5 h-5" aria-hidden="true" />
              {unreadAnnouncementCount > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 text-white text-[10px] font-bold leading-none flex items-center justify-center tabular-nums shadow-xs ring-2 ring-white">
                  {unreadAnnouncementCount > 9 ? '9+' : unreadAnnouncementCount}
                </span>
              )}
            </span>
            {t.navAnnouncements}
          </button>
        </div>
      </nav>

      {AdminPanel && (
        <Suspense fallback={<div className="fixed inset-0 z-[100] bg-white flex items-center justify-center text-sm text-slate-500">Loading…</div>}>
          <AdminPanel
            open={adminOpen}
            onClose={() => {}}
            announcements={activeAnnouncements}
            expiredAnnouncements={expiredAnnouncements}
          />
        </Suspense>
      )}
      <OfflineBanner pendingCount={pendingReports.length} />

      {annToast && (
        <div
          role="alert"
          aria-live="assertive"
          data-testid="announcement-toast"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-[75] w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white/95 backdrop-blur-2xl border border-teal-200/90 shadow-[0_20px_50px_-18px_rgba(14,116,144,0.4)] overflow-hidden animate-fade-up"
        >
          <div className="h-[3px] w-full bg-gradient-to-r from-orange-500 via-amber-500 to-teal-500" aria-hidden="true" />
          <div className="p-3.5 flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-rose-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <BellRing className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-orange-600">
                {t.annNotifNewLabel}
              </p>
              <p className="text-sm font-bold text-slate-900 truncate">{annToast.title}</p>
              <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">
                {buildNotificationBody(annToast.message, 110)}
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleMarkAnnouncementRead(annToast.id);
                    openAnnouncements();
                  }}
                  className="h-8 px-3 rounded-lg bg-gradient-to-r from-blue-600 to-teal-600 hover:from-blue-700 hover:to-teal-700 text-white text-xs font-semibold cursor-pointer"
                >
                  {t.annNotifViewBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setAnnToast(null)}
                  className="h-8 px-2.5 rounded-lg text-slate-600 hover:bg-slate-100 text-xs font-medium cursor-pointer"
                >
                  {t.dismiss}
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAnnToast(null)}
              aria-label={t.dismiss}
              className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {showExitHint && (
        <div
          role="status"
          aria-live="polite"
          data-testid="exit-hint-toast"
          className="fixed left-1/2 -translate-x-1/2 bottom-20 md:bottom-8 z-[80] px-4 py-2 rounded-full bg-slate-900/92 text-white text-xs font-medium shadow-lg backdrop-blur-sm pointer-events-none whitespace-nowrap"
        >
          {t.pressBackAgainExit}
        </div>
      )}
    </div>
  );
}
