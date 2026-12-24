import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useGlobalSearchParams, usePathname, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { content } from '@/content';
import { RollStage } from '@/dice3d/RollStage';
import { classLine } from '@/rules/multiclass';
import { useCharactersHydrated } from '@/state/characters';
import { DiceTray } from '@/sheet/DiceTray';
import { HpPanel } from '@/sheet/HpPanel';
import { RollToast } from '@/sheet/RollToast';
import { useRolls } from '@/sheet/rolls';
import { useSheet } from '@/sheet/useSheet';
import { signedNumber } from '@/ui/AbilityMedallion';
import { Portrait } from '@/ui/Portrait';
import { fonts, palettes, space } from '@/ui/theme';

export { ErrorScreen as ErrorBoundary } from '@/ui/ErrorScreen';

const TABS = [
  { route: '', title: 'Overview' },
  { route: 'skills', title: 'Skills' },
  { route: 'combat', title: 'Combat' },
  { route: 'spells', title: 'Spells' },
  { route: 'gear', title: 'Gear' },
  { route: 'features', title: 'Features' },
  { route: 'notes', title: 'Notes' },
];

const KEEP_AWAKE_TAG = 'character-sheet';

/** Keeps the phone screen on while the sheet is open at the table (not needed on web). */
function useTableKeepAwake() {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
    };
  }, []);
}

