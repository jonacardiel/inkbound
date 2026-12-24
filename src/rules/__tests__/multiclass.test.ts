import { parseBackup, toBackup } from '@/state/backup';

import { emptyBio, emptyPlayState, type Character, type ClassEntry } from '../character';
import { allChoices, pendingChoices, subclassChoiceId } from '../choices';
import { derive } from '../derive';
import { classLine, multiclassBlock } from '../multiclass';
import { hitDiceLeft, levelUp, longRest, shortRest, spendSlot, togglePrepared } from '../play';
import { prepKey, spellAccess } from '../spells';

const hero = (classes: ClassEntry[], extra: Partial<Character> = {}): Character => ({
  id: 'x',
  schemaVersion: 1,
  name: 'X',
  race: 'human', // +1 to everything
  background: 'acolyte',
  classes,
  abilityMethod: 'standard',
  baseScores: { str: 15, dex: 12, con: 13, int: 12, wis: 12, cha: 15 },
  choices: {},
  hpRolls: [],
  inventory: [],
  currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
  play: emptyPlayState(),
  bio: emptyBio(),
  ...extra,
});

describe('Paladin 5 / Warlock 2, leveled up one level at a time', () => {
  let c = hero([{ classId: 'paladin', level: 1 }]);
  for (let i = 0; i < 4; i++) c = levelUp(c);
  c = levelUp(levelUp(c, undefined, 'warlock'), undefined, 'warlock');
  const sheet = derive(c);
  const [paladin, warlock] = sheet.casters;

  test('level 7, proficiency bonus from the total', () => {
    expect(classLine(c)).toBe('Paladin 5 / Warlock 2');
    expect(sheet.level).toBe(7);
    expect(sheet.profBonus).toBe(3);
  });

  test('HP: d10 maximum at level 1, then each level uses its own class die', () => {
    expect(sheet.maxHp).toBe(10 + 2 + 4 * (6 + 2) + 2 * (5 + 2));
  });

  test('Extra Attack from Paladin 5; Lay on Hands counts Paladin levels only', () => {
    expect(sheet.attacksPerAction).toBe(2);
    expect(sheet.resources.find((r) => r.id === 'lay-on-hands')!.max).toBe(25);
  });

  test('Paladin slots and pact slots are separate pools', () => {
    expect(sheet.casters.map((s) => s.classId)).toEqual(['paladin', 'warlock']);
    expect(paladin.slots.slice(0, 3)).toEqual([4, 2, 0]);
    expect(paladin.pactSlots).toEqual({ count: 2, level: 1 });
    expect(paladin.preparedMax).toBe(3 + 2);
    expect(warlock).toMatchObject({ spellsKnown: 3, cantripsKnown: 2, maxSpellLevel: 1 });
  });

  test('a regular slot is spent unless the pact slot is asked for; only pact slots return on a short rest', () => {
    const spent = spendSlot(spendSlot(c, 1), 1, true);
    expect(spent.play.slotsSpent[0]).toBe(1);
    expect(spent.play.pactSlotsSpent).toBe(1);
    const rested = shortRest(spent);
    expect(rested.play.slotsSpent[0]).toBe(1);
    expect(rested.play.pactSlotsSpent).toBe(0);
  });

  test('each class learns spells from its own list and level', () => {
    const access = spellAccess(c, sheet, paladin)!;
    expect(access.spells).toContain('bless');
    expect(access.spells).not.toContain('charm-person');
    const picks = allChoices(c);
    expect(picks.find((p) => p.id === 'spells:warlock:known')).toMatchObject({ count: 3, label: 'Warlock spells known' });
    expect(picks.find((p) => p.id === 'spells:warlock:cantrips')!.options.map((o) => o.id)).toContain('eldritch-blast');
  });

  test('each class picks its own subclass and ability improvement', () => {
    const ids = pendingChoices(c).map((p) => p.id);
    expect(ids).toEqual(expect.arrayContaining(['subclass', 'subclass:warlock', 'asi:paladin:4']));
    expect(subclassChoiceId(c, 'warlock')).toBe('subclass:warlock');
    const done = { ...c, classes: c.classes.map((e) => ({ ...e, subclassId: e.classId === 'paladin' ? 'devotion' : 'fiend' })) };
    expect(pendingChoices(done).filter((p) => p.id.startsWith('subclass'))).toEqual([]);
    expect(derive(done).features).toEqual(expect.arrayContaining(['dark-ones-blessing', 'divine-smite']));
  });

  test('hit dice are two pools; a long rest returns the big ones first', () => {
    expect(hitDiceLeft(c).map((p) => [p.die, p.left])).toEqual([[10, 5], [8, 2]]);
    const tired = shortRest(c, [5, 5, 5, 5, 5, 4, 4, 4], [10, 10, 10, 10, 10, 8, 8, 8]);
    expect(hitDiceLeft(tired).map((p) => p.left)).toEqual([0, 0]);
    expect(hitDiceLeft(longRest(tired)).map((p) => p.left)).toEqual([3, 0]);
  });

  test('survives a backup, and one with an unknown second class is refused', () => {
    const read = (h: Character) => parseBackup(JSON.stringify(toBackup([h])), new Set(), () => 'new');
    expect(read(c).characters[0].classes).toEqual(c.classes);
    expect(read({ ...c, classes: [...c.classes, { classId: 'nope', level: 1 }] }).skipped).toHaveLength(1);
    expect(read({ ...c, classes: [{ classId: 'paladin', level: 15 }, { classId: 'warlock', level: 6 }] }).skipped).toHaveLength(1);
  });
});

