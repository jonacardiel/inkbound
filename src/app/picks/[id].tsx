import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { choicesToShow, pendingChoices, withPicks } from '@/rules/choices';
import { useCharacters } from '@/state/characters';
import { ChoiceList } from '@/ui/ChoiceList';
import { classColors, fonts, palettes, space } from '@/ui/theme';

/** Picks a hero still owes, e.g. ones an app update added. */
export default function FinishPicks() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const character = useCharacters((s) => s.characters[id]);
  const save = useCharacters((s) => s.save);
  const [picks, setPicks] = useState<Record<string, string[]>>({});
  if (!character) return <View style={styles.screen} />;

  const preview = withPicks(character, picks);
  const color = classColors[character.classes[0].classId];
  const left = pendingChoices(preview).length;
  const changed = Object.keys(picks).length > 0;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.body}>
      <Stack.Screen options={{ title: `${character.name}: finish picks` }} />
      <Text style={styles.text}>Your hero can still make these choices. Save whenever you like; anything left stays here.</Text>
      <ChoiceList character={preview} choices={choicesToShow(character, preview)} onPick={(choiceId, v) => setPicks((p) => ({ ...p, [choiceId]: v }))} color={color} />
      <Pressable
        accessibilityRole="button"
        disabled={!changed}
        onPress={() => {
          save(preview);
          router.back();
        }}
        style={({ pressed }) => [styles.save, { backgroundColor: color, opacity: !changed ? 0.35 : pressed ? 0.8 : 1 }]}>
        <Text style={styles.saveText}>{left ? `Save (${left} left to choose)` : 'Save picks'}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palettes.dark.table },
  body: { padding: space.lg, paddingBottom: 64, gap: space.xl, maxWidth: 680, width: '100%', alignSelf: 'center' },
  text: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: palettes.dark.inkMuted },
  save: { minHeight: 56, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  saveText: { fontFamily: fonts.bodyBold, fontSize: 18, color: palettes.dark.table },
});
