import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { fonts, useTheme } from '../theme';
import { Appear } from './motion';

/**
 * What a screen shows before it has anything: an icon in soft rings of its colour,
 * what the screen is for, and the one step that fills it.
 */
export function EmptyState({
  Icon,
  color,
  title,
  body,
  action,
  onAction,
  secondary = false,
}: {
  Icon: LucideIcon;
  color: string;
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
  /** Outlined button, for a way out (like clearing filters) rather than a first step. */
  secondary?: boolean;
}) {
  const theme = useTheme();
  return (
    <Appear style={styles.wrap}>
      <View style={[styles.outer, { backgroundColor: `${color}14` }]}>
        <View style={[styles.inner, { backgroundColor: `${color}26`, borderColor: `${color}40` }]}>
          <Icon color={color} size={30} strokeWidth={1.8} />
        </View>
      </View>
      <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.body, { color: theme.muted }]}>{body}</Text>
      {action && onAction && (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.button,
            secondary ? { borderWidth: 1.5, borderColor: theme.line } : { backgroundColor: theme.text },
            { opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Text style={[styles.buttonText, { color: secondary ? theme.text : theme.background }]}>{action}</Text>
        </Pressable>
      )}
    </Appear>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', paddingTop: 48, paddingBottom: 24, paddingHorizontal: 12 },
  outer: {
    width: 112,
    height: 112,
    borderRadius: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },
  inner: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: fonts.bold, fontSize: 20, textAlign: 'center' },
  body: { fontFamily: fonts.regular, fontSize: 14.5, lineHeight: 21, textAlign: 'center', maxWidth: 290, marginTop: 8 },
  button: {
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 22,
    marginTop: 22,
    minWidth: 200,
    alignItems: 'center',
  },
  buttonText: { fontFamily: fonts.bold, fontSize: 15 },
});