describe('who may multiclass', () => {
  const block = (scores: Partial<Character['baseScores']>, from: string, to: string) => {
    const c = hero([{ classId: from, level: 1 }], { baseScores: { str: 9, dex: 9, con: 9, int: 9, wis: 9, cha: 9, ...scores } });
    return multiclassBlock(c, derive(c), to);
  };
  test('Paladin/Warlock needs STR 13 and CHA 13, counting the class you already have', () => {
    expect(block({ str: 12, cha: 12 }, 'paladin', 'warlock')).toBeUndefined();
    expect(block({ str: 11, cha: 12 }, 'paladin', 'warlock')).toBe('Paladin needs STR 13 and CHA 13');
    expect(block({ cha: 11 }, 'warlock', 'sorcerer')).toBe('Sorcerer needs CHA 13; Warlock needs CHA 13');
  });
  test('Fighter takes STR or DEX', () => {
    expect(block({ dex: 12 }, 'rogue', 'fighter')).toBeUndefined();
    expect(block({ cha: 12 }, 'bard', 'fighter')).toBe('Fighter needs STR 13 or DEX 13');
  });
});

describe('other combinations', () => {
  const sheet = (...classes: ClassEntry[]) => derive(hero(classes));

  test('saves come from the first class; the second adds its shorter proficiency list', () => {
    const s = sheet({ classId: 'wizard', level: 1 }, { classId: 'fighter', level: 1 });
    expect([s.abilities.int.saveProficient, s.abilities.wis.saveProficient, s.abilities.str.saveProficient]).toEqual([true, true, false]);
    expect(s.proficiencies.has('martial-weapons')).toBe(true);
    expect(s.proficiencies.has('heavy-armor')).toBe(false);
  });

  test('two regular casters share the multiclass slot table (half levels for Paladin)', () => {
    expect(sheet({ classId: 'cleric', level: 3 }, { classId: 'wizard', level: 2 }).spellcasting!.slots.slice(0, 4)).toEqual([4, 3, 2, 0]);
    expect(sheet({ classId: 'paladin', level: 5 }, { classId: 'cleric', level: 1 }).spellcasting!.slots.slice(0, 3)).toEqual([4, 2, 0]);
    // The slots go up to 3rd level, but a Cleric 3 still only prepares 2nd-level spells.
    expect(sheet({ classId: 'cleric', level: 3 }, { classId: 'wizard', level: 2 }).casters.map((s) => s.maxSpellLevel)).toEqual([2, 1]);
  });

  test("Extra Attack doesn't stack, and a low-level Fighter doesn't hide it", () => {
    expect(sheet({ classId: 'fighter', level: 5 }, { classId: 'paladin', level: 5 }).attacksPerAction).toBe(2);
    expect(sheet({ classId: 'paladin', level: 5 }, { classId: 'fighter', level: 1 }).attacksPerAction).toBe(2);
  });

  test('Unarmored Defense stays with the class taken first', () => {
    // DEX 13 (+1), CON 14 (+2), WIS 13 (+1)
    expect(sheet({ classId: 'monk', level: 1 }, { classId: 'barbarian', level: 1 }).ac).toBe(12);
    expect(sheet({ classId: 'barbarian', level: 1 }, { classId: 'monk', level: 1 }).ac).toBe(13);
  });

  test('Cleric/Paladin has one Channel Divinity pool', () => {
    const s = sheet({ classId: 'cleric', level: 6 }, { classId: 'paladin', level: 3 });
    expect(s.resources.filter((r) => r.id === 'channel-divinity')).toMatchObject([{ max: 2 }]);
  });

  test('same-size hit dice are one pool', () => {
    expect(sheet({ classId: 'fighter', level: 2 }, { classId: 'paladin', level: 3 }).hitDice).toEqual([{ die: 10, total: 5 }]);
  });

  test('a spell on both lists is prepared per class', () => {
    const c = hero([{ classId: 'cleric', level: 3 }, { classId: 'paladin', level: 2 }]);
    const p = togglePrepared(c, prepKey(c, 'paladin', 'bless'));
    expect(p.play.preparedSpells).toEqual(['paladin:bless']);
    expect(prepKey(c, 'cleric', 'bless')).toBe('bless');
  });

  test('a new Bard picks one skill and one instrument, not the full starting list', () => {
    const picks = allChoices(hero([{ classId: 'warlock', level: 1 }, { classId: 'bard', level: 1 }]), { includeEquipment: true });
    expect(picks.filter((p) => p.id.startsWith('multiclass:bard')).map((p) => p.count)).toEqual([1, 1]);
    expect(picks.some((p) => p.id.startsWith('class:bard'))).toBe(false);
  });

  test('total level stops at 20', () => {
    expect(() => levelUp(hero([{ classId: 'paladin', level: 12 }, { classId: 'warlock', level: 8 }]), undefined, 'warlock')).toThrow();
  });
});
