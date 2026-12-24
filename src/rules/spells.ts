// Which spells a character has access to, by how their class learns them.
import { content, spellsFor } from '@/content';

import type { Character } from './character';
import type { Sheet, Spellcasting } from './derive';

export type SpellAccess = {
  cantrips: string[];
  /** Leveled spells the character can cast (or prepare from). */
  spells: string[];
  /** Domain/oath spells: always prepared, don't count against the limit. */
  alwaysPrepared: string[];
  /** Warlock Mystic Arcanum spells (also in `spells`): cast once per long rest, without a slot. */
  arcanum: string[];
  /** True when the character chooses a daily list from `spells` (cleric, druid, paladin, wizard). */
  prepares: boolean;
};

/** How a class's prepared spell is stored: the starting class uses the bare id, so one-class heroes never change. */
export const prepKey = (c: Character, classId: string, spellId: string) => (c.classes[0].classId === classId ? spellId : `${classId}:${spellId}`);

/** Spells for one casting class (the first by default). */
export function spellAccess(c: Character, sheet: Sheet, sc: Spellcasting | undefined = sheet.spellcasting): SpellAccess | undefined {
  if (!sc) return undefined;
  const classId = sc.classId;
  const pick = (key: string) => c.choices[key] ?? [];

  // Bard: Magical Secrets picks come from any class, and may be cantrips.
  const picksLike = (prefix: string) => Object.entries(c.choices).flatMap(([k, v]) => (k.startsWith(prefix) ? v : []));
  const secrets = classId === 'bard' ? [...picksLike('spells:bard:magical-secrets'), ...picksLike('spells:bard:additional-magical-secrets')] : [];
  const isCantrip = (id: string) => content.spells.find(id)?.level === 0;
  const arcanum = classId === 'warlock' ? picksLike('spells:warlock:arcanum') : [];

  const cantrips = [...pick(`spells:${classId}:cantrips`), ...(sc === sheet.spellcasting ? pick('trait:high-elf-cantrip:spellOptions') : []), ...secrets.filter(isCantrip)];
  let spells: string[];
  if (classId === 'wizard') spells = pick('spells:wizard:spellbook');
  else if (sc.preparedMax !== undefined) spells = spellsFor(classId, sc.maxSpellLevel).filter((s) => s.level > 0).map((s) => s.index);
  else spells = [...pick(`spells:${classId}:known`), ...secrets.filter((id) => !isCantrip(id)), ...arcanum];

  return { cantrips, spells, alwaysPrepared: sc.alwaysPrepared, arcanum, prepares: sc.preparedMax !== undefined };
}
