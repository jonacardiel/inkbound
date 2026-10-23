import { content } from '@/content';
import { describe as describeId } from '@/content/describe';

import { emptyBio, emptyPlayState, type Character, type InventoryItem } from '../character';
import { allChoices, pendingChoices } from '../choices';
import { derive } from '../derive';
import { featAllowed } from '../feats';
import { togglePowerAttack } from '../play';

// A level 4 human fighter whose level-4 ASI is `feat` (STR 16, DEX 15 after +1 human).
const ASI = 'asi:fighter:4';
const fighter = (feat?: string, extra: Partial<Character> = {}, classId = 'fighter'): Character => ({
  id: 'x',
  schemaVersion: 1,
  name: 'X',
  race: 'human',
  background: 'acolyte',
  classes: [{ classId, level: 4 }],
  abilityMethod: 'standard',
  baseScores: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
  choices: feat ? { [`asi:${classId}:4`]: [feat] } : {},
  hpRolls: [],
  inventory: [],
  currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
  play: emptyPlayState(),
  bio: emptyBio(),
  ...extra,
});
const gear = (...ids: string[]) => ids.map((itemId): InventoryItem => ({ itemId, qty: 1, equipped: true }));
const asiOptions = (c: Character, id = ASI) => allChoices(c).find((ch) => ch.id === id)!.options.map((o) => o.id);

test('feat ids never collide with other content (names would show wrong)', () => {
  for (const f of content.feats.all) expect([f.index, describeId(f.index).name]).toEqual([f.index, f.name]);
});

test('the level 4 ASI offers the new feats', () => {
  expect(asiOptions(fighter())).toEqual(expect.arrayContaining(['alert', 'magic-initiate', 'skilled', 'hardy', 'fortunes-favor', 'style-archery']));
});

describe('prerequisites', () => {
  test('fighting style feats only for fighters, paladins and rangers, and not a style you already have', () => {
    expect(asiOptions(fighter(), ASI)).toContain('style-archery');
    const wizard = fighter(undefined, {}, 'wizard');
    expect(asiOptions(wizard, 'asi:wizard:4')).not.toContain('style-archery');
    const archer = fighter(undefined, { choices: { 'feature:fighter-fighting-style:0': ['fighter-fighting-style-archery'] } });
    expect(featAllowed('style-archery', archer, derive(archer), ASI)).toBe(false);
  });

  test('Battle Mage needs spellcasting; Grappler needs Strength 13', () => {
    expect(asiOptions(fighter())).not.toContain('battle-mage');
    expect(asiOptions(fighter(undefined, {}, 'wizard'), 'asi:wizard:4')).toContain('battle-mage');
    const weak = fighter(undefined, { baseScores: { str: 8, dex: 15, con: 14, int: 12, wis: 13, cha: 10 } });
    expect(asiOptions(weak)).not.toContain('grappler');
  });

  test('a feat can be taken once, unless it is repeatable', () => {
    const c = fighter(undefined, { classes: [{ classId: 'fighter', level: 6 }], choices: { [ASI]: ['hardy'] } });
    expect(asiOptions(c, 'asi:fighter:6')).not.toContain('hardy');
    const skilled = { ...c, choices: { [ASI]: ['skilled'] } };
    expect(asiOptions(skilled, 'asi:fighter:6')).toContain('skilled');
  });
});

