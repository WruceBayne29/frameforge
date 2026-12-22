import { useSyncExternalStore } from 'react';
import type { Vec3 } from './viewer/build';

/**
 * The pointer's position on the working plane, for the status bar. Kept outside the model
 * store: it changes on every pointer move and only the readout needs it.
 */
let current: Vec3 | null = null;
const listeners = new Set<() => void>();

export function setCursorPoint(point: Vec3 | null): void {
  if (point === current) return;
  if (point && current && point.every((v, k) => v === current?.[k])) return;
  current = point;
  listeners.forEach((l) => l());
}

export function getCursorPoint(): Vec3 | null {
  return current;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCursorPoint(): Vec3 | null {
  return useSyncExternalStore(subscribe, getCursorPoint, () => null);
}
