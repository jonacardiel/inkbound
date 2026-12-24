// Table-time actions. Each returns a new Character; nothing mutates.
import { content } from '@/content';

import type { Character, PlayState } from './character';
import { derive, type Sheet } from './derive';
import { totalLevel } from './multiclass';

const withPlay = (c: Character, play: Partial<PlayState>): Character => ({ ...c, play: { ...c.play, ...play } });

/**
 * Damage is counted from the full HP maximum. Exhaustion 4 halves the maximum,
 * and current HP never goes above the (possibly halved) maximum.
 */
export function currentHp(c: Character, sheet: Sheet = derive(c)): number {
  return Math.max(0, Math.min(sheet.fullMaxHp - c.play.damage, sheet.maxHp));
}

/** Stores a new current HP as damage taken from the full maximum. */
const withHp = (c: Character, sheet: Sheet, hp: number, play: Partial<PlayState> = {}) => withPlay(c, { ...play, damage: sheet.fullMaxHp - hp });

/** Dropping to 0 HP: unconscious, rage ends and concentration is lost. */
function knockOut(c: Character): Character {
  return withPlay(c, {
    conditions: c.play.conditions.includes('unconscious') ? c.play.conditions : [...c.play.conditions, 'unconscious'],
    raging: false,
    concentration: undefined,
  });
}

export type DamageResult = {
  character: Character;
  /** Remaining damage at 0 HP was at least max HP (SRD "Instant Death"). */
  instantDeath: boolean;
  /** CON save DC to keep concentrating, when concentrating (and still standing). */
  concentrationDc?: number;
  /** The hit dropped the character to 0 HP: now unconscious. */
  knockedOut?: { rageEnded: boolean; concentrationLost?: string };
  /** The character was already at 0 HP: failed death saves after this hit added one. */
  deathSaveFailures?: number;
};

/** Temp HP absorbs damage first; HP can't drop below 0. */
export function applyDamage(c: Character, amount: number): DamageResult {
  const sheet = derive(c);
  const absorbed = Math.min(c.play.tempHp, amount);
  const rest = amount - absorbed;
  const hp = currentHp(c, sheet);
  const overflow = rest - hp;
  const newHp = Math.max(0, hp - rest);
  const hit = withHp(c, sheet, newHp, { tempHp: c.play.tempHp - absorbed });
  const downed = hp > 0 && newHp === 0;
  const { successes, failures } = c.play.deathSaves;
  // Hurt at 0 HP: one failed death save, and a stable character starts over.
  const deathSaveFailures = hp === 0 && rest > 0 ? Math.min(3, failures + 1) : undefined;
  return {
    character: downed
      ? knockOut(hit)
      : deathSaveFailures
        ? withPlay(hit, { deathSaves: { successes: successes >= 3 ? 0 : successes, failures: deathSaveFailures } })
        : hit,
    deathSaveFailures,
    instantDeath: overflow >= sheet.maxHp,
    concentrationDc: c.play.concentration && amount > 0 && !downed ? Math.max(10, Math.floor(amount / 2)) : undefined,
    knockedOut: downed ? { rageEnded: Boolean(c.play.raging), concentrationLost: c.play.concentration } : undefined,
  };
}

/** Healing from 0 HP also clears death saves and wakes the character up. */
export function heal(c: Character, amount: number): Character {
  const sheet = derive(c);
  const hp = currentHp(c, sheet);
  const newHp = Math.min(sheet.maxHp, hp + Math.max(0, amount));
  const wakes = hp === 0 && newHp > 0;
  return withHp(c, sheet, newHp, {
    deathSaves: amount > 0 ? { successes: 0, failures: 0 } : c.play.deathSaves,
    conditions: wakes ? c.play.conditions.filter((x) => x !== 'unconscious') : c.play.conditions,
  });
}

/** Temporary HP doesn't stack: keep the higher value. */
export function setTempHp(c: Character, amount: number): Character {
  return withPlay(c, { tempHp: Math.max(c.play.tempHp, amount) });
}

/** Spends a slot. `pact` picks the warlock's pact slots, the default when there are no others. */
export function spendSlot(c: Character, spellLevel: number, pact?: boolean): Character {
  const sc = derive(c).spellcasting;
  if (sc?.pactSlots && (pact ?? sc.slots.every((n) => n === 0))) {
    if (c.play.pactSlotsSpent >= sc.pactSlots.count) throw new Error('No pact slots left');
    return withPlay(c, { pactSlotsSpent: c.play.pactSlotsSpent + 1 });
  }
  const max = sc?.slots[spellLevel - 1] ?? 0;
  const spent = [...c.play.slotsSpent];
  if (spent[spellLevel - 1] >= max) throw new Error(`No level ${spellLevel} slots left`);
  spent[spellLevel - 1] += 1;
  return withPlay(c, { slotsSpent: spent });
}

