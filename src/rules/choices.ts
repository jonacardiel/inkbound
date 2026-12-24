/**
 * The generic choice system. Every decision a player makes (subrace, skills,
 * fighting style, expertise, equipment, ASI, spells...) is described as a
 * `Choice`. The creator and the level-up wizard both render these with one
 * picker; nothing here is class-specific UI.
 *
 * Choice ids are stable strings derived from the SRD source:
 *   subrace, subclass (other classes: subclass:<class>)
 *   race:<race>:<field>            e.g. race:half-elf:abilityBonusOptions
 *   trait:<trait>:<field>          e.g. trait:skill-versatility:proficiencyChoices
 *   class:<class>:<field>:<n>      e.g. class:rogue:proficiencyChoices:0
 *   multiclass:<class>:<field>:<n> the shorter list of a class added later
 *   feature:<feature>:<field>      e.g. feature:fighter-fighting-style:subfeatureOptions
 *   background:<bg>:<field>
 *   feature:eldritch-invocations:invocations
 *   asi:<class>:<level>
 *   spells:<class>:cantrips | spells:<class>:known | spells:<class>:spellbook
 */
import {
  ABILITIES,
  classLevel,
  content,
  equipmentIn,
  spellsFor,
  type SrdChoice,
  type SrdOption,
} from '@/content';

import type { Character } from './character';
import { derive, grantedProficiencies, traitsOf } from './derive';
import { featAllowed, featPickId, featPicks, takenFeats } from './feats';

export type CreatorStep = 'race' | 'class' | 'abilities' | 'background' | 'skills' | 'equipment' | 'spells';
export type ChoiceView = 'artCard' | 'itemCard' | 'spellCard' | 'tile' | 'chip';

export type ChoiceOption = {
  id: string;
  /** Items granted by picking this option (equipment bundles). */
  items?: { id: string; count: number }[];
  /** Further picks unlocked by this option, e.g. "any martial weapon". */
  subChoices?: Choice[];
  /** Proficiencies (item or proficiency ids) required to take this option, e.g. "a warhammer (if proficient)". */
  requires?: string[];
  /** The hero already has this some other way, so picking it would be wasted. */
  granted?: boolean;
};

export type Choice = {
  id: string;
  step: CreatorStep;
  label: string;
  count: number;
  options: ChoiceOption[];
  view: ChoiceView;
  /** The level this choice appeared at (for the level-up wizard). */
  level: number;
};

type Opts = { includeEquipment?: boolean };

/** Choice id of the warlock's invocations. */
export const INVOCATIONS = 'feature:eldritch-invocations:invocations';

/** Background id for the app's custom background (not in the SRD). */
export const CUSTOM_BACKGROUND = 'custom';

// --- SRD choice -> app Choice -----------------------------------------------------

function flattenOptions(option: SrdOption): ChoiceOption[] {
  switch (option.kind) {
    case 'ref':
      return [{ id: option.id }];
    case 'abilityBonus':
      return [{ id: option.ability }];
    case 'string':
      return [{ id: option.value }];
    // Nested choices and bundles inside a non-equipment choice (e.g. expertise) are flattened.
    case 'choice':
      return optionsOf(option.choice);
    case 'multiple':
      return option.items.flatMap(flattenOptions);
    default:
      return [];
  }
}

function optionsOf(choice: SrdChoice): ChoiceOption[] {
  switch (choice.from.kind) {
    case 'options':
      return dedupe(choice.from.options.flatMap(flattenOptions));
    case 'equipmentCategory':
      return equipmentIn(choice.from.id).map((id) => ({ id }));
    case 'resourceList':
      return content.languages.all.filter((l) => l.type === 'Standard' || l.type === 'Exotic').map((l) => ({ id: l.index }));
  }
}

const dedupe = (options: ChoiceOption[]) => [...new Map(options.map((o) => [o.id, o])).values()];

/** Picks contributed by one option once flattened: a sub-choice counts its picks, a bundle sums its parts. */
function picksIn(option: SrdOption): number {
  if (option.kind === 'choice') return option.choice.choose;
  if (option.kind === 'multiple') return option.items.reduce((n, o) => n + picksIn(o), 0);
  return 1;
}

/**
 * How many picks a flattened choice needs. Rogue expertise is "choose 1 of
 * [2 skills | 1 skill + thieves' tools]", which flattens to "pick 2".
 */
function countOf(choice: SrdChoice): number {
  if (choice.from.kind === 'options' && choice.from.options.every((o) => o.kind === 'choice' || o.kind === 'multiple')) {
    return Math.max(...choice.from.options.map(picksIn)) * choice.choose;
  }
  return choice.choose;
}

