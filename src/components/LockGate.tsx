import { Fingerprint } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { isLockOn, unlock } from '../db/lock';
import { fonts, useTheme } from '../theme';
import { Logo } from './Logo';

// Coming back within this long (answering a message, say) doesn't lock again.
const GRACE_MS = 30_000;

/**
 * Covers the app with a lock screen when the fingerprint lock is on: at start, and after the app
 * has been in the background for a while. The fingerprint prompt opens by itself.
 */
export function LockGate() {
  const theme = useTheme();
  const [locked, setLocked] = useState(false);
  const leftAt = useRef<number | null>(null);
  const prompting = useRef(false);

  const tryUnlock = useCallback(async () => {
    if (prompting.current) return;
    prompting.current = true;
    try {
      if (await unlock()) setLocked(false);
    } finally {
      prompting.current = false;
    }
  }, []);

  useEffect(() => {
    isLockOn().then((on) => {
      if (on) setLocked(true);
    });
    const sub = AppState.addEventListener('change', async (state) => {
      if (state === 'background') leftAt.current = Date.now();
      // The fingerprint prompt itself sends the app to the background and back: ignore that.
      if (state === 'active' && leftAt.current !== null && !prompting.current) {
        const away = Date.now() - leftAt.current;
        leftAt.current = null;
        if (away > GRACE_MS && (await isLockOn())) setLocked(true);
      }
    });
    return () => sub.remove();
  }, [tryUnlock]);

  // A Modal is always drawn above the app's screens; the prompt opens once it's showing.
  return (
    <Modal visible={locked} animationType="fade" onShow={tryUnlock} onRequestClose={() => {}} statusBarTranslucent>
      <View style={[styles.cover, { backgroundColor: theme.background }]}>
        <Logo size={96} />
        <Text style={[styles.title, { color: theme.text }]}>My Pocket is locked</Text>
        <Text style={[styles.body, { color: theme.muted }]}>Use your fingerprint to open it.</Text>
        <Pressable
          onPress={tryUnlock}
          accessibilityRole="button"
          style={({ pressed }) => [styles.button, { backgroundColor: theme.text, opacity: pressed ? 0.85 : 1 }]}
        >
          <Fingerprint color={theme.background} size={20} />
          <Text style={[styles.buttonText, { color: theme.background }]}>Unlock</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  cover: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32 },
  title: { fontFamily: fonts.bold, fontSize: 22, marginTop: 18 },
  body: { fontFamily: fonts.regular, fontSize: 15 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    paddingVertical: 15,
    paddingHorizontal: 28,
    marginTop: 28,
  },
  buttonText: { fontFamily: fonts.bold, fontSize: 16 },
});
