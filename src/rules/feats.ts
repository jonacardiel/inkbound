// Feat rules: who may take which feat, and the picks a feat needs once taken.
// A feat is taken as an Ability Score Improvement (the choice `asi:<class>:<level>`
// holds the feat id); its picks are stored under `feat:<asi choice id>:<key>`.
import { ABILITIES, content, spellsFor } from '@/content';

import type { Character } from './character';
import type { Sheet } from './derive';

export type FeatPick = { key: string; label: string; count: number; view: 'chip' | 'spellCard'; options: string[] };

const FIGHTING_STYLE_CLASSES = ['fighter', 'paladin', 'ranger'];
const MAGIC_INITIATE_LISTS = ['cleric', 'druid', 'wizard'];
const SKILLED_TYPES = ['Skills', "Artisan's Tools", 'Gaming Sets', 'Musical Instruments', 'Other', 'Vehicles'];

/** Choice id for one of a feat's picks. */
export const featPickId = (asiChoiceId: string, key: string) => `feat:${asiChoiceId}:${key}`;

/** Feats the character has taken, keyed by the ASI choice that holds each. */
export function takenFeats(character: Character): { asiChoiceId: string; featId: string }[] {
  return Object.entries(character.choices)
    .filter(([k, v]) => k.startsWith('asi:') && v.length === 1 && content.feats.find(v[0]))
    .map(([asiChoiceId, v]) => ({ asiChoiceId, featId: v[0] }));
}

/**
 * The picks a feat needs. Magic Initiate's spells depend on its list, so the
 * picks made so far are passed in.
 */
export function featPicks(featId: string, picked: (key: string) => string[] = () => []): FeatPick[] {
  switch (featId) {
    case 'magic-initiate': {
      const list = picked('list')[0];
      const picks: FeatPick[] = [{ key: 'list', label: 'Magic Initiate: spell list', count: 1, view: 'chip', options: MAGIC_INITIATE_LISTS }];
      if (list) {
        const name = content.classes.get(list).name.toLowerCase();
        picks.push(
          { key: 'cantrips', label: `Magic Initiate: two ${name} cantrips`, count: 2, view: 'spellCard', options: spellsFor(list, 0).map((s) => s.index) },
          { key: 'spell', label: `Magic Initiate: one 1st-level ${name} spell`, count: 1, view: 'spellCard', options: spellsFor(list, 1).filter((s) => s.level === 1).map((s) => s.index) },
        );
      }
      return picks;
    }
    case 'skilled':
      return [
        {
          key: 'proficiencies',
          label: 'Skilled: three skills or tools',
          count: 3,
          view: 'chip',
          options: content.proficiencies.all.filter((p) => SKILLED_TYPES.includes(p.type)).map((p) => p.index),
        },
      ];
    case 'steeled':
      return [{ key: 'ability', label: 'Steeled: +1 and saving throw proficiency', count: 1, view: 'chip', options: [...ABILITIES] }];
    case 'keen-eyed':
      return [{ key: 'ability', label: 'Keen-Eyed: +1 to Intelligence or Wisdom', count: 1, view: 'chip', options: ['int', 'wis'] }];
    default:
      return [];
  }
}

/**
 * Whether a feat can be taken in the ASI choice `asiChoiceId` (prerequisites,
 * and non-repeatable feats only once). `sheet` is the character before this ASI.
 */
export function featAllowed(featId: string, character: Character, sheet: Sheet, asiChoiceId: string): boolean {
  const feat = content.feats.find(featId);
  if (!feat) return false;
  const elsewhere = takenFeats(character).filter((t) => t.asiChoiceId !== asiChoiceId);
  if (!feat.repeatable && elsewhere.some((t) => t.featId === featId)) return false;
  // Magic Initiate repeats only with a different list; three lists, so at most three times.
  if (featId === 'magic-initiate' && elsewhere.filter((t) => t.featId === featId).length >= MAGIC_INITIATE_LISTS.length) return false;

  if (featId === 'grappler') return sheet.abilities.str.score >= 13;
  if (featId === 'battle-mage') return Boolean(sheet.spellcasting);
  if (featId.startsWith('style-')) {
    if (!character.classes.some((e) => FIGHTING_STYLE_CLASSES.includes(e.classId))) return false;
    // Not a style the character already has from their class feature.
    const style = featId.slice('style-'.length);
    return !Object.values(character.choices).flat().some((v) => v.endsWith(`fighting-style-${style}`));
  }
  return true;
}