function fromSrd(id: string, srd: SrdChoice, step: CreatorStep, view: ChoiceView, level: number, label?: string): Choice {
  return { id, step, view, level, label: label ?? srd.desc ?? `Choose ${srd.choose}`, count: countOf(srd), options: optionsOf(srd) };
}

/**
 * Equipment options keep their bundle structure: each option grants items and
 * may unlock a sub-pick. A plain "choose from a category" choice lists the
 * items directly instead.
 */
function equipmentChoice(id: string, srd: SrdChoice): Choice {
  if (srd.from.kind !== 'options') return fromSrd(id, srd, 'equipment', 'itemCard', 1, srd.desc ?? 'Choose an item');
  const toOption = (o: SrdOption, i: number): ChoiceOption => {
    const items: { id: string; count: number }[] = [];
    const subChoices: Choice[] = [];
    const requires: string[] = [];
    const visit = (x: SrdOption, path: string) => {
      if (x.kind === 'counted') {
        items.push({ id: x.id, count: x.count });
        x.prerequisites?.forEach((p) => p.proficiency && requires.push(p.proficiency));
      }
      else if (x.kind === 'ref') items.push({ id: x.id, count: 1 });
      else if (x.kind === 'multiple') x.items.forEach((y, j) => visit(y, `${path}.${j}`));
      else if (x.kind === 'choice') subChoices.push(fromSrd(`${id}:${path}`, x.choice, 'equipment', 'itemCard', 1));
    };
    visit(o, String(i));
    return {
      id: String(i),
      items,
      subChoices: subChoices.length ? subChoices : undefined,
      requires: requires.length ? requires : undefined,
    };
  };
  const options = srd.from.options.map(toOption);
  return { id, step: 'equipment', view: 'itemCard', level: 1, label: srd.desc ?? 'Starting equipment', count: 1, options };
}

// --- Which choices apply to a character -------------------------------------------

