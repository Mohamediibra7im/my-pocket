import Svg, { Circle, G, Path } from 'react-native-svg';
import { accountColors } from '../theme';

// A pocket with a ring of the account colours peeking out: money, already split.
const ring = [
  { color: accountColors.family, share: 0.46 },
  { color: accountColors.daily, share: 0.15 },
  { color: accountColors.personal, share: 0.15 },
  { color: accountColors.savings, share: 0.15 },
  { color: accountColors.buffer, share: 0.09 },
];

export function Logo({
  size = 120,
  ink = '#F3ECE2',
  fill = '#2A2622',
}: {
  size?: number;
  ink?: string;
  fill?: string;
}) {
  const r = 26;
  const c = 2 * Math.PI * r;
  // Where each segment starts along the ring.
  const starts = ring.map((_, i) => ring.slice(0, i).reduce((sum, s) => sum + s.share, 0));
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      {/* Ring, behind the pocket */}
      <G transform="rotate(-90 60 44)">
        {ring.map((seg, i) => {
          const length = seg.share * c - 2.5;
          const offset = -starts[i] * c;
          return (
            <Circle
              key={seg.color}
              cx={60}
              cy={44}
              r={r}
              fill="none"
              stroke={seg.color}
              strokeWidth={10}
              strokeDasharray={`${length} ${c}`}
              strokeDashoffset={offset}
            />
          );
        })}
      </G>
      {/* Pocket */}
      <Path d="M22 50 H98 V78 C98 98 80 108 60 112 C40 108 22 98 22 78 Z" fill={fill} stroke={ink} strokeWidth={3} />
      {/* Stitching */}
      <Path
        d="M30 57 H90 V77 C90 93 76 101 60 104 C44 101 30 93 30 77 Z"
        fill="none"
        stroke={ink}
        strokeOpacity={0.45}
        strokeWidth={1.5}
        strokeDasharray="4 4"
      />
    </Svg>
  );
}
