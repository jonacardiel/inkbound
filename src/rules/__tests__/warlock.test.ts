import { emptyBio, emptyPlayState, type Character } from '../character';
import { allChoices, INVOCATIONS, pendingChoices } from '../choices';
import { derive } from '../derive';
import { spellAccess } from '../spells';

const warlock = (level: number, choices: Record<string, string[]> = {}, paladin = 0): Character => ({
  id: 'w',
  schemaVersion: 1,
  name: 'W',
  race: 'human',
  background: 'acolyte',
  classes: [...(paladin ? [{ classId: 'paladin', level: paladin }] : []), { classId: 'warlock', subclassId: 'fiend', level }],
  abilityMethod: 'standard',
  baseScores: { str: 13, dex: 12, con: 13, int: 10, wis: 12, cha: 15 },
  choices,
  hpRolls: [],
  inventory: [],
  currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
  play: emptyPlayState(),
  bio: emptyBio(),
});
const invocations = (c: Character) => allChoices(c).find((x) => x.id === INVOCATIONS);
const names = (c: Character) => invocations(c)!.options.map((o) => o.id.replace('eldritch-invocation-', ''));
const BLAST = { 'spells:warlock:cantrips': ['eldritch-blast', 'minor-illusion'] };

describe('Eldritch Invocations', () => {
  test('none at level 1, two at 2, three at 5, by warlock level only', () => {
    expect(invocations(warlock(1))).toBeUndefined();
    expect(invocations(warlock(2))!.count).toBe(2);
    expect(invocations(warlock(5))!.count).toBe(3);
    expect(invocations(warlock(2, {}, 5))!.count).toBe(2);
    expect(names(warlock(2, {}, 5))).not.toContain('one-with-shadows');
  });

  test('requirements: eldritch blast, warlock level and pact', () => {
    expect(names(warlock(2))).not.toContain('agonizing-blast');
    expect(names(warlock(2, BLAST))).toContain('agonizing-blast');
    expect(names(warlock(2))).not.toContain('mire-the-mind');
    expect(names(warlock(5))).toContain('mire-the-mind');
    expect(names(warlock(5))).not.toContain('thirsting-blade');
    expect(names(warlock(5, { 'feature:pact-boon:subfeatureOptions': ['pact-of-the-blade'] }))).toContain('thirsting-blade');
  });

  test('an earlier Warlock is asked for them, and a pick stays removable after its requirement is dropped', () => {
    expect(pendingChoices(warlock(3)).map((c) => c.id)).toContain(INVOCATIONS);
    const picks = ['eldritch-invocation-agonizing-blast', 'eldritch-invocation-devils-sight'];
    expect(pendingChoices(warlock(2, { ...BLAST, [INVOCATIONS]: picks })).map((c) => c.id)).not.toContain(INVOCATIONS);
    expect(names(warlock(2, { [INVOCATIONS]: picks }))).toContain('agonizing-blast');
  });

  test('Beguiling Influence grants Deception and Persuasion', () => {
    const sheet = derive(warlock(2, { [INVOCATIONS]: ['eldritch-invocation-beguiling-influence'] }));
    expect([sheet.skills['skill-deception'].proficient, sheet.skills['skill-persuasion'].proficient]).toEqual([true, true]);
  });
});

describe('Fiend patron spells', () => {
  test('are options when choosing spells, not known for free', () => {
    const c = warlock(3, { 'spells:warlock:known': ['burning-hands', 'hellish-rebuke'] });
    const sheet = derive(c);
    expect(spellAccess(c, sheet)).toMatchObject({ alwaysPrepared: [], spells: ['burning-hands', 'hellish-rebuke'] });
    const options = allChoices(c).find((x) => x.id === 'spells:warlock:known')!.options.map((o) => o.id);
    expect(options).toEqual(expect.arrayContaining(['burning-hands', 'command', 'scorching-ray']));
    expect(options).not.toContain('fireball');
    expect(new Set(options).size).toBe(options.length);
  });

  test('other subclasses keep their always-prepared spells', () => {
    const c = warlock(1, {}, 3);
    c.classes[0].subclassId = 'devotion';
    expect(derive(c).casters[0].alwaysPrepared).toContain('sanctuary');
  });
});
