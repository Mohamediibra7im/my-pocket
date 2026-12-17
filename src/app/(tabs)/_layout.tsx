import { Redirect, Tabs } from 'expo-router';
import { useEffect, useState } from 'react';
import { TabBar } from '../../components/TabBar';
import { hasSeenWelcome } from '../../db/flags';
import { fonts, useTheme } from '../../theme';

export default function TabsLayout() {
  const theme = useTheme();
  const [welcomed, setWelcomed] = useState<boolean | null>(null);

  useEffect(() => {
    hasSeenWelcome().then(setWelcomed);
  }, []);

  if (welcomed === null) return null;
  if (!welcomed) return <Redirect href="/welcome" />;

  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        animation: 'shift',
        sceneStyle: { backgroundColor: theme.background },
        headerShadowVisible: false,
        headerStyle: { backgroundColor: theme.background },
        headerTintColor: theme.text,
        headerTitleStyle: { fontFamily: fonts.bold },
      }}
    >
      <Tabs.Screen name="index" options={{ headerShown: false }} />
      <Tabs.Screen name="activity" options={{ title: 'Activity' }} />
      <Tabs.Screen name="subscriptions" options={{ title: 'Subscriptions' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}