export function spendResource(c: Character, id: string, amount = 1): Character {
  const resource = derive(c).resources.find((r) => r.id === id);
  if (!resource) throw new Error(`Unknown resource ${id}`);
  const spent = (c.play.resourcesSpent[id] ?? 0) + amount;
  if (spent > resource.max) throw new Error(`Not enough ${resource.name}`);
  return withPlay(c, { resourcesSpent: { ...c.play.resourcesSpent, [id]: spent } });
}

/** Hit dice by size with how many are left, the starting class's first. */
export function hitDiceLeft(c: Character, sheet: Sheet = derive(c)): { die: number; total: number; left: number }[] {
  return sheet.hitDice.map((p, i) => ({ ...p, left: p.total - (i === 0 ? c.play.hitDiceSpent : c.play.otherHitDiceSpent?.[p.die] ?? 0) }));
}

/** Stores how many dice of each pool are left. */
function withHitDice(c: Character, pools: { die: number; total: number; left: number }[]): Character {
  const [first, ...others] = pools;
  return withPlay(c, {
    hitDiceSpent: first.total - first.left,
    ...(others.length ? { otherHitDiceSpent: Object.fromEntries(others.map((p) => [p.die, p.total - p.left])) } : {}),
  });
}

/**
 * Short rest: spend hit dice (each roll + CON mod heals), and recover
 * short-rest resources and pact slots. `dice` is each roll's die size, the
 * starting class's when left out; rolls beyond the dice left are ignored.
 */
export function shortRest(c: Character, hitDiceRolls: number[] = [], dice: number[] = []): Character {
  const sheet = derive(c);
  const pools = hitDiceLeft(c, sheet);
  let healed = 0;
  hitDiceRolls.forEach((r, i) => {
    const pool = pools.find((p) => p.die === (dice[i] ?? pools[0].die));
    if (!pool || pool.left <= 0) return;
    pool.left -= 1;
    healed += Math.max(0, r + sheet.abilities.con.mod);
  });
  const shortIds = new Set(sheet.resources.filter((r) => r.reset === 'short').map((r) => r.id));
  const resourcesSpent = Object.fromEntries(Object.entries(c.play.resourcesSpent).filter(([id]) => !shortIds.has(id)));
  return withPlay(withHitDice(heal(c, healed), pools), {
    resourcesSpent,
    pactSlotsSpent: 0,
  });
}

/**
 * Long rest: full HP, regain half your hit dice (at least 1), all slots and
 * resources, and reduce exhaustion by 1.
 */
export function longRest(c: Character): Character {
  const sheet = derive(c);
  let regained = Math.max(1, Math.floor(sheet.level / 2));
  const pools = hitDiceLeft(c, sheet);
  // The player may choose which dice come back; the biggest are always the best pick.
  for (const pool of [...pools].sort((a, b) => b.die - a.die)) {
    const back = Math.min(regained, pool.total - pool.left);
    pool.left += back;
    regained -= back;
  }
  return withPlay(withHitDice(c, pools), {
    damage: 0,
    tempHp: 0,
    deathSaves: { successes: 0, failures: 0 },
    slotsSpent: Array(9).fill(0),
    pactSlotsSpent: 0,
    resourcesSpent: {},
    exhaustion: Math.max(0, c.play.exhaustion - 1),
    raging: false,
  });
}

/**
 * Gains a level in `classId`: the starting class by default, or a new class
 * (check multiclassBlock first). `hpRoll` is the hit die result, or undefined
 * to take the average. New choices then appear in pendingChoices().
 */
export function levelUp(c: Character, hpRoll?: number, classId = c.classes[0].classId): Character {
  const level = totalLevel(c);
  if (level >= 20) throw new Error('Already level 20');
  const hpRolls = [...c.hpRolls];
  hpRolls[level - 1] = hpRoll ?? content.classes.get(classId).hitDie / 2 + 1;
  const classes = c.classes.some((e) => e.classId === classId)
    ? c.classes.map((e) => (e.classId === classId ? { ...e, level: e.level + 1 } : e))
    : [...c.classes, { classId, level: 1 }];
  return { ...c, hpRolls, classes };
}

// --- Death saves, conditions and other toggles ---------------------------------

export type DeathSaveOutcome = 'ongoing' | 'stable' | 'dead' | 'revived';

