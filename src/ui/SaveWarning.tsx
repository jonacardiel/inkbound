import { StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSaveError } from '@/state/storage';
import { fonts, palettes, space } from '@/ui/theme';

/** Stays on screen while changes aren't being saved, so nobody plays on and loses them. */
export function SaveWarning() {
  const failed = useSaveError((s) => s.failed);
  const insets = useSafeAreaInsets();
  if (!failed) return null;
  return (
    <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={[styles.bar, { paddingTop: insets.top + space.sm }]}>
      {"Your latest changes aren't being saved: storage on this device is full. Back up your heroes in Settings before closing the app."}
    </Text>
  );
}

const styles = StyleSheet.create({
  bar: { fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 20, color: palettes.dark.ink, backgroundColor: '#8E2F2F', paddingHorizontal: space.lg, paddingBottom: space.sm },
});
