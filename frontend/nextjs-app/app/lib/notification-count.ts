import {createContext, useContext, useEffect, useState} from 'react';
import {fetchUnreadNotificationCount, hasAuthSession} from './api';
import {startPolling} from './polling';

const changed = 'myaaptha:notifications-read';
export const NotificationCount = createContext(0);
export const useNotificationCount = () => useContext(NotificationCount);

// Broadcast an invalidation only. Each tab reads its own authenticated count.
let updates:BroadcastChannel|undefined;
export function notificationsRead() {
  window.dispatchEvent(new Event(changed));
  try { updates?.postMessage('refresh'); } catch { /* A closed tab will refresh on resume. */ }
}

const online = () => navigator.onLine !== false;

export function useWorkspaceCount(enabled:boolean, interval:number) {
  const [count,setCount] = useState(0);
  useEffect(() => {
    if (!enabled || !hasAuthSession()) { setCount(0); return; }
    let active = true;
    let pending = false;
    let version = 0;
    let channel:BroadcastChannel|undefined;
    const refresh = async () => {
      if (pending || !active || document.hidden || !online()) return;
      pending = true;
      try {
        do {
          const snapshot = version;
          if (!hasAuthSession()) { setCount(0); return; }
          const result = await fetchUnreadNotificationCount();
          if (!active) return;
          if (snapshot === version) {
            setCount(hasAuthSession() ? result.count : 0);
            return;
          }
          // A read completed during this request. Discard the earlier result.
        } while (!document.hidden && online());
      } finally { pending = false; }
    };
    const invalidate = () => {
      version++;
      void refresh().catch(() => { /* The polling loop will retry. */ });
    };
    const sessionChanged = (event:StorageEvent) => {
      if (event.key === null || event.key === 'myaaptha.web-session.metadata') {
        setCount(0);
        invalidate();
      }
    };
    const stop = startPolling(refresh,interval);
    window.addEventListener(changed,invalidate);
    window.addEventListener('storage',sessionChanged);
    try {
      channel = new BroadcastChannel(changed);
      updates = channel;
      channel.onmessage = event => { if (event.data === 'refresh') invalidate(); };
    } catch { /* Same-tab updates and polling remain available. */ }
    return () => {
      active = false;
      stop();
      if (updates === channel) updates = undefined;
      channel?.close();
      window.removeEventListener(changed,invalidate);
      window.removeEventListener('storage',sessionChanged);
    };
  },[enabled,interval]);
  return enabled ? count : 0;
}
