import { useSyncExternalStore } from 'react';

let pendingCount = 0;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

export function beginLoading(): void {
  pendingCount += 1;
  notify();
}

export function endLoading(): void {
  pendingCount = Math.max(0, pendingCount - 1);
  notify();
}

export async function trackLoading<T>(promise: Promise<T>): Promise<T> {
  beginLoading();
  try {
    return await promise;
  } finally {
    endLoading();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): boolean {
  return pendingCount > 0;
}

export function useGlobalLoading(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
