import Svg, { Defs, Line, LinearGradient, Rect, Stop } from 'react-native-svg';

/**
 * The My Pocket logo: a dark wallet with a cream card sliding out of it, gold chip on the card.
 * The wallet logo on its own, no frame. The launcher icon is the same wallet filling its shape.
 */
export function Logo({ size = 120 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="12 14 96 96">
      <Defs>
        <LinearGradient id="leather" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#3A352F" />
          <Stop offset="1" stopColor="#221F1C" />
        </LinearGradient>
      </Defs>
      {/* The card, half out */}
      <Rect x={30} y={22} width={58} height={38} rx={6} fill="#F3ECE2" />
      <Rect x={38} y={30} width={12} height={9} rx={2} fill="#E7B855" />
      {/* The wallet */}
      <Rect x={18} y={44} width={84} height={56} rx={14} fill="url(#leather)" />
      <Line x1={26} y1={56} x2={94} y2={56} stroke="#4A443C" strokeWidth={1.6} />
    </Svg>
  );
}
