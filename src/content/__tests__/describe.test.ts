import { describe as describeId, details } from '../describe';

test.each([
  ['skill-stealth', 'Stealth'],
  ['fighter-fighting-style-defense', 'Defense'],
  ['hill-dwarf', 'Hill Dwarf'],
  ['magic-missile', 'Magic Missile'],
  ['longsword', 'Longsword'],
  ['elvish', 'Elvish'],
  ['draconic-ancestry-red', 'Red Dragon'],
  ['str', 'Strength'],
  ['grappler', 'Grappler'],
  ['life', 'Life'],
  ['aberrations', 'Aberrations'],
])('%s is shown as %s', (id, name) => {
  expect(describeId(id).name).toBe(name);
});

test('skills carry a blurb from the SRD', () => {
  expect(describeId('skill-stealth').blurb).toMatch(/\w/);
});

describe('details: the full text behind a card', () => {
  test('a spell gets its stats line and every paragraph, including the damage the card cut off', () => {
    const d = details('sacred-flame')!;
    expect(d.name).toBe('Sacred Flame');
    expect(d.meta).toContain('Cantrip evocation');
    expect(d.meta).toContain('Components: V, S');
    expect(d.meta).toContain('Duration: Instantaneous');
    expect(d.paragraphs.join(' ')).toContain('1d8 radiant damage');
    expect(d.paragraphs).toHaveLength(2);
  });

  test('concentration spells say so in the duration', () => {
    expect(details('bless')!.meta).toContain('Duration: Concentration, ');
  });

  test('subclasses, skills, feats and features return their full description', () => {
    expect(details('life')!.paragraphs[0]).toMatch(/^The Life domain/);
    expect(details('skill-persuasion')!.paragraphs.join(' ').length).toBeGreaterThan(200);
    expect(details('grappler')!.name).toBe('Grappler');
    expect(details('second-wind')!.paragraphs.length).toBeGreaterThan(0);
  });

  test('nothing to read for bare ids', () => {
    expect(details('str')).toBeUndefined();
    expect(details('elvish')).toBeUndefined();
  });
});
