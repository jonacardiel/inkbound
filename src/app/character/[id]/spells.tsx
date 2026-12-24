import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { content, type Spell } from '@/content';
import { schoolMeta } from '@/content/meta/races';
import type { Spellcasting } from '@/rules/derive';
import { d20Plus } from '@/rules/dice';
import { setConcentration, spendResource, spendSlot, togglePrepared } from '@/rules/play';
import { rollEffects } from '@/rules/rollEffects';
import { prepKey, spellAccess } from '@/rules/spells';
import { Button, Section, StatBox, TabBody } from '@/sheet/parts';
import { useRolls } from '@/sheet/rolls';
import { useSheet } from '@/sheet/useSheet';
import { signedNumber } from '@/ui/AbilityMedallion';
import { Pips } from '@/ui/Pips';
import { fonts, palettes, space } from '@/ui/theme';

const ORDINAL = ['Cantrips', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];

/** Classes with the Ritual Casting feature (from each class's spellcasting rules). */
const RITUAL_CASTERS = ['bard', 'cleric', 'druid', 'wizard'];

type Slot = { level: number; pact: boolean };

export default function Spells() {
  const { character, sheet, color, update } = useSheet()!;
  const concentration = character.play.concentration ? content.spells.find(character.play.concentration) : undefined;
  const several = sheet.casters.length > 1;

  return (
    <TabBody>
      {concentration ? (
        <View style={[styles.banner, { borderColor: color }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerLabel}>CONCENTRATING</Text>
            <Text style={styles.bannerSpell}>{concentration.name}</Text>
          </View>
          <Button label="End" color={color} onPress={() => update((c) => setConcentration(c, undefined))} />
        </View>
      ) : null}
      {/* Slots are shared by every casting class, so with several they come first. */}
      {several ? <SpellSlots /> : null}
      {sheet.casters.map((sc) => (
        <ClassSpells key={sc.classId} sc={sc} title={several ? content.classes.get(sc.classId).name : undefined} />
      ))}
    </TabBody>
  );
}

function SpellSlots() {
  const { character, sheet, color, update } = useSheet()!;
  const sc = sheet.spellcasting!;
  const pact = sc.pactSlots;
  const both = pact && sc.slots.some((n) => n > 0);

  return (
    <Section title="Spell slots">
      {pact ? (
        <SlotRow label={`Pact (${ORDINAL[pact.level]})`} max={pact.count} spent={character.play.pactSlotsSpent} color={color}
          onChange={(n) => update((c) => ({ ...c, play: { ...c.play, pactSlotsSpent: Math.max(0, Math.min(pact.count, n)) } }))} />
      ) : null}
      {sc.slots.map((max, i) =>
        max > 0 ? (
          <SlotRow key={i} label={ORDINAL[i + 1]} max={max} spent={character.play.slotsSpent[i]} color={color}
            onChange={(n) => update((c) => {
              const slotsSpent = [...c.play.slotsSpent];
              slotsSpent[i] = Math.max(0, Math.min(max, n));
              return { ...c, play: { ...c.play, slotsSpent } };
            })} />
        ) : null,
      )}
      <Text style={styles.small}>Tap a filled diamond to spend a slot, a hollow one to get it back. Long rests restore all slots{both ? ', and pact slots also come back on a short rest. Either kind casts any of your spells' : ''}.</Text>
    </Section>
  );
}

/** One casting class: its save DC and attack bonus, then its spells. */
function ClassSpells({ sc, title }: { sc: Spellcasting; title?: string }) {
  const { character, sheet, color, update } = useSheet()!;
  const roll = useRolls((r) => r.roll);
  const [casting, setCasting] = useState<Spell>();
  const [open, setOpen] = useState<string>();
  const access = spellAccess(character, sheet, sc)!;
  const { classId } = sc;
  const stored = new Set(character.play.preparedSpells);
  const prepared = { has: (id: string) => stored.has(prepKey(character, classId, id)) };
  const always = new Set(access.alwaysPrepared);
  const preparedCount = access.spells.filter((id) => prepared.has(id) && !always.has(id)).length;

  // Spells shown: cantrips, then leveled spells (all for known casters; prepared-first for preparers).
  const leveled = [...new Set([...access.alwaysPrepared, ...access.spells])].map((id) => content.spells.get(id));
  const byLevel = new Map<number, Spell[]>();
  for (const spell of leveled) byLevel.set(spell.level, [...(byLevel.get(spell.level) ?? []), spell]);
  const cantrips = access.cantrips.map((id) => content.spells.get(id));

  const canRitual = (spell: Spell) => spell.ritual && RITUAL_CASTERS.includes(classId);
  const isReady = (spell: Spell) => spell.level === 0 || !access.prepares || prepared.has(spell.index) || always.has(spell.index);
  // Wizards can ritual-cast any ritual in their spellbook, prepared or not.
  const castable = (spell: Spell) => isReady(spell) || (classId === 'wizard' && canRitual(spell));

  const isArcanum = (spell: Spell) => access.arcanum.includes(spell.index);
  const arcanumSpent = (spell: Spell) => isArcanum(spell) && (character.play.resourcesSpent[`arcanum-${spell.level}`] ?? 0) > 0;

  /** Casts a spell, spending the slot if one is given (cantrips and Mystic Arcanum have none). */
  const cast = (spell: Spell, slot?: Slot) => {
    update((c) => {
      let next = isArcanum(spell) ? spendResource(c, `arcanum-${spell.level}`) : slot ? spendSlot(c, slot.level, slot.pact) : c;
      if (spell.concentration) next = setConcentration(next, spell.index);
      return next;
    });
    setCasting(undefined);
  };

  return (
    <>
      {title ? (
        <Text style={[styles.classTitle, { borderTopColor: color }]} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      <View style={styles.statRow}>
        <StatBox label="Save DC" value={sc.saveDc} />
        <StatBox label="Spell attack" value={signedNumber(sc.attackBonus)} onPress={() => roll(d20Plus(sc.attackBonus), 'Spell attack', { effects: rollEffects(character.play, { type: 'attack' }) })} />
        <StatBox label="Ability" value={sc.ability.toUpperCase()} />
        {access.prepares ? <StatBox label="Prepared" value={`${preparedCount}/${sc.preparedMax}`} /> : null}
      </View>

      {title ? null : <SpellSlots />}

      {[[0, cantrips] as const, ...[...byLevel.entries()].sort((a, b) => a[0] - b[0])].map(([level, spells]) =>
        spells.length ? (
          <Section key={level} title={level === 0 ? 'Cantrips' : `${ORDINAL[level]} level`}>
            {spells.map((spell) => {
              const isAlways = always.has(spell.index);
              const isPrepared = prepared.has(spell.index) || isAlways;
              const expanded = open === spell.index;
              return (
                <View key={spell.index} style={styles.spell}>
                  <View style={[styles.stripe, { backgroundColor: schoolMeta[spell.school]?.color ?? color }]} />
                  <Pressable style={{ flex: 1 }} onPress={() => setOpen(expanded ? undefined : spell.index)} accessibilityRole="button" accessibilityHint="Shows the spell description">
                    <Text style={styles.spellName}>{spell.name}</Text>
                    <Text style={styles.small}>
                      {[spell.castingTime, spell.range, spell.duration, spell.concentration ? 'Concentration' : null, spell.ritual ? 'Ritual' : null, isAlways ? 'Always prepared' : null, isArcanum(spell) ? 'Mystic Arcanum: once per long rest' : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                    {expanded ? spell.desc.concat(spell.higherLevel ?? []).map((d) => <Text key={d} style={styles.desc}>{d}</Text>) : null}
                  </Pressable>
                  <View style={styles.spellActions}>
                    {access.prepares && spell.level > 0 && !isAlways ? (
                      <Pressable
                        accessibilityRole="switch"
                        accessibilityState={{ checked: isPrepared }}
                        accessibilityLabel={`Prepare ${spell.name}`}
                        disabled={!isPrepared && preparedCount >= (sc.preparedMax ?? 0)}
                        onPress={() => update((c) => togglePrepared(c, prepKey(c, classId, spell.index)))}
                        style={[styles.prep, isPrepared && { backgroundColor: color, borderColor: color }, !isPrepared && preparedCount >= (sc.preparedMax ?? 0) && { opacity: 0.35 }]}>
                        <Text style={[styles.prepText, isPrepared && { color: palettes.dark.table }]}>{isPrepared ? 'Prepared' : 'Prepare'}</Text>
                      </Pressable>
                    ) : null}
                    {castable(spell) ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={`Cast ${spell.name}`} disabled={arcanumSpent(spell)} onPress={() => (spell.level === 0 || isArcanum(spell) ? cast(spell) : setCasting(spell))} style={[styles.cast, { borderColor: color }, arcanumSpent(spell) && { opacity: 0.35 }]}>
                        <Text style={[styles.castText, { color }]}>Cast</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </Section>
        ) : null,
      )}

      <CastModal
        spell={casting}
        onClose={() => setCasting(undefined)}
        onCast={cast}
        onRitual={(spell) => update((c) => (spell.concentration ? setConcentration(c, spell.index) : c))}
        ritual={casting ? canRitual(casting) : false}
        ritualOnly={casting ? !isReady(casting) : false}
      />
    </>
  );
}

function SlotRow({ label, max, spent, color, onChange }: { label: string; max: number; spent: number; color: string; onChange: (spent: number) => void }) {
  return (
    <View style={styles.slotRow}>
      <Text style={styles.slotLabel}>{label}</Text>
      <Pips max={max} spent={spent} color={color} label={`${label} level slots`} onChange={onChange} />
    </View>
  );
}

/** Choose which slot to spend (upcasting), then cast. */
function CastModal({
  spell,
  onClose,
  onCast,
  onRitual,
  ritual,
  ritualOnly,
}: {
  spell?: Spell;
  onClose: () => void;
  onCast: (spell: Spell, slot: Slot) => void;
  /** Casts without a slot and keeps the modal open for the ritual note. */
  onRitual: (spell: Spell) => void;
  ritual: boolean;
  ritualOnly: boolean;
}) {
  const { character, sheet, color } = useSheet()!;
  const [ritualCast, setRitualCast] = useState(false);
  const sc = sheet.spellcasting!;
  if (!spell) return null;
  if (ritualCast) {
    return (
      <Modal visible transparent animationType="fade" onRequestClose={onClose}>
        <View style={styles.modalWrap}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>{`${spell.name} (ritual)`}</Text>
            <Text style={styles.small}>{`Cast as a ritual: no spell slot used. It takes 10 minutes longer than normal (${spell.castingTime} + 10 minutes).`}</Text>
            <Button label="OK" color={color} kind="solid" onPress={() => { setRitualCast(false); onClose(); }} />
          </View>
        </View>
      </Modal>
    );
  }
  const options = [
    ...sc.slots.flatMap((max, i) => (max > 0 ? [{ level: i + 1, left: max - character.play.slotsSpent[i], pact: false }] : [])),
    ...(sc.pactSlots ? [{ level: sc.pactSlots.level, left: sc.pactSlots.count - character.play.pactSlotsSpent, pact: true }] : []),
  ].filter((o) => o.level >= spell.level);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalWrap} onPress={onClose}>
        <Pressable style={styles.modal} onPress={() => undefined}>
          <Text style={styles.modalTitle}>{`Cast ${spell.name}`}</Text>
          <Text style={styles.small}>
            {ritualOnly ? 'Not prepared: as a wizard you can still cast it from your spellbook as a ritual.' : spell.higherLevel?.[0] ?? 'Choose a spell slot to spend.'}
          </Text>
          {(ritualOnly ? [] : options).map((o) => (
            <Button key={`${o.level}${o.pact}`} label={`${ORDINAL[o.level]}-level ${o.pact ? 'pact slot' : 'slot'} (${o.left} left)`} color={color} disabled={o.left <= 0} onPress={() => onCast(spell, o)} />
          ))}
          {ritual ? (
            <Button
              label="Cast as a ritual (no slot, +10 minutes)"
              color={color}
              onPress={() => {
                onRitual(spell);
                setRitualCast(true);
              }}
            />
          ) : null}
          <Button label="Cancel" color={palettes.dark.inkMuted} onPress={onClose} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: palettes.dark.inkMuted },
  desc: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: palettes.dark.ink, marginTop: space.sm },
  statRow: { flexDirection: 'row', gap: space.sm },
  classTitle: { fontFamily: fonts.display, fontSize: 26, color: palettes.dark.ink, borderTopWidth: 2, paddingTop: space.md },
  banner: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderWidth: 1.5, borderRadius: 8, padding: space.md },
  bannerLabel: { fontFamily: fonts.bodyBold, fontSize: 10, letterSpacing: 1.3, color: palettes.dark.inkMuted },
  bannerSpell: { fontFamily: fonts.display, fontSize: 20, color: palettes.dark.ink },
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 40 },
  slotLabel: { width: 84, fontFamily: fonts.bodyBold, color: palettes.dark.ink },
  spell: { flexDirection: 'row', gap: space.md, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palettes.dark.rule },
  stripe: { width: 4, borderRadius: 2 },
  spellName: { fontFamily: fonts.bodyBold, fontSize: 16, color: palettes.dark.ink },
  spellActions: { gap: space.sm, justifyContent: 'center' },
  prep: { borderWidth: 1, borderColor: palettes.dark.rule, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5, alignItems: 'center' },
  prepText: { fontFamily: fonts.bodyBold, fontSize: 12, color: palettes.dark.inkMuted },
  cast: { borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5, alignItems: 'center', minHeight: 32, justifyContent: 'center' },
  castText: { fontFamily: fonts.bodyBold, fontSize: 13 },
  modalWrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: space.lg },
  modal: { width: '100%', maxWidth: 420, backgroundColor: '#1B1612', borderRadius: 12, padding: space.lg, gap: space.md, borderWidth: 1, borderColor: palettes.dark.rule },
  modalTitle: { fontFamily: fonts.display, fontSize: 24, color: palettes.dark.ink },
});
