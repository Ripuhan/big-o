import { useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  MessageSquare,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { Problem, ProblemState, ProblemStatus, ReviewQuality } from '../types';

interface ProblemRowProps {
  problem: Problem;
  state?: ProblemState;
  lectureRef?: { order: number; shortTitle: string };
  onStatusChange: (id: string, status: ProblemStatus) => void;
  onBookmarkToggle: (id: string, bookmarked: boolean) => void;
  onNoteSave: (id: string, note: string) => void;
  onReview?: (id: string, quality: ReviewQuality) => void;
  onJumpToLecture?: (order: number) => void;
  showRevisionControls?: boolean;
}

const STATUS_CYCLE: Record<ProblemStatus, ProblemStatus> = {
  todo: 'attempted',
  attempted: 'solved',
  solved: 'revise',
  revise: 'todo',
};

function difficultyClasses(diff: Problem['difficulty']): string {
  if (diff === 'Easy') return 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20';
  if (diff === 'Medium') return 'text-amber-500 bg-amber-500/10 border-amber-500/20';
  return 'text-rose-500 bg-rose-500/10 border-rose-500/20';
}

function cfRatingColor(rating: number | null): string {
  if (!rating) return 'text-[var(--text-muted)]';
  if (rating <= 1000) return 'text-emerald-500';
  if (rating <= 1300) return 'text-cyan-400';
  if (rating <= 1500) return 'text-sky-400';
  if (rating <= 1800) return 'text-violet-400';
  return 'text-amber-400';
}

export function ProblemRow({
  problem,
  state,
  lectureRef,
  onStatusChange,
  onBookmarkToggle,
  onNoteSave,
  onReview,
  onJumpToLecture,
  showRevisionControls = false,
}: ProblemRowProps) {
  const status: ProblemStatus = state?.status || 'todo';
  const bookmarked = state?.bookmarked || false;
  const [expanded, setExpanded] = useState(false);
  const [draftNote, setDraftNote] = useState(state?.note || '');

  const isDue =
    state?.revision?.dueAt &&
    state.revision.dueAt <= new Date().toISOString().slice(0, 10) &&
    (status === 'solved' || status === 'revise');

  const statusIcon = () => {
    if (status === 'solved') return <CheckCircle2 className="w-[18px] h-[18px] text-[var(--accent)]" />;
    if (status === 'revise') return <RotateCcw className="w-[17px] h-[17px] text-[var(--rev)]" />;
    if (status === 'attempted') return <Clock className="w-[17px] h-[17px] text-amber-500" />;
    return <Circle className="w-[18px] h-[18px] text-[var(--text-faint)] hover:text-[var(--text-muted)]" />;
  };

  return (
    <div
      className={`rounded-lg border transition-colors ${
        status === 'solved'
          ? 'border-[var(--border)] bg-[var(--surface)]/70'
          : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--text-faint)]/50'
      }`}
    >
      <div className="flex items-start sm:items-center gap-3 px-3.5 py-2.5">
        <button
          onClick={() => onStatusChange(problem.id, STATUS_CYCLE[status])}
          title={`Status: ${status} (click to cycle)`}
          className="mt-0.5 sm:mt-0 shrink-0 cursor-pointer transition-transform active:scale-90"
        >
          {statusIcon()}
        </button>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`font-mono text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded border ${
                problem.platform === 'leetcode'
                  ? 'text-[var(--lc)] bg-[var(--lc-soft)] border-[var(--lc)]/25'
                  : 'text-[var(--cf)] bg-[var(--cf-soft)] border-[var(--cf)]/25'
              }`}
            >
              {problem.platform === 'leetcode' ? `LC #${problem.externalId}` : `CF ${problem.externalId}`}
            </span>

            <a
              href={problem.url}
              target="_blank"
              rel="noreferrer"
              className={`text-sm font-medium hover:underline inline-flex items-center gap-1 ${
                status === 'solved' ? 'text-[var(--text)]/90' : 'text-[var(--text)]'
              }`}
            >
              <span className="truncate max-w-[260px] sm:max-w-[360px]">{problem.title}</span>
              <ExternalLink className="w-3 h-3 opacity-50 shrink-0" />
            </a>

            {problem.role === 'lecture' && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)]">
                In Lecture
              </span>
            )}

            {(state?.source === 'leetcode' || state?.source === 'codeforces') && status === 'solved' && (
              <span
                className="text-[10px] font-medium px-1.5 py-0.5 rounded border border-[var(--border)] text-[var(--text-muted)] inline-flex items-center gap-1"
                title={`Auto-detected from your ${state.source} profile`}
              >
                <Sparkles className="w-2.5 h-2.5 text-[var(--accent)]" />
                Synced
              </span>
            )}

            {isDue && !showRevisionControls && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--rev-soft)] text-[var(--rev)]">
                Due
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
            <span className="truncate">{problem.note}</span>
            {lectureRef && onJumpToLecture && (
              <button
                onClick={() => onJumpToLecture(lectureRef.order)}
                className="text-[var(--cf)] hover:underline cursor-pointer shrink-0 font-mono text-[10px]"
              >
                L{lectureRef.order}: {lectureRef.shortTitle}
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className={`text-[11px] font-medium px-2 py-0.5 rounded border tabular-nums ${difficultyClasses(problem.difficulty)}`}>
            {problem.difficulty}
          </span>

          {problem.platform === 'codeforces' && problem.rating && (
            <span className={`font-mono text-[11px] font-semibold tabular-nums w-10 text-right ${cfRatingColor(problem.rating)}`}>
              {problem.rating}
            </span>
          )}

          <button
            onClick={() => {
              setDraftNote(state?.note || '');
              setExpanded((v) => !v);
            }}
            title="Notes & review"
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              state?.note || expanded
                ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                : 'text-[var(--text-faint)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)]'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => onBookmarkToggle(problem.id, !bookmarked)}
            title={bookmarked ? 'Remove bookmark' : 'Bookmark problem'}
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              bookmarked
                ? 'text-amber-400 bg-amber-500/10'
                : 'text-[var(--text-faint)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)]'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${bookmarked ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {(showRevisionControls || expanded) && (
        <div className="px-3.5 pb-3 pt-2 border-t border-[var(--border)] bg-[var(--surface-elevated)]/40 rounded-b-lg space-y-2.5">
          {expanded && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {problem.tags.map((t) => (
                    <span
                      key={t}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]"
                    >
                      {t}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  {(['todo', 'attempted', 'solved', 'revise'] as ProblemStatus[]).map((s) => (
                    <button
                      key={s}
                      onClick={() => onStatusChange(problem.id, s)}
                      className={`text-[10px] capitalize px-2 py-0.5 rounded border cursor-pointer transition-colors ${
                        status === s
                          ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--accent)] font-medium'
                          : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="Key insight, time complexity, or mistake to remember..."
                  className="flex-1 text-xs px-2.5 py-1.5 rounded-md bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--accent)]"
                />
                <button
                  onClick={() => onNoteSave(problem.id, draftNote)}
                  className="text-xs font-medium px-3 py-1.5 rounded-md bg-[var(--accent)] text-white hover:opacity-90 cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          )}

          {onReview && (showRevisionControls || expanded) && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                Spaced repetition:{' '}
                {state?.revision?.dueAt ? (
                  <>
                    next <strong className="text-[var(--text)]">{state.revision.dueAt}</strong> · interval{' '}
                    {state.revision.interval}d · reps {state.revision.reps}
                  </>
                ) : (
                  'unscheduled'
                )}
              </span>
              <div className="flex items-center gap-1.5">
                {([
                  { q: 'again', label: 'Again (1d)', cls: 'text-rose-400 border-rose-500/30 hover:bg-rose-500/10' },
                  { q: 'hard', label: 'Hard', cls: 'text-amber-400 border-amber-500/30 hover:bg-amber-500/10' },
                  { q: 'good', label: 'Good', cls: 'text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10' },
                  { q: 'easy', label: 'Easy', cls: 'text-sky-400 border-sky-500/30 hover:bg-sky-500/10' },
                ] as { q: ReviewQuality; label: string; cls: string }[]).map((btn) => (
                  <button
                    key={btn.q}
                    onClick={() => onReview(problem.id, btn.q)}
                    className={`text-[11px] font-medium px-2.5 py-1 rounded-md border bg-[var(--surface)] cursor-pointer transition-colors ${btn.cls}`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
