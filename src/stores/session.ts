import { create } from 'zustand';
import { backend, type Profile, type Session } from '@/services';
import { toAppError, userMessage } from '@/lib/errors';

interface SessionState {
  status: 'loading' | 'signed_out' | 'signed_in';
  session: Session | null;
  profile: Profile | null;
  error?: string;
  init(): Promise<void>;
  refreshProfile(): Promise<void>;
  setProfile(p: Profile): void;
}

let unsubscribe: (() => void) | undefined;

export const useSession = create<SessionState>()((set, get) => ({
  status: 'loading',
  session: null,
  profile: null,

  async init() {
    unsubscribe?.();
    const b = backend();
    unsubscribe = b.onSessionChange(async (session) => {
      if (!session) {
        set({ status: 'signed_out', session: null, profile: null });
        return;
      }
      set({ session });
      await get().refreshProfile();
      set({ status: 'signed_in' });
    });
    try {
      const session = await b.getSession();
      if (!session) {
        set({ status: 'signed_out', session: null, profile: null });
        return;
      }
      set({ session });
      await get().refreshProfile();
      set({ status: 'signed_in' });
    } catch (e) {
      set({ status: 'signed_out', error: userMessage(toAppError(e)) });
    }
  },

  async refreshProfile() {
    try {
      const profile = await backend().getProfile();
      set({ profile });
    } catch (e) {
      set({ error: userMessage(toAppError(e)) });
    }
  },

  setProfile(profile) {
    set({ profile });
  },
}));
