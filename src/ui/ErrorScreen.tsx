import type { ErrorBoundaryProps } from 'expo-router';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fonts, palettes, space } from '@/ui/theme';

/**
 * Shown instead of a blank screen when a screen throws (e.g. a hero whose data
 * names something the app doesn't know). Exported as `ErrorBoundary` from
 * layouts, which Expo Router wraps around that part of the app.
 */
export function ErrorScreen({ error, retry }: ErrorBoundaryProps) {
  const insets = useSafeAreaInsets();
  const home = async () => {
    router.dismissTo('/');
    await retry();
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.body, { paddingTop: insets.top + space.xl }]}>
      <Text style={styles.title} accessibilityRole="header">
        Something went wrong
      </Text>
      <Text style={styles.text}>
        This page hit a problem and couldn&apos;t open. Your heroes are still saved on this device.
      </Text>
      <Pressable accessibilityRole="button" onPress={retry} style={({ pressed }) => [styles.button, styles.primary, pressed && styles.pressed]}>
        <Text style={[styles.buttonText, { color: palettes.dark.table }]}>Try again</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={home} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Text style={styles.buttonText}>Back to your party</Text>
      </Pressable>
      <Text style={styles.small}>If it keeps happening, back up your heroes from Settings and send the details below to the developer.</Text>
      <Text style={styles.detail} selectable>
        {error.message}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palettes.dark.table },
  body: { padding: space.lg, gap: space.md, maxWidth: 520, width: '100%', alignSelf: 'center' },
  title: { fontFamily: fonts.display, fontSize: 28, color: palettes.dark.ink },
  text: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: palettes.dark.ink },
  small: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: palettes.dark.inkMuted, marginTop: space.md },
  detail: { fontFamily: fonts.body, fontSize: 13, color: palettes.dark.inkMuted, borderLeftWidth: 2, borderLeftColor: palettes.dark.rule, paddingLeft: space.md },
  button: { minHeight: 50, borderRadius: 8, borderWidth: 1.5, borderColor: palettes.dark.accent, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: palettes.dark.accent },
  pressed: { opacity: 0.75 },
  buttonText: { fontFamily: fonts.bodyBold, fontSize: 16, color: palettes.dark.accent },
});
