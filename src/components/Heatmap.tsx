import { useMemo, useState } from 'react';

interface HeatmapProps {
  counts: Record<string, number>;
  weeks?: number;
  title?: string;
}

function toISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function heatColor(count: number): string {
  if (count <= 0) return 'var(--heat-0)';
  if (count === 1) return 'var(--heat-1)';
  if (count <= 3) return 'var(--heat-2)';
  if (count <= 5) return 'var(--heat-3)';
  return 'var(--heat-4)';
}

export function Heatmap({ counts, weeks = 26, title }: HeatmapProps) {
  const [hovered, setHovered] = useState<{ date: string; count: number } | null>(null);

  const { columns, monthLabels, activeDays, totalCount, currentStreak, maxStreak } = useMemo(() => {
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    // Align start to Sunday
    const startAligned = new Date(today);
    startAligned.setDate(today.getDate() - ((weeks - 1) * 7 + today.getDay()));

    const cols: { date: string; count: number; future: boolean }[][] = [];
    const months: { label: string; colIndex: number }[] = [];
    let lastMonth = -1;

    let active = 0;
    let total = 0;
    const cursor = new Date(startAligned);
    for (let w = 0; w < weeks; w++) {
      const col: { date: string; count: number; future: boolean }[] = [];
      for (let d = 0; d < 7; d++) {
        const iso = toISO(cursor);
        const future = cursor > today;
        const c = future ? 0 : counts[iso] || 0;
        if (!future && d === 0 && cursor.getMonth() !== lastMonth) {
          lastMonth = cursor.getMonth();
          months.push({
            label: cursor.toLocaleString('en-US', { month: 'short' }),
            colIndex: w,
          });
        }
        if (c > 0) {
          active += 1;
          total += c;
        }
        col.push({ date: iso, count: c, future });
        cursor.setDate(cursor.getDate() + 1);
      }
      cols.push(col);
    }

    // Compute streaks over all keys in counts
    const sorted = Object.entries(counts)
      .filter(([, c]) => c > 0)
      .map(([date]) => date)
      .sort();
    let best = 0;
    let run = 0;
    for (let i = 0; i < sorted.length; i++) {
      if (i === 0) {
        run = 1;
      } else {
        const prev = new Date(`${sorted[i - 1]}T12:00:00`);
        const cur = new Date(`${sorted[i]}T12:00:00`);
        const diff = Math.round((cur.getTime() - prev.getTime()) / 86400000);
        run = diff === 1 ? run + 1 : 1;
      }
      if (run > best) best = run;
    }

    const activeSet = new Set(sorted);
    const todayIso = toISO(today);
    const yest = new Date(today);
    yest.setDate(today.getDate() - 1);
    const yestIso = toISO(yest);
    let curr = 0;
    if (activeSet.has(todayIso) || activeSet.has(yestIso)) {
      const dt = new Date(`${activeSet.has(todayIso) ? todayIso : yestIso}T12:00:00`);
      while (activeSet.has(toISO(dt))) {
        curr += 1;
        dt.setDate(dt.getDate() - 1);
      }
    }

    return {
      columns: cols,
      monthLabels: months,
      activeDays: active,
      totalCount: total,
      currentStreak: curr,
      maxStreak: best,
    };
  }, [counts, weeks]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          {title && <h3 className="text-sm font-semibold">{title}</h3>}
          <span className="text-xs text-[var(--text-muted)] tabular-nums">
            {totalCount} actions · {activeDays} active days
          </span>
        </div>
        <div className="flex items-center gap-4 text-xs tabular-nums">
          <span className="text-[var(--text-muted)]">
            Streak <strong className="text-[var(--accent)] font-semibold">{currentStreak}d</strong>
          </span>
          <span className="text-[var(--text-muted)]">
            Best <strong className="text-[var(--text)] font-semibold">{maxStreak}d</strong>
          </span>
          {hovered && (
            <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[var(--surface-elevated)] border border-[var(--border)]">
              {hovered.date}: {hovered.count}
            </span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="inline-block min-w-max">
          <div className="flex gap-[3px] mb-1 pl-7 text-[10px] text-[var(--text-faint)] relative h-3.5">
            {monthLabels.map((m) => (
              <span
                key={`${m.label}-${m.colIndex}`}
                className="absolute"
                style={{ left: `${28 + m.colIndex * 14}px` }}
              >
                {m.label}
              </span>
            ))}
          </div>
          <div className="flex gap-1.5">
            <div className="flex flex-col justify-between text-[10px] text-[var(--text-faint)] py-[2px] w-5">
              <span></span>
              <span>Mon</span>
              <span></span>
              <span>Wed</span>
              <span></span>
              <span>Fri</span>
              <span></span>
            </div>
            <div className="flex gap-[3px]">
              {columns.map((col, wIdx) => (
                <div key={wIdx} className="flex flex-col gap-[3px]">
                  {col.map((cell) => (
                    <div
                      key={cell.date}
                      onMouseEnter={() => !cell.future && setHovered({ date: cell.date, count: cell.count })}
                      onMouseLeave={() => setHovered(null)}
                      title={cell.future ? '' : `${cell.date}: ${cell.count} activities`}
                      className="w-[11px] h-[11px] rounded-[2px] transition-transform hover:scale-125"
                      style={{
                        background: cell.future ? 'transparent' : heatColor(cell.count),
                        opacity: cell.future ? 0 : 1,
                      }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-1.5 text-[10px] text-[var(--text-faint)]">
        <span>Less</span>
        {[0, 1, 2, 4, 6].map((n) => (
          <span key={n} className="w-[10px] h-[10px] rounded-[2px]" style={{ background: heatColor(n) }} />
        ))}
        <span>More</span>
      </div>
    </div>
  );
}
