import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { fonts, useTheme } from '../theme';
import { defineStrings } from '../i18n/lang';

const s = defineStrings({
  en: { spending: 'Spending', income: 'Income' },
  ar: { spending: 'مصروف', income: 'دخل' },
});

/** Spending / Income switch at the top of the add screens. */
export function ModeSwitch({ mode }: { mode: 'spending' | 'income' }) {
  const theme = useTheme();
  const item = (key: 'spending' | 'income', label: string) => {
    const selected = key === mode;
    return (
      <Pressable
        key={key}
        onPress={() => !selected && router.replace(key === 'income' ? '/income' : '/add')}
        accessibilityRole="tab"
        accessibilityState={{ selected }}
        style={[styles.item, selected && { backgroundColor: theme.text }]}
      >
        <Text style={[styles.text, { color: selected ? theme.background : theme.muted }]}>{label}</Text>
      </Pressable>
    );
  };
  return (
    <View style={[styles.wrap, { backgroundColor: theme.raised, borderColor: theme.line }]}>
      {item('spending', s.spending)}
      {item('income', s.income)}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', borderWidth: 1, borderRadius: 12, padding: 3, gap: 3 },
  item: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 9 },
  text: { fontFamily: fonts.medium, fontSize: 13 },
});
