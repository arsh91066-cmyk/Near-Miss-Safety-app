import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DRAWER_WIDTH,
  computeDrawerDragState,
  shouldCompleteDrawerSwipe,
} from './swipeDrawer';

test('computeDrawerDragState tracks right swipe from closed state and clamps cleanly', () => {
  const pending = computeDrawerDragState({
    startX: 20,
    startY: 200,
    currentX: 25,
    currentY: 202,
    isOpen: false,
  });
  assert.equal(pending.intent, 'pending');
  assert.equal(pending.progress, 0);

  const sliding = computeDrawerDragState({
    startX: 20,
    startY: 200,
    currentX: 160,
    currentY: 206,
    isOpen: false,
  });
  assert.equal(sliding.intent, 'horizontal');
  assert.equal(sliding.offsetPx, 140);
  assert.equal(sliding.progress, 0.5);

  const wrongDir = computeDrawerDragState({
    startX: 160,
    startY: 200,
    currentX: 80,
    currentY: 204,
    isOpen: false,
  });
  assert.equal(wrongDir.offsetPx, 0);
  assert.equal(wrongDir.progress, 0);

  const clampedMax = computeDrawerDragState({
    startX: 0,
    startY: 200,
    currentX: DRAWER_WIDTH + 120,
    currentY: 200,
    isOpen: false,
  });
  assert.equal(clampedMax.offsetPx, DRAWER_WIDTH);
  assert.equal(clampedMax.progress, 1);
});

test('computeDrawerDragState cancels on vertical scroll and supports left swipe to close', () => {
  const vertical = computeDrawerDragState({
    startX: 40,
    startY: 200,
    currentX: 46,
    currentY: 260,
    isOpen: false,
  });
  assert.equal(vertical.intent, 'vertical');

  const closing = computeDrawerDragState({
    startX: 220,
    startY: 200,
    currentX: 100,
    currentY: 205,
    isOpen: true,
  });
  assert.equal(closing.intent, 'horizontal');
  assert.equal(closing.offsetPx, DRAWER_WIDTH - 120);
});

test('shouldCompleteDrawerSwipe handles both distance threshold and quick flick velocity', () => {
  assert.equal(shouldCompleteDrawerSwipe({ dx: 110, velocityX: 0.1, isOpen: false }), true);
  assert.equal(shouldCompleteDrawerSwipe({ dx: 40, velocityX: 0.6, isOpen: false }), true);
  assert.equal(shouldCompleteDrawerSwipe({ dx: 40, velocityX: 0.1, isOpen: false }), false);

  assert.equal(shouldCompleteDrawerSwipe({ dx: -100, velocityX: -0.1, isOpen: true }), true);
  assert.equal(shouldCompleteDrawerSwipe({ dx: -40, velocityX: -0.6, isOpen: true }), true);
  assert.equal(shouldCompleteDrawerSwipe({ dx: -40, velocityX: -0.1, isOpen: true }), false);
});
