import { useMemo, useState } from 'react';
import { Bookmark, Calendar, CheckCircle2, RotateCcw } from 'lucide-react';
import type { Problem, ProblemState, ProblemStatus, ReviewQuality } from '../types';
import { ProblemRow } from './ProblemRow';

interface IndexedProblem {
  problem: Problem;
  firstLecture: { order: number; shortTitle: string; moduleId: string };
}

interface RevisionQueueProps {
  indexedProblems: IndexedProblem[];
  problemStates: Record<string, ProblemState>;
  onStatusChange: (id: string, status: ProblemStatus) => void;
  onBookmarkToggle: (id: string, bookmarked: boolean) => void;
  onNoteSave: (id: string, note: string) => void;
  onReview: (id: string, quality: ReviewQuality) => void;
  onJumpToLecture: (order: number) => void;
}

export function RevisionQueue({
  indexedProblems,
  problemStates,
  onStatusChange,
  onBookmarkToggle,
  onNoteSave,
  onReview,
  onJumpToLecture,
}: RevisionQueueProps) {
  const [bucket, setBucket] = useState<'due' | 'upcoming' | 'mastered' | 'bookmarked'>('due');
  const todayISO = new Date().toISOString().slice(0, 10);

  const lists = useMemo(() => {
    const due: IndexedProblem[] = [];
    const upcoming: IndexedProblem[] = [];
    const mastered: IndexedProblem[] = [];
    const bookmarked: IndexedProblem[] = [];

    for (const item of indexedProblems) {
      const ps = problemStates[item.problem.id];
      if (!ps) continue;
      if (ps.bookmarked) bookmarked.push(item);

      const isTracked = ps.status === 'solved' || ps.status === 'revise';
      if (!isTracked) continue;

      const dueAt = ps.revision?.dueAt;
      if (ps.status === 'revise' || (dueAt && dueAt <= todayISO)) {
        due.push(item);
      } else if (ps.revision?.reps >= 3 && (ps.revision?.interval || 0) >= 14) {
        mastered.push(item);
      } else if (dueAt && dueAt > todayISO) {
        upcoming.push(item);
      }
    }

    upcoming.sort((a, b) =>
      (problemStates[a.problem.id]?.revision?.dueAt || '').localeCompare(
        problemStates[b.problem.id]?.revision?.dueAt || '',
      ),
    );
    return { due, upcoming, mastered, bookmarked };
  }, [indexedProblems, problemStates, todayISO]);

  const activeList = lists[bucket];

  return (
    <div className="max-w-5xl mx-auto p-5 sm:p-7 space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Revision Queue (SM-2)</h1>
        <p className="text-xs text-[var(--text-muted)] mt-0.5 max-w-2xl">
          Every solved problem automatically enters spaced repetition (first review in 3 days). Rate your recall to schedule the next interval — Again resets to 1d, Hard increases slightly, Good multiplies by ease factor, Easy boosts interval faster.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {([
          { id: 'due', label: 'Due Now', count: lists.due.length, icon: RotateCcw, color: 'text-[var(--rev)]' },
          { id: 'upcoming', label: 'Upcoming', count: lists.upcoming.length, icon: Calendar, color: 'text-[var(--cf)]' },
          { id: 'mastered', label: 'Mastered', count: lists.mastered.length, icon: CheckCircle2, color: 'text-[var(--accent)]' },
          { id: 'bookmarked', label: 'Bookmarked', count: lists.bookmarked.length, icon: Bookmark, color: 'text-amber-400' },
        ] as const).map((card) => {
          const Icon = card.icon;
          const active = bucket === card.id;
          return (
            <button
              key={card.id}
              onClick={() => setBucket(card.id)}
              className={`p-4 rounded-xl text-left border transition-colors cursor-pointer space-y-1.5 ${
                active
                  ? 'bg-[var(--surface)] border-[var(--accent)]'
                  : 'bg-[var(--surface)] border-[var(--border)] hover:border-[var(--text-faint)]/60'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>{card.label}</span>
                <Icon className={`w-4 h-4 ${card.color}`} />
              </div>
              <div className="text-2xl font-semibold tabular-nums">{card.count}</div>
            </button>
          );
        })}
      </div>

      <div className="space-y-2.5">
        {activeList.length === 0 ? (
          <div className="surface-card rounded-xl py-12 text-center space-y-1">
            <p className="text-sm font-medium text-[var(--text)]">
              {bucket === 'due'
                ? 'All caught up!'
                : bucket === 'bookmarked'
                  ? 'No bookmarked problems yet'
                  : bucket === 'mastered'
                    ? 'No mastered problems yet'
                    : 'No upcoming reviews scheduled'}
            </p>
            <p className="text-xs text-[var(--text-faint)]">
              {bucket === 'due'
                ? 'Solve problems or mark them "revise" to build your spaced-repetition queue.'
                : 'Problems you solve are automatically scheduled for revision.'}
            </p>
          </div>
        ) : (
          activeList.map(({ problem, firstLecture }) => (
            <ProblemRow
              key={problem.id}
              problem={problem}
              state={problemStates[problem.id]}
              lectureRef={{ order: firstLecture.order, shortTitle: firstLecture.shortTitle }}
              onStatusChange={onStatusChange}
              onBookmarkToggle={onBookmarkToggle}
              onNoteSave={onNoteSave}
              onReview={onReview}
              onJumpToLecture={onJumpToLecture}
              showRevisionControls={bucket === 'due' || bucket === 'upcoming'}
            />
          ))
        )}
      </div>
    </div>
  );
}
