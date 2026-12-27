const NOTIFIED_IDS_KEY = 'safedesk_notified_announcements_v1';
const ALERT_PREFS_KEY = 'safedesk_ann_alert_prefs_v1';
const MAX_STORED_IDS = 200;

export interface AnnouncementAlertPrefs {
  soundEnabled: boolean;
}

export function buildNotificationBody(message: string, maxLen = 140): string {
  const collapsed = message.replace(/\s+/g, ' ').trim();
  if (collapsed.length <= maxLen) return collapsed;
  return `${collapsed.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

export function detectNewAnnouncements<T extends { id: string }>(
  incoming: T[],
  knownIds: Set<string>,
  readIds: Set<string>,
  hasBaseline: boolean
): T[] {
  if (!hasBaseline) return [];
  return incoming.filter((item) => !knownIds.has(item.id) && !readIds.has(item.id));
}

export function loadNotifiedState(): { hasBaseline: boolean; ids: string[] } {
  try {
    const raw = localStorage.getItem(NOTIFIED_IDS_KEY);
    if (raw === null) return { hasBaseline: false, ids: [] };
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { hasBaseline: false, ids: [] };
    return {
      hasBaseline: true,
      ids: parsed.filter((x): x is string => typeof x === 'string'),
    };
  } catch {
    return { hasBaseline: false, ids: [] };
  }
}

export function saveNotifiedIds(ids: Iterable<string>): void {
  try {
    const deduped = Array.from(new Set(ids)).slice(-MAX_STORED_IDS);
    localStorage.setItem(NOTIFIED_IDS_KEY, JSON.stringify(deduped));
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
}

export function loadAlertPrefs(): AnnouncementAlertPrefs {
  try {
    const raw = localStorage.getItem(ALERT_PREFS_KEY);
    if (!raw) return { soundEnabled: true };
    const parsed = JSON.parse(raw) as Partial<AnnouncementAlertPrefs>;
    return {
      soundEnabled: parsed.soundEnabled !== false,
    };
  } catch {
    return { soundEnabled: true };
  }
}

export function saveAlertPrefs(prefs: AnnouncementAlertPrefs): void {
  try {
    localStorage.setItem(ALERT_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

export function unlockAnnouncementAudio(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  } catch {
    // Ignore audio initialization failures on restricted environments.
  }
}

export async function playAnnouncementSound(): Promise<boolean> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }
    if (ctx.state !== 'running') return false;

    const now = ctx.currentTime;
    const notes = [
      { freq: 880, start: 0, dur: 0.24, gain: 0.22 },
      { freq: 1174.66, start: 0.14, dur: 0.34, gain: 0.24 },
      { freq: 1318.51, start: 0.28, dur: 0.48, gain: 0.18 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const env = ctx.createGain();
      const overEnv = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(note.freq * 2, now + note.start);

      env.gain.setValueAtTime(0.0001, now + note.start);
      env.gain.exponentialRampToValueAtTime(note.gain, now + note.start + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.dur);

      overEnv.gain.setValueAtTime(0.0001, now + note.start);
      overEnv.gain.exponentialRampToValueAtTime(note.gain * 0.22, now + note.start + 0.012);
      overEnv.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.dur * 0.7);

      osc.connect(env);
      env.connect(ctx.destination);
      overtone.connect(overEnv);
      overEnv.connect(ctx.destination);

      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.02);
      overtone.start(now + note.start);
      overtone.stop(now + note.start + note.dur + 0.02);
    }

    return true;
  } catch {
    return false;
  }
}

export function triggerDeviceVibration(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([160, 70, 180]);
    }
  } catch {
    // Ignore unsupported vibration API errors.
  }
}

export async function showSystemAnnouncementNotification(options: {
  id: string;
  title: string;
  message: string;
  onClick?: () => void;
}): Promise<boolean> {
  if (getNotificationPermission() !== 'granted') return false;

  const body = buildNotificationBody(options.message);
  const tag = `announcement-${options.id}`;
  const notificationOptions: NotificationOptions & {
    renotify?: boolean;
    vibrate?: number[];
  } = {
    body,
    icon: '/nearmiss-192x192.png',
    badge: '/nearmiss-192x192.png',
    tag,
    renotify: true,
    vibrate: [160, 70, 180],
    data: { url: '/?tab=announcements', id: options.id },
  };

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(options.title, notificationOptions);
        return true;
      }
    }
  } catch {
    // Fall back to direct Notification constructor below.
  }

  try {
    const n = new Notification(options.title, {
      body,
      icon: '/nearmiss-192x192.png',
      tag,
    });
    n.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus errors in restricted frames.
      }
      n.close();
      options.onClick?.();
    };
    return true;
  } catch {
    return false;
  }
}
