export const DRAWER_WIDTH = 280;
export const SWIPE_START_SLOP_PX = 10;
export const SWIPE_OPEN_RATIO = 0.32;
export const SWIPE_CLOSE_RATIO = 0.28;
export const SWIPE_VELOCITY_THRESHOLD = 0.35;

export interface DrawerDragInput {
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  isOpen: boolean;
  drawerWidth?: number;
}

export interface DrawerDragResult {
  intent: 'pending' | 'horizontal' | 'vertical';
  offsetPx: number;
  progress: number;
}

export function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function computeDrawerDragState({
  startX,
  startY,
  currentX,
  currentY,
  isOpen,
  drawerWidth = DRAWER_WIDTH,
}: DrawerDragInput): DrawerDragResult {
  const dx = currentX - startX;
  const dy = currentY - startY;
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);

  if (absX < SWIPE_START_SLOP_PX && absY < SWIPE_START_SLOP_PX) {
    return {
      intent: 'pending',
      offsetPx: isOpen ? drawerWidth : 0,
      progress: isOpen ? 1 : 0,
    };
  }

  if (absY > absX * 1.15) {
    return {
      intent: 'vertical',
      offsetPx: isOpen ? drawerWidth : 0,
      progress: isOpen ? 1 : 0,
    };
  }

  // Only allow sliding right to open and sliding left to close.
  const rawOffset = isOpen ? drawerWidth + dx : dx;
  const offsetPx = clampNumber(rawOffset, 0, drawerWidth);
  return {
    intent: 'horizontal',
    offsetPx,
    progress: drawerWidth > 0 ? offsetPx / drawerWidth : 0,
  };
}

export function shouldCompleteDrawerSwipe({
  dx,
  velocityX,
  isOpen,
  drawerWidth = DRAWER_WIDTH,
}: {
  dx: number;
  velocityX: number;
  isOpen: boolean;
  drawerWidth?: number;
}): boolean {
  if (!isOpen) {
    return dx > drawerWidth * SWIPE_OPEN_RATIO || (dx > 28 && velocityX > SWIPE_VELOCITY_THRESHOLD);
  }
  return dx < -drawerWidth * SWIPE_CLOSE_RATIO || (dx < -28 && velocityX < -SWIPE_VELOCITY_THRESHOLD);
}
