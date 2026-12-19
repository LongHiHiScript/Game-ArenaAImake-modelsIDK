import { Sparkles } from 'lucide-react';
import { RARITY_COLORS, WEAPONS } from '../game/constants';
import type { RandomWheelState } from '../game/types';
import { WeaponIcon } from './WeaponIcon';

interface Props {
  wheel: RandomWheelState;
}

export function RandomWheel({ wheel }: Props) {
  const n = wheel.items.length;
  const sliceDeg = 360 / n;
  const t = Math.max(0, Math.min(1, wheel.elapsed / wheel.spinDuration));
  // Smooth dramatic ease-out landing squarely inside the winner slice under the top pointer (12 o'clock)
  const ease = 1 - Math.pow(1 - t, 3.6);
  const targetRot = 5 * 360 + (360 - (wheel.winnerIndex + 0.5) * sliceDeg);
  const rotDeg = ease * targetRot;

  const winnerDef = WEAPONS[wheel.winnerId];
  const winnerRarity = RARITY_COLORS[winnerDef.rarity];

  // Build SVG wedge paths
  const R = 104;
  const cx = 112;
  const cy = 112;
  const polar = (deg: number, r: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: cx + Math.cos(rad) * r, y: cy + Math.sin(rad) * r };
  };

  return (
    <div className="fixed inset-x-0 top-[76px] sm:top-[82px] z-20 flex flex-col items-center pointer-events-none select-none px-3">
      {/* Header label */}
      <div className="mb-2 px-4 py-1 bg-black/75 border border-amber-400/70 clip-skew-sm backdrop-blur-md shadow-[0_0_24px_rgba(255,176,32,0.45)] flex items-center gap-1.5">
        <Sparkles className="w-3.5 h-3.5 text-amber-300" />
        <span className="text-[11px] sm:text-xs font-extrabold tracking-[0.2em] text-amber-200 uppercase">
          VÒNG QUAY SÚNG NGẪU NHIÊN
        </span>
      </div>

      {/* Circular Glowing Fortune Wheel */}
      <div className="relative w-[196px] h-[196px] sm:w-[224px] sm:h-[224px]">
        {/* Outer glow halo */}
        <div
          className="absolute inset-0 rounded-full blur-xl opacity-55 transition-colors duration-300"
          style={{ background: wheel.done ? winnerRarity.glow : 'rgba(255, 165, 24, 0.5)' }}
        />

        {/* Top pointer arrow */}
        <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 drop-shadow-[0_3px_6px_rgba(0,0,0,0.9)]">
          <div className="w-0 h-0 border-l-[10px] border-r-[10px] border-t-[18px] border-l-transparent border-r-transparent border-t-amber-300" />
        </div>

        {/* Rotating SVG wheel */}
        <svg
          viewBox="0 0 224 224"
          className="relative z-10 w-full h-full drop-shadow-[0_10px_28px_rgba(0,0,0,0.75)]"
          style={{ transform: `rotate(${rotDeg}deg)` }}
        >
          {/* Outer metallic gold rim */}
          <circle cx={cx} cy={cy} r={109} fill="#18181b" stroke="#fbbf24" strokeWidth="4" />

          {wheel.items.map((wid, idx) => {
            const start = idx * sliceDeg;
            const end = start + sliceDeg;
            const p1 = polar(start, R);
            const p2 = polar(end, R);
            const largeArc = sliceDeg > 180 ? 1 : 0;
            const d = `M ${cx} ${cy} L ${p1.x} ${p1.y} A ${R} ${R} 0 ${largeArc} 1 ${p2.x} ${p2.y} Z`;
            const wDef = WEAPONS[wid];
            const col = RARITY_COLORS[wDef.rarity];
            const mid = start + sliceDeg * 0.5;
            const tp = polar(mid, R * 0.68);
            const isWin = wheel.done && idx === wheel.winnerIndex;

            return (
              <g key={`${wid}-${idx}`}>
                <path
                  d={d}
                  fill={isWin ? col.border : col.wheel}
                  fillOpacity={isWin ? 0.98 : idx % 2 === 0 ? 0.9 : 0.76}
                  stroke="#09090b"
                  strokeWidth="2"
                />
                <text
                  x={tp.x}
                  y={tp.y}
                  fill={isWin ? '#09090b' : '#ffffff'}
                  fontSize="12"
                  fontWeight="800"
                  fontFamily="Chakra Petch, sans-serif"
                  textAnchor="middle"
                  dominantBaseline="central"
                  transform={`rotate(${mid}, ${tp.x}, ${tp.y})`}
                >
                  {wDef.name}
                </text>
              </g>
            );
          })}

          {/* Rim decorative golden LED dots */}
          {Array.from({ length: 16 }).map((_, i) => {
            const dp = polar(i * 22.5, 108);
            return (
              <circle
                key={i}
                cx={dp.x}
                cy={dp.y}
                r="2.2"
                fill={i % 2 === 0 ? '#fef08a' : '#f97316'}
              />
            );
          })}

          {/* Center hub */}
          <circle cx={cx} cy={cy} r="22" fill="#18181b" stroke="#fbbf24" strokeWidth="3" />
          <text
            x={cx}
            y={cy}
            fill="#fde047"
            fontSize="11"
            fontWeight="800"
            fontFamily="Chakra Petch, sans-serif"
            textAnchor="middle"
            dominantBaseline="central"
          >
            FF
          </text>
        </svg>
      </div>

      {/* Celebratory result chip */}
      {wheel.done && (
        <div
          className="mt-2.5 animate-stamp px-5 py-1.5 bg-zinc-950/92 border-2 clip-skew-btn shadow-[0_10px_30px_rgba(0,0,0,0.8)] flex items-center gap-2.5"
          style={{ borderColor: winnerRarity.border }}
        >
          <WeaponIcon id={winnerDef.id} className="w-12 h-5 text-white" />
          <div className="leading-none">
            <div className="text-[9px] font-bold tracking-[0.2em] text-amber-300 uppercase">NHẬN ĐƯỢC</div>
            <div
              className="font-display text-2xl sm:text-3xl font-bold italic tracking-[0.08em] leading-none"
              style={{ color: winnerRarity.text }}
            >
              {winnerDef.name}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
