import { Search, X } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useBottomInset } from './useBottomInset';
import { common } from '../i18n/common';
import { defineStrings } from '../i18n/lang';
import { services, type Service } from '../core/services';
import { fonts, useTheme } from '../theme';
import { sheetIn } from './motion';
import { ServiceIcon } from './ServiceIcon';

const COLUMNS = 4;
const GAP = 10;

const s = defineStrings({
  en: {
    title: 'Pick an icon',
    search: 'Search Netflix, Spotify, gym…',
    searchLabel: 'Search icons',
    letter: 'Letter',
    brands: 'Apps & services',
    general: 'General',
    nothing: (q: string) => `Nothing called “${q}”. Try “Other”.`,
  },
  ar: {
    title: 'اختر أيقونة',
    search: 'ابحث: Netflix، Spotify، جيم…',
    searchLabel: 'البحث في الأيقونات',
    letter: 'حرف',
    brands: 'تطبيقات وخدمات',
    general: 'عام',
    nothing: (q: string) => `لا يوجد «${q}». جرّب «أخرى».`,
  },
});

/** A sheet to pick a subscription's logo or icon; "Letter" keeps the name's first letter. */
export function IconPicker({
  visible,
  name,
  value,
  onClose,
  onPick,
}: {
  visible: boolean;
  name: string;
  value: string | null;
  onClose: () => void;
  onPick: (key: string | null) => void;
}) {
  const theme = useTheme();
  const bottomInset = useBottomInset();
  const { height } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const [gridWidth, setGridWidth] = useState(0);
  const cellW = Math.floor((gridWidth - GAP * (COLUMNS - 1)) / COLUMNS);

  const q = query.trim().toLowerCase();
  const shown = q
    ? services.filter((sv) => sv.label.toLowerCase().includes(q) || sv.aliases.some((a) => a.includes(q)))
    : services;
  const groups: [string, Service[]][] = [
    [s.brands, shown.filter((sv) => sv.kind === 'brand')],
    [s.general, shown.filter((sv) => sv.kind === 'general')],
  ];

  const cell = (key: string | null, label: string) => {
    const selected = key === value;
    return (
      <Pressable
        key={key ?? 'letter'}
        onPress={() => {
          onPick(key);
          setQuery('');
        }}
        accessibilityRole="radio"
        accessibilityState={{ selected }}
        accessibilityLabel={label}
        style={({ pressed }) => [
          styles.cell,
          {
            width: cellW,
            borderColor: selected ? theme.text : 'transparent',
            backgroundColor: selected ? theme.raised : 'transparent',
            opacity: pressed ? 0.6 : 1,
          },
        ]}
      >
        <ServiceIcon iconKey={key} name={name || label} size={48} />
        <Text style={[styles.label, { color: theme.muted }]} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={common.close} />
      <Animated.View
        entering={sheetIn}
        style={[
          styles.sheet,
          {
            backgroundColor: theme.card,
            borderColor: theme.line,
            paddingBottom: Math.max(bottomInset, 16),
            maxHeight: height * 0.82,
          },
        ]}
      >
        <View style={[styles.grabber, { backgroundColor: theme.line }]} />
        <View style={styles.head}>
          <Text style={[styles.title, { color: theme.text }]}>{s.title}</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={common.close} hitSlop={10}>
            <X color={theme.muted} size={20} />
          </Pressable>
        </View>
        <View style={[styles.search, { backgroundColor: theme.background, borderColor: theme.line }]}>
          <Search color={theme.muted} size={17} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={s.search}
            placeholderTextColor={theme.muted}
            style={[styles.searchInput, { color: theme.text }]}
            accessibilityLabel={s.searchLabel}
          />
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 8 }}
          onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}
        >
          {!q && <View style={styles.grid}>{cell(null, s.letter)}</View>}
          {groups.map(
            ([title, items]) =>
              items.length > 0 && (
                <View key={title}>
                  <Text style={[styles.group, { color: theme.muted }]}>{title}</Text>
                  <View style={styles.grid}>{items.map((sv) => cell(sv.key, sv.label))}</View>
                </View>
              ),
          )}
          {groups.every(([, items]) => items.length === 0) && (
            <Text style={[styles.none, { color: theme.muted }]}>{s.nothing(query.trim())}</Text>
          )}
        </ScrollView>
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
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  title: { fontFamily: fonts.bold, fontSize: 18 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  searchInput: { flex: 1, paddingVertical: 11, fontFamily: fonts.regular, fontSize: 15 },
  group: { fontFamily: fonts.medium, fontSize: 13, marginTop: 14, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, marginTop: 8 },
  cell: { alignItems: 'center', gap: 6, paddingVertical: 8, borderRadius: 14, borderWidth: 1.5 },
  label: { fontFamily: fonts.medium, fontSize: 11.5, maxWidth: '92%' },
  none: { fontFamily: fonts.regular, fontSize: 14, textAlign: 'center', marginTop: 24 },
});
