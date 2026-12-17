import { StyleSheet, Text } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { fonts, useTheme } from '../theme';

/** A short red message under a field. Renders nothing when there's no error. */
export function FieldError({ message }: { message: string | null | undefined }) {
  const theme = useTheme();
  if (!message) return null;
  return (
    <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)}>
      <Text accessibilityRole="alert" style={[styles.text, { color: theme.danger }]}>
        {message}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 18 },
});
