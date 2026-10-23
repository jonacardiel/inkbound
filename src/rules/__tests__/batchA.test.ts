// Audit fixes: monk weapons, exhaustion and HP, dropping to 0 HP.
import { emptyBio, emptyPlayState, type Character, type InventoryItem } from '../character';
import { derive } from '../derive';
import { applyDamage, currentHp, deathSave, heal, longRest, setConcentration, setExhaustion, toggleRage } from '../play';

const hero = (o: Partial<Character> = {}): Character => ({
  id: 'x',
  schemaVersion: 1,
  name: 'X',
  race: 'human',
  background: 'acolyte',
  classes: [{ classId: 'fighter', level: 5 }],
  abilityMethod: 'standard',
  baseScores: { str: 15, dex: 10, con: 13, int: 8, wis: 12, cha: 10 },
  choices: {},
  hpRolls: [],
  inventory: [],
  currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
  play: emptyPlayState(),
  bio: emptyBio(),
  ...o,
});
const gear = (...ids: string[]) => ids.map((itemId): InventoryItem => ({ itemId, qty: 1, equipped: true }));
const attack = (c: Character, name: string) => derive(c).attacks.find((a) => a.name === name)!;

describe('monk weapons', () => {
  // Human monk: STR 10+1 = 11 (+0), DEX 16+1 = 17 (+3), proficiency +2.
  const monk = (level: number, ...items: string[]) =>
    hero({ classes: [{ classId: 'monk', level }], baseScores: { str: 10, dex: 16, con: 13, int: 8, wis: 14, cha: 10 }, inventory: gear(...items) });

  test('a quarterstaff uses DEX and keeps its d6 when that beats the martial arts d4', () => {
    expect(attack(monk(1, 'quarterstaff'), 'Quarterstaff')).toMatchObject({ toHit: 5, damage: '1d6+3' });
  });

  test('shortsword counts as a monk weapon', () => {
    expect(attack(monk(1, 'shortsword'), 'Shortsword')).toMatchObject({ toHit: 5, damage: '1d6+3' });
  });

  test('at level 5 the martial arts d6 replaces a smaller weapon die', () => {
    expect(attack(monk(5, 'club'), 'Club').damage).toBe('1d6+3');
  });

  test('heavy, two-handed and martial weapons are not monk weapons', () => {
    expect(attack(monk(1, 'greatclub'), 'Greatclub')).toMatchObject({ damage: '1d8' });
    expect(attack(monk(5, 'longsword'), 'Longsword').damage).toBe('1d8');
  });

  test('wearing armor turns Martial Arts off', () => {
    expect(attack(monk(1, 'quarterstaff', 'leather-armor'), 'Quarterstaff').damage).toBe('1d6');
  });

  test('non-monks are unaffected', () => {
    expect(attack(hero({ baseScores: { str: 10, dex: 16, con: 13, int: 8, wis: 12, cha: 10 }, inventory: gear('quarterstaff') }), 'Quarterstaff').damage).toBe('1d6');
  });
});

describe('exhaustion and HP', () => {
  const hurt = applyDamage(hero(), 10).character;
  const full = derive(hero()).maxHp;

  test('exhaustion 4 lowers current HP to the halved maximum', () => {
    const ex = setExhaustion(hurt, 4);
    expect(derive(ex).maxHp).toBe(Math.floor(full / 2));
    expect(currentHp(ex)).toBe(Math.min(full - 10, Math.floor(full / 2)));
  });

  test('damage and healing while exhausted work from the HP you have', () => {
    const ex = setExhaustion(hurt, 4);
    const half = Math.floor(full / 2);
    expect(currentHp(applyDamage(ex, 5).character)).toBe(half - 5);
    expect(currentHp(heal(applyDamage(ex, 5).character, 50))).toBe(half);
  });

  test('removing exhaustion raises the maximum but not current HP', () => {
    const back = setExhaustion(setExhaustion(hurt, 4), 3);
    expect(derive(back).maxHp).toBe(full);
    expect(currentHp(back)).toBe(Math.floor(full / 2));
  });

  test('without exhaustion nothing changes', () => {
    expect(currentHp(hurt)).toBe(full - 10);
    expect(currentHp(setExhaustion(hurt, 3))).toBe(full - 10);
  });

  test('a long rest restores HP up to the current maximum', () => {
    const rested = longRest(setExhaustion(hurt, 5));
    expect(rested.play.exhaustion).toBe(4);
    expect(currentHp(rested)).toBe(Math.floor(full / 2));
  });
});

describe('dropping to 0 HP', () => {
  const barbarian = hero({ classes: [{ classId: 'barbarian', level: 3 }] });

  test('falls unconscious, rage ends, concentration is lost', () => {
    const raging = setConcentration(toggleRage(barbarian), 'bless');
    const r = applyDamage(raging, 999);
    expect(currentHp(r.character)).toBe(0);
    expect(r.character.play.conditions).toContain('unconscious');
    expect(r.character.play.raging).toBe(false);
    expect(r.character.play.concentration).toBeUndefined();
    expect(r.knockedOut).toEqual({ rageEnded: true, concentrationLost: 'bless' });
    expect(r.concentrationDc).toBeUndefined();
  });

  test('a hit that leaves you standing keeps the concentration save', () => {
    const r = applyDamage(setConcentration(barbarian, 'bless'), 4);
    expect(r.knockedOut).toBeUndefined();
    expect(r.concentrationDc).toBe(10);
    expect(r.character.play.conditions).not.toContain('unconscious');
  });

  test('healing from 0 wakes you up', () => {
    const down = applyDamage(barbarian, 999).character;
    const up = heal(down, 3);
    expect(currentHp(up)).toBe(3);
    expect(up.play.conditions).not.toContain('unconscious');
  });

  test('a natural 20 death save revives with 1 HP, awake', () => {
    const { character, outcome } = deathSave(applyDamage(barbarian, 999).character, 20);
    expect(outcome).toBe('revived');
    expect(currentHp(character)).toBe(1);
    expect(character.play.conditions).not.toContain('unconscious');
  });
});