/**
 * Records a death saving throw roll (d20, no modifiers). 10+ succeeds, a
 * natural 1 counts as two failures, and a natural 20 revives with 1 HP.
 */
export function deathSave(c: Character, d20: number): { character: Character; outcome: DeathSaveOutcome } {
  if (d20 === 20) {
    const sheet = derive(c);
    const revived = withHp(c, sheet, 1, { deathSaves: { successes: 0, failures: 0 }, conditions: c.play.conditions.filter((x) => x !== 'unconscious') });
    return { character: revived, outcome: 'revived' };
  }
  const { successes, failures } = c.play.deathSaves;
  const next = d20 === 1 ? { successes, failures: failures + 2 } : d20 >= 10 ? { successes: successes + 1, failures } : { successes, failures: failures + 1 };
  const outcome: DeathSaveOutcome = next.failures >= 3 ? 'dead' : next.successes >= 3 ? 'stable' : 'ongoing';
  return { character: withPlay(c, { deathSaves: { successes: Math.min(3, next.successes), failures: Math.min(3, next.failures) } }), outcome };
}

export function toggleCondition(c: Character, condition: string): Character {
  const has = c.play.conditions.includes(condition);
  return withPlay(c, { conditions: has ? c.play.conditions.filter((x) => x !== condition) : [...c.play.conditions, condition] });
}

/**
 * Exhaustion 4 halves the HP maximum, which also lowers current HP to the new
 * maximum. Removing the exhaustion raises the maximum but not current HP.
 */
export function setExhaustion(c: Character, level: number): Character {
  const hp = currentHp(c);
  const next = withPlay(c, { exhaustion: Math.max(0, Math.min(6, level)) });
  const sheet = derive(next);
  return withHp(next, sheet, Math.min(hp, sheet.maxHp));
}

export function setConcentration(c: Character, spellId?: string): Character {
  return withPlay(c, { concentration: spellId });
}

export function togglePrepared(c: Character, spellId: string): Character {
  const has = c.play.preparedSpells.includes(spellId);
  return withPlay(c, { preparedSpells: has ? c.play.preparedSpells.filter((s) => s !== spellId) : [...c.play.preparedSpells, spellId] });
}

// --- Inventory --------------------------------------------------------------------

export const MAX_ATTUNED = 3;

/** 'body' for worn armor, 'shield' for shields, undefined for everything else (including "+N" items via their base). */
function armorSlot(item: Character['inventory'][number]): 'body' | 'shield' | undefined {
  const e = content.equipment.find(item.baseItemId ?? item.itemId ?? '');
  if (!e?.armorCategory) return undefined;
  return e.armorCategory === 'Shield' ? 'shield' : 'body';
}

export function updateItem(c: Character, index: number, change: Partial<Character['inventory'][number]>): Character {
  if (change.attuned && !c.inventory[index].attuned && c.inventory.filter((i) => i.attuned).length >= MAX_ATTUNED) {
    throw new Error(`You can attune to at most ${MAX_ATTUNED} items`);
  }
  // You wear one suit of armor and one shield: equipping one takes off the other.
  const slot = change.equipped ? armorSlot(c.inventory[index]) : undefined;
  const inventory = c.inventory
    .map((item, i) => {
      if (i === index) return { ...item, ...change };
      if (slot && item.equipped && armorSlot(item) === slot) return { ...item, equipped: false };
      return item;
    })
    .filter((i) => i.qty > 0);
  return { ...c, inventory };
}

export function addItem(c: Character, item: Character['inventory'][number]): Character {
  const existing = item.itemId
    ? c.inventory.findIndex((i) => i.itemId === item.itemId && !i.custom && i.baseItemId === item.baseItemId)
    : -1;
  if (existing >= 0) return updateItem(c, existing, { qty: c.inventory[existing].qty + item.qty });
  return { ...c, inventory: [...c.inventory, item] };
}

export function setCurrency(c: Character, coin: keyof Character['currency'], amount: number): Character {
  return { ...c, currency: { ...c.currency, [coin]: Math.max(0, Math.floor(amount)) } };
}

/** Starts or ends a rage. Starting one spends a use of the Rage resource. */
export function toggleRage(c: Character): Character {
  if (c.play.raging) return withPlay(c, { raging: false });
  return withPlay(spendResource(c, 'rage'), { raging: true });
}

/** Deadeye / Heavy Hitter: turns the -5 to hit / +10 damage trade on or off. */
export function togglePowerAttack(c: Character): Character {
  return withPlay(c, { powerAttack: !c.play.powerAttack });
}