export default function SheetLayout() {
  useTableKeepAwake();
  const s = useSheet();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const { id } = useGlobalSearchParams<{ id: string }>();
  const hydrated = useCharactersHydrated();
  const leaveSheet = useRolls((r) => r.leaveSheet);
  useEffect(() => leaveSheet, [id, leaveSheet]);

  // Saved characters load asynchronously; show the empty table until they're in.
  if (!hydrated) return <View style={styles.root} />;
  if (!s) {
    return (
      <View style={[styles.root, { alignItems: 'center', justifyContent: 'center' }]}>
        <Text style={styles.name}>Character not found</Text>
      </View>
    );
  }
  const { character, sheet, color } = s;
  const subclassNames = character.classes.flatMap((e) => (e.subclassId ? [content.subclasses.find(e.subclassId)?.name ?? ''] : []));
  // find, not get: an unknown id shows as blank text rather than crashing the header.
  const race = (character.subrace ? content.subraces.find(character.subrace) : undefined) ?? content.races.find(character.race);
  const current = pathname.split('/')[3] ?? '';
  const tabs = TABS.filter((t) => t.route !== 'spells' || sheet.spellcasting);

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + space.sm, borderBottomColor: color }]}>
        <View style={styles.headerTop}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to your party" onPress={() => router.dismissTo('/')} hitSlop={10}>
            <Text style={styles.back}>‹</Text>
          </Pressable>
          <Portrait portrait={character.portrait} race={character.race} name={character.name} color={color} style={[styles.portrait, { borderColor: color }]} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.name, character.name.length > 18 && styles.nameLong]} numberOfLines={3}>
              {character.name}
            </Text>
            <Text style={styles.sub} numberOfLines={2}>
              {[`${race?.name ?? ''} ${classLine(character)}`, ...subclassNames].join(' · ')}
            </Text>
          </View>
          {sheet.level < 20 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Level up to ${sheet.level + 1}`}
              onPress={() => router.push(`/level-up/${character.id}` as Href)}
              style={({ pressed }) => [styles.levelUp, { borderColor: color, opacity: pressed ? 0.7 : 1 }]}>
              <Text style={[styles.levelUpText, { color }]}>▲ Level</Text>
            </Pressable>
          ) : null}
        </View>
        <View style={styles.headerStats}>
          <HpPanel />
          <HeaderStat label="AC" value={sheet.ac} />
          <HeaderStat label="Speed" value={sheet.speed} />
          <HeaderStat label="Init" value={signedNumber(sheet.initiative)} />
        </View>
      </View>

      <TabBar tabs={tabs} current={current} color={color} onSelect={(route) => router.replace(`/character/${id}${route ? `/${route}` : ''}` as Href)} />


      <View style={{ flex: 1 }}>
        <Stack screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: palettes.dark.table } }} />
      </View>
      <RollToast color={color} />
      <DiceTray color={color} />
      <RollStage color={color} />
    </View>
  );
}

/**
 * Sheet tabs. Casters have more tabs than fit on a phone, so the bar scrolls:
 * the current tab is scrolled into view, and a fade on the right edge shows
 * that more tabs are hidden.
 */
function TabBar({ tabs, current, color, onSelect }: { tabs: typeof TABS; current: string; color: string; onSelect: (route: string) => void }) {
  const scroller = useRef<ScrollView>(null);
  const offsets = useRef<Record<string, number>>({});
  const [width, setWidth] = useState(0);
  const [contentWidth, setContentWidth] = useState(0);
  const [scrollX, setScrollX] = useState(0);
  const moreHidden = contentWidth - width - scrollX > 4;

  useEffect(() => {
    const x = offsets.current[current];
    if (x !== undefined) scroller.current?.scrollTo({ x: Math.max(0, x - space.lg), animated: true });
  }, [current, width]);

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}
        onContentSizeChange={(w) => setContentWidth(w)}
        onScroll={(e) => setScrollX(e.nativeEvent.contentOffset.x)}
        scrollEventThrottle={32}>
        {tabs.map((t) => {
          const active = t.route === current;
          return (
            <Pressable
              key={t.title}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onLayout={(e) => {
                offsets.current[t.route] = e.nativeEvent.layout.x;
                // Tabs measure after the first render, so the current one scrolls itself into view.
                if (active) scroller.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - space.lg), animated: false });
              }}
              onPress={() => onSelect(t.route)}
              style={[styles.tab, active && { borderBottomColor: color }]}>
              <Text style={[styles.tabText, { color: active ? palettes.dark.ink : palettes.dark.inkMuted }]}>{t.title}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {moreHidden ? (
        <LinearGradient
          colors={['rgba(22,18,15,0)', palettes.dark.table]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.tabFade}
          pointerEvents="none"
        />
      ) : null}
    </View>
  );
}

function HeaderStat({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={styles.headerStat} accessible accessibilityLabel={`${label} ${value}`}>
      <Text style={styles.headerStatValue}>{value}</Text>
      <Text style={styles.headerStatLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palettes.dark.table },
  header: { paddingHorizontal: space.lg, paddingBottom: space.md, gap: space.md, borderBottomWidth: 2, backgroundColor: '#100D0B' },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  back: { fontSize: 32, lineHeight: 34, color: palettes.dark.inkMuted, paddingRight: 4 },
  portrait: { width: 48, height: 64, borderRadius: 6, borderWidth: 1.5, overflow: 'hidden' },
  name: { fontFamily: fonts.display, fontSize: 24, color: palettes.dark.ink },
  // Long names wrap (up to three lines beside the portrait); a smaller size keeps most to two.
  nameLong: { fontSize: 19 },
  sub: { fontFamily: fonts.body, fontSize: 14, color: palettes.dark.inkMuted },
  levelUp: { borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6, minHeight: 34, justifyContent: 'center' },
  levelUpText: { fontFamily: fonts.bodyBold, fontSize: 13 },
  headerStats: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  headerStat: { alignItems: 'center', minWidth: 48 },
  headerStatValue: { fontFamily: fonts.display, fontSize: 24, color: palettes.dark.ink, fontVariant: ['tabular-nums'] },
  headerStatLabel: { fontFamily: fonts.bodyBold, fontSize: 10, letterSpacing: 1.2, color: palettes.dark.inkMuted, textTransform: 'uppercase' },
  tabs: { paddingHorizontal: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palettes.dark.rule },
  tab: { paddingHorizontal: space.md, paddingVertical: space.md, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabText: { fontFamily: fonts.bodyBold, fontSize: 14 },
  tabFade: { position: 'absolute', top: 0, right: 0, bottom: 1, width: 40 },
});
