import type { PendingOfflineReport } from '../types';

const DB_NAME = 'oswal_safety_offline_v1';
const STORE_NAME = 'pending_reports';
const LS_FALLBACK_KEY = 'oswal_safety_pending_reports_v1';

function openQueueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'localId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open offline database'));
  });
}

function readFallback(): PendingOfflineReport[] {
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeFallback(items: PendingOfflineReport[]) {
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(items));
  } catch {
    // storage quota full
  }
}

export async function listPendingReports(deviceKey?: string): Promise<PendingOfflineReport[]> {
  try {
    const db = await openQueueDb();
    const items = await new Promise<PendingOfflineReport[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as PendingOfflineReport[]) || []);
      req.onerror = () => reject(req.error ?? new Error('Failed reading offline queue'));
    });
    db.close();
    const filtered = deviceKey ? items.filter((i) => i.deviceKey === deviceKey) : items;
    return filtered.sort((a, b) => b.queuedAt - a.queuedAt);
  } catch {
    const items = readFallback();
    const filtered = deviceKey ? items.filter((i) => i.deviceKey === deviceKey) : items;
    return filtered.sort((a, b) => b.queuedAt - a.queuedAt);
  }
}

export async function savePendingReport(report: PendingOfflineReport): Promise<void> {
  try {
    const db = await openQueueDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(report);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed saving offline report'));
    });
    db.close();
  } catch {
    const items = readFallback().filter((i) => i.localId !== report.localId);
    items.unshift(report);
    writeFallback(items);
  }
}

export async function removePendingReport(localId: string): Promise<void> {
  try {
    const db = await openQueueDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(localId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed removing offline report'));
    });
    db.close();
  } catch {
    writeFallback(readFallback().filter((i) => i.localId !== localId));
  }
}

export async function updatePendingReportState(
  localId: string,
  syncState: PendingOfflineReport['syncState'],
  lastError?: string
): Promise<void> {
  const all = await listPendingReports();
  const target = all.find((i) => i.localId === localId);
  if (!target) return;
  await savePendingReport({ ...target, syncState, lastError });
}

export function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (!err) return false;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code).toLowerCase() : '';
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    msg.includes('offline') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('unavailable') ||
    msg.includes('client is offline')
  );
}
