import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { content } from '@/content';
import { describe } from '@/content/describe';
import { INVOCATIONS } from '@/rules/choices';
import { featPickId, featPicks, takenFeats } from '@/rules/feats';
import { Section, TabBody } from '@/sheet/parts';
import { ResourceList } from '@/sheet/ResourceList';
import { useSheet } from '@/sheet/useSheet';
import { fonts, palettes, space } from '@/ui/theme';

/** SRD feature ids that just announce a choice or a level-up bump; hidden to keep the list readable. */
const HIDDEN = /^(ability-score-improvement|.*-subclass|.*-ability-score-improvement.*)$/;

export default function Features() {
  const { character, sheet, color } = useSheet()!;
  const [open, setOpen] = useState<string>();
  const background = content.backgrounds.find(character.background);
  // Picks made for features (fighting style, expertise...) are shown with their feature.
  const picks = (featureId: string) =>
    Object.entries(character.choices)
      .filter(([k]) => k.startsWith(`feature:${featureId}:`))
      .flatMap(([, v]) => v.map((id) => describe(id).name));

  // Chosen invocations are listed too, so their rules can be read at the table.
  const features = [...sheet.features, ...(character.choices[INVOCATIONS] ?? [])]
    .map((id) => content.features.find(id))
    .filter((f): f is NonNullable<typeof f> => Boolean(f) && !HIDDEN.test(f!.index))
    .sort((a, b) => a.level - b.level);
  const feats = takenFeats(character);
  const traits = sheet.traits.map((id) => content.traits.find(id)).filter((t): t is NonNullable<typeof t> => Boolean(t));

  const item = (key: string, name: string, meta: string, desc: string[], chosen: string[] = []) => {
    const expanded = open === key;
    // Two lines hold roughly 90 characters at phone width; longer text gets a "more" hint.
    const long = desc.length > 1 || (desc[0]?.length ?? 0) > 90;
    return (
      <Pressable
        key={key}
        onPress={() => setOpen(expanded ? undefined : key)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={styles.feature}>
        <View style={styles.featureHead}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.meta}>{meta}</Text>
        </View>
        {chosen.length ? <Text style={styles.chosen}>{chosen.join(', ')}</Text> : null}
        <Text style={styles.desc} numberOfLines={expanded ? undefined : 2}>
          {desc.join('\n\n')}
        </Text>
        {long ? <Text style={[styles.more, { color }]}>{expanded ? 'Show less ▴' : 'Read more ▾'}</Text> : null}
      </Pressable>
    );
  };

  return (
    <TabBody>
      <ResourceList />
      {character.classes.map((e) => (
        <Section key={e.classId} title={`${content.classes.get(e.classId).name} features`}>
          {features.filter((f) => f.class === e.classId).map((f) => item(f.index, f.name, `Level ${f.level}${f.subclass ? ` · ${content.subclasses.get(f.subclass).name}` : ''}`, f.desc, picks(f.index)))}
        </Section>
      ))}
      <Section title="Racial traits">
        {traits.map((t) =>
          // Show the pick for traits with options (Giant Ancestry boon, Draconic Ancestry color).
          item(t.index, t.name, 'Race', t.desc, (character.choices[`trait:${t.index}:subtraitOptions`] ?? []).map((id) => describe(id).name)),
        )}
      </Section>
      {feats.length ? (
        <Section title="Feats">
          {feats.map(({ asiChoiceId, featId }) => {
            const feat = content.feats.get(featId);
            const picked = (key: string) => character.choices[featPickId(asiChoiceId, key)] ?? [];
            const picks = featPicks(featId, picked).flatMap((p) => picked(p.key)).map((id) => describe(id).name);
            return item(asiChoiceId, feat.name, `Level ${asiChoiceId.split(':')[2]}`, feat.desc, picks);
          })}
        </Section>
      ) : null}
      {background ? <Section title="Background">{item('background', background.feature.name, background.name, background.feature.desc)}</Section> : null}
      <Section title="Proficiencies">
        <Text style={styles.desc}>
          {[...sheet.proficiencies]
            .filter((p) => !p.startsWith('skill-') && !p.startsWith('saving-throw-'))
            .map((p) => content.proficiencies.find(p)?.name ?? describe(p).name)
            .join(', ')}
        </Text>
      </Section>
    </TabBody>
  );
}

const styles = StyleSheet.create({
  feature: { paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palettes.dark.rule, gap: 4 },
  featureHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.md },
  name: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 15, color: palettes.dark.ink },
  meta: { fontFamily: fonts.body, fontSize: 12, color: palettes.dark.inkMuted },
  chosen: { fontFamily: fonts.bodyBold, fontSize: 13, color: palettes.dark.accent },
  desc: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: palettes.dark.inkMuted },
  more: { fontFamily: fonts.bodyBold, fontSize: 13 },
});
