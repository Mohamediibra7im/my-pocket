import { router } from 'expo-router';
import { Lock, MessageSquareText, PieChart } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SPACE } from '../components/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomInset } from '../components/useBottomInset';
import { Logo } from '../components/Logo';
import { markWelcomeSeen } from '../db/flags';
import { accountColors, fonts, useTheme } from '../theme';
import { Appear } from '../components/motion';

const points = [
  {
    Icon: PieChart,
    color: accountColors.family,
    title: 'Your salary, split for you',
    body: 'Family, daily, personal, savings and buffer, every month.',
  },
  {
    Icon: MessageSquareText,
    color: accountColors.daily,
    title: 'Reads your bank messages',
    body: 'Spending lands in the right account on its own.',
  },
  {
    Icon: Lock,
    color: accountColors.savings,
    title: 'Stays on your phone',
    body: 'No account, no server. Your numbers are yours.',
  },
];

export default function Welcome() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();

  async function start() {
    await markWelcomeSeen();
    router.replace('/');
  }

  return (
    <View style={[styles.page, { paddingTop: insets.top + 48, paddingBottom: bottomInset + 24 }]}>
      <View style={styles.hero}>
        <Appear>
          <Logo size={132} />
        </Appear>
        <Appear index={2}>
          <Text style={[styles.name, { color: theme.text }]}>My Pocket</Text>
        </Appear>
        <Appear index={3}>
          <Text style={[styles.tagline, { color: theme.muted }]}>Every pound has a place.</Text>
        </Appear>
      </View>

      <View style={styles.points}>
        {points.map(({ Icon, color, title, body }, i) => (
          <Appear
            index={4 + i}
            key={title}

            style={[styles.point, { backgroundColor: theme.card, borderColor: theme.line }]}
          >
            <View style={[styles.iconWrap, { backgroundColor: theme.raised }]}>
              <Icon color={color} size={20} strokeWidth={2} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.pointTitle, { color: theme.text }]}>{title}</Text>
              <Text style={[styles.pointBody, { color: theme.muted }]}>{body}</Text>
            </View>
          </Appear>
        ))}
      </View>

      <Appear index={8}>
        <Pressable
          onPress={start}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: theme.text, transform: [{ scale: pressed ? 0.98 : 1 }] },
          ]}
        >
          <Text style={[styles.buttonText, { color: theme.background }]}>Get started</Text>
        </Pressable>
      </Appear>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: SPACE.page, justifyContent: 'space-between', gap: SPACE.block },
  hero: { alignItems: 'center', gap: 10 },
  name: { fontFamily: fonts.bold, fontSize: 36, marginTop: 8 },
  tagline: { fontFamily: fonts.regular, fontSize: 16 },
  points: { gap: 10 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderRadius: 18, padding: 14 },
  iconWrap: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pointTitle: { fontFamily: fonts.medium, fontSize: 15 },
  pointBody: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  button: { borderRadius: 18, paddingVertical: 18, alignItems: 'center' },
  buttonText: { fontFamily: fonts.bold, fontSize: 16 },
});
