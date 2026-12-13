import React from 'react';
import { PLAYER_COLOR_META, type CasinoNumber, type PlayerColor } from '../../shared/types';

interface DieFaceProps {
  value: CasinoNumber;
  color?: PlayerColor | 'brass' | 'gold' | 'neutral';
  size?: number;
  className?: string;
}

const PIP_POSITIONS: Record<CasinoNumber, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 25],
    [72, 25],
    [28, 50],
    [72, 50],
    [28, 75],
    [72, 75],
  ],
};

export const DieFace: React.FC<DieFaceProps> = ({
  value,
  color = 'neutral',
  size = 32,
  className = '',
}) => {
  let fill = '#2A2825';
  let stroke = 'rgba(239, 233, 222, 0.18)';
  let pipFill = '#EFE9DE';

  if (color === 'gold' || color === 'brass') {
    fill = '#D4A24C';
    stroke = 'rgba(239, 233, 222, 0.28)';
    pipFill = '#141413';
  } else if (color !== 'neutral') {
    const meta = PLAYER_COLOR_META[color];
    fill = meta.hex;
    stroke = 'rgba(255, 255, 255, 0.22)';
    pipFill = meta.pipHex;
  }

  const pips = PIP_POSITIONS[value];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`die-svg ${className}`}
      aria-label={`Dé ${value}`}
    >
      <rect
        x="4"
        y="4"
        width="92"
        height="92"
        rx="18"
        fill={fill}
        stroke={stroke}
        strokeWidth="3.5"
      />
      {pips.map(([cx, cy], idx) => (
        <circle key={idx} cx={cx} cy={cy} r="9" fill={pipFill} />
      ))}
    </svg>
  );
};
