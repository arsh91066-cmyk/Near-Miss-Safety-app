import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNotificationBody, detectNewAnnouncements } from './announcementAlerts';

test('detectNewAnnouncements suppresses initial seed alerts when no baseline exists', () => {
  const incoming = [{ id: 'a1' }, { id: 'a2' }];
  assert.deepEqual(detectNewAnnouncements(incoming, new Set(), new Set(), false), []);
});

test('detectNewAnnouncements returns only unseen and unread announcements after baseline', () => {
  const incoming = [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }, { id: 'a4' }];
  const known = new Set(['a1', 'a2']);
  const read = new Set(['a3']);
  const result = detectNewAnnouncements(incoming, known, read, true);
  assert.deepEqual(
    result.map((x) => x.id),
    ['a4']
  );
});

test('detectNewAnnouncements handles empty lists safely', () => {
  assert.deepEqual(detectNewAnnouncements([], new Set(['a1']), new Set(), true), []);
});

test('buildNotificationBody collapses whitespace and truncates long messages', () => {
  assert.equal(buildNotificationBody('  Helmet   check\nrequired  '), 'Helmet check required');
  const longText = 'Safety notice '.repeat(20);
  const clipped = buildNotificationBody(longText, 50);
  assert.equal(clipped.length <= 50, true);
  assert.equal(clipped.endsWith('…'), true);
});
