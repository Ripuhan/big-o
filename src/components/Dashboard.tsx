import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Flame,
  Play,
  RefreshCw,
  RotateCcw,
  Target,
} from 'lucide-react';
import type { AppTab, Curriculum, Problem, UserState } from '../types';
import { Heatmap } from './Heatmap';
import { cfRankColor } from './RatingChart';

interface DashboardProps {
  curriculum: Curriculum;
  state: UserState;
  uniqueProblems: Problem[];
  syncing: boolean;
  onSyncNow: () => void;
  onSelectLecture: (order: number) => void;
  onNavigate: (tab: AppTab) => void;
}

export function Dashboard({
  curriculum,
  state,
  uniqueProblems,
  syncing,
  onSyncNow,
  onSelectLecture,
  onNavigate,
}: DashboardProps) {
  const [heatSource, setHeatSource] = useState<'combined' | 'local' | 'leetcode' | 'codeforces'>('combined');

  const todayISO = new Date().toISOString().slice(0, 10);

  const stats = useMemo(() => {
    const watched = curriculum.lectures.filter((l) => state.lectures[String(l.order)]?.watched).length;
    const totalSec = curriculum.lectures.reduce((s, l) => s + l.durationSeconds, 0);
    const watchedSec = curriculum.lectures
      .filter((l) => state.lectures[String(l.order)]?.watched)
      .reduce((s, l) => s + l.durationSeconds, 0);

    let solved = 0;
    let lcSolved = 0;
    let cfSolved = 0;
    let dueCount = 0;

    for (const p of uniqueProblems) {
      const ps = state.problems[p.id];
      if (!ps) continue;
      if (ps.status === 'solved' || ps.status === 'revise') {
        solved += 1;
        if (p.platform === 'leetcode') lcSolved += 1;
        else cfSolved += 1;
        if (ps.revision?.dueAt && ps.revision.dueAt <= todayISO) {
          dueCount += 1;
        }
      }
    }

    const totalLc = uniqueProblems.filter((p) => p.platform === 'leetcode').length;
    const totalCf = uniqueProblems.filter((p) => p.platform === 'codeforces').length;

    const nextLecture =
      curriculum.lectures.find((l) => !state.lectures[String(l.order)]?.watched) ||
      curriculum.lectures[curriculum.lectures.length - 1];

    const todayAct = state.activity[todayISO] || { lectures: 0, problems: 0, reviews: 0 };
    const todayTotal = todayAct.lectures + todayAct.problems + todayAct.reviews;

    return {
      watched,
      totalLectures: curriculum.lectures.length,
      watchedHours: (watchedSec / 3600).toFixed(1),
      totalHours: (totalSec / 3600).toFixed(0),
      solved,
      totalUnique: uniqueProblems.length,
      lcSolved,
      totalLc,
      cfSolved,
      totalCf,
      dueCount,
      nextLecture,
      todayTotal,
    };
  }, [curriculum.lectures, state, uniqueProblems, todayISO]);

  const heatmapCounts = useMemo(() => {
    const out: Record<string, number> = {};
    const addLocal = () => {
      for (const [d, a] of Object.entries(state.activity)) {
        const sum = (a.lectures || 0) + (a.problems || 0) + (a.reviews || 0);
        if (sum > 0) out[d] = (out[d] || 0) + sum;
      }
    };
    const addLc = () => {
      for (const [d, c] of Object.entries(state.sync.leetcode?.calendar || {})) {
        out[d] = (out[d] || 0) + c;
      }
    };
    const addCf = () => {
      for (const [d, c] of Object.entries(state.sync.codeforces?.calendar || {})) {
        out[d] = (out[d] || 0) + c;
      }
    };
    if (heatSource === 'local') addLocal();
    else if (heatSource === 'leetcode') addLc();
    else if (heatSource === 'codeforces') addCf();
    else {
      addLocal();
      addLc();
      addCf();
    }
    return out;
  }, [heatSource, state.activity, state.sync]);

  const currentStreak = useMemo(() => {
    const days = Object.entries(heatmapCounts)
      .filter(([, c]) => c > 0)
      .map(([d]) => d);
    const set = new Set(days);
    const dt = new Date();
    dt.setHours(12, 0, 0, 0);
    const iso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (!set.has(iso(dt))) {
      dt.setDate(dt.getDate() - 1);
      if (!set.has(iso(dt))) return 0;
    }
    let streak = 0;
    while (set.has(iso(dt))) {
      streak += 1;
      dt.setDate(dt.getDate() - 1);
    }
    return streak;
  }, [heatmapCounts]);

  const lcSnap = state.sync.leetcode;
  const cfSnap = state.sync.codeforces;

  return (
    <div className="max-w-6xl mx-auto p-5 sm:p-7 space-y-6">
      {/* Hero Continue Card */}
      <div className="surface-card rounded-xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center gap-6">
        <button
          onClick={() => onSelectLecture(stats.nextLecture.order)}
          className="relative group shrink-0 w-full md:w-64 aspect-video rounded-lg overflow-hidden border border-[var(--border)] bg-black cursor-pointer"
        >
          <img
            src={`https://i.ytimg.com/vi/${stats.nextLecture.videoId}/mqdefault.jpg`}
            alt={stats.nextLecture.shortTitle}
            className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform duration-300"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent flex items-center justify-center">
            <div className="w-11 h-11 rounded-full bg-[var(--accent)] text-white flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
              <Play className="w-5 h-5 fill-current ml-0.5" />
            </div>
          </div>
          <span className="absolute bottom-2 right-2 font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/80 text-white">
            {stats.nextLecture.duration}
          </span>
        </button>

        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-[var(--accent)]">
            <span>Up Next · Lecture {stats.nextLecture.order} of {stats.totalLectures}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight leading-snug">
            {stats.nextLecture.shortTitle}
          </h1>
          <p className="text-sm text-[var(--text-muted)] line-clamp-2 max-w-2xl">
            {stats.nextLecture.summary}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              onClick={() => onSelectLecture(stats.nextLecture.order)}
              className="inline-flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-lg bg-[var(--accent)] text-white hover:opacity-90 transition-opacity cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Watch Lecture
            </button>
            <span className="text-xs text-[var(--text-muted)] tabular-nums">
              {(() => {
                const lc = stats.nextLecture.problems.filter((p) => p.platform === 'leetcode').length;
                const cf = stats.nextLecture.problems.filter((p) => p.platform === 'codeforces').length;
                return [lc ? `${lc} LeetCode` : '', cf ? `${cf} Codeforces` : ''].filter(Boolean).join(' · ') + ' problems ready';
              })()}
            </span>
          </div>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="surface-card rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Lectures Watched</span>
            <BookOpen className="w-4 h-4 text-[var(--accent)]" />
          </div>
          <div className="text-2xl font-semibold tabular-nums">
            {stats.watched}
            <span className="text-sm font-normal text-[var(--text-faint)]"> / {stats.totalLectures}</span>
          </div>
          <div className="text-[11px] text-[var(--text-faint)] tabular-nums">
            {stats.watchedHours}h of {stats.totalHours}h watched
          </div>
        </div>

        <div className="surface-card rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Sheet Solved</span>
            <CheckCircle2 className="w-4 h-4 text-[var(--accent)]" />
          </div>
          <div className="text-2xl font-semibold tabular-nums">
            {stats.solved}
            <span className="text-sm font-normal text-[var(--text-faint)]"> / {stats.totalUnique}</span>
          </div>
          <div className="text-[11px] text-[var(--text-faint)] tabular-nums">
            <span className="text-[var(--lc)]">LC {stats.lcSolved}/{stats.totalLc}</span> ·{' '}
            <span className="text-[var(--cf)]">CF {stats.cfSolved}/{stats.totalCf}</span>
          </div>
        </div>

        <button
          onClick={() => onNavigate('revision')}
          className="surface-card rounded-xl p-4 space-y-2 text-left hover:border-[var(--rev)]/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Revisions Due</span>
            <RotateCcw className="w-4 h-4 text-[var(--rev)]" />
          </div>
          <div className="text-2xl font-semibold tabular-nums">
            {stats.dueCount}
            <span className="text-sm font-normal text-[var(--text-faint)]"> today</span>
          </div>
          <div className="text-[11px] text-[var(--rev)] inline-flex items-center gap-1">
            Open SM-2 Queue <ArrowRight className="w-3 h-3" />
          </div>
        </button>

        <div className="surface-card rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Streak & Daily Goal</span>
            <Flame className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-semibold tabular-nums">
            {currentStreak}
            <span className="text-sm font-normal text-[var(--text-faint)]"> days</span>
          </div>
          <div className="text-[11px] text-[var(--text-faint)] tabular-nums flex items-center gap-1.5">
            <Target className="w-3 h-3" />
            Today: {stats.todayTotal}/{state.dailyGoal} actions
          </div>
        </div>
      </div>

      {/* Connected Profiles */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* LeetCode Card */}
        <div className="surface-card rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-[var(--lc-soft)] text-[var(--lc)] font-mono text-xs font-bold flex items-center justify-center">
                LC
              </span>
              <div>
                <h2 className="text-sm font-semibold">LeetCode Tracker</h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {lcSnap ? `@${lcSnap.username}` : 'Not linked yet'}
                </p>
              </div>
            </div>
            <button
              onClick={() => (lcSnap ? onSyncNow() : onNavigate('sync'))}
              disabled={syncing && Boolean(lcSnap)}
              className="text-xs px-2.5 py-1.5 rounded-md border border-[var(--border)] hover:bg-[var(--surface-elevated)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {lcSnap ? (
                <>
                  <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
                  Sync
                </>
              ) : (
                'Connect'
              )}
            </button>
          </div>

          {lcSnap ? (
            <div className="space-y-3">
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2 rounded-lg bg-[var(--surface-elevated)]">
                  <div className="text-base font-semibold tabular-nums">{lcSnap.solved.all}</div>
                  <div className="text-[10px] text-[var(--text-faint)]">Total</div>
                </div>
                <div className="p-2 rounded-lg bg-[var(--surface-elevated)]">
                  <div className="text-base font-semibold tabular-nums text-emerald-500">{lcSnap.solved.easy}</div>
                  <div className="text-[10px] text-[var(--text-faint)]">Easy</div>
                </div>
                <div className="p-2 rounded-lg bg-[var(--surface-elevated)]">
                  <div className="text-base font-semibold tabular-nums text-amber-500">{lcSnap.solved.medium}</div>
                  <div className="text-[10px] text-[var(--text-faint)]">Med</div>
                </div>
                <div className="p-2 rounded-lg bg-[var(--surface-elevated)]">
                  <div className="text-base font-semibold tabular-nums text-rose-500">{lcSnap.solved.hard}</div>
                  <div className="text-[10px] text-[var(--text-faint)]">Hard</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)] tabular-nums">
                <span>
                  Rank #{lcSnap.ranking?.toLocaleString() ?? '—'} · Streak {lcSnap.streaks.currentStreak}d
                </span>
                {lcSnap.contest && (
                  <span className="text-[var(--lc)] font-mono">
                    Contest {lcSnap.contest.rating}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              Connect your LeetCode username to track solved counts, contest rating, daily streak, and automatically check off recently accepted lecture problems.
            </p>
          )}
        </div>

        {/* Codeforces Card */}
        <div className="surface-card rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-[var(--cf-soft)] text-[var(--cf)] font-mono text-xs font-bold flex items-center justify-center">
                CF
              </span>
              <div>
                <h2 className="text-sm font-semibold">Codeforces Tracker</h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {cfSnap ? (
                    <span className="capitalize" style={{ color: cfRankColor(cfSnap.rank) }}>
                      {cfSnap.handle} · {cfSnap.rank}
                    </span>
                  ) : (
                    'Not linked yet'
                  )}
                </p>
              </div>
            </div>
            <button
              onClick={() => (cfSnap ? onSyncNow() : onNavigate('sync'))}
              disabled={syncing && Boolean(cfSnap)}
              className="text-xs px-2.5 py-1.5 rounded-md border border-[var(--border)] hover:bg-[var(--surface-elevated)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {cfSnap ? (
                <>
                  <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
                  Sync
                </>
              ) : (
                'Connect'
              )}
            </button>
          </div>

          {cfSnap ? (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-lg bg-[var(--surface-elevated)]">
                  <div className="text-base font-semibold tabular-nums" style={{ color: cfRankColor(cfSnap.rank) }}>
                    {cfSnap.rating ?? '—'}
                  </div>
                  <div className="text-[10px] text-[var(--text-faint)]">Rating</div>
                </div>
                <div className="p-2 rounded-lg bg-[var(--surface-elevated)]">
                  <div className="text-base font-semibold tabular-nums">{cfSnap.maxRating ?? '—'}</div>
                  <div className="text-[10px] text-[var(--text-faint)]">Max Rating</div>
                </div>
                <div className="p-2 rounded-lg bg-[var(--surface-elevated)]">
                  <div className="text-base font-semibold tabular-nums">{cfSnap.totalSolved}</div>
                  <div className="text-[10px] text-[var(--text-faint)]">Solved</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)] tabular-nums">
                <span>
                  {cfSnap.curriculumMatchedSolved} matched in course sheet
                </span>
                <span className="font-mono text-[var(--cf)]">{cfSnap.contestsAttended} contests</span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              Connect your Codeforces handle to pull your full submission history, rating graph, rank, and automatically mark every solved course problem.
            </p>
          )}
        </div>
      </div>

      {/* Activity Heatmap */}
      <div className="surface-card rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Consistency Heatmap</h2>
          <div className="flex items-center gap-1 bg-[var(--surface-elevated)] p-0.5 rounded-lg border border-[var(--border)]">
            {([
              { id: 'combined', label: 'Combined' },
              { id: 'local', label: 'Local' },
              { id: 'leetcode', label: 'LeetCode' },
              { id: 'codeforces', label: 'Codeforces' },
            ] as const).map((src) => (
              <button
                key={src.id}
                onClick={() => setHeatSource(src.id)}
                className={`text-[11px] px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  heatSource === src.id
                    ? 'bg-[var(--surface)] text-[var(--text)] font-medium shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {src.label}
              </button>
            ))}
          </div>
        </div>
        <Heatmap counts={heatmapCounts} weeks={26} />
      </div>

      {/* Module Progress Breakdown */}
      <div className="surface-card rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Curriculum Modules (17)</h2>
          <span className="text-xs text-[var(--text-muted)] tabular-nums">
            144 ordered lectures
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {curriculum.modules.map((mod) => {
            const lecs = curriculum.lectures.filter((l) => l.moduleId === mod.id);
            const watched = lecs.filter((l) => state.lectures[String(l.order)]?.watched).length;
            const modProbs = Array.from(new Map(lecs.flatMap((l) => l.problems.map((p) => [p.id, p]))).values());
            const solved = modProbs.filter((p) => {
              const s = state.problems[p.id]?.status;
              return s === 'solved' || s === 'revise';
            }).length;
            const pct = Math.round((watched / lecs.length) * 100);

            return (
              <button
                key={mod.id}
                onClick={() => onSelectLecture(mod.range[0])}
                className="text-left p-3.5 rounded-lg bg-[var(--surface-elevated)]/60 hover:bg-[var(--surface-elevated)] border border-[var(--border)] transition-colors cursor-pointer space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--text)] leading-snug">{mod.title}</span>
                  <span className="font-mono text-[10px] text-[var(--text-faint)] shrink-0">
                    L{mod.range[0]}–{mod.range[1]}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[var(--surface)] overflow-hidden">
                  <div className="h-full bg-[var(--accent)] rounded-full transition-all" style={{ width: `${pct}%` }} />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] font-mono tabular-nums">
                  <span>{watched}/{lecs.length} videos</span>
                  <span>{solved}/{modProbs.length} Qs</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