/** Every choice that applies to this character at its current level, resolved or not. */
export function allChoices(character: Character, opts: Opts = {}): Choice[] {
  const out: Choice[] = [];
  // The derived sheet, computed once on first use (feat prerequisites and spells need it).
  let sheetCache: ReturnType<typeof derive> | undefined;
  const featSheet = () => (sheetCache ??= derive(character));
  const race = content.races.get(character.race);

  // Race
  if (race.subraces.length) {
    out.push({ id: 'subrace', step: 'race', view: 'artCard', level: 1, label: `Choose your ${race.name} lineage`, count: 1, options: race.subraces.map((id) => ({ id })) });
  }
  if (race.flexibleBonus) {
    // SRD 5.2 species in 2014 rules: +2 to one ability and +1 to a different one.
    const plus2 = character.choices[`race:${race.index}:flexible:plus2`]?.[0];
    const abilities = ABILITIES.map((a) => ({ id: a }));
    out.push({ id: `race:${race.index}:flexible:plus2`, step: 'abilities', view: 'chip', level: 1, label: 'Increase one ability score by 2', count: 1, options: abilities });
    out.push({ id: `race:${race.index}:flexible:plus1`, step: 'abilities', view: 'chip', level: 1, label: 'Increase a different ability score by 1', count: 1, options: abilities.filter((o) => o.id !== plus2) });
  }
  if (race.abilityBonusOptions) out.push(fromSrd(`race:${race.index}:abilityBonusOptions`, race.abilityBonusOptions, 'abilities', 'chip', 1, 'Increase two ability scores by 1'));
  if (race.languageOptions) out.push(fromSrd(`race:${race.index}:languageOptions`, race.languageOptions, 'background', 'chip', 1, 'Choose an extra language'));

  const subrace = character.subrace ? content.subraces.find(character.subrace) : undefined;
  for (const traitId of traitsOf(race, subrace)) {
    const trait = content.traits.find(traitId);
    if (!trait) continue;
    if (trait.proficiencyChoices) out.push(fromSrd(`trait:${trait.index}:proficiencyChoices`, trait.proficiencyChoices, trait.proficiencyChoices.type === 'proficiencies' && optionsOf(trait.proficiencyChoices).every((o) => o.id.startsWith('skill-')) ? 'skills' : 'background', 'tile', 1, trait.name));
    if (trait.languageOptions) out.push(fromSrd(`trait:${trait.index}:languageOptions`, trait.languageOptions, 'background', 'chip', 1, trait.name));
    if (trait.traitSpecific?.subtraitOptions) out.push(fromSrd(`trait:${trait.index}:subtraitOptions`, trait.traitSpecific.subtraitOptions, 'race', 'artCard', 1, trait.name));
    if (trait.traitSpecific?.spellOptions) out.push(fromSrd(`trait:${trait.index}:spellOptions`, trait.traitSpecific.spellOptions, 'spells', 'spellCard', 1, trait.name));
  }

  // Background
  const background = content.backgrounds.find(character.background);
  if (background?.languageOptions) out.push(fromSrd(`background:${background.index}:languageOptions`, background.languageOptions, 'background', 'chip', 1, 'Background languages'));
  background?.proficiencyChoices?.forEach((pc, i) =>
    out.push(fromSrd(`background:${background.index}:proficiencyChoices:${i}`, pc, 'background', 'chip', 1, pc.desc)),
  );
  if (background && opts.includeEquipment) {
    background.startingEquipmentOptions.forEach((eo, i) => out.push(equipmentChoice(`background:${background.index}:startingEquipmentOptions:${i}`, eo)));
  }
  // The SRD has one background, so the app offers a custom one: any two skills and two languages.
  if (character.background === CUSTOM_BACKGROUND) {
    out.push({
      id: 'background:custom:proficiencyChoices',
      step: 'background',
      view: 'tile',
      level: 1,
      label: 'Background skills',
      count: 2,
      options: content.skills.all.map((s) => ({ id: `skill-${s.index}` })),
    });
    out.push({
      id: 'background:custom:languageOptions',
      step: 'background',
      view: 'chip',
      level: 1,
      label: 'Background languages',
      count: 2,
      options: content.languages.all.map((l) => ({ id: l.index })),
    });
  }

  if (!character.classes.length) return out;
  character.classes.forEach((entry, classIndex) => {
    const cls = content.classes.get(entry.classId);
    const starting = classIndex === 0;

    // Class skills and tools
    // (a class added later grants the shorter multiclass list)
    (starting ? cls.proficiencyChoices : cls.multiClassing.proficiencyChoices ?? []).forEach((pc, i) => {
      const isSkills = optionsOf(pc).every((o) => o.id.startsWith('skill-'));
      out.push(fromSrd(`${starting ? 'class' : 'multiclass'}:${cls.index}:proficiencyChoices:${i}`, pc, isSkills ? 'skills' : 'background', isSkills ? 'tile' : 'chip', 1));
    });
    if (starting && opts.includeEquipment) cls.startingEquipmentOptions.forEach((eo, i) => out.push(equipmentChoice(`class:${cls.index}:startingEquipmentOptions:${i}`, eo)));

    // Subclass, when the class reaches its subclass level
    const subclassLevel = firstSubclassLevel(cls.index);
    if (subclassLevel && entry.level >= subclassLevel) {
      out.push({ id: subclassChoiceId(character, cls.index), step: 'class', view: 'artCard', level: subclassLevel, label: `Choose your ${content.subclasses.get(cls.subclasses[0]).subclassFlavor}`, count: 1, options: cls.subclasses.map((id) => ({ id })) });
    }

    // Features with options, and ASIs, level by level
    let previousAsi = 0;
    for (let level = 1; level <= entry.level; level++) {
      const row = classLevel(cls.index, level);
      const featureIds = [...row.features, ...(entry.subclassId ? content.levels.find(`${entry.subclassId}-${level}`)?.features ?? [] : [])];
      for (const featureId of featureIds) {
        const fs = content.features.find(featureId)?.featureSpecific;
        if (!fs) continue;
        const feature = content.features.get(featureId);
        for (const field of ['subfeatureOptions', 'expertiseOptions', 'enemyTypeOptions', 'terrainTypeOptions'] as const) {
          const srd = fs[field];
          if (!srd) continue;
          const expertise = field === 'expertiseOptions';
          const choice = fromSrd(`feature:${featureId}:${field}`, srd, expertise ? 'skills' : 'class', expertise ? 'tile' : 'artCard', level, expertise ? `${feature.name} (from the skills you know)` : feature.name);
          if (expertise) choice.options = choice.options.filter((o) => featSheet().proficiencies.has(o.id));
          out.push(choice);
        }
      }
      if (featureIds.includes('bonus-proficiencies')) {
        out.push({
          id: 'feature:bonus-proficiencies:skills',
          step: 'skills',
          view: 'tile',
          level,
          label: 'Bonus Proficiencies: any three skills',
          count: 3,
          options: content.skills.all.map((s) => ({ id: `skill-${s.index}` })),
        });
      }
      const asiTotal = row.abilityScoreBonuses ?? 0;
      if (asiTotal > previousAsi) {
        out.push({
          id: `asi:${cls.index}:${level}`,
          step: 'abilities',
          view: 'chip',
          level,
          label: 'Ability Score Improvement: +2 to one ability, +1 to two, or a feat',
          count: 2,
          options: [
            ...ABILITIES.map((a) => ({ id: a })),
            ...content.feats.all.filter((f) => featAllowed(f.index, character, featSheet(), `asi:${cls.index}:${level}`)).map((f) => ({ id: f.index })),
          ],
        });
      }
      previousAsi = asiTotal;
    }

    // Eldritch Invocations: one growing list, limited by warlock level, cantrips and pact.
    const known = classLevel(cls.index, entry.level).classSpecific?.invocationsKnown;
    if (typeof known === 'number' && known > 0) {
      out.push({
        id: INVOCATIONS,
        step: 'class',
        view: 'artCard',
        level: 2,
        label: 'Eldritch Invocations',
        count: known,
        options: (content.features.get('eldritch-invocations').featureSpecific?.invocations ?? [])
          .filter((id) => invocationAllowed(id, character, entry.level))
          .map((id) => ({ id })),
      });
    }
  });

  // Feats taken at an ASI, and the picks they need (Magic Initiate's spells, Skilled's proficiencies...).
  for (const { asiChoiceId, featId } of takenFeats(character)) {
    const level = Number(asiChoiceId.split(':')[2]) || 1;
    for (const pick of featPicks(featId, (key) => character.choices[featPickId(asiChoiceId, key)] ?? [])) {
      out.push({
        id: featPickId(asiChoiceId, pick.key),
        step: 'abilities',
        view: pick.view,
        level,
        label: pick.label,
        count: pick.count,
        options: pick.options.map((id) => ({ id })),
      });
    }
  }

  // Spells
  const sheet = featSheet();
  for (const sc of sheet.casters) {
    // Name the class when there are several, e.g. "Warlock cantrips".
    const label = (text: string) => (character.classes.length > 1 ? `${content.classes.get(sc.classId).name} ${text.toLowerCase()}` : text);
    const leveled = spellsFor(sc.classId, sc.maxSpellLevel).filter((s) => s.level > 0).map((s) => ({ id: s.index }));
    // Magical Secrets: two spells from any class. The later ones are part of the bard's spells known.
    const secrets = sc.classId === 'bard' ? sheet.features.filter((f) => /magical-secrets/.test(f)) : [];
    const fromKnown = 2 * secrets.filter((f) => f.startsWith('magical-secrets')).length;
    const add = (key: string, text: string, count: number | undefined, options: ChoiceOption[]) => {
      if (count) out.push({ id: `spells:${sc.classId}:${key}`, step: 'spells', view: 'spellCard', level: 1, label: label(text), count, options });
    };
    add('cantrips', 'Cantrips', sc.cantripsKnown, spellsFor(sc.classId, 0).map((s) => ({ id: s.index })));
    add('known', 'Spells known', sc.spellsKnown && sc.spellsKnown - fromKnown, [...leveled, ...sc.expandedSpells.map((id) => ({ id }))]);
    add('spellbook', 'Spells in your spellbook', sc.spellbookSize, leveled);
    for (const f of secrets) {
      add(f, `Magical Secrets (level ${content.features.get(f).level}): two spells from any class`, 2, content.spells.all.filter((s) => s.level <= sc.maxSpellLevel).map((s) => ({ id: s.index })));
    }
    // Mystic Arcanum (warlock 11+): one spell each of 6th to 9th level.
    for (const n of [6, 7, 8, 9]) {
      if (sc.classId === 'warlock' && sheet.features.includes(`mystic-arcanum-${n}th-level`)) {
        add(`arcanum:${n}`, `Mystic Arcanum: one ${n}th-level spell`, 1, spellsFor('warlock', n).filter((s) => s.level === n).map((s) => ({ id: s.index })));
      }
    }
  }

  markGranted(out, character);
  return out;
}

