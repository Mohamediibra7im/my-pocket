import * as Haptics from 'expo-haptics';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatDate, monthGrid, monthName } from '../core/reminders';
import { todayIso } from '../core/subscriptions';
import { fonts, useTheme } from '../theme';
import { sheetIn, swap } from './motion';

const GAP = 6;
const weekdays = ['Sa', 'Su', 'Mo', 'Tu', 'We', 'Th', 'Fr'];
const pad = (n: number) => String(n).padStart(2, '0');

/** Bottom sheet calendar to pick one date ("YYYY-MM-DD"). Same look as the reminder picker. */
export function CalendarPicker({
  visible,
  title,
  value,
  onClose,
  onDone,
}: {
  visible: boolean;
  title: string;
  value: string | null;
  onClose: () => void;
  onDone: (iso: string) => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const today = todayIso();
  const [selected, setSelected] = useState(value ?? today);
  const [view, setView] = useState(() => {
    const [y, m] = (value ?? today).split('-').map(Number);
    return { y, m };
  });
  const [gridWidth, setGridWidth] = useState(0);
  const boxW = Math.floor((gridWidth - GAP * 6) / 7);

  // Start from the given date every time the sheet opens.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      const start = value ?? today;
      setSelected(start);
      const [y, m] = start.split('-').map(Number);
      setView({ y, m });
    }
  }

  const move = (delta: number) => {
    const index = view.y * 12 + (view.m - 1) + delta;
    setView({ y: Math.floor(index / 12), m: (index % 12) + 1 });
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close calendar" />
      <Animated.View
        entering={sheetIn}
        style={[
          styles.sheet,
          { backgroundColor: theme.card, borderColor: theme.line, paddingBottom: insets.bottom + 16 },
        ]}
      >
        <View style={[styles.grabber, { backgroundColor: theme.line }]} />
        <Text style={[styles.title, { color: theme.muted }]}>{title}</Text>
        <Animated.Text key={selected} entering={swap} style={[styles.preview, { color: theme.text }]}>
          {formatDate(selected)}
        </Animated.Text>

        <View style={styles.monthRow}>
          <Pressable
            onPress={() => move(-1)}
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            style={({ pressed }) => [styles.arrow, { backgroundColor: theme.raised, opacity: pressed ? 0.6 : 1 }]}
          >
            <ChevronLeft color={theme.text} size={18} />
          </Pressable>
          <Text style={[styles.month, { color: theme.text }]}>
            {monthName(view.m)} {view.y}
          </Text>
          <Pressable
            onPress={() => move(1)}
            accessibilityRole="button"
            accessibilityLabel="Next month"
            style={({ pressed }) => [styles.arrow, { backgroundColor: theme.raised, opacity: pressed ? 0.6 : 1 }]}
          >
            <ChevronRight color={theme.text} size={18} />
          </Pressable>
        </View>

        <View style={styles.grid} onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}>
          {weekdays.map((d) => (
            <Text key={d} style={[styles.weekday, { width: boxW, color: theme.muted }]}>
              {d}
            </Text>
          ))}
          {monthGrid(view.y, view.m).map((d, i) => {
            if (d === null) return <View key={`blank-${i}`} style={{ width: boxW, height: 40 }} />;
            const iso = `${view.y}-${pad(view.m)}-${pad(d)}`;
            const isSelected = iso === selected;
            const isToday = iso === today;
            return (
              <Pressable
                key={iso}
                onPress={() => {
                  if (Platform.OS !== 'web') Haptics.selectionAsync();
                  setSelected(iso);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={formatDate(iso)}
                style={({ pressed }) => [
                  styles.cell,
                  {
                    width: boxW,
                    backgroundColor: isSelected ? theme.text : theme.raised,
                    borderColor: isSelected ? theme.text : isToday ? theme.muted : theme.line,
                    transform: [{ scale: pressed ? 0.9 : 1 }],
                  },
                ]}
              >
                <Text style={[styles.cellText, { color: isSelected ? theme.background : theme.text }]}>{d}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.actions}>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            style={({ pressed }) => [styles.action, { borderColor: theme.line, opacity: pressed ? 0.7 : 1 }]}
          >
            <Text style={[styles.actionText, { color: theme.text }]}>Cancel</Text>
          </Pressable>
          <Pressable
            onPress={() => onDone(selected)}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.action,
              { backgroundColor: theme.text, borderColor: theme.text, transform: [{ scale: pressed ? 0.98 : 1 }] },
            ]}
          >
            <Text style={[styles.actionText, { color: theme.background }]}>Done</Text>
          </Pressable>
        </View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxWidth: 520,
    alignSelf: 'center',
    width: '100%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 14 },
  title: { fontFamily: fonts.medium, fontSize: 14, textAlign: 'center' },
  preview: { fontFamily: fonts.bold, fontSize: 28, textAlign: 'center', marginTop: 4, marginBottom: 12 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  month: { fontFamily: fonts.bold, fontSize: 16 },
  arrow: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  weekday: { fontFamily: fonts.medium, fontSize: 12, textAlign: 'center' },
  cell: { height: 40, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  cellText: { fontFamily: fonts.medium, fontSize: 14 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 20 },
  action: { flex: 1, borderWidth: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  actionText: { fontFamily: fonts.bold, fontSize: 15 },
});
