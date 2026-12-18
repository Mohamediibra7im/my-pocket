import { Redirect, Tabs } from 'expo-router';
import { useEffect, useState } from 'react';
import { TabBar } from '../../components/TabBar';
import { hasSeenWelcome } from '../../db/flags';
import { useTheme } from '../../theme';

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
        animation: 'fade',
        sceneStyle: { backgroundColor: theme.background },
        headerShown: false, // each page draws its own title, aligned with its content
      }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="activity" />
      <Tabs.Screen name="debts" />
      <Tabs.Screen name="subscriptions" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}
