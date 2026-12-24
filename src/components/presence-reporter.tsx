"use client";

import { useEffect } from "react";

// Access Monitoring, browser side: tells the app's own server (/api/presence) when it is opened, that it is
// still open, and when it is closed. Works without signing in. Sends no page, typing or screen contents.
const CHECK_IN = 30 * 60_000;
let started = false;

const storage = (kind: 'localStorage' | 'sessionStorage') => {
  try { return window[kind]; } catch { return null; } // storage blocked
};

function remembered(store: Storage | null, key: string): string {
  try {
    const saved = store?.getItem(key);
    if (saved) return saved;
    const made = crypto.randomUUID();
    store?.setItem(key, made);
    return made;
  } catch { return crypto.randomUUID(); }
}

/** Every open app checks in on the hour and half hour together, so the dashboard's database can sleep in between. */
export const untilNextCheckIn = (now: number, spread = Math.random()) => CHECK_IN - (now % CHECK_IN) + spread * 20_000;

export function startPresence(): void {
  if (started || typeof window === 'undefined' || !navigator.sendBeacon || !crypto.randomUUID) return;
  started = true;
  const tab = storage('sessionStorage');
  const deviceId = remembered(storage('localStorage'), 'am_device');
  const id = remembered(tab, 'am_session'); // survives a reload, ends with the tab
  document.cookie = `am_device=${deviceId}; path=/; max-age=31536000; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`;

  const phone = matchMedia('(pointer: coarse)').matches;
  let seq = 0;
  let last = 0;
  try { seq = Number(tab?.getItem('am_seq')) || 0; } catch { /* storage blocked */ }
  const send = (state: 'open' | 'background' | 'closed') => {
    last = Date.now();
    seq += 1;
    try { tab?.setItem('am_seq', String(seq)); } catch { /* storage blocked */ }
    navigator.sendBeacon('/api/presence', JSON.stringify({ id, deviceId, seq, state }));
  };
  const checkIn = () => {
    send(phone && document.hidden ? 'background' : 'open');
    setTimeout(checkIn, untilNextCheckIn(Date.now()));
  };
  checkIn();

  // Phones freeze apps in the background, so say so while there is still time. Computers keep them running.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (phone) send('background'); }
    else if (phone || Date.now() - last > CHECK_IN) send('open');
  });
  addEventListener('pagehide', () => send('closed'));
  addEventListener('pageshow', (e) => { if (e.persisted) send('open'); });
}

/** Placed once in the root layout, so it also covers the login page. */
export function PresenceReporter() {
  useEffect(startPresence, []);
  return null;
}
