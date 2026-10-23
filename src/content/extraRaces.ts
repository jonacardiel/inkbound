// Species and lineages from the System Reference Document 5.2 (CC-BY-4.0),
// adapted to the 2014 rules the rest of the app uses:
//  - 2024 species have no ability bonuses (backgrounds give them). Goliath and
//    Orc instead get the common 2014-era option of +2 to one ability and +1 to
//    another (`flexibleBonus`); new lineages get a 2014-style +1.
//  - Lineage spells use a fixed casting ability matching that +1.
// Trait text is adapted from SRD 5.2; see Settings > Credits.
import type { Race, Subrace, Trait } from './types';

const trait = (index: string, name: string, desc: string[], extra: Partial<Trait> = {}): Trait => ({
  index,
  name,
  desc,
  races: [],
  subraces: [],
  proficiencies: [],
  ...extra,
});

const ref = (id: string) => ({ kind: 'ref' as const, id });

// --- Goliath ------------------------------------------------------------------
const GIANT_BOONS: [string, string, string][] = [
  ['cloud', "Cloud's Jaunt (Cloud Giant)", 'As a bonus action, you magically teleport up to 30 feet to an unoccupied space you can see.'],
  ['fire', "Fire's Burn (Fire Giant)", 'When you hit a target with an attack roll and deal damage to it, you can also deal 1d10 fire damage to that target.'],
  ['frost', "Frost's Chill (Frost Giant)", 'When you hit a target with an attack roll and deal damage to it, you can also deal 1d6 cold damage to that target and reduce its speed by 10 feet until the start of your next turn.'],
  ['hill', "Hill's Tumble (Hill Giant)", 'When you hit a Large or smaller creature with an attack roll and deal damage to it, you can knock that target prone.'],
  ['stone', "Stone's Endurance (Stone Giant)", 'When you take damage, you can use your reaction to roll 1d12. Add your Constitution modifier to the number rolled and reduce the damage by that total.'],
  ['storm', "Storm's Thunder (Storm Giant)", 'When you take damage from a creature within 60 feet of you, you can use your reaction to deal 1d8 thunder damage to that creature.'],
];

export const EXTRA_TRAITS: Trait[] = [
  trait(
    'giant-ancestry',
    'Giant Ancestry',
    [
      'You are descended from giants. Choose one of the following supernatural boons from your ancestry. You can use it a number of times equal to your proficiency bonus, and you regain all expended uses when you finish a long rest.',
    ],
    {
      traitSpecific: {
        subtraitOptions: { choose: 1, type: 'trait', from: { kind: 'options', options: GIANT_BOONS.map(([id]) => ref(`giant-ancestry-${id}`)) } },
      },
    },
  ),
  ...GIANT_BOONS.map(([id, name, desc]) => trait(`giant-ancestry-${id}`, name, [desc], { parent: 'giant-ancestry' })),
  trait('large-form', 'Large Form', [
    'Starting at 5th level, you can change your size to Large as a bonus action if you are in a big enough space. The transformation lasts for 10 minutes or until you end it (no action required). For that duration, you have advantage on Strength checks, and your speed increases by 10 feet. Once you use this trait, you can’t use it again until you finish a long rest.',
  ]),
  trait('powerful-build', 'Powerful Build', [
    'You have advantage on any ability check you make to end the grappled condition. You also count as one size larger when determining your carrying capacity.',
  ]),

  // --- Orc ----------------------------------------------------------------------
  trait('superior-darkvision', 'Superior Darkvision', ['You can see in dim light within 120 feet of you as if it were bright light, and in darkness as if it were dim light.']),
  trait('adrenaline-rush', 'Adrenaline Rush', [
    'You can take the Dash action as a bonus action. When you do so, you gain temporary hit points equal to your proficiency bonus.',
    'You can use this trait a number of times equal to your proficiency bonus, and you regain all expended uses when you finish a short or long rest.',
  ]),

  // --- Elf lineages -------------------------------------------------------------
  trait('drow-magic', 'Drow Magic', [
    'You know the dancing lights cantrip. When you reach 3rd level, you can cast faerie fire, and at 5th level darkness. You can cast each of these spells once without a spell slot, regaining the ability when you finish a long rest, and you can also cast them using any spell slots you have of the appropriate level. Charisma is your spellcasting ability for these spells.',
  ]),
  trait('fleet-of-foot', 'Fleet of Foot', ['Your base walking speed is 35 feet.']),
  trait('wood-elf-magic', 'Wood Elf Magic', [
    'You know the druidcraft cantrip. When you reach 3rd level, you can cast longstrider, and at 5th level pass without trace. You can cast each of these spells once without a spell slot, regaining the ability when you finish a long rest, and you can also cast them using any spell slots you have of the appropriate level. Wisdom is your spellcasting ability for these spells.',
  ]),

  // --- Gnome lineage ------------------------------------------------------------
  trait('forest-gnome-magic', 'Forest Gnome Magic', [
    'You know the minor illusion cantrip. You also always have speak with animals prepared. You can cast it without a spell slot a number of times equal to your proficiency bonus, regaining all uses when you finish a long rest, and you can also cast it using any spell slots you have. Intelligence is your spellcasting ability for these spells.',
  ]),

  // --- Tiefling legacies --------------------------------------------------------
  trait('abyssal-resistance', 'Abyssal Resistance', ['You have resistance to poison damage.']),
  trait('abyssal-legacy', 'Abyssal Legacy', [
    'You know the poison spray cantrip. When you reach 3rd level, you can cast ray of sickness, and at 5th level hold person. You can cast each of these spells once without a spell slot, regaining the ability when you finish a long rest, and you can also cast them using any spell slots you have of the appropriate level. Charisma is your spellcasting ability for these spells.',
  ]),
  trait('chthonic-resistance', 'Chthonic Resistance', ['You have resistance to necrotic damage.']),
  trait('chthonic-legacy', 'Chthonic Legacy', [
    'You know the chill touch cantrip. When you reach 3rd level, you can cast false life, and at 5th level ray of enfeeblement. You can cast each of these spells once without a spell slot, regaining the ability when you finish a long rest, and you can also cast them using any spell slots you have of the appropriate level. Charisma is your spellcasting ability for these spells.',
  ]),
];

