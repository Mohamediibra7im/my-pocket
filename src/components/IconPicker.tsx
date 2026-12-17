import { Search, X } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { services, type Service } from '../core/services';
import { fonts, useTheme } from '../theme';
import { sheetIn } from './motion';
import { ServiceIcon } from './ServiceIcon';

const COLUMNS = 4;
const GAP = 10;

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
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const [gridWidth, setGridWidth] = useState(0);
  const cellW = Math.floor((gridWidth - GAP * (COLUMNS - 1)) / COLUMNS);

  const q = query.trim().toLowerCase();
  const shown = q
    ? services.filter((s) => s.label.toLowerCase().includes(q) || s.aliases.some((a) => a.includes(q)))
    : services;
  const groups: [string, Service[]][] = [
    ['Apps & services', shown.filter((s) => s.kind === 'brand')],
    ['General', shown.filter((s) => s.kind === 'general')],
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
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <Animated.View
        entering={sheetIn}
        style={[
          styles.sheet,
          {
            backgroundColor: theme.card,
            borderColor: theme.line,
            paddingBottom: Math.max(insets.bottom, 16),
            maxHeight: height * 0.82,
          },
        ]}
      >
        <View style={[styles.grabber, { backgroundColor: theme.line }]} />
        <View style={styles.head}>
          <Text style={[styles.title, { color: theme.text }]}>Pick an icon</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10}>
            <X color={theme.muted} size={20} />
          </Pressable>
        </View>
        <View style={[styles.search, { backgroundColor: theme.background, borderColor: theme.line }]}>
          <Search color={theme.muted} size={17} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search Netflix, Spotify, gym…"
            placeholderTextColor={theme.muted}
            style={[styles.searchInput, { color: theme.text }]}
            accessibilityLabel="Search icons"
          />
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 8 }}
          onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}
        >
          {!q && <View style={styles.grid}>{cell(null, 'Letter')}</View>}
          {groups.map(
            ([title, items]) =>
              items.length > 0 && (
                <View key={title}>
                  <Text style={[styles.group, { color: theme.muted }]}>{title}</Text>
                  <View style={styles.grid}>{items.map((s) => cell(s.key, s.label))}</View>
                </View>
              ),
          )}
          {groups.every(([, items]) => items.length === 0) && (
            <Text style={[styles.none, { color: theme.muted }]}>Nothing called “{query.trim()}”. Try “Other”.</Text>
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
