import { sha256Hex } from './device';

export const ADMIN_PIN_LIMITS = {
  usernameMin: 3,
  usernameMax: 32,
  usernamePattern: /^[a-zA-Z0-9._-]+$/,
  pinPattern: /^[0-9]{6}$/,
  maxAttempts: 5,
  lockoutMs: 60_000,
} as const;

const LOCK_STORAGE_KEY = 'safedesk_admin_pin_lock_v1';
const READ_ANN_KEY = 'safedesk_read_announcements_v1';

export function validateAdminPinSetup(username: string, pin: string, confirmPin?: string): {
  username?: string;
  pin?: string;
  confirmPin?: string;
} {
  const errors: { username?: string; pin?: string; confirmPin?: string } = {};
  const cleanUser = username.trim();
  const cleanPin = pin.trim();

  if (cleanUser.length < ADMIN_PIN_LIMITS.usernameMin || cleanUser.length > ADMIN_PIN_LIMITS.usernameMax) {
    errors.username = `Enter ${ADMIN_PIN_LIMITS.usernameMin}–${ADMIN_PIN_LIMITS.usernameMax} characters.`;
  } else if (!ADMIN_PIN_LIMITS.usernamePattern.test(cleanUser)) {
    errors.username = 'Use only letters, numbers, dot, -, or _.';
  }
  if (!ADMIN_PIN_LIMITS.pinPattern.test(cleanPin)) {
    errors.pin = 'Enter exactly 6 digits.';
  }
  if (confirmPin !== undefined && confirmPin.trim() !== cleanPin) {
    errors.confirmPin = 'PINs do not match.';
  }
  return errors;
}

export function maskUsername(username: string): string {
  const clean = username.trim();
  if (clean.length <= 2) return `${clean[0] ?? '*'}*`;
  return `${clean[0]}${'*'.repeat(Math.min(clean.length - 2, 6))}${clean[clean.length - 1]}`;
}

export async function deriveAdminPinKey(username: string, pin: string): Promise<string> {
  const normalized = `oswal-admin-pin-v1::${username.trim().toLowerCase()}::${pin.trim()}`;
  return sha256Hex(normalized);
}

interface LockState {
  attempts: number;
  lockedUntil: number;
}

export function readPinLockState(): LockState {
  try {
    const raw = localStorage.getItem(LOCK_STORAGE_KEY);
    if (!raw) return { attempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<LockState>;
    return {
      attempts: Number(parsed.attempts) || 0,
      lockedUntil: Number(parsed.lockedUntil) || 0,
    };
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
}

export function recordFailedPinAttempt(now = Date.now()): LockState {
  const current = readPinLockState();
  const baseAttempts = current.lockedUntil > 0 && now >= current.lockedUntil ? 0 : current.attempts;
  const attempts = baseAttempts + 1;
  const next: LockState =
    attempts >= ADMIN_PIN_LIMITS.maxAttempts
      ? { attempts, lockedUntil: now + ADMIN_PIN_LIMITS.lockoutMs }
      : { attempts, lockedUntil: 0 };
  try {
    localStorage.setItem(LOCK_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function clearPinLockState() {
  try {
    localStorage.removeItem(LOCK_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function loadReadAnnouncementIds(): string[] {
  try {
    const raw = localStorage.getItem(READ_ANN_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveReadAnnouncementIds(ids: string[]) {
  try {
    // Keep the most recent 200 read IDs so localStorage stays compact.
    localStorage.setItem(READ_ANN_KEY, JSON.stringify(Array.from(new Set(ids)).slice(-200)));
  } catch {
    // ignore
  }
}

export function countUnreadAnnouncements(ids: string[], readIds: string[]): number {
  const readSet = new Set(readIds);
  let count = 0;
  for (const id of ids) {
    if (!readSet.has(id)) count += 1;
  }
  return count;
}

export function sortAnnouncements<T extends { pinned: boolean; createdAt: Date | null }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    const ta = a.createdAt ? a.createdAt.getTime() : 0;
    const tb = b.createdAt ? b.createdAt.getTime() : 0;
    return tb - ta;
  });
}

export const ANNOUNCEMENT_TTL_DAYS = 15;
export const ANNOUNCEMENT_TTL_MS = ANNOUNCEMENT_TTL_DAYS * 24 * 60 * 60 * 1000;

export function computeAnnouncementExpiresAt(baseMs = Date.now()): Date {
  return new Date(baseMs + ANNOUNCEMENT_TTL_MS);
}

export function getAnnouncementExpiryMs(item: {
  createdAt: Date | null;
  expiresAt?: Date | null;
}): number | null {
  if (item.expiresAt instanceof Date && !Number.isNaN(item.expiresAt.getTime())) {
    return item.expiresAt.getTime();
  }
  if (item.createdAt instanceof Date && !Number.isNaN(item.createdAt.getTime())) {
    return item.createdAt.getTime() + ANNOUNCEMENT_TTL_MS;
  }
  return null;
}

export function isAnnouncementExpired(
  item: { createdAt: Date | null; expiresAt?: Date | null },
  nowMs = Date.now()
): boolean {
  const expiryMs = getAnnouncementExpiryMs(item);
  return expiryMs !== null && nowMs >= expiryMs;
}

export function getAnnouncementDaysLeft(
  item: { createdAt: Date | null; expiresAt?: Date | null },
  nowMs = Date.now()
): number | null {
  const expiryMs = getAnnouncementExpiryMs(item);
  if (expiryMs === null) return null;
  const remainingMs = expiryMs - nowMs;
  if (remainingMs <= 0) return 0;
  return Math.max(1, Math.min(ANNOUNCEMENT_TTL_DAYS, Math.ceil(remainingMs / (24 * 60 * 60 * 1000))));
}

export function splitExpiredAnnouncements<
  T extends { createdAt: Date | null; expiresAt?: Date | null }
>(items: T[], nowMs = Date.now()): { active: T[]; expired: T[] } {
  const active: T[] = [];
  const expired: T[] = [];
  for (const item of items) {
    if (isAnnouncementExpired(item, nowMs)) {
      expired.push(item);
    } else {
      active.push(item);
    }
  }
  return { active, expired };
}