export const EXTRA_RACES: Race[] = [
  {
    index: 'goliath',
    name: 'Goliath',
    speed: 35,
    size: 'Medium',
    sizeDescription: 'Goliaths stand between 7 and 8 feet tall. Your size is Medium.',
    age: 'Goliaths reach adulthood in their late teens and usually live less than a century.',
    alignment: 'Goliaths tend to hold themselves to a strict personal code of fairness and competition.',
    abilityBonuses: [],
    flexibleBonus: true,
    languages: ['common', 'giant'],
    languageDesc: 'You can speak, read, and write Common and Giant.',
    traits: ['giant-ancestry', 'large-form', 'powerful-build'],
    subraces: [],
  },
  {
    index: 'orc',
    name: 'Orc',
    speed: 30,
    size: 'Medium',
    sizeDescription: 'Orcs stand between 6 and 7 feet tall. Your size is Medium.',
    age: 'Orcs reach adulthood in their mid-teens and rarely live longer than eighty years.',
    alignment: 'Orcs are as varied as any people; many are driven by fierce loyalty to their kin.',
    abilityBonuses: [],
    flexibleBonus: true,
    languages: ['common', 'orc'],
    languageDesc: 'You can speak, read, and write Common and Orc.',
    traits: ['superior-darkvision', 'adrenaline-rush', 'relentless-endurance'],
    subraces: [],
  },
];

const bonus = (ability: string, n: number) => [{ abilityScore: ability as never, bonus: n }];

export const EXTRA_SUBRACES: Subrace[] = [
  {
    index: 'drow',
    name: 'Drow',
    race: 'elf',
    desc: 'Elves of the Underdark, whose magic is touched by shadow and faerie light.',
    abilityBonuses: bonus('cha', 1),
    racialTraits: ['superior-darkvision', 'drow-magic'],
    replacesTraits: ['darkvision'],
  },
  {
    index: 'wood-elf',
    name: 'Wood Elf',
    race: 'elf',
    desc: 'Swift, wary elves of the deep forests, at home among the trees.',
    abilityBonuses: bonus('wis', 1),
    racialTraits: ['fleet-of-foot', 'wood-elf-magic'],
    speed: 35,
  },
  {
    index: 'forest-gnome',
    name: 'Forest Gnome',
    race: 'gnome',
    desc: 'Reclusive gnomes of the woodlands, gifted at illusion and friends to small animals.',
    abilityBonuses: bonus('dex', 1),
    racialTraits: ['forest-gnome-magic'],
  },
  {
    index: 'tiefling-infernal',
    name: 'Infernal Tiefling',
    race: 'tiefling',
    desc: 'The classic tiefling legacy of the Nine Hells: resistance to fire and infernal magic.',
    abilityBonuses: [],
    racialTraits: [],
  },
  {
    index: 'tiefling-abyssal',
    name: 'Abyssal Tiefling',
    race: 'tiefling',
    desc: 'A legacy of the chaotic Abyss: resistance to poison and sickening magic.',
    abilityBonuses: [],
    racialTraits: ['abyssal-resistance', 'abyssal-legacy'],
    replacesTraits: ['hellish-resistance', 'infernal-legacy'],
  },
  {
    index: 'tiefling-chthonic',
    name: 'Chthonic Tiefling',
    race: 'tiefling',
    desc: 'A legacy of the gloomy realms of the dead: resistance to necrotic damage and life-draining magic.',
    abilityBonuses: [],
    racialTraits: ['chthonic-resistance', 'chthonic-legacy'],
    replacesTraits: ['hellish-resistance', 'infernal-legacy'],
  },
];

/** Adds the new lineages to their SRD 5.1 races. */
export function withLineages(races: Race[]): Race[] {
  return races.map((r) => {
    const extra = EXTRA_SUBRACES.filter((s) => s.race === r.index).map((s) => s.index);
    return extra.length ? { ...r, subraces: [...r.subraces, ...extra] } : r;
  });
}
