import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { jsonStorage } from '@/lib/storage';

export type Appearance = 'system' | 'light' | 'dark';

interface PreferencesState {
  appearance: Appearance;
  appLockEnabled: boolean;
  setAppearance: (a: Appearance) => void;
  setAppLockEnabled: (v: boolean) => void;
}

/** Device-level UI preferences. Synced profile fields live in the profile service instead. */
export const usePreferences = create<PreferencesState>()(
  persist(
    (set) => ({
      appearance: 'system',
      appLockEnabled: false,
      setAppearance: (appearance) => set({ appearance }),
      setAppLockEnabled: (appLockEnabled) => set({ appLockEnabled }),
    }),
    { name: 'perfect.preferences', storage: jsonStorage },
  ),
);
