import { useDiceSettings, useRolls } from '@/sheet/rolls';

import { emptyBio, emptyPlayState, type Character } from '../character';
import { derive } from '../derive';
import { activeRollEffects, combineMode, effectiveMaxHp, effectiveSpeed, passiveScore, rollEffects, type RollKind } from '../rollEffects';

const play = (conditions: string[], exhaustion = 0, raging = false) => ({ conditions, exhaustion, raging });
const initiative: RollKind = { type: 'check', ability: 'dex' };
const attack: RollKind = { type: 'attack' };
const dexSave: RollKind = { type: 'save', ability: 'dex' };
const conSave: RollKind = { type: 'save', ability: 'con' };
const deathSave: RollKind = { type: 'save' };

test('no conditions: no effects', () => {
  expect(rollEffects(play([]), attack)).toEqual({ advantage: [], disadvantage: [] });
});

test('Paralyzed fails Strength and Dexterity saves and leaves initiative alone', () => {
  expect(rollEffects(play(['paralyzed']), dexSave).autoFail).toBe('Paralyzed');
  expect(rollEffects(play(['paralyzed']), { type: 'save', ability: 'str' }).autoFail).toBe('Paralyzed');
  expect(rollEffects(play(['paralyzed']), conSave).autoFail).toBeUndefined();
  expect(rollEffects(play(['paralyzed']), initiative)).toEqual({ advantage: [], disadvantage: [] });
});

test.each(['stunned', 'unconscious', 'petrified'])('%s fails Dexterity saves', (id) => {
  expect(rollEffects(play([id]), dexSave).autoFail).toBeDefined();
  expect(rollEffects(play([id]), deathSave).autoFail).toBeUndefined();
});

test('Poisoned and Frightened: disadvantage on attacks and checks (initiative too), not saves', () => {
  for (const id of ['poisoned', 'frightened']) {
    expect(rollEffects(play([id]), initiative).disadvantage).toHaveLength(1);
    expect(rollEffects(play([id]), attack).disadvantage).toHaveLength(1);
    expect(rollEffects(play([id]), conSave).disadvantage).toHaveLength(0);
  }
});

test('Blinded and Prone: attacks only; Restrained: attacks and Dexterity saves; Invisible: advantage on attacks', () => {
  expect(rollEffects(play(['blinded', 'prone']), attack).disadvantage).toEqual(['Blinded', 'Prone']);
  expect(rollEffects(play(['blinded', 'prone']), initiative).disadvantage).toEqual([]);
  expect(rollEffects(play(['restrained']), dexSave).disadvantage).toEqual(['Restrained']);
  expect(rollEffects(play(['restrained']), conSave).disadvantage).toEqual([]);
  expect(rollEffects(play(['invisible']), attack).advantage).toEqual(['Invisible']);
});

test('Charmed, Grappled, Incapacitated and Deafened change none of your rolls', () => {
  const p = play(['charmed', 'grappled', 'incapacitated', 'deafened']);
  for (const k of [initiative, attack, dexSave, deathSave]) expect(rollEffects(p, k)).toEqual({ advantage: [], disadvantage: [] });
});

test('exhaustion: level 1 hits checks; level 3 also attacks and saves, death saves included', () => {
  expect(rollEffects(play([], 1), initiative).disadvantage).toEqual(['Exhaustion 1']);
  expect(rollEffects(play([], 2), attack).disadvantage).toEqual([]);
  expect(rollEffects(play([], 3), attack).disadvantage).toEqual(['Exhaustion 3']);
  expect(rollEffects(play([], 3), deathSave).disadvantage).toEqual(['Exhaustion 3']);
});

test('Rage: advantage on Strength checks and saves only', () => {
  expect(rollEffects(play([], 0, true), { type: 'check', ability: 'str' }).advantage).toEqual(['Rage']);
  expect(rollEffects(play([], 0, true), { type: 'save', ability: 'str' }).advantage).toEqual(['Rage']);
  expect(rollEffects(play([], 0, true), initiative).advantage).toEqual([]);
  expect(rollEffects(play([], 0, true), attack).advantage).toEqual([]);
});

test('advantage and disadvantage cancel, however many of each', () => {
  const fx = rollEffects(play(['poisoned', 'frightened', 'invisible']), attack);
  expect(combineMode('normal', fx)).toEqual({ mode: 'normal', note: 'Advantage (Invisible) and disadvantage (Poisoned, Frightened) cancel out' });
  expect(combineMode('advantage', rollEffects(play(['poisoned']), initiative))).toEqual({
    mode: 'normal',
    note: 'Advantage (dice tray) and disadvantage (Poisoned) cancel out',
  });
  expect(combineMode('normal', rollEffects(play(['poisoned']), initiative))).toEqual({ mode: 'disadvantage', note: 'Disadvantage: Poisoned' });
  // The tray alone needs no note.
  expect(combineMode('advantage', rollEffects(play([]), initiative))).toEqual({ mode: 'advantage' });
});

