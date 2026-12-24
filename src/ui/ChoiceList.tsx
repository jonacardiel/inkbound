import { StyleSheet, View } from 'react-native';

import type { Ability } from '@/content';
import type { Character } from '@/rules/character';
import { picksOf, withPicks, type Choice } from '@/rules/choices';
import { derive, isProficient } from '@/rules/derive';
import { AsiPicker } from '@/ui/AsiPicker';
import { ChoicePicker } from '@/ui/ChoicePicker';
import { palettes, space } from '@/ui/theme';

/**
 * Picks for an existing hero (level-up and "Finish your picks"). `character`
 * already includes the picks made so far; `onPick` stores one more.
 */
export function ChoiceList({ character, choices, onPick, color }: { character: Character; choices: Choice[]; onPick: (id: string, picks: string[]) => void; color: string }) {
  const values = picksOf(character);
  const { proficiencies } = derive(character);
  return choices.map((choice) => (
    <View key={choice.id} style={styles.choice}>
      {choice.id.startsWith('asi:') ? (
        <AsiPicker
          choice={choice}
          value={values[choice.id] ?? []}
          onChange={(v) => onPick(choice.id, v)}
          // Scores before this ASI, so the picker can cap them at 20.
          scores={Object.fromEntries(Object.entries(derive(withPicks(character, { [choice.id]: [] })).abilities).map(([a, l]) => [a, l.score])) as Record<Ability, number>}
          color={color}
        />
      ) : (
        <ChoicePicker choice={choice} choices={values} onChange={onPick} color={color} isProficient={(id) => isProficient(proficiencies, id)} />
      )}
    </View>
  ));
}

const styles = StyleSheet.create({
  choice: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palettes.dark.rule, paddingTop: space.lg },
});
