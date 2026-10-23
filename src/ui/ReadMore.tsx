import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { details } from '@/content/describe';
import { fonts, palettes, space } from '@/ui/theme';

type Entry = { name: string; meta?: string; paragraphs: string[] };

/**
 * A small "Read more" link that opens the full text in a panel. Cards keep a
 * short preview; this is where the whole description lives. Pass an `id` for
 * anything `details()` knows (spells, skills, subclasses, feats, features), or
 * an `entry` for text from elsewhere. Renders nothing when there's no text.
 */
export function ReadMore({ id, entry, color }: { id?: string; entry?: Entry; color: string }) {
  const [open, setOpen] = useState(false);
  const shown = entry ?? (id ? details(id) : undefined);
  if (!shown) return null;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Read more about ${shown.name}`}
        onPress={() => setOpen(true)}
        hitSlop={{ top: 8, bottom: 8, left: 4, right: 12 }}
        style={styles.link}>
        <Text style={[styles.linkText, { color }]}>Read more ›</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Close">
          {/* Taps inside the panel must not close it. */}
          <Pressable style={[styles.panel, { borderTopColor: color }]} onPress={() => undefined} accessible={false}>
            <Text style={styles.title} accessibilityRole="header">
              {shown.name}
            </Text>
            <ScrollView style={styles.scroll} contentContainerStyle={{ gap: space.md }}>
              {shown.meta ? <Text style={styles.meta}>{shown.meta}</Text> : null}
              {shown.paragraphs.map((p, i) => (
                <Text key={i} style={styles.body}>
                  {p}
                </Text>
              ))}
            </ScrollView>
            <Pressable
              accessibilityRole="button"
              onPress={() => setOpen(false)}
              style={({ pressed }) => [styles.close, { borderColor: color, opacity: pressed ? 0.7 : 1 }]}>
              <Text style={[styles.closeText, { color }]}>Close</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: 'flex-start', paddingVertical: 4 },
  linkText: { fontFamily: fonts.bodyBold, fontSize: 13 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: space.lg },
  panel: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '85%',
    backgroundColor: '#1B1612',
    borderRadius: 12,
    borderWidth: 1,
    borderTopWidth: 3,
    borderColor: palettes.dark.rule,
    padding: space.lg,
    gap: space.md,
  },
  title: { fontFamily: fonts.display, fontSize: 24, color: palettes.dark.ink },
  scroll: { flexGrow: 0 },
  meta: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 20, color: palettes.dark.inkMuted },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: palettes.dark.ink },
  close: { minHeight: 46, borderRadius: 8, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontFamily: fonts.bodyBold, fontSize: 16 },
});
