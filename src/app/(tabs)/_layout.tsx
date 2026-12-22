import { Redirect, router, Tabs, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { TabBar } from '../../components/TabBar';
import { TabSwipe } from '../../components/tabSwipe';
import { swipeTo } from '../../core/tabs';
import { hasSeenWelcome } from '../../db/flags';
import { isArabic } from '../../i18n/lang';
import { useTheme } from '../../theme';

export default function TabsLayout() {
  const theme = useTheme();
  const [welcomed, setWelcomed] = useState<boolean | null>(null);

  const pathname = usePathname();
  // Swipe sideways to the page next to this one. Up-and-down scrolling wins over it.
  const swipe = usePanGesture({
    activeOffsetX: [-25, 25],
    failOffsetY: [-15, 15],
    disableReanimated: true,
    onDeactivate: (e) => {
      const to = e.canceled ? null : swipeTo(pathname, e.translationX, isArabic);
      if (to) router.navigate(to);
    },
  });

  useEffect(() => {
    hasSeenWelcome().then(setWelcomed);
  }, []);

  if (welcomed === null) return null;
  if (!welcomed) return <Redirect href="/welcome" />;

  return (
    <GestureDetector gesture={swipe} touchAction="pan-y">
      <View style={{ flex: 1 }}>
        <TabSwipe value={swipe}>
          <Tabs
            tabBar={(props) => <TabBar {...props} />}
            screenOptions={{
              animation: 'fade',
              sceneStyle: { backgroundColor: theme.background },
              headerShown: false, // each page draws its own title, aligned with its content
            }}
          >
            <Tabs.Screen name="index" />
            <Tabs.Screen name="activity" />
            <Tabs.Screen name="subscriptions" />
            <Tabs.Screen name="settings" />
          </Tabs>
        </TabSwipe>
      </View>
    </GestureDetector>
  );
}
