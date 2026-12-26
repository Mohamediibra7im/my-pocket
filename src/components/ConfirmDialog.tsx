import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { defineStrings } from '../i18n/lang';
import { fonts, useTheme } from '../theme';
import { swap } from './motion';

const s = defineStrings({ en: { keep: 'Keep it' }, ar: { keep: 'تراجع' } });

/**
 * Asks before something that can't be undone: an icon in the action's colour, what will happen,
 * and two buttons. Tapping outside or "Keep it" changes nothing.
 */
export function ConfirmDialog({
  visible,
  tone = 'danger',
  Icon,
  title,
  body,
  confirmLabel,
  onCancel,
  onConfirm,
  other,
  children,
}: {
  visible: boolean;
  tone?: 'danger' | 'warning' | 'success';
  Icon: LucideIcon;
  title: string;
  body: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  /** A second thing to do, in place of "Keep it". Tapping outside still changes nothing. */
  other?: { label: string; onPress: () => void };
  /** A choice to make before confirming, shown under the text. */
  children?: ReactNode;
}) {
  const theme = useTheme();
  const color = theme[tone];
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onCancel} accessibilityLabel={s.keep} />
      <View style={styles.center} pointerEvents="box-none">
        <Animated.View
          entering={swap}
          style={[styles.card, { backgroundColor: theme.card, borderColor: theme.line }]}
          accessibilityRole="alert"
        >
          <View style={[styles.ring, { backgroundColor: `${color}1F` }]}>
            <Icon color={color} size={26} strokeWidth={2} />
          </View>
          <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
          <Text style={[styles.body, { color: theme.muted }]}>{body}</Text>
          {children}
          <View style={styles.actions}>
            <Pressable
              onPress={other?.onPress ?? onCancel}
              accessibilityRole="button"
              style={({ pressed }) => [styles.button, { borderColor: theme.line, opacity: pressed ? 0.7 : 1 }]}
            >
              <Text style={[styles.buttonText, { color: theme.text }]}>{other?.label ?? s.keep}</Text>
            </Pressable>
            <Pressable
              onPress={onConfirm}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: color, borderColor: color, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Text style={[styles.buttonText, { color: theme.background }]}>{confirmLabel}</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.6)' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 360, borderWidth: 1, borderRadius: 24, padding: 22, alignItems: 'center' },
  ring: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  title: { fontFamily: fonts.bold, fontSize: 19, textAlign: 'center' },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 8 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 22, alignSelf: 'stretch' },
  button: { flex: 1, borderWidth: 1.5, borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
  buttonText: { fontFamily: fonts.bold, fontSize: 15 },
});
