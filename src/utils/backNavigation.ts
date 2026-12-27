import { useEffect, useRef } from 'react';

interface BackEntry {
  id: number;
  onBack: () => void;
}

const backStack: BackEntry[] = [];
const exitHintListeners = new Set<(visible: boolean) => void>();

let nextId = 1;
let initialized = false;
let sentinelArmed = false;
let lastRootBackAt = 0;
let hintTimer: number | null = null;
const EXIT_CONFIRM_WINDOW_MS = 2200;

function emitExitHint(visible: boolean) {
  exitHintListeners.forEach((fn) => fn(visible));
}

function clearExitHint() {
  if (hintTimer !== null) {
    window.clearTimeout(hintTimer);
    hintTimer = null;
  }
  emitExitHint(false);
}

function armSentinel() {
  if (typeof window === 'undefined' || sentinelArmed) return;
  try {
    window.history.pushState({ oswalAppSentinel: true }, '');
    sentinelArmed = true;
  } catch {
    // Ignore history restrictions in sandboxed environments.
  }
}

function handlePopState() {
  sentinelArmed = false;

  if (backStack.length > 0) {
    clearExitHint();
    lastRootBackAt = 0;
    const top = backStack.pop();
    armSentinel();
    top?.onBack();
    return;
  }

  const now = Date.now();
  if (lastRootBackAt > 0 && now - lastRootBackAt < EXIT_CONFIRM_WINDOW_MS) {
    clearExitHint();
    lastRootBackAt = 0;
    // Allow normal browser/device exit on the second back press.
    window.history.back();
    return;
  }

  lastRootBackAt = now;
  armSentinel();
  emitExitHint(true);
  if (hintTimer !== null) {
    window.clearTimeout(hintTimer);
  }
  hintTimer = window.setTimeout(() => {
    hintTimer = null;
    emitExitHint(false);
  }, EXIT_CONFIRM_WINDOW_MS);
}

function handleFirstGesture() {
  armSentinel();
}

export function initBackNavigation(): () => void {
  if (typeof window === 'undefined' || initialized) {
    return () => {};
  }
  initialized = true;

  try {
    const state = window.history.state as { oswalAppSentinel?: boolean } | null;
    if (!state?.oswalAppSentinel) {
      window.history.replaceState({ oswalAppRoot: true }, '');
      armSentinel();
    } else {
      sentinelArmed = true;
    }
  } catch {
    // Ignore history restrictions.
  }

  window.addEventListener('popstate', handlePopState);
  window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
  window.addEventListener('keydown', handleFirstGesture, { passive: true });

  return () => {
    window.removeEventListener('popstate', handlePopState);
    window.removeEventListener('pointerdown', handleFirstGesture);
    window.removeEventListener('keydown', handleFirstGesture);
    clearExitHint();
    initialized = false;
    sentinelArmed = false;
  };
}

export function subscribeExitHint(listener: (visible: boolean) => void): () => void {
  exitHintListeners.add(listener);
  return () => {
    exitHintListeners.delete(listener);
  };
}

export function useBackHandler(active: boolean, onBack: () => void) {
  const onBackRef = useRef(onBack);
  useEffect(() => {
    onBackRef.current = onBack;
  }, [onBack]);

  useEffect(() => {
    if (!active) return;
    armSentinel();
    const entry: BackEntry = {
      id: nextId++,
      onBack: () => onBackRef.current(),
    };
    backStack.push(entry);
    return () => {
      const idx = backStack.findIndex((item) => item.id === entry.id);
      if (idx !== -1) {
        backStack.splice(idx, 1);
      }
    };
  }, [active]);
}
