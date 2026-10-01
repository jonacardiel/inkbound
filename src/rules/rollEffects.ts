// How conditions, exhaustion and rage change the character's own d20 rolls (5e 2014),
// and the sheet numbers they touch: speed, HP maximum and passive scores.
// Effects that depend on the situation (a check that needs sight, a frightening
// source out of view) are assumed to apply while the condition is on; the player
// turns the condition off when it doesn't.

import type { Ability } from '@/content/types';

import type { PlayState } from './character';
import type { Mode } from './dice';

/** The kind of d20 roll. Initiative is a Dexterity check; a death save has no ability. */
export type RollKind = { type: 'check'; ability: Ability } | { type: 'save'; ability?: Ability } | { type: 'attack' };

export type RollEffects = {
  /** Names of what grants advantage or disadvantage, e.g. "Poisoned", "Exhaustion 1". */
  advantage: string[];
  disadvantage: string[];
  /** Set when the roll fails without rolling, naming why (e.g. "Paralyzed"). */
  autoFail?: string;
};

type Play = Pick<PlayState, 'conditions' | 'exhaustion' | 'raging'>;

type Rule = {
  advantage?: (k: RollKind) => boolean;
  disadvantage?: (k: RollKind) => boolean;
  autoFail?: (k: RollKind) => boolean;
  /** Speed becomes 0 (grappled, restrained, or can't move). */
  speedZero?: boolean;
  /** What it does to your rolls and stats, in plain words. */
  summary: string;
};

const isAttack = (k: RollKind) => k.type === 'attack';
const isCheck = (k: RollKind) => k.type === 'check';
const strOrDexSave = (k: RollKind) => k.type === 'save' && (k.ability === 'str' || k.ability === 'dex');

const FAILS = 'Strength and Dexterity saves fail automatically';

const CONDITIONS: Record<string, Rule> = {
  blinded: { disadvantage: isAttack, summary: 'disadvantage on attack rolls' },
  frightened: { disadvantage: (k) => isAttack(k) || isCheck(k), summary: 'disadvantage on attack rolls and ability checks' },
  invisible: { advantage: isAttack, summary: 'advantage on attack rolls' },
  grappled: { speedZero: true, summary: 'speed 0' },
  paralyzed: { autoFail: strOrDexSave, speedZero: true, summary: `speed 0; ${FAILS}` },
  petrified: { autoFail: strOrDexSave, speedZero: true, summary: `speed 0; ${FAILS}` },
  poisoned: { disadvantage: (k) => isAttack(k) || isCheck(k), summary: 'disadvantage on attack rolls and ability checks' },
  prone: { disadvantage: isAttack, summary: 'disadvantage on attack rolls' },
  restrained: {
    disadvantage: (k) => isAttack(k) || (k.type === 'save' && k.ability === 'dex'),
    speedZero: true,
    summary: 'speed 0; disadvantage on attack rolls and Dexterity saves',
  },
  stunned: { autoFail: strOrDexSave, speedZero: true, summary: `speed 0; ${FAILS}` },
  unconscious: { autoFail: strOrDexSave, speedZero: true, summary: `speed 0; ${FAILS}` },
};

const nameOf = (id: string) => id[0].toUpperCase() + id.slice(1);

export function rollEffects(play: Play, kind: RollKind): RollEffects {
  const fx: RollEffects = { advantage: [], disadvantage: [] };
  for (const id of play.conditions) {
    const rule = CONDITIONS[id];
    if (!rule) continue;
    if (rule.autoFail?.(kind)) fx.autoFail ??= nameOf(id);
    if (rule.advantage?.(kind)) fx.advantage.push(nameOf(id));
    if (rule.disadvantage?.(kind)) fx.disadvantage.push(nameOf(id));
  }
  // Exhaustion 1: disadvantage on ability checks; 3: also on attack rolls and saving throws.
  if ((play.exhaustion >= 1 && kind.type === 'check') || (play.exhaustion >= 3 && kind.type !== 'check')) {
    fx.disadvantage.push(`Exhaustion ${play.exhaustion}`);
  }
  // Rage: advantage on Strength checks and Strength saving throws.
  if (play.raging && kind.type !== 'attack' && kind.ability === 'str') fx.advantage.push('Rage');
  return fx;
}

// Exhaustion levels are cumulative: each adds its effect to the ones below it.
const EXHAUSTION_EFFECTS = ['disadvantage on ability checks', 'speed halved', 'disadvantage on attack rolls and saving throws', 'HP maximum halved', 'speed 0'];

/** One line per active effect on the character's rolls and stats, e.g. "Poisoned: disadvantage on ...". */
export function activeRollEffects(play: Play): string[] {
  const lines = play.conditions.filter((id) => CONDITIONS[id]).map((id) => `${nameOf(id)}: ${CONDITIONS[id].summary}`);
  if (play.exhaustion >= 1) {
    // Speed 0 at level 5 replaces "speed halved".
    const fx = EXHAUSTION_EFFECTS.slice(0, Math.min(play.exhaustion, 5)).filter((e, i) => !(i === 1 && play.exhaustion >= 5));
    lines.push(`Exhaustion ${play.exhaustion}: ${fx.join('; ')}`);
  }
  if (play.raging) lines.push('Rage: advantage on Strength checks and saves');
  return lines;
}

/** Applies conditions and exhaustion to speed (0 or halved). */
export function effectiveSpeed(play: Play, speed: number): number {
  if (play.exhaustion >= 5 || play.conditions.some((id) => CONDITIONS[id]?.speedZero)) return 0;
  return play.exhaustion >= 2 ? Math.floor(speed / 2) : speed;
}

/** Exhaustion 4 halves the HP maximum. */
export const effectiveMaxHp = (play: Play, maxHp: number) => (play.exhaustion >= 4 ? Math.floor(maxHp / 2) : maxHp);

/** A passive score is 10 + the check bonus, +5 with advantage on that check, -5 with disadvantage. */
export function passiveScore(play: Play, ability: Ability, bonus: number): number {
  const { mode } = combineMode('normal', rollEffects(play, { type: 'check', ability }));
  return 10 + bonus + (mode === 'advantage' ? 5 : mode === 'disadvantage' ? -5 : 0);
}

/**
 * Combines the dice tray's mode with the effects. Any advantage and any
 * disadvantage cancel out, however many sources each has. The note explains
 * the outcome when an effect was involved.
 */
export function combineMode(base: Mode, fx: RollEffects): { mode: Mode; note?: string } {
  const tray = base === 'normal' ? [] : ['dice tray'];
  const adv = [...(base === 'advantage' ? tray : []), ...fx.advantage];
  const dis = [...(base === 'disadvantage' ? tray : []), ...fx.disadvantage];
  const mode: Mode = adv.length && dis.length ? 'normal' : adv.length ? 'advantage' : dis.length ? 'disadvantage' : 'normal';
  if (!fx.advantage.length && !fx.disadvantage.length) return { mode };
  if (mode === 'normal') return { mode, note: `Advantage (${adv.join(', ')}) and disadvantage (${dis.join(', ')}) cancel out` };
  return { mode, note: `${mode === 'advantage' ? 'Advantage' : 'Disadvantage'}: ${(mode === 'advantage' ? adv : dis).join(', ')}` };
}
