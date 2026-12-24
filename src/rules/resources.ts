// Limited-use resources. The SRD JSON describes these in prose only, so their
// maximums and reset rules are written out here, keyed off SRD feature/trait ids.
import type { Ability, Level } from '@/content';

export type Resource = { id: string; name: string; max: number; reset: 'short' | 'long' };

export type ResourceContext = {
  /** Total character level. */
  level: number;
  /** Level in one class, 0 if the character doesn't have it. */
  levelIn: (classId: string) => number;
  features: Set<string>;
  traits: Set<string>;
  feats: Set<string>;
  profBonus: number;
  mods: Record<Ability, number>;
  classSpecific: Level['classSpecific'];
};

const num = (v: unknown) => (typeof v === 'number' ? v : 0);

export function resourcesFor(ctx: ResourceContext): Resource[] {
  const { features: f, traits: t, mods, level } = ctx;
  const cs = ctx.classSpecific ?? {};
  const out: Resource[] = [];
  const add = (id: string, name: string, max: number, reset: Resource['reset']) => {
    if (max > 0) out.push({ id, name, max, reset });
  };

  // Barbarian (a 9999 count at level 20 means unlimited; shown as such by the UI)
  if (f.has('rage')) add('rage', 'Rage', num(cs.rageCount), 'long');
  // Bard
  if (f.has('bardic-inspiration-d6')) {
    add('bardic-inspiration', 'Bardic Inspiration', Math.max(1, mods.cha), f.has('font-of-inspiration') ? 'short' : 'long');
  }
  // Cleric and Paladin
  if (f.has('channel-divinity-1-rest')) add('channel-divinity', 'Channel Divinity', num(cs.channelDivinityCharges), 'short');
  // Cleric/Paladin: a second Channel Divinity adds effects, not uses.
  else if (f.has('channel-divinity')) add('channel-divinity', 'Channel Divinity', 1, 'short');
  if (f.has('divine-sense')) add('divine-sense', 'Divine Sense', 1 + mods.cha, 'long');
  if (f.has('lay-on-hands')) add('lay-on-hands', 'Lay on Hands (HP pool)', 5 * ctx.levelIn('paladin'), 'long');
  // Druid
  if ([...f].some((id) => id.startsWith('wild-shape'))) add('wild-shape', 'Wild Shape', ctx.levelIn('druid') >= 20 ? 9999 : 2, 'short');
  // Fighter
  if (f.has('second-wind')) add('second-wind', 'Second Wind', 1, 'short');
  add('action-surge', 'Action Surge', num(cs.actionSurges), 'short');
  add('indomitable', 'Indomitable', num(cs.indomitableUses), 'long');
  // Monk
  if (f.has('ki')) add('ki', 'Ki', num(cs.kiPoints), 'short');
  // Sorcerer
  if (f.has('font-of-magic')) add('sorcery-points', 'Sorcery Points', num(cs.sorceryPoints), 'long');
  // Wizard
  if (f.has('arcane-recovery')) add('arcane-recovery', 'Arcane Recovery', 1, 'long');
  // Warlock: each Mystic Arcanum spell once per long rest
  for (const n of [6, 7, 8, 9]) if (f.has(`mystic-arcanum-${n}th-level`)) add(`arcanum-${n}`, `Mystic Arcanum (${n}th level)`, 1, 'long');
  // Racial
  if (t.has('breath-weapon')) add('breath-weapon', 'Breath Weapon', 1, 'short');
  if (t.has('relentless-endurance')) add('relentless-endurance', 'Relentless Endurance', 1, 'long');
  if (t.has('giant-ancestry')) add('giant-ancestry', 'Giant Ancestry', ctx.profBonus, 'long');
  if (t.has('large-form') && level >= 5) add('large-form', 'Large Form', 1, 'long');
  if (t.has('adrenaline-rush')) add('adrenaline-rush', 'Adrenaline Rush', ctx.profBonus, 'short');
  if (t.has('forest-gnome-magic')) add('speak-with-animals', 'Speak with Animals (free casts)', ctx.profBonus, 'long');
  // Feats
  if (ctx.feats.has('fortunes-favor')) add('fortune-points', "Fortune Points (Fortune's Favor)", 3, 'long');

  return out;
}
