import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTraitSignature,
  detectBrowserAndOS,
  formatShortKey,
  sha256Hex,
} from './device';

test('detectBrowserAndOS extracts clean family and OS', () => {
  const result = detectBrowserAndOS(
    'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/128.0.0.0 Mobile Safari/537.36',
    'Linux armv8l'
  );
  assert.deepEqual(result, { browser: 'Chrome', os: 'Android' });
});

test('buildTraitSignature stays identical across screen rotation', () => {
  const portrait = buildTraitSignature({
    userAgent: 'Mozilla/5.0 (iPhone) Safari/605.1.15',
    platform: 'iPhone',
    language: 'en-IN',
    timezone: 'Asia/Kolkata',
    screenWidth: 390,
    screenHeight: 844,
    colorDepth: 24,
    hardwareConcurrency: 6,
    maxTouchPoints: 5,
  });
  const landscape = buildTraitSignature({
    userAgent: 'Mozilla/5.0 (iPhone) Safari/605.1.15',
    platform: 'iPhone',
    language: 'en-IN',
    timezone: 'Asia/Kolkata',
    screenWidth: 844,
    screenHeight: 390,
    colorDepth: 24,
    hardwareConcurrency: 6,
    maxTouchPoints: 5,
  });
  assert.equal(portrait.signature, landscape.signature);
  assert.equal(portrait.label, 'Safari on iOS');
});

test('sha256Hex produces 64-char lowercase hex and formatShortKey truncates cleanly', async () => {
  const hash = await sha256Hex('safedesk-device-check');
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.equal(formatShortKey(hash), `${hash.slice(0, 6)}…${hash.slice(-4)}`);
});
