// Fixes from the December 2026 audit: class features on the sheet, picks that
// were wasted or never asked, and damage at 0 HP.
import { emptyBio, emptyPlayState, type Character } from '../character';
import { allChoices, choicesToShow, pendingChoices, picksOf, validPicks, withPicks } from '../choices';
import { derive } from '../derive';
import { roll } from '../dice';
import { applyDamage, heal, spendResource } from '../play';
import { spellAccess } from '../spells';

// Human (+1 to all): STR 15, DEX 15, CON 14, INT 11, WIS 13, CHA 16.
const hero = (classId: string, level: number, extra: Partial<Character> = {}, subclassId?: string): Character => ({
  id: 'x',
  schemaVersion: 1,
  name: 'X',
  race: 'human',
  background: 'acolyte',
  classes: [{ classId, level, subclassId }],
  abilityMethod: 'standard',
  baseScores: { str: 14, dex: 14, con: 13, int: 10, wis: 12, cha: 15 },
  choices: {},
  hpRolls: [],
  inventory: [],
  currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
  play: emptyPlayState(),
  bio: emptyBio(),
  ...extra,
});
const find = (c: Character, id: string) => allChoices(c).find((x) => x.id === id)!;
const ids = (c: Character) => pendingChoices(c).map((x) => x.id);

describe('class features reach the sheet', () => {
  test('Aura of Protection adds CHA to every save from paladin 6, but not while unconscious', () => {
    const saves = (c: Character) => Object.values(derive(c).abilities).map((a) => a.save);
    const plain = saves(hero('paladin', 5));
    const p6 = hero('paladin', 6);
    expect(saves(p6)).toEqual(plain.map((s) => s + 3));
    expect(saves({ ...p6, play: { ...p6.play, conditions: ['unconscious'] } })).toEqual(plain);
  });

  test('Diamond Soul (monk 14) and Slippery Mind (rogue 15) add save proficiencies', () => {
    const proficient = (c: Character) => Object.entries(derive(c).abilities).filter(([, a]) => a.saveProficient).map(([k]) => k);
    expect(proficient(hero('monk', 14))).toHaveLength(6);
    expect(proficient(hero('rogue', 14))).not.toContain('wis');
    expect(proficient(hero('rogue', 15))).toContain('wis');
  });

  test('Primal Champion: +4 STR and CON at barbarian 20, to a maximum of 24', () => {
    expect(derive(hero('barbarian', 20)).abilities).toMatchObject({ str: { score: 19 }, con: { score: 18 } });
    const maxed = hero('barbarian', 20, { choices: { 'asi:barbarian:4': ['str', 'str'], 'asi:barbarian:8': ['str', 'str'], 'asi:barbarian:12': ['str', 'str'] } });
    expect(derive(maxed).abilities.str.score).toBe(24);
  });

  test('Champions crit on 19, then 18; everyone else on 20', () => {
    expect(derive(hero('fighter', 3, {}, 'champion')).critOn).toBe(19);
    expect(derive(hero('fighter', 15, {}, 'champion')).critOn).toBe(18);
    expect(derive(hero('fighter', 3)).critOn).toBe(20);
    const nineteen = () => 18 / 20 + 1e-9;
    expect(roll('1d20', { rng: nineteen }).crit).toBeUndefined();
    expect(roll('1d20', { rng: nineteen, critOn: 19 }).crit).toBe('success');
  });
});

describe('damage at 0 HP', () => {
  const down = applyDamage(hero('fighter', 5), 44).character;

  test('each hit adds a failed death save, up to three', () => {
    expect(down.play.deathSaves.failures).toBe(0);
    const once = applyDamage(down, 1);
    expect(once.deathSaveFailures).toBe(1);
    const thrice = applyDamage(applyDamage(once.character, 1).character, 1);
    expect(thrice.character.play.deathSaves.failures).toBe(3);
    expect(heal(once.character, 1).play.deathSaves.failures).toBe(0);
  });

  test('a stable character starts over; temporary HP that absorbs the hit prevents the failure', () => {
    const stable = { ...down, play: { ...down.play, deathSaves: { successes: 3, failures: 1 } } };
    expect(applyDamage(stable, 1).character.play.deathSaves).toEqual({ successes: 0, failures: 2 });
    const shielded = { ...down, play: { ...down.play, tempHp: 5 } };
    expect(applyDamage(shielded, 5).deathSaveFailures).toBeUndefined();
  });
});

