// SRD 5.2 species and lineages, adapted to the 2014 rules.
import { emptyBio, emptyPlayState, type Character } from '@/rules/character';
import { allChoices, pendingChoices } from '@/rules/choices';
import { derive } from '@/rules/derive';

import { content } from '..';

const hero = (race: string, subrace?: string, choices: Record<string, string[]> = {}, level = 1): Character => ({
  id: 'x',
  schemaVersion: 1,
  name: 'X',
  race,
  subrace,
  background: 'acolyte',
  classes: [{ classId: 'fighter', level }],
  abilityMethod: 'standard',
  baseScores: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
  choices,
  hpRolls: [],
  inventory: [],
  currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
  play: emptyPlayState(),
  bio: emptyBio(),
});

test('every race, lineage and trait reference resolves', () => {
  for (const race of content.races.all) {
    for (const t of race.traits) expect([race.index, t, Boolean(content.traits.find(t))]).toEqual([race.index, t, true]);
    for (const s of race.subraces) expect([race.index, s, Boolean(content.subraces.find(s))]).toEqual([race.index, s, true]);
    for (const l of race.languages) expect([race.index, l, Boolean(content.languages.find(l))]).toEqual([race.index, l, true]);
  }
  for (const sub of content.subraces.all) {
    for (const t of sub.racialTraits) expect([sub.index, t, Boolean(content.traits.find(t))]).toEqual([sub.index, t, true]);
    expect(content.races.get(sub.race).subraces).toContain(sub.index);
  }
});

describe('Goliath', () => {
  const goliath = (choices: Record<string, string[]> = {}, level = 1) => hero('goliath', undefined, choices, level);

  test('35 ft speed, and a flexible +2 / +1 that must go to different abilities', () => {
    const choices = allChoices(goliath({ 'race:goliath:flexible:plus2': ['str'] }));
    const plus1 = choices.find((c) => c.id === 'race:goliath:flexible:plus1')!;
    expect(plus1.options.map((o) => o.id)).not.toContain('str');
    const sheet = derive(goliath({ 'race:goliath:flexible:plus2': ['str'], 'race:goliath:flexible:plus1': ['con'] }));
    expect(sheet.speed).toBe(35);
    expect(sheet.abilities.str.score).toBe(17);
    expect(sheet.abilities.con.score).toBe(14);
  });

  test('Giant Ancestry asks for a boon; Large Form is a resource from level 5', () => {
    expect(pendingChoices(goliath()).map((c) => c.id)).toContain('trait:giant-ancestry:subtraitOptions');
    const ids = (level: number) => derive(goliath({}, level)).resources.map((r) => r.id);
    expect(ids(1)).toEqual(expect.arrayContaining(['giant-ancestry']));
    expect(ids(1)).not.toContain('large-form');
    expect(ids(5)).toContain('large-form');
    expect(derive(goliath({}, 5)).resources.find((r) => r.id === 'giant-ancestry')!.max).toBe(3);
  });
});

test('Orc: 120 ft darkvision, Adrenaline Rush (short rest) and Relentless Endurance', () => {
  const sheet = derive(hero('orc'));
  expect(sheet.traits).toEqual(expect.arrayContaining(['superior-darkvision', 'adrenaline-rush', 'relentless-endurance']));
  expect(sheet.resources.find((r) => r.id === 'adrenaline-rush')).toMatchObject({ max: 2, reset: 'short' });
});

describe('lineages', () => {
  test('Elf offers High Elf, Drow and Wood Elf', () => {
    expect(content.races.get('elf').subraces).toEqual(['high-elf', 'drow', 'wood-elf']);
  });

  test('Drow replaces 60 ft darkvision with 120 ft and gets +1 CHA', () => {
    const sheet = derive(hero('elf', 'drow'));
    expect(sheet.traits).toContain('superior-darkvision');
    expect(sheet.traits).not.toContain('darkvision');
    expect(sheet.abilities.cha.score).toBe(9);
  });

  test('Wood Elf moves at 35 ft', () => {
    expect(derive(hero('elf', 'wood-elf')).speed).toBe(35);
    expect(derive(hero('elf', 'high-elf')).speed).toBe(30);
  });

  test('Forest Gnome gets +1 DEX and free Speak with Animals casts', () => {
    const sheet = derive(hero('gnome', 'forest-gnome'));
    expect(sheet.abilities.dex.score).toBe(15);
    expect(sheet.resources.map((r) => r.id)).toContain('speak-with-animals');
  });

  test('Abyssal and Chthonic Tieflings swap out the infernal traits; Infernal keeps them', () => {
    expect(derive(hero('tiefling', 'tiefling-abyssal')).traits).toEqual(expect.arrayContaining(['abyssal-resistance', 'abyssal-legacy']));
    expect(derive(hero('tiefling', 'tiefling-abyssal')).traits).not.toContain('hellish-resistance');
    expect(derive(hero('tiefling', 'tiefling-chthonic')).traits).not.toContain('infernal-legacy');
    expect(derive(hero('tiefling', 'tiefling-infernal')).traits).toEqual(expect.arrayContaining(['hellish-resistance', 'infernal-legacy']));
  });

  test('a Tiefling made before legacies existed keeps the infernal traits and is asked to pick one', () => {
    const old = hero('tiefling');
    expect(derive(old).traits).toEqual(expect.arrayContaining(['hellish-resistance', 'infernal-legacy']));
    expect(pendingChoices(old).map((c) => c.id)).toContain('subrace');
  });
});

test('changing the +2 onto the +1 ability asks for the +1 again instead of stacking', () => {
  const c = hero('orc', undefined, { 'race:orc:flexible:plus2': ['con'], 'race:orc:flexible:plus1': ['con'] });
  expect(derive(c).abilities.con.score).toBe(15);
  expect(pendingChoices(c).map((ch) => ch.id)).toContain('race:orc:flexible:plus1');
});
