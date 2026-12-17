import { router } from 'expo-router';
import { Lock, MessageSquareText, PieChart } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Logo } from '../components/Logo';
import { markWelcomeSeen } from '../db/flags';
import { accountColors, fonts, useTheme } from '../theme';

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

  async function start() {
    await markWelcomeSeen();
    router.replace('/');
  }

  return (
    <View style={[styles.page, { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 24 }]}>
      <View style={styles.hero}>
        <Animated.View entering={ZoomIn.springify().damping(14)}>
          <Logo size={132} ink={theme.text} fill={theme.raised} />
        </Animated.View>
        <Animated.Text entering={FadeInDown.delay(150).springify()} style={[styles.name, { color: theme.text }]}>
          My Pocket
        </Animated.Text>
        <Animated.Text entering={FadeInDown.delay(220).springify()} style={[styles.tagline, { color: theme.muted }]}>
          Every pound has a place.
        </Animated.Text>
      </View>

      <View style={styles.points}>
        {points.map(({ Icon, color, title, body }, i) => (
          <Animated.View
            key={title}
            entering={FadeInDown.delay(320 + i * 90).springify()}
            style={[styles.point, { backgroundColor: theme.card, borderColor: theme.line }]}
          >
            <View style={[styles.iconWrap, { backgroundColor: theme.raised }]}>
              <Icon color={color} size={20} strokeWidth={2} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.pointTitle, { color: theme.text }]}>{title}</Text>
              <Text style={[styles.pointBody, { color: theme.muted }]}>{body}</Text>
            </View>
          </Animated.View>
        ))}
      </View>

      <Animated.View entering={FadeInDown.delay(650).springify()}>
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
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: 24, justifyContent: 'space-between', gap: 24 },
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
