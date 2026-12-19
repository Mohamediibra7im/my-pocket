import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useBottomInset } from './useBottomInset';
import { common } from '../i18n/common';
import { defineStrings } from '../i18n/lang';
import { formatTime, joinTime, ordinal, splitTime } from '../core/reminders';
import { fonts, useTheme } from '../theme';
import { sheetIn, swap } from './motion';

const days = Array.from({ length: 31 }, (_, i) => i + 1);
const hours = Array.from({ length: 12 }, (_, i) => i + 1);
const minutes = [0, 15, 30, 45];
const GAP = 6;

const s = defineStrings({
  en: {
    on: (day: number) => ordinal(day),
    closePicker: 'Close picker',
    everyMonth: 'Every month',
    dayOfMonth: 'Day of the month',
    day: (d: number) => `Day ${d}`,
    shortMonths: 'In shorter months this falls on the last day.',
    time: 'Time',
    hour: (h: number) => `${h} o'clock`,
    minutes: (m: number) => `${m} minutes`,
    am: 'AM',
    pm: 'PM',
  },
  ar: {
    on: (day: number) => `يوم ${day}`,
    closePicker: 'إغلاق',
    everyMonth: 'كل شهر',
    dayOfMonth: 'يوم في الشهر',
    day: (d: number) => `يوم ${d}`,
    shortMonths: 'في الشهور الأقصر يكون في آخر يوم من الشهر.',
    time: 'الوقت',
    hour: (h: number) => `الساعة ${h}`,
    minutes: (m: number) => `${m} دقيقة`,
    am: 'ص',
    pm: 'م',
  },
});

const tick = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync();
};

/** Bottom sheet to pick a day of the month and a time of day for a monthly reminder. */
export function DayTimePicker({
  visible,
  title,
  day: initialDay,
  minute: initialMinute,
  onClose,
  onDone,
}: {
  visible: boolean;
  title: string;
  day: number;
  minute: number;
  onClose: () => void;
  onDone: (value: { day: number; minute: number }) => void;
}) {
  const theme = useTheme();
  const bottomInset = useBottomInset();
  const [day, setDay] = useState(initialDay);
  const [clock, setClock] = useState(splitTime(initialMinute));
  // Cells get exact widths from the grid width, so a short last row doesn't stretch.
  const [gridWidth, setGridWidth] = useState(0);
  // One box size for everything (7 per row), rounded down so a row never wraps early.
  const boxW = Math.floor((gridWidth - GAP * 6) / 7);

  // Start from the saved values every time the sheet opens.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setDay(initialDay);
      setClock(splitTime(initialMinute));
    }
  }

  const cell = (selected: boolean) => [
    styles.cell,
    { backgroundColor: selected ? theme.text : theme.raised, borderColor: selected ? theme.text : theme.line },
  ];
  const cellText = (selected: boolean) => [styles.cellText, { color: selected ? theme.background : theme.text }];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={s.closePicker} />
      <Animated.View
        entering={sheetIn}
        style={[
          styles.sheet,
          { backgroundColor: theme.card, borderColor: theme.line, paddingBottom: bottomInset + 16 },
        ]}
      >
        <View style={[styles.grabber, { backgroundColor: theme.line }]} />
        <Text style={[styles.title, { color: theme.muted }]}>{title}</Text>
        <Animated.Text
          key={`${day}-${joinTime(clock)}`}
          entering={swap}
          style={[styles.preview, { color: theme.text }]}
        >
          {s.on(day)} · {formatTime(joinTime(clock))}
        </Animated.Text>
        <Text style={[styles.sub, { color: theme.muted }]}>{s.everyMonth}</Text>

        <Text style={[styles.label, { color: theme.muted }]}>{s.dayOfMonth}</Text>
        <View style={styles.grid} onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}>
          {days.map((d) => (
            <Pressable
              key={d}
              onPress={() => {
                tick();
                setDay(d);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: d === day }}
              accessibilityLabel={s.day(d)}
              style={({ pressed }) => [cell(d === day), { width: boxW, transform: [{ scale: pressed ? 0.9 : 1 }] }]}
            >
              <Text style={cellText(d === day)}>{d}</Text>
            </Pressable>
          ))}
        </View>
        {day > 28 && (
          <Text style={[styles.note, { color: theme.muted }]}>{s.shortMonths}</Text>
        )}

        <Text style={[styles.label, { color: theme.muted }]}>{s.time}</Text>
        <View style={styles.grid}>
          {hours.map((h) => (
            <Pressable
              key={h}
              onPress={() => {
                tick();
                setClock({ ...clock, hour: h });
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: h === clock.hour }}
              accessibilityLabel={s.hour(h)}
              style={({ pressed }) => [
                cell(h === clock.hour),
                styles.hourCell,
                { width: boxW, transform: [{ scale: pressed ? 0.9 : 1 }] },
              ]}
            >
              <Text style={cellText(h === clock.hour)}>{h}</Text>
            </Pressable>
          ))}
        </View>
        {/* Minutes and AM/PM: same box size as the hours, one row of six. */}
        <View style={[styles.grid, { marginTop: GAP }]}>
          {minutes.map((m) => {
            const selected = m === clock.minute;
            return (
              <Pressable
                key={m}
                onPress={() => {
                  tick();
                  setClock({ ...clock, minute: m });
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={s.minutes(m)}
                style={({ pressed }) => [
                  cell(selected),
                  styles.hourCell,
                  { width: boxW, transform: [{ scale: pressed ? 0.9 : 1 }] },
                ]}
              >
                <Text style={cellText(selected)}>:{String(m).padStart(2, '0')}</Text>
              </Pressable>
            );
          })}
          {[false, true].map((pm) => {
            const selected = pm === clock.pm;
            return (
              <Pressable
                key={String(pm)}
                onPress={() => {
                  tick();
                  setClock({ ...clock, pm });
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  cell(selected),
                  styles.hourCell,
                  { width: boxW, transform: [{ scale: pressed ? 0.9 : 1 }] },
                ]}
              >
                <Text style={cellText(selected)}>{pm ? s.pm : s.am}</Text>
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
            <Text style={[styles.actionText, { color: theme.text }]}>{common.cancel}</Text>
          </Pressable>
          <Pressable
            onPress={() => onDone({ day, minute: joinTime(clock) })}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.action,
              { backgroundColor: theme.text, borderColor: theme.text, transform: [{ scale: pressed ? 0.98 : 1 }] },
            ]}
          >
            <Text style={[styles.actionText, { color: theme.background }]}>{common.done}</Text>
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
  preview: { fontFamily: fonts.bold, fontSize: 28, textAlign: 'center', marginTop: 4 },
  sub: { fontFamily: fonts.regular, fontSize: 12, textAlign: 'center', marginBottom: 6 },
  label: { fontFamily: fonts.medium, fontSize: 13, marginTop: 14, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  // 7 days or 6 hours per row; the width is set from the measured grid.
  cell: {
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hourCell: {},
  cellText: { fontFamily: fonts.medium, fontSize: 14 },
  note: { fontFamily: fonts.regular, fontSize: 12, marginTop: 6 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 20 },
  action: { flex: 1, borderWidth: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  actionText: { fontFamily: fonts.bold, fontSize: 15 },
});
