import AsyncStorage from '@react-native-async-storage/async-storage';
import { createJSONStorage } from 'zustand/middleware';

/**
 * Non-sensitive persisted state (preferences, preview-mode records). Never use this for cycle
 * data: cycle records live only in the encrypted vault (features/cycle/vault).
 */
export const jsonStorage = createJSONStorage(() => AsyncStorage);
export { AsyncStorage };
