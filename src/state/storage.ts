import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage } from 'zustand/middleware';

/** The store whose last save failed (e.g. storage is full), until it saves again. Shown by SaveWarning. */
export const useSaveError = create<{ failed?: string }>()(() => ({}));

/** AsyncStorage works in Expo Go and falls back to localStorage on web. */
export const persistStorage = createJSONStorage(() => ({
  getItem: AsyncStorage.getItem,
  removeItem: AsyncStorage.removeItem,
  setItem: async (name: string, value: string) => {
    try {
      await AsyncStorage.setItem(name, value);
      if (useSaveError.getState().failed === name) useSaveError.setState({ failed: undefined });
    } catch {
      useSaveError.setState({ failed: name });
    }
  },
}));
