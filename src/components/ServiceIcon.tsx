import {
  Bot,
  Briefcase,
  Car,
  Cloud,
  Dumbbell,
  Gamepad2,
  GraduationCap,
  HeartPulse,
  House,
  Music,
  Newspaper,
  Palette,
  Repeat,
  Smartphone,
  Tv,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { bankByKey } from '../core/banks';
import { serviceByKey } from '../core/services';
import { fonts, useTheme } from '../theme';
import { brandIcons } from './brandIcons';

// A null colour is the theme's muted grey, so it reads on light and dark tiles.
const generalIcons: Record<string, { Icon: LucideIcon; color: string | null }> = {
  ai: { Icon: Bot, color: '#5DB5AE' },
  tv: { Icon: Tv, color: '#E5735C' },
  music: { Icon: Music, color: '#C795BF' },
  games: { Icon: Gamepad2, color: '#7CBE8E' },
  internet: { Icon: Wifi, color: '#7B9BD1' },
  phone: { Icon: Smartphone, color: '#EBB84A' },
  cloud: { Icon: Cloud, color: '#7B9BD1' },
  design: { Icon: Palette, color: '#C795BF' },
  work: { Icon: Briefcase, color: null },
  learning: { Icon: GraduationCap, color: '#EBB84A' },
  gym: { Icon: Dumbbell, color: '#E8825A' },
  news: { Icon: Newspaper, color: null },
  home: { Icon: House, color: '#E8825A' },
  power: { Icon: Zap, color: '#EBB84A' },
  health: { Icon: HeartPulse, color: '#E5735C' },
  car: { Icon: Car, color: '#7B9BD1' },
  other: { Icon: Repeat, color: null },
};

/** How bright a #rrggbb colour is, 0 (black) to 1 (white). */
function brightness(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * A subscription's icon: the service's logo on its brand colour, a general icon,
 * or the name's first letter when nothing was picked.
 */
export function ServiceIcon({
  iconKey,
  name,
  size = 40,
  fallbackColor,
}: {
  iconKey: string | null | undefined;
  name: string;
  size?: number;
  fallbackColor?: string;
}) {
  const theme = useTheme();
  const box = { width: size, height: size, borderRadius: size * 0.3 };
  const service = serviceByKey(iconKey);
  const logo = service?.kind === 'brand' ? brandIcons[service.key] : undefined;

  if (logo) {
    const light = brightness(logo.hex);
    // Near-black brands (Apple, X, GitHub…) would vanish on the dark app: they sit on a raised tile, in the text colour.
    const onRaised = light < 0.12;
    const tile = onRaised ? theme.raised : logo.hex;
    const ink = onRaised ? theme.text : light > 0.62 ? '#151311' : '#FFFFFF';
    const inner = size * 0.52;
    return (
      <View style={[styles.box, box, { backgroundColor: tile }]}>
        {logo.text ? (
          <Text style={[styles.mark, { color: ink, fontSize: size * 0.4 }]}>{logo.text}</Text>
        ) : (
          <Svg width={inner} height={inner} viewBox="0 0 24 24">
            <Path d={logo.path} fill={ink} fillRule={logo.evenOdd ? 'evenodd' : 'nonzero'} />
          </Svg>
        )}
      </View>
    );
  }

  // Banks and wallets: their short name on their colour.
  const bank = bankByKey(iconKey);
  if (bank) {
    const ink = brightness(bank.hex) > 0.62 ? '#151311' : '#FFFFFF';
    const scale = bank.text.length <= 2 ? 0.4 : bank.text.length === 3 ? 0.3 : 0.24;
    return (
      <View style={[styles.box, box, { backgroundColor: bank.hex }]}>
        <Text style={[styles.mark, { color: ink, fontSize: size * scale }]} numberOfLines={1}>
          {bank.text}
        </Text>
      </View>
    );
  }

  const general = service ? generalIcons[service.key] : undefined;
  if (general) {
    return (
      <View style={[styles.box, box, { backgroundColor: theme.raised }]}>
        <general.Icon color={general.color ?? theme.muted} size={size * 0.5} strokeWidth={2} />
      </View>
    );
  }

  return (
    <View style={[styles.box, box, { backgroundColor: theme.raised }]}>
      <Text style={[styles.initial, { color: fallbackColor ?? theme.text, fontSize: size * 0.42 }]}>
        {name.trim().charAt(0).toUpperCase() || '?'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  initial: { fontFamily: fonts.bold },
  mark: { fontFamily: fonts.bold, letterSpacing: -0.5 },
});
