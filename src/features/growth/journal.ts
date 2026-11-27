/**
 * Private growth journal (TD-09): reflection answers and builder drafts stay on this device and
 * are never sent to the server or the Coach. Exercise completion (no text) syncs via the backend.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface JournalState {
  answers: Record<string, Record<string, string>>;
  setAnswer(exerciseId: string, key: string, text: string): void;
  clear(exerciseId: string): void;
  clearAll(): void;
}

export const useJournal = create<JournalState>()(
  persist(
    (set) => ({
      answers: {},
      setAnswer: (exerciseId, key, text) =>
        set((s) => ({ answers: { ...s.answers, [exerciseId]: { ...s.answers[exerciseId], [key]: text.slice(0, 2000) } } })),
      clear: (exerciseId) =>
        set((s) => {
          const next = { ...s.answers };
          delete next[exerciseId];
          return { answers: next };
        }),
      clearAll: () => set({ answers: {} }),
    }),
    { name: 'perfect.growth.journal.v1', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
