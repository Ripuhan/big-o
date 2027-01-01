import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type {
  Curriculum,
  Platform,
  Problem,
  ProblemState,
  ProblemStatus,
  ReviewQuality,
} from '../types';
import { ProblemRow } from './ProblemRow';

interface IndexedProblem {
  problem: Problem;
  firstLecture: { order: number; shortTitle: string; moduleId: string };
}

interface ProblemBankProps {
  curriculum: Curriculum;
  indexedProblems: IndexedProblem[];
  problemStates: Record<string, ProblemState>;
  onStatusChange: (id: string, status: ProblemStatus) => void;
  onBookmarkToggle: (id: string, bookmarked: boolean) => void;
  onNoteSave: (id: string, note: string) => void;
  onReview: (id: string, quality: ReviewQuality) => void;
  onJumpToLecture: (order: number) => void;
}

export function ProblemBank({
  curriculum,
  indexedProblems,
  problemStates,
  onStatusChange,
  onBookmarkToggle,
  onNoteSave,
  onReview,
  onJumpToLecture,
}: ProblemBankProps) {
  const [search, setSearch] = useState('');
  const [platform, setPlatform] = useState<'all' | Platform>('all');
  const [difficulty, setDifficulty] = useState<'all' | 'Easy' | 'Medium' | 'Hard'>('all');
  const [cfBand, setCfBand] = useState<'all' | '800-1000' | '1100-1300' | '1400-1600' | '1600+'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ProblemStatus | 'bookmarked'>('all');
  const [moduleFilter, setModuleFilter] = useState<string>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | 'lecture' | 'practice'>('all');
  const [limit, setLimit] = useState(60);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return indexedProblems.filter(({ problem: p, firstLecture }) => {
      const ps = problemStates[p.id];
      const st = ps?.status || 'todo';
      if (platform !== 'all' && p.platform !== platform) return false;
      if (difficulty !== 'all' && p.difficulty !== difficulty) return false;
      if (roleFilter !== 'all' && p.role !== roleFilter) return false;
      if (moduleFilter !== 'all' && firstLecture.moduleId !== moduleFilter) return false;
      if (statusFilter === 'bookmarked' && !ps?.bookmarked) return false;
      if (statusFilter !== 'all' && statusFilter !== 'bookmarked' && st !== statusFilter) return false;
      if (cfBand !== 'all') {
        if (p.platform !== 'codeforces' || !p.rating) return false;
        if (cfBand === '800-1000' && p.rating > 1000) return false;
        if (cfBand === '1100-1300' && (p.rating < 1100 || p.rating > 1300)) return false;
        if (cfBand === '1400-1600' && (p.rating < 1400 || p.rating > 1600)) return false;
        if (cfBand === '1600+' && p.rating < 1600) return false;
      }
      if (q) {
        const hay = `${p.externalId} ${p.title} ${p.tags.join(' ')} ${p.note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [indexedProblems, problemStates, search, platform, difficulty, cfBand, statusFilter, moduleFilter, roleFilter]);

  const solvedCount = filtered.filter(({ problem }) => {
    const s = problemStates[problem.id]?.status;
    return s === 'solved' || s === 'revise';
  }).length;

  return (
    <div className="max-w-6xl mx-auto p-5 sm:p-7 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Problem Explorer</h1>
          <p className="text-xs text-[var(--text-muted)] tabular-nums mt-0.5">
            {filtered.length} matching problems ({solvedCount} solved) across 144 lectures ·{' '}
            {indexedProblems.length} unique total
          </p>
        </div>
        <button
          onClick={() => {
            setSearch('');
            setPlatform('all');
            setDifficulty('all');
            setCfBand('all');
            setStatusFilter('all');
            setModuleFilter('all');
            setRoleFilter('all');
          }}
          className="text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer self-start sm:self-auto"
        >
          Reset filters
        </button>
      </div>

      {/* Filter Bar */}
      <div className="surface-card rounded-xl p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--text-faint)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setLimit(60);
            }}
            placeholder="Search by problem name, ID (e.g. 1899C, 53), or tag (dp, two pointers, trees)..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--text)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value as any)}
            className="text-xs px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] focus:outline-none"
          >
            <option value="all">Platform: All</option>
            <option value="leetcode">LeetCode</option>
            <option value="codeforces">Codeforces</option>
          </select>

          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as any)}
            className="text-xs px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] focus:outline-none"
          >
            <option value="all">Difficulty: All</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>

          <select
            value={cfBand}
            onChange={(e) => setCfBand(e.target.value as any)}
            className="text-xs px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] focus:outline-none"
          >
            <option value="all">CF Rating: All</option>
            <option value="800-1000">800–1000</option>
            <option value="1100-1300">1100–1300</option>
            <option value="1400-1600">1400–1600</option>
            <option value="1600+">1600+</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="text-xs px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] focus:outline-none"
          >
            <option value="all">Status: All</option>
            <option value="todo">Todo</option>
            <option value="attempted">Attempted</option>
            <option value="solved">Solved</option>
            <option value="revise">Needs Revision</option>
            <option value="bookmarked">Bookmarked</option>
          </select>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as any)}
            className="text-xs px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] focus:outline-none"
          >
            <option value="all">Role: All</option>
            <option value="lecture">Solved in Lecture</option>
            <option value="practice">Follow-up Practice</option>
          </select>

          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            className="text-xs px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] focus:outline-none max-w-[230px]"
          >
            <option value="all">Module: All (17)</option>
            {curriculum.modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Results */}
      <div className="space-y-2">
        {filtered.slice(0, limit).map(({ problem, firstLecture }) => (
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
          />
        ))}
        {filtered.length === 0 && (
          <div className="surface-card rounded-xl py-12 text-center text-sm text-[var(--text-faint)]">
            No problems match those filters.
          </div>
        )}
        {filtered.length > limit && (
          <div className="flex justify-center pt-2">
            <button
              onClick={() => setLimit((n) => n + 60)}
              className="text-xs font-medium px-4 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-elevated)] cursor-pointer"
            >
              Show more ({filtered.length - limit} remaining)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
