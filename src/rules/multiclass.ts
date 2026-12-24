// Multiclassing (SRD 5.1): who may take a level in which class.
import { content } from '@/content';

import type { Character } from './character';
import type { Sheet } from './derive';

export const totalLevel = (c: Character) => c.classes.reduce((n, e) => n + e.level, 0);

/** "Paladin 5 / Warlock 2". Unknown ids are skipped rather than thrown on. */
export const classLine = (c: Character) => c.classes.map((e) => `${content.classes.find(e.classId)?.name ?? ''} ${e.level}`).join(' / ');

/** What a class asks for, e.g. "STR 13 and CHA 13", and whether the scores meet it. */
function requirement(classId: string, sheet: Sheet): { text: string; met: boolean } {
  const { prerequisites, prerequisiteOptions } = content.classes.get(classId).multiClassing;
  // Fighter: STR or DEX. Every other class needs all of its listed scores.
  const either = prerequisiteOptions?.from.options.map((o) => ({ ability: o.ability, minimum: o.minimum }));
  const needs = either ?? (prerequisites ?? []).map((p) => ({ ability: p.abilityScore, minimum: p.minimumScore }));
  const ok = needs.map((n) => sheet.abilities[n.ability].score >= n.minimum);
  return {
    text: needs.map((n) => `${n.ability.toUpperCase()} ${n.minimum}`).join(either ? ' or ' : ' and '),
    met: either ? ok.some(Boolean) : ok.every(Boolean),
  };
}

/**
 * Why the character can't add `classId` as a new class, or undefined if they
 * can. Both the new class's and every current class's scores are required.
 */
export function multiclassBlock(c: Character, sheet: Sheet, classId: string): string | undefined {
  const missing = [classId, ...c.classes.map((e) => e.classId)]
    .map((id) => ({ name: content.classes.get(id).name, ...requirement(id, sheet) }))
    .filter((r) => !r.met);
  return missing.length ? missing.map((r) => `${r.name} needs ${r.text}`).join('; ') : undefined;
}