describe('picks', () => {
  test('Magic Initiate asks for a list, then cantrips and a 1st-level spell from it', () => {
    const c = fighter('magic-initiate');
    expect(pendingChoices(c).map((ch) => ch.id)).toEqual(expect.arrayContaining([`feat:${ASI}:list`]));
    const withList = { ...c, choices: { ...c.choices, [`feat:${ASI}:list`]: ['wizard'] } };
    const cantrips = allChoices(withList).find((ch) => ch.id === `feat:${ASI}:cantrips`)!;
    const spell = allChoices(withList).find((ch) => ch.id === `feat:${ASI}:spell`)!;
    expect(cantrips.count).toBe(2);
    expect(cantrips.options.map((o) => o.id)).toContain('fire-bolt');
    expect(spell.options.map((o) => o.id)).toContain('magic-missile');
    expect(spell.options.every((o) => content.spells.get(o.id).level === 1)).toBe(true);
  });

  test('Skilled adds three proficiencies', () => {
    const c = fighter('skilled');
    const sheet = derive({ ...c, choices: { ...c.choices, [`feat:${ASI}:proficiencies`]: ['skill-stealth', 'skill-arcana', 'thieves-tools'] } });
    expect(sheet.skills['skill-stealth'].proficient).toBe(true);
    expect(sheet.proficiencies.has('thieves-tools')).toBe(true);
  });

  test('Steeled: +1 and save proficiency in the chosen ability', () => {
    const c = fighter('steeled');
    const before = derive(c);
    const sheet = derive({ ...c, choices: { ...c.choices, [`feat:${ASI}:ability`]: ['wis'] } });
    expect(sheet.abilities.wis.score).toBe(before.abilities.wis.score + 1);
    expect(sheet.abilities.wis.saveProficient).toBe(true);
  });

  test('Keen-Eyed: +1 INT or WIS and +5 passive Perception', () => {
    const c = fighter('keen-eyed');
    expect(allChoices(c).find((ch) => ch.id === `feat:${ASI}:ability`)!.options.map((o) => o.id)).toEqual(['int', 'wis']);
    // INT, so the Wisdom modifier (part of passive Perception) stays the same.
    const sheet = derive({ ...c, choices: { ...c.choices, [`feat:${ASI}:ability`]: ['int'] } });
    expect(sheet.passivePerception).toBe(derive(fighter()).passivePerception + 5);
  });
});

describe('effects', () => {
  test('Hardy: +2 HP per level', () => expect(derive(fighter('hardy')).maxHp).toBe(derive(fighter()).maxHp + 8));
  test('Fleet-Footed: +10 speed', () => expect(derive(fighter('fleet-footed')).speed).toBe(40));
  test('Alert: proficiency bonus to initiative', () => expect(derive(fighter('alert')).initiative).toBe(derive(fighter()).initiative + 2));
  test("Fortune's Favor: 3 points per long rest", () =>
    expect(derive(fighter('fortunes-favor')).resources.find((r) => r.id === 'fortune-points')).toMatchObject({ max: 3, reset: 'long' }));

  test('Archery fighting style feat: +2 to hit with ranged weapons', () => {
    const plain = derive(fighter(undefined, { inventory: gear('longbow') })).attacks.find((a) => a.itemId === 'longbow')!;
    const styled = derive(fighter('style-archery', { inventory: gear('longbow') })).attacks.find((a) => a.itemId === 'longbow')!;
    expect(styled.toHit).toBe(plain.toHit + 2);
  });

  test('Deadeye and Heavy Hitter: -5 / +10 only while power attack is on, only on eligible weapons', () => {
    const archer = fighter('deadeye', { inventory: gear('longbow', 'longsword') });
    const off = derive(archer).attacks;
    const on = derive(togglePowerAttack(archer)).attacks;
    const bow = (as: typeof off) => as.find((a) => a.itemId === 'longbow')!;
    expect(bow(on).toHit).toBe(bow(off).toHit - 5);
    expect(bow(on).damage).toBe('1d8+12');
    expect(on.find((a) => a.itemId === 'longsword')!.toHit).toBe(off.find((a) => a.itemId === 'longsword')!.toHit);

    const brute = togglePowerAttack(fighter('heavy-hitter', { inventory: gear('greatsword') }));
    expect(derive(brute).attacks.find((a) => a.itemId === 'greatsword')!.damage).toBe('2d6+13');
  });

  test('Haft Fighter adds a 1d4 bonus-action strike for polearms and staves', () => {
    const attacks = derive(fighter('haft-fighter', { inventory: gear('glaive') })).attacks;
    expect(attacks.find((a) => a.name.includes('haft'))).toMatchObject({ damage: '1d4+3', damageType: 'bludgeoning' });
  });
});
