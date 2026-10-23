// "Update available" notices. Nothing updates by itself: the app only tells
// the player a new version exists and lets them choose.
//  - Android: the APK checks GitHub for a newer release (at most daily).
//  - Web: the service worker downloads a new version in the background and
//    waits; the notice offers to reload into it.
import * as Application from 'expo-application';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { persistStorage } from '@/state/storage';

export const RELEASES_PAGE = 'https://github.com/jonacardiel/inkbound/releases/latest';
export const APK_URL = 'https://github.com/jonacardiel/inkbound/releases/latest/download/Inkbound.apk';
const LATEST_API = 'https://api.github.com/repos/jonacardiel/inkbound/releases/latest';
const DAY_MS = 24 * 60 * 60 * 1000;

export type UpdateNotice =
  | { kind: 'apk'; version: string; current: string; notes: string }
  | { kind: 'web'; apply: () => void };

/** Splits "v1.2.0" or "v1.2.0-2" into comparable numbers: [1, 2, 0, 2]. */
export function parseVersion(tag: string): number[] | undefined {
  const m = tag.trim().match(/^v?(\d+)\.(\d+)\.(\d+)(?:-(\d+))?$/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4] ?? 1)] : undefined;
}

/** True when `tag` names a later version than `current` (unparseable tags never are). */
export function isNewer(tag: string, current: string): boolean {
  const a = parseVersion(tag);
  const b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/** Release notes for the screen: the text before the install instructions, without markdown bold. */
export function releaseNotes(body: string | null | undefined): string {
  return (body ?? '').split(/\*\*Install:\*\*/)[0].replace(/\*\*/g, '').trim();
}

type UpdateState = {
  notice?: UpdateNotice;
  /** A version the player chose "Not now" for; not shown again automatically. */
  dismissedVersion?: string;
  lastCheck?: number;
  show: (notice: UpdateNotice) => void;
  dismiss: () => void;
};

export const useUpdates = create<UpdateState>()(
  persist(
    (set, get) => ({
      show: (notice) => set({ notice }),
      dismiss: () => {
        const n = get().notice;
        set({ notice: undefined, dismissedVersion: n?.kind === 'apk' ? n.version : get().dismissedVersion });
      },
    }),
    {
      name: 'updates',
      storage: persistStorage,
      version: 1,
      partialize: (s) => ({ dismissedVersion: s.dismissedVersion, lastCheck: s.lastCheck }),
    },
  ),
);

export type CheckResult = 'available' | 'up-to-date' | 'offline' | 'unsupported';

/**
 * Android only: asks GitHub for the latest release and shows the notice when
 * it's newer than this install. Automatic checks run at most once a day and
 * skip a version the player dismissed; `manual` (from Settings) always asks.
 */
export async function checkForAppUpdate({ manual = false } = {}): Promise<CheckResult> {
  const current = Application.nativeApplicationVersion;
  if (Platform.OS !== 'android' || !current) return 'unsupported';
  // The saved "Not now" and last-check time load asynchronously; wait for them.
  if (!useUpdates.persist.hasHydrated()) {
    await new Promise<void>((resolve) => {
      const unsubscribe = useUpdates.persist.onFinishHydration(() => {
        unsubscribe();
        resolve();
      });
    });
  }
  const { lastCheck, dismissedVersion, show } = useUpdates.getState();
  if (!manual && lastCheck && Date.now() - lastCheck < DAY_MS) return 'up-to-date';
  try {
    const res = await fetch(LATEST_API, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) return 'offline';
    const release: { tag_name?: string; body?: string } = await res.json();
    useUpdates.setState({ lastCheck: Date.now() });
    const tag = release.tag_name ?? '';
    if (!isNewer(tag, current)) return 'up-to-date';
    const version = tag.replace(/^v/, '');
    if (manual || version !== dismissedVersion) show({ kind: 'apk', version, current, notes: releaseNotes(release.body) });
    return 'available';
  } catch {
    return 'offline';
  }
}
