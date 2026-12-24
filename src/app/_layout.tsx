import {
  AtkinsonHyperlegible_400Regular,
  AtkinsonHyperlegible_700Bold,
} from '@expo-google-fonts/atkinson-hyperlegible';
import { OldStandardTT_400Regular, OldStandardTT_700Bold } from '@expo-google-fonts/old-standard-tt';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { registerOffline } from '@/state/offline';
import { checkForAppUpdate } from '@/state/updates';
import { SaveWarning } from '@/ui/SaveWarning';
import { fonts, palettes } from '@/ui/theme';
import { UpdateScreen } from '@/ui/UpdateScreen';

// Any screen that throws shows a "Something went wrong" page instead of a blank screen.
export { ErrorScreen as ErrorBoundary } from '@/ui/ErrorScreen';

SplashScreen.preventAutoHideAsync();
registerOffline();

export default function RootLayout() {
  const palette = palettes.dark;
  const [loaded] = useFonts({
    OldStandardTT_400Regular,
    OldStandardTT_700Bold,
    AtkinsonHyperlegible_400Regular,
    AtkinsonHyperlegible_700Bold,
  });

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);

  // Android: ask GitHub whether a newer release exists (at most once a day).
  useEffect(() => {
    checkForAppUpdate();
  }, []);

  if (!loaded) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: palette.table }}>
      <StatusBar style="light" />
      <SaveWarning />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: palette.table },
          headerTintColor: palette.ink,
          headerTitleStyle: { fontFamily: fonts.display },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: palette.table },
        }}>
        <Stack.Screen name="create" options={{ headerShown: false }} />
        <Stack.Screen name="character/[id]" options={{ headerShown: false }} />
      </Stack>
      <UpdateScreen />
    </GestureHandlerRootView>
  );
}