/** Choices that add skills, tools or languages. */
const ADDS_PROFICIENCY = /proficiencyChoices|languageOptions|bonus-proficiencies:skills|:proficiencies$/;

/**
 * Marks options the hero already has (from their race, background, class or an
 * earlier pick) as granted, so no pick is wasted on them. If fewer than the
 * usual number are left, that many is enough.
 */
function markGranted(choices: Choice[], character: Character) {
  const have = new Set([...grantedProficiencies(character), ...content.races.get(character.race).languages]);
  const expert = new Set<string>();
  const bardSpells = new Set<string>();
  for (const c of choices) {
    const expertise = c.id.endsWith(':expertiseOptions');
    const pool = expertise ? expert : ADDS_PROFICIENCY.test(c.id) ? have : c.id.startsWith('spells:bard:') ? bardSpells : undefined;
    if (!pool) continue;
    c.options = c.options.map((o) => (pool.has(o.id) ? { ...o, granted: true } : o));
    if (!expertise) c.count = Math.min(c.count, c.options.filter((o) => !o.granted).length);
    validPicks(c, character.choices[c.id]).forEach((id) => pool.add(id));
  }
}

/** The picks that still count: ones on offer that the hero doesn't already have some other way. */
export function validPicks(choice: Choice, picks: string[] = []): string[] {
  return picks.filter((id) => choice.options.some((o) => o.id === id && !o.granted));
}

