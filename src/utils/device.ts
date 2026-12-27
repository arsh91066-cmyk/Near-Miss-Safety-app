import type { DeviceInfo } from '../types';

const STORAGE_KEY = 'safedesk_device_v1';

interface StoredDeviceRecord {
  deviceId: string;
  fingerprintHash: string;
}

export interface RawDeviceTraits {
  userAgent: string;
  platform: string;
  language: string;
  timezone: string;
  screenWidth: number;
  screenHeight: number;
  colorDepth: number;
  hardwareConcurrency: number;
  maxTouchPoints: number;
}

export function detectBrowserAndOS(ua: string, platform: string): { browser: string; os: string } {
  let browser = 'Browser';
  if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/Chrome\//.test(ua) && !/Chromium\//.test(ua)) browser = 'Chrome';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) browser = 'Safari';

  let os = platform || 'Device';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return { browser, os };
}

export function buildTraitSignature(traits: RawDeviceTraits): {
  signature: string;
  browser: string;
  os: string;
  screen: string;
  label: string;
} {
  const { browser, os } = detectBrowserAndOS(traits.userAgent, traits.platform);
  const longSide = Math.max(traits.screenWidth, traits.screenHeight);
  const shortSide = Math.min(traits.screenWidth, traits.screenHeight);
  const screenLabel = `${longSide}×${shortSide}`;
  const signature = [
    browser,
    os,
    traits.language,
    traits.timezone,
    screenLabel,
    traits.colorDepth,
    traits.hardwareConcurrency,
    traits.maxTouchPoints,
  ].join('|');

  return {
    signature,
    browser,
    os,
    screen: screenLabel,
    label: `${browser} on ${os}`.slice(0, 100),
  };
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function randomHex(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function formatShortKey(deviceKey: string): string {
  return `${deviceKey.slice(0, 6)}…${deviceKey.slice(-4)}`;
}

function readTraits(): RawDeviceTraits {
  const nav = globalThis.navigator;
  const scr = globalThis.screen;
  return {
    userAgent: nav.userAgent || '',
    platform: nav.platform || '',
    language: nav.language || 'en',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    screenWidth: scr.width || 0,
    screenHeight: scr.height || 0,
    colorDepth: scr.colorDepth || 24,
    hardwareConcurrency: nav.hardwareConcurrency || 0,
    maxTouchPoints: nav.maxTouchPoints || 0,
  };
}

function loadStoredRecord(): StoredDeviceRecord | null {
  try {
    const raw = globalThis.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDeviceRecord>;
    if (
      typeof parsed.deviceId === 'string' &&
      /^[a-f0-9]{64}$/.test(parsed.deviceId) &&
      typeof parsed.fingerprintHash === 'string' &&
      /^[a-f0-9]{64}$/.test(parsed.fingerprintHash)
    ) {
      return { deviceId: parsed.deviceId, fingerprintHash: parsed.fingerprintHash };
    }
    return null;
  } catch {
    return null;
  }
}

export async function verifyDevice(): Promise<DeviceInfo> {
  const traits = readTraits();
  const info = buildTraitSignature(traits);
  const fingerprintHash = await sha256Hex(info.signature);
  const existing = loadStoredRecord();

  if (!existing) {
    const created: StoredDeviceRecord = { deviceId: randomHex(32), fingerprintHash };
    try {
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(created));
    } catch {
      // ignore storage quota errors
    }
    const deviceKey = await sha256Hex(`${created.deviceId}::${fingerprintHash}`);
    return {
      deviceKey,
      shortKey: formatShortKey(deviceKey),
      fingerprintHash,
      label: info.label,
      browser: info.browser,
      os: info.os,
      screen: info.screen,
      timezone: traits.timezone,
      status: 'verified',
    };
  }

  // Key hamesha pehli baar wale fingerprint se banti hai, taaki phone ki
  // language/settings badalne par purani history na khoye.
  const deviceKey = await sha256Hex(`${existing.deviceId}::${existing.fingerprintHash}`);
  return {
    deviceKey,
    shortKey: formatShortKey(deviceKey),
    fingerprintHash,
    label: info.label,
    browser: info.browser,
    os: info.os,
    screen: info.screen,
    timezone: traits.timezone,
    status: 'verified',
  };
}

export async function registerCurrentDevice(): Promise<DeviceInfo> {
  try {
    globalThis.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return verifyDevice();
}