describe('expertise', () => {
  const id = 'feature:rogue-expertise-1:expertiseOptions';
  const rogue = (choices: Character['choices']) => hero('rogue', 1, { race: 'elf', subrace: 'high-elf', choices });

  test('offers exactly what the hero is proficient in, race skills included', () => {
    const options = find(rogue({ 'class:rogue:proficiencyChoices:0': ['skill-stealth', 'skill-acrobatics', 'skill-deception', 'skill-athletics'] }), id).options.map((o) => o.id);
    expect(options).toEqual(expect.arrayContaining(['skill-perception', 'skill-stealth', 'thieves-tools']));
    expect(options).not.toContain('skill-arcana');
  });

  test('a pick stops counting when the skill behind it is dropped', () => {
    const c = rogue({ 'class:rogue:proficiencyChoices:0': ['skill-acrobatics'], [id]: ['skill-perception', 'skill-stealth'] });
    expect(validPicks(find(c, id), c.choices[id])).toEqual(['skill-perception']);
    expect(ids(c)).toContain(id);
  });
});

describe('skills are never wasted', () => {
  const picks = { 'class:fighter:proficiencyChoices:0': ['skill-perception', 'skill-athletics'] };

  test('a pick the race also grants is asked for again', () => {
    expect(ids(hero('fighter', 1, { choices: picks }))).not.toContain('class:fighter:proficiencyChoices:0');
    const elf = hero('fighter', 1, { race: 'elf', subrace: 'high-elf', choices: picks });
    expect(ids(elf)).toContain('class:fighter:proficiencyChoices:0');
    expect(find(elf, 'class:fighter:proficiencyChoices:0').options.find((o) => o.id === 'skill-perception')!.granted).toBe(true);
  });

  test('when too few options are left, picking those is enough', () => {
    // Acolyte grants Insight and Religion; Skill Versatility takes two more of the Cleric's five.
    const c = hero('cleric', 1, { race: 'half-elf', choices: { 'trait:skill-versatility:proficiencyChoices': ['skill-history', 'skill-medicine'] } }, 'life');
    expect(find(c, 'class:cleric:proficiencyChoices:0').count).toBe(1);
  });
});

describe('high-level spells', () => {
  test('Warlock 17 picks one spell each of 6th to 9th level and casts each once per long rest', () => {
    const c = hero('warlock', 17, { choices: { 'spells:warlock:arcanum:6': ['eyebite'] } }, 'fiend');
    expect(ids(c)).toEqual(expect.arrayContaining(['spells:warlock:arcanum:7', 'spells:warlock:arcanum:8', 'spells:warlock:arcanum:9']));
    for (const n of [6, 7, 8, 9]) expect(find(c, `spells:warlock:arcanum:${n}`).options.length).toBeGreaterThan(0);
    expect(spellAccess(c, derive(c))).toMatchObject({ arcanum: ['eyebite'], spells: ['eyebite'] });
    expect(() => spendResource(spendResource(c, 'arcanum-6'), 'arcanum-6')).toThrow();
    expect(ids(hero('warlock', 10))).not.toContain('spells:warlock:arcanum:6');
  });

  test('Bard Magical Secrets come from any class: 2 of the 14 known at level 10, 2 extra for Lore at 6', () => {
    const lore = hero('bard', 10, { choices: { 'spells:bard:magical-secrets-1': ['fireball', 'eldritch-blast'] } }, 'lore');
    expect(find(lore, 'spells:bard:known').count).toBe(12);
    expect(ids(lore)).toContain('spells:bard:additional-magical-secrets');
    expect(ids(lore)).not.toContain('spells:bard:magical-secrets-1');
    expect(spellAccess(lore, derive(lore))).toMatchObject({ cantrips: ['eldritch-blast'], spells: ['fireball'] });
  });

  test('a Bard who already knows 14 spells is asked to swap the extra ones', () => {
    const known = find(hero('bard', 9), 'spells:bard:known').options.slice(0, 14).map((o) => o.id);
    expect(ids(hero('bard', 10, { choices: { 'spells:bard:known': known } }))).toContain('spells:bard:known');
  });
});

describe('finishing picks later', () => {
  test('a Tiefling from before legacies existed can choose one and is done', () => {
    const old = hero('fighter', 3, { race: 'tiefling' });
    expect(ids(old)).toContain('subrace');
    const done = withPicks(old, { subrace: ['tiefling-abyssal'], subclass: ['champion'] });
    expect(done.subrace).toBe('tiefling-abyssal');
    expect(done.classes[0].subclassId).toBe('champion');
    expect(done.choices.subrace).toBeUndefined();
    expect(ids(done)).not.toEqual(expect.arrayContaining(['subrace', 'subclass']));
    expect(choicesToShow(old, done).map((c) => c.id)).toEqual(expect.arrayContaining(['subrace', 'subclass']));
    expect(picksOf(done)).toMatchObject({ subrace: ['tiefling-abyssal'], subclass: ['champion'] });
  });
});
