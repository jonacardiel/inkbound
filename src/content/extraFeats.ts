// Feats beyond SRD 5.1's Grappler.
//  - SRD 5.2 (CC-BY-4.0): Alert, Magic Initiate, Savage Attacker, Skilled and the
//    four Fighting Style feats, adapted from the SRD text (see Settings > Credits).
//  - Inkbound originals: new names and wording for feats whose rules match
//    well-known classic feats, so the table plays the same. Mechanics aren't
//    copyrightable; the names and text here are this app's own.
// Choices and prerequisites live in rules/feats.ts; numeric effects in rules/derive.ts.
import type { Feat } from './types';

type Extra = Feat & { source: 'srd5.2' | 'inkbound' };

const feat = (f: Omit<Extra, 'prerequisites'>): Extra => ({ prerequisites: [], ...f });

export const EXTRA_FEATS: Extra[] = [
  // --- SRD 5.2 ---------------------------------------------------------------------
  feat({
    index: 'alert',
    name: 'Alert',
    source: 'srd5.2',
    category: 'Origin',
    desc: [
      'Initiative Proficiency. When you roll initiative, you can add your proficiency bonus to the roll.',
      'Initiative Swap. Immediately after you roll initiative, you can swap your initiative with the initiative of one willing ally in the same combat. You can’t make this swap if you or the ally is incapacitated.',
    ],
  }),
  feat({
    index: 'magic-initiate',
    name: 'Magic Initiate',
    source: 'srd5.2',
    category: 'Origin',
    repeatable: true,
    desc: [
      'Two Cantrips. You learn two cantrips of your choice from the cleric, druid, or wizard spell list. Intelligence, Wisdom, or Charisma is your spellcasting ability for this feat’s spells (choose when you take the feat).',
      'Level 1 Spell. Choose a 1st-level spell from the same list. You always have it prepared. You can cast it once without a spell slot, regaining the ability when you finish a long rest, and you can also cast it using any spell slots you have.',
      'Spell Change. Whenever you gain a level, you can replace one of these spells with another of the same level from the same list.',
      'Repeatable. You can take this feat more than once, choosing a different spell list each time.',
    ],
  }),
  feat({
    index: 'savage-attacker',
    name: 'Savage Attacker',
    source: 'srd5.2',
    category: 'Origin',
    desc: ['Once per turn when you hit a target with a weapon, you can roll the weapon’s damage dice twice and use either roll against the target.'],
  }),
  feat({
    index: 'skilled',
    name: 'Skilled',
    source: 'srd5.2',
    category: 'Origin',
    repeatable: true,
    desc: ['You gain proficiency in any combination of three skills or tools of your choice.', 'Repeatable. You can take this feat more than once.'],
  }),
  feat({
    index: 'style-archery',
    name: 'Archery (Fighting Style)',
    source: 'srd5.2',
    category: 'Fighting Style',
    prerequisite: 'Fighting Style feature (fighter, paladin or ranger)',
    desc: ['You gain a +2 bonus to attack rolls you make with ranged weapons.'],
  }),
  feat({
    index: 'style-defense',
    name: 'Defense (Fighting Style)',
    source: 'srd5.2',
    category: 'Fighting Style',
    prerequisite: 'Fighting Style feature (fighter, paladin or ranger)',
    desc: ['While you are wearing light, medium, or heavy armor, you gain a +1 bonus to Armor Class.'],
  }),
  feat({
    index: 'style-great-weapon-fighting',
    name: 'Great Weapon Fighting (Fighting Style)',
    source: 'srd5.2',
    category: 'Fighting Style',
    prerequisite: 'Fighting Style feature (fighter, paladin or ranger)',
    desc: [
      'When you roll damage for an attack with a melee weapon that you are holding with two hands, you can treat any 1 or 2 on a damage die as a 3. The weapon must have the two-handed or versatile property.',
    ],
  }),
  feat({
    index: 'style-two-weapon-fighting',
    name: 'Two-Weapon Fighting (Fighting Style)',
    source: 'srd5.2',
    category: 'Fighting Style',
    prerequisite: 'Fighting Style feature (fighter, paladin or ranger)',
    desc: ['When you make an extra attack as a result of using a weapon that has the light property, you can add your ability modifier to the damage of that attack if you aren’t already adding it.'],
  }),

  // --- Inkbound originals ------------------------------------------------------------
  feat({
    index: 'fortunes-favor',
    name: "Fortune's Favor",
    source: 'inkbound',
    category: 'General',
    desc: [
      'Fate bends a little in your direction. You have 3 fortune points, and you regain all of them when you finish a long rest.',
      'When you make an attack roll, ability check, or saving throw, you can spend a point to roll an extra d20, then choose which d20 to use. You can decide after you see the first roll but before the outcome is known.',
      'When a creature makes an attack roll against you, you can spend a point to roll a d20 and choose whether the attacker uses its roll or yours.',
    ],
  }),
  feat({
    index: 'hardy',
    name: 'Hardy',
    source: 'inkbound',
    category: 'General',
    desc: ['You are tougher than you look. Your hit point maximum increases by twice your character level, and by 2 more each time you gain a level.'],
  }),
  feat({
    index: 'steeled',
    name: 'Steeled',
    source: 'inkbound',
    category: 'General',
    desc: ['Choose one ability. Its score increases by 1 (to a maximum of 20), and you gain proficiency in saving throws using that ability.'],
  }),
  feat({
    index: 'battle-mage',
    name: 'Battle Mage',
    source: 'inkbound',
    category: 'General',
    prerequisite: 'The ability to cast at least one spell',
    desc: [
      'You keep your magic steady in the thick of a fight.',
      'You have advantage on Constitution saving throws you make to keep concentrating on a spell when you take damage.',
      'You can perform the somatic components of spells even while holding a weapon or shield in one or both hands.',
      'When a creature provokes an opportunity attack from you, you can cast a spell at it instead of making the attack. The spell must have a casting time of one action and target only that creature.',
    ],
  }),
  feat({
    index: 'deadeye',
    name: 'Deadeye',
    source: 'inkbound',
    category: 'General',
    desc: [
      'Your shots find their mark from any distance.',
      'Attacking at long range doesn’t give you disadvantage on ranged weapon attack rolls, and your ranged weapon attacks ignore half cover and three-quarters cover.',
      'Before you make an attack with a ranged weapon you are proficient with, you can choose to take a −5 penalty to the attack roll. If the attack hits, it deals +10 damage. (Use the Power Attack toggle on the Combat tab.)',
    ],
  }),
  feat({
    index: 'heavy-hitter',
    name: 'Heavy Hitter',
    source: 'inkbound',
    category: 'General',
    desc: [
      'You swing big weapons with everything you have.',
      'When you score a critical hit with a melee weapon or reduce a creature to 0 hit points with one, you can make one melee weapon attack as a bonus action.',
      'Before you make a melee attack with a heavy weapon you are proficient with, you can choose to take a −5 penalty to the attack roll. If the attack hits, it deals +10 damage. (Use the Power Attack toggle on the Combat tab.)',
    ],
  }),
  feat({
    index: 'warden',
    name: 'Warden',
    source: 'inkbound',
    category: 'General',
    desc: [
      'Nothing gets past you.',
      'When you hit a creature with an opportunity attack, its speed becomes 0 for the rest of the turn.',
      'Creatures provoke opportunity attacks from you even if they take the Disengage action before leaving your reach.',
      'When a creature within 5 feet of you attacks a target other than you (and that target doesn’t also have this feat), you can use your reaction to make a melee weapon attack against the attacking creature.',
    ],
  }),
  feat({
    index: 'haft-fighter',
    name: 'Haft Fighter',
    source: 'inkbound',
    category: 'General',
    desc: [
      'Both ends of a long weapon are dangerous in your hands.',
      'When you take the Attack action and attack with only a glaive, halberd, quarterstaff, or spear, you can use a bonus action to strike with the opposite end of the weapon. It deals 1d4 bludgeoning damage, using the same ability modifier as the weapon. (It appears as its own attack on the Combat tab.)',
      'While you wield one of those weapons, other creatures provoke an opportunity attack from you when they enter your reach.',
    ],
  }),
  feat({
    index: 'quick-loader',
    name: 'Quick Loader',
    source: 'inkbound',
    category: 'General',
    desc: [
      'You’ve drilled crossbows until reloading is second nature.',
      'You ignore the loading property of crossbows you are proficient with.',
      'Being within 5 feet of a hostile creature doesn’t give you disadvantage on ranged attack rolls.',
      'When you use the Attack action and attack with a one-handed weapon, you can use a bonus action to attack with a hand crossbow you are holding.',
    ],
  }),
  feat({
    index: 'fleet-footed',
    name: 'Fleet-Footed',
    source: 'inkbound',
    category: 'General',
    desc: [
      'You are quick on your feet and hard to pin down.',
      'Your speed increases by 10 feet.',
      'When you take the Dash action, difficult terrain doesn’t cost you extra movement that turn.',
      'When you make a melee attack against a creature, you don’t provoke opportunity attacks from that creature for the rest of the turn, whether or not the attack hits.',
    ],
  }),
  feat({
    index: 'keen-eyed',
    name: 'Keen-Eyed',
    source: 'inkbound',
    category: 'General',
    desc: [
      'Little escapes your notice.',
      'Increase your Intelligence or Wisdom score by 1, to a maximum of 20.',
      'If you can see a creature’s mouth while it is speaking a language you understand, you can tell what it’s saying by reading its lips.',
      'You have a +5 bonus to your passive Wisdom (Perception) and passive Intelligence (Investigation) scores.',
    ],
  }),
  feat({
    index: 'shield-brawler',
    name: 'Shield Brawler',
    source: 'inkbound',
    category: 'General',
    desc: [
      'Your shield is a weapon as much as a wall.',
      'If you take the Attack action on your turn, you can use a bonus action to try to shove a creature within 5 feet of you with your shield.',
      'If you aren’t incapacitated, you can add your shield’s AC bonus to any Dexterity saving throw you make against a spell or other harmful effect that targets only you.',
      'If an effect lets you make a Dexterity saving throw to take only half damage, you can use your reaction to take no damage if you succeed, interposing your shield between yourself and the source.',
    ],
  }),
];