/** Whether a warlock of this level meets an invocation's requirements (level, eldritch blast, pact). */
function invocationAllowed(id: string, c: Character, warlockLevel: number): boolean {
  const has = new Set(Object.values(c.choices).flat());
  return content.features.get(id).prerequisites.every((p) => (p.type === 'level' ? warlockLevel >= (p.level ?? 0) : has.has((p.spell ?? p.feature ?? '').split('/').pop()!)));
}

/** The starting class's subclass choice is "subclass"; other classes add their id, e.g. "subclass:warlock". */
export const subclassChoiceId = (c: Character, classId: string) => (c.classes[0].classId === classId ? 'subclass' : `subclass:${classId}`);

/** Choices that still need picks. `subrace` and subclasses live on the character itself. */
export function pendingChoices(character: Character, opts: Opts = {}): Choice[] {
  return allChoices(character, opts).filter((c) => {
    if (c.id === 'subrace') return !character.subrace;
    const subclassOf = character.classes.find((e) => subclassChoiceId(character, e.classId) === c.id);
    if (subclassOf) return !subclassOf.subclassId;
    const picked = validPicks(c, character.choices[c.id]);
    // An ASI taken as a feat is a single pick.
    if (c.id.startsWith('asi:') && picked.some((id) => content.feats.find(id))) return false;
    return picked.length !== c.count;
  });
}

/** Every pick by choice id, including the lineage and subclasses, which are stored on the character itself. */
export function picksOf(c: Character): Record<string, string[]> {
  return {
    ...c.choices,
    subrace: c.subrace ? [c.subrace] : [],
    ...Object.fromEntries(c.classes.map((e) => [subclassChoiceId(c, e.classId), e.subclassId ? [e.subclassId] : []])),
  };
}

/** The character with these picks made (the reverse of picksOf). */
export function withPicks(c: Character, { subrace, ...picks }: Record<string, string[]>): Character {
  const classes = c.classes.map((e) => {
    const id = subclassChoiceId(c, e.classId);
    const picked = picks[id];
    delete picks[id];
    return picked ? { ...e, subclassId: picked[0] } : e;
  });
  return { ...c, subrace: subrace ? subrace[0] : c.subrace, classes, choices: { ...c.choices, ...picks } };
}

/**
 * What a screen that makes picks should list: everything open before its
 * picks (answered since or not), plus anything those picks unlocked.
 */
export function choicesToShow(before: Character, after: Character): Choice[] {
  const current = new Map(allChoices(after).map((c) => [c.id, c]));
  return [...new Map([...pendingChoices(before), ...pendingChoices(after)].map((c) => [c.id, current.get(c.id) ?? c])).values()];
}

/** Drops picks whose choice no longer applies, e.g. after changing race or class. */
export function pruneChoices(character: Character, opts: Opts = { includeEquipment: true }): Character {
  const valid = new Set<string>();
  for (const c of allChoices(character, opts)) {
    valid.add(c.id);
    for (const o of c.options) o.subChoices?.forEach((s) => valid.add(s.id));
  }
  const choices = Object.fromEntries(Object.entries(character.choices).filter(([id]) => valid.has(id)));
  return { ...character, choices };
}

export function firstSubclassLevel(classId: string): number | undefined {
  const subclassId = content.classes.get(classId).subclasses[0];
  const levels = content.levels.all.filter((l) => l.subclass === subclassId).map((l) => l.level);
  return levels.length ? Math.min(...levels) : undefined;
}
