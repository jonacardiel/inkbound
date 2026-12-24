import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { Character } from '@/rules/character';
import { persistStorage } from '@/state/storage';

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

type CharactersState = {
  characters: Record<string, Character>;
  save: (character: Character) => void;
  update: (id: string, change: (c: Character) => Character) => void;
  remove: (id: string) => void;
};

export const useCharacters = create<CharactersState>()(
  persist(
    (set) => ({
      characters: {},
      save: (character) => set((s) => ({ characters: { ...s.characters, [character.id]: character } })),
      update: (id, change) =>
        set((s) => (s.characters[id] ? { characters: { ...s.characters, [id]: change(s.characters[id]) } } : s)),
      remove: (id) =>
        set((s) => {
          const { [id]: _removed, ...rest } = s.characters;
          return { characters: rest };
        }),
    }),
    // Bump `version` and add a `migrate` step when Character's shape changes.
    { name: 'characters', storage: persistStorage, version: 1 },
  ),
);

/** True once saved characters have loaded from storage (so screens don't flash "not found" or "no heroes"). */
export function useCharactersHydrated(): boolean {
  return useSyncExternalStore(
    (onChange) => useCharacters.persist.onFinishHydration(onChange),
    () => useCharacters.persist.hasHydrated(),
    () => false,
  );
}
