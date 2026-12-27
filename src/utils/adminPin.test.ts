import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANNOUNCEMENT_TTL_DAYS,
  ANNOUNCEMENT_TTL_MS,
  computeAnnouncementExpiresAt,
  countUnreadAnnouncements,
  deriveAdminPinKey,
  getAnnouncementDaysLeft,
  isAnnouncementExpired,
  maskUsername,
  sortAnnouncements,
  splitExpiredAnnouncements,
  validateAdminPinSetup,
} from './adminPin';

test('validateAdminPinSetup enforces username format and exact 6-digit PIN', () => {
  const bad = validateAdminPinSetup('ab', '1234', '5678');
  assert.ok(bad.username);
  assert.ok(bad.pin);
  assert.ok(bad.confirmPin);

  const badChars = validateAdminPinSetup('admin user!', '12345a');
  assert.ok(badChars.username);
  assert.ok(badChars.pin);

  assert.deepEqual(validateAdminPinSetup('Oswal_Admin', '482910', '482910'), {});
});

test('deriveAdminPinKey produces case-insensitive 64-char SHA-256 hex', async () => {
  const a = await deriveAdminPinKey('Admin', '482910');
  const b = await deriveAdminPinKey('  admin ', '482910');
  const c = await deriveAdminPinKey('admin', '482911');
  assert.match(a, /^[a-f0-9]{64}$/);
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test('maskUsername, countUnreadAnnouncements, and sortAnnouncements work accurately', () => {
  assert.equal(maskUsername('admin'), 'a***n');
  assert.equal(maskUsername('ab'), 'a*');
  assert.equal(countUnreadAnnouncements(['a', 'b', 'c'], ['b']), 2);
  assert.equal(countUnreadAnnouncements(['a', 'b'], ['a', 'b']), 0);

  const sorted = sortAnnouncements([
    { id: 'old-pin', pinned: true, createdAt: new Date('2026-01-01') },
    { id: 'new', pinned: false, createdAt: new Date('2026-01-10') },
    { id: 'old', pinned: false, createdAt: new Date('2026-01-05') },
  ]);
  assert.deepEqual(sorted.map((x) => x.id), ['old-pin', 'new', 'old']);
});

test('15-day announcement expiry helpers filter and count remaining days accurately', () => {
  const now = new Date('2026-12-25T12:00:00Z').getTime();
  const fresh = { id: 'fresh', createdAt: new Date(now - 2 * 24 * 60 * 60 * 1000) };
  const borderline = { id: 'borderline', createdAt: new Date(now - ANNOUNCEMENT_TTL_MS + 1000) };
  const expiredLegacy = { id: 'expired-legacy', createdAt: new Date(now - ANNOUNCEMENT_TTL_MS) };
  const expiredExplicit = {
    id: 'expired-explicit',
    createdAt: new Date(now - 5 * 24 * 60 * 60 * 1000),
    expiresAt: new Date(now - 1000),
  };
  const pendingTimestamp = { id: 'pending', createdAt: null };

  assert.equal(ANNOUNCEMENT_TTL_DAYS, 15);
  assert.equal(
    computeAnnouncementExpiresAt(now).getTime(),
    now + 15 * 24 * 60 * 60 * 1000
  );
  assert.equal(isAnnouncementExpired(fresh, now), false);
  assert.equal(isAnnouncementExpired(borderline, now), false);
  assert.equal(isAnnouncementExpired(expiredLegacy, now), true);
  assert.equal(isAnnouncementExpired(expiredExplicit, now), true);
  assert.equal(isAnnouncementExpired(pendingTimestamp, now), false);

  assert.equal(getAnnouncementDaysLeft(fresh, now), 13);
  assert.equal(getAnnouncementDaysLeft(borderline, now), 1);
  assert.equal(getAnnouncementDaysLeft(expiredLegacy, now), 0);
  assert.equal(getAnnouncementDaysLeft(pendingTimestamp, now), null);

  const { active, expired } = splitExpiredAnnouncements(
    [fresh, borderline, expiredLegacy, expiredExplicit, pendingTimestamp],
    now
  );
  assert.deepEqual(active.map((x) => x.id), ['fresh', 'borderline', 'pending']);
  assert.deepEqual(expired.map((x) => x.id), ['expired-legacy', 'expired-explicit']);
});
