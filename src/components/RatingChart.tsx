import { useState } from 'react';
import type { CodeforcesRatingPoint } from '../types';

interface RatingChartProps {
  history: CodeforcesRatingPoint[];
}

export function cfRankColor(rank: string | undefined): string {
  const r = (rank || '').toLowerCase();
  if (r.includes('grandmaster')) return '#ef4444';
  if (r.includes('master')) return '#f59e0b';
  if (r.includes('candidate')) return '#a855f7';
  if (r.includes('expert')) return '#3b82f6';
  if (r.includes('specialist')) return '#06b6d4';
  if (r.includes('pupil')) return '#22c55e';
  if (r.includes('newbie')) return '#94a3b8';
  return '#94a3b8';
}

export function RatingChart({ history }: RatingChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!history.length) {
    return (
      <div className="h-36 flex items-center justify-center text-xs text-[var(--text-faint)] border border-dashed border-[var(--border)] rounded-lg">
        No rated Codeforces contests found yet.
      </div>
    );
  }

  const width = 620;
  const height = 180;
  const padL = 42;
  const padR = 14;
  const padT = 16;
  const padB = 24;

  const ratings = history.map((h) => h.newRating);
  const rawMin = Math.min(...ratings);
  const rawMax = Math.max(...ratings);
  const minR = Math.floor((rawMin - 120) / 100) * 100;
  const maxR = Math.ceil((rawMax + 120) / 100) * 100;
  const spanR = Math.max(200, maxR - minR);

  const x = (i: number) =>
    history.length === 1
      ? padL + (width - padL - padR) / 2
      : padL + (i / (history.length - 1)) * (width - padL - padR);
  const y = (r: number) => padT + ((maxR - r) / spanR) * (height - padT - padB);

  const pathD = history
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(p.newRating).toFixed(1)}`)
    .join(' ');

  const areaD = `${pathD} L ${x(history.length - 1).toFixed(1)} ${(height - padB).toFixed(1)} L ${x(0).toFixed(1)} ${(height - padB).toFixed(1)} Z`;

  const gridTicks: number[] = [];
  const step = spanR > 1000 ? 400 : 200;
  for (let t = Math.ceil(minR / step) * step; t <= maxR; t += step) {
    gridTicks.push(t);
  }

  const active = hoveredIdx !== null ? history[hoveredIdx] : history[history.length - 1];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-[var(--text)] truncate max-w-[340px]">
          {active.contestName}
        </span>
        <span className="tabular-nums font-mono text-[11px] text-[var(--text-muted)]">
          {active.date} · Rank #{active.rank} ·{' '}
          <strong className="text-[var(--cf)]">{active.newRating}</strong>{' '}
          <span className={active.newRating >= active.oldRating ? 'text-emerald-400' : 'text-rose-400'}>
            ({active.newRating >= active.oldRating ? '+' : ''}
            {active.newRating - active.oldRating})
          </span>
        </span>
      </div>
      <div className="w-full overflow-hidden">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44 select-none">
          <defs>
            <linearGradient id="cfAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--cf)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--cf)" stopOpacity="0.01" />
            </linearGradient>
          </defs>
          {gridTicks.map((t) => (
            <g key={t}>
              <line
                x1={padL}
                y1={y(t)}
                x2={width - padR}
                y2={y(t)}
                stroke="var(--border)"
                strokeDasharray="3 4"
              />
              <text
                x={padL - 8}
                y={y(t) + 3.5}
                textAnchor="end"
                fontSize="10"
                fill="var(--text-faint)"
                fontFamily="var(--font-mono)"
              >
                {t}
              </text>
            </g>
          ))}
          <path d={areaD} fill="url(#cfAreaGrad)" />
          <path d={pathD} fill="none" stroke="var(--cf)" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
          {history.map((pt, i) => {
            const isActive = hoveredIdx === i || (hoveredIdx === null && i === history.length - 1);
            return (
              <g key={`${pt.contestId}-${i}`}>
                <circle
                  cx={x(i)}
                  cy={y(pt.newRating)}
                  r={isActive ? 4.5 : 2.5}
                  fill={isActive ? 'var(--cf)' : 'var(--surface)'}
                  stroke="var(--cf)"
                  strokeWidth="1.8"
                  className="cursor-pointer transition-all"
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
              </g>
            );
          })}
          <text
            x={padL}
            y={height - 6}
            fontSize="10"
            fill="var(--text-faint)"
            fontFamily="var(--font-mono)"
          >
            {history[0].date}
          </text>
          <text
            x={width - padR}
            y={height - 6}
            textAnchor="end"
            fontSize="10"
            fill="var(--text-faint)"
            fontFamily="var(--font-mono)"
          >
            {history[history.length - 1].date}
          </text>
        </svg>
      </div>
    </div>
  );
}