test('summary lines for the sheet', () => {
  expect(activeRollEffects(play(['poisoned', 'charmed'], 3, true))).toEqual([
    'Poisoned: disadvantage on attack rolls and ability checks',
    'Exhaustion 3: disadvantage on ability checks; speed halved; disadvantage on attack rolls and saving throws',
    'Rage: advantage on Strength checks and saves',
  ]);
});

describe('the roller', () => {
  beforeEach(() => {
    useDiceSettings.setState({ animation: 'off' });
    useRolls.setState({ log: [], mode: 'normal', latest: undefined });
  });

  test('an automatic failure rolls no dice and logs FAIL', () => {
    const r = useRolls.getState().roll('1d20+3', 'DEX save', { effects: rollEffects(play(['paralyzed']), dexSave) });
    expect(r).toMatchObject({ autoFail: 'Paralyzed', dice: [] });
    expect(useRolls.getState().log[0]).toBe(r);
  });

  test('Poisoned initiative rolls two d20s and keeps the lower, with a note', () => {
    const r = useRolls.getState().roll('1d20+2', 'Initiative', { effects: rollEffects(play(['poisoned']), initiative) });
    expect(r.mode).toBe('disadvantage');
    expect(r.dice[0].results).toHaveLength(2);
    expect(r.dice[0].kept[0]).toBe(Math.min(...r.dice[0].results));
    expect(r.note).toBe('Disadvantage: Poisoned');
  });

  test('without effects the tray mode still applies, as before', () => {
    useRolls.setState({ mode: 'advantage' });
    const r = useRolls.getState().roll('1d20', 'Custom');
    expect(r.mode).toBe('advantage');
    expect(r.note).toBeUndefined();
  });
});

test('exhaustion 5 lists speed 0 instead of speed halved', () => {
  expect(activeRollEffects(play([], 5))).toEqual([
    'Exhaustion 5: disadvantage on ability checks; disadvantage on attack rolls and saving throws; HP maximum halved; speed 0',
  ]);
});

test('speed: 0 when grappled, restrained or unable to move; exhaustion halves it at 2 and zeroes it at 5', () => {
  for (const id of ['grappled', 'restrained', 'paralyzed', 'stunned', 'unconscious', 'petrified']) expect(effectiveSpeed(play([id]), 30)).toBe(0);
  for (const id of ['poisoned', 'prone', 'frightened', 'blinded']) expect(effectiveSpeed(play([id]), 30)).toBe(30);
  expect(effectiveSpeed(play([], 1), 30)).toBe(30);
  expect(effectiveSpeed(play([], 2), 25)).toBe(12);
  expect(effectiveSpeed(play([], 5), 30)).toBe(0);
});

test('HP maximum halves at exhaustion 4', () => {
  expect(effectiveMaxHp(play([], 3), 39)).toBe(39);
  expect(effectiveMaxHp(play([], 4), 39)).toBe(19);
});

test('passive scores: -5 with disadvantage on the check, +5 with advantage, cancelling as rolls do', () => {
  expect(passiveScore(play([]), 'wis', 3)).toBe(13);
  expect(passiveScore(play(['poisoned']), 'wis', 3)).toBe(8);
  expect(passiveScore(play([], 1), 'wis', 3)).toBe(8);
  expect(passiveScore(play(['poisoned'], 0, true), 'str', 3)).toBe(13);
});

test('the sheet applies them: speed, HP maximum and Passive Perception', () => {
  const c: Character = {
    id: 'x',
    schemaVersion: 1,
    name: 'X',
    race: 'human',
    background: 'acolyte',
    classes: [{ classId: 'fighter', level: 1 }],
    abilityMethod: 'standard',
    baseScores: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
    choices: {},
    hpRolls: [],
    inventory: [],
    currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
    play: emptyPlayState(),
    bio: emptyBio(),
  };
  const base = derive(c);
  const worn = derive({ ...c, play: { ...c.play, conditions: ['grappled', 'poisoned'], exhaustion: 4 } });
  expect(worn.speed).toBe(0);
  expect(worn.maxHp).toBe(Math.floor(base.maxHp / 2));
  expect(worn.passivePerception).toBe(base.passivePerception - 5);
});
