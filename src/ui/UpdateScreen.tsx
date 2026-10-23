import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { APK_URL, RELEASES_PAGE, useUpdates } from '@/state/updates';
import { fonts, palettes, space } from '@/ui/theme';

/** Shown when a newer version exists. Nothing installs unless the player chooses to. */
export function UpdateScreen() {
  const notice = useUpdates((s) => s.notice);
  const dismiss = useUpdates((s) => s.dismiss);
  if (!notice) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismiss}>
      <View style={styles.backdrop}>
        <View style={styles.panel}>
          {notice.kind === 'apk' ? (
            <>
              <Text style={styles.title} accessibilityRole="header">
                Update available
              </Text>
              <Text style={styles.text}>{`Inkbound ${notice.version} is out. You have ${notice.current}.`}</Text>
              {notice.notes ? (
                <ScrollView style={styles.notes}>
                  <Text style={styles.label}>{"WHAT'S NEW"}</Text>
                  <Text style={styles.small}>{notice.notes}</Text>
                </ScrollView>
              ) : null}
              <Button label="Download update" primary onPress={() => Linking.openURL(APK_URL)} />
              <Text style={styles.small}>Open the downloaded Inkbound.apk to install it over this version. Your heroes are kept.</Text>
              <Text style={styles.small}>
                {'Or get it here: '}
                <Text accessibilityRole="link" onPress={() => Linking.openURL(RELEASES_PAGE)} style={styles.link} selectable>
                  {RELEASES_PAGE.replace('https://', '')}
                </Text>
              </Text>
              <Button label="Not now" onPress={dismiss} />
            </>
          ) : (
            <>
              <Text style={styles.title} accessibilityRole="header">
                A new version is ready
              </Text>
              <Text style={styles.text}>Inkbound has been updated. Reload to start using the new version.</Text>
              <Button label="Reload now" primary onPress={notice.apply} />
              <Button label="Later" onPress={dismiss} />
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

function Button({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.button, primary && styles.primary, pressed && { opacity: 0.75 }]}>
      <Text style={[styles.buttonText, primary && { color: palettes.dark.table }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: space.lg },
  panel: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '90%',
    backgroundColor: '#1B1612',
    borderRadius: 12,
    borderWidth: 1,
    borderTopWidth: 3,
    borderColor: palettes.dark.rule,
    borderTopColor: palettes.dark.accent,
    padding: space.lg,
    gap: space.md,
  },
  title: { fontFamily: fonts.display, fontSize: 26, color: palettes.dark.ink },
  text: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: palettes.dark.ink },
  notes: { flexGrow: 0, maxHeight: 180, borderLeftWidth: 2, borderLeftColor: palettes.dark.rule, paddingLeft: space.md },
  label: { fontFamily: fonts.bodyBold, fontSize: 11, letterSpacing: 1.2, color: palettes.dark.accent, marginBottom: 4 },
  small: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: palettes.dark.inkMuted },
  link: { color: palettes.dark.accent, textDecorationLine: 'underline' },
  button: { minHeight: 50, borderRadius: 8, borderWidth: 1.5, borderColor: palettes.dark.accent, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: palettes.dark.accent },
  buttonText: { fontFamily: fonts.bodyBold, fontSize: 16, color: palettes.dark.accent },
});
