import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  Lecture,
  LectureState,
  LectureTimestamp,
  ModuleInfo,
  Platform,
  ProblemState,
  ProblemStatus,
  ReviewQuality,
} from '../types';
import { ProblemRow } from './ProblemRow';

interface LectureViewProps {
  lecture: Lecture;
  moduleInfo: ModuleInfo;
  totalLectures: number;
  lectureState?: LectureState;
  problemStates: Record<string, ProblemState>;
  onSelectLecture: (order: number) => void;
  onUpdateLecture: (order: number, patch: Partial<LectureState>) => Promise<void>;
  onProblemStatus: (id: string, status: ProblemStatus) => void;
  onProblemBookmark: (id: string, bookmarked: boolean) => void;
  onProblemNote: (id: string, note: string) => void;
  onProblemReview: (id: string, quality: ReviewQuality) => void;
}

function parseTimestamp(input: string): number | null {
  const parts = input.trim().split(':').map((x) => Number(x));
  if (parts.some((n) => Number.isNaN(n) || n < 0)) return null;
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

function formatSeconds(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function LectureView({
  lecture,
  moduleInfo,
  totalLectures,
  lectureState,
  problemStates,
  onSelectLecture,
  onUpdateLecture,
  onProblemStatus,
  onProblemBookmark,
  onProblemNote,
  onProblemReview,
}: LectureViewProps) {
  const watched = lectureState?.watched || false;
  const bookmarked = lectureState?.bookmarked || false;
  const timestamps = lectureState?.timestamps || [];
  const chapters = lecture.chapters || [];
  const totalTsCount = chapters.length + timestamps.length;

  const [startSec, setStartSec] = useState(0);
  const [rightTab, setRightTab] = useState<'notes' | 'timestamps'>('notes');
  const [notesDraft, setNotesDraft] = useState(lectureState?.notes || '');
  const [saveLabel, setSaveLabel] = useState<'saved' | 'saving' | 'dirty'>('saved');
  const loadedLectureRef = useRef<number>(lecture.order);
  const initialNoteRef = useRef<string>(lectureState?.notes || '');

  const [tsTime, setTsTime] = useState('');
  const [tsLabel, setTsLabel] = useState('');

  const [platformFilter, setPlatformFilter] = useState<'all' | Platform>('all');
  const [diffFilter, setDiffFilter] = useState<'all' | 'Easy' | 'Medium' | 'Hard'>('all');
  const [cfBand, setCfBand] = useState<'all' | '800-1000' | '1100-1300' | '1400-1600' | '1600+'>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | 'lecture' | 'practice'>('all');

  useEffect(() => {
    const incoming = lectureState?.notes || '';
    if (loadedLectureRef.current !== lecture.order) {
      loadedLectureRef.current = lecture.order;
      initialNoteRef.current = incoming;
      setStartSec(0);
      setNotesDraft(incoming);
      setSaveLabel('saved');
      setPlatformFilter('all');
      setDiffFilter('all');
      setCfBand('all');
      setRoleFilter('all');
      return;
    }
    // Accept remote updates from another device only when not actively editing
    if (saveLabel === 'saved' && incoming !== initialNoteRef.current && notesDraft === initialNoteRef.current) {
      initialNoteRef.current = incoming;
      setNotesDraft(incoming);
    }
  }, [lecture.order, lectureState?.notes]);

  // Debounced notes autosave
  useEffect(() => {
    if (loadedLectureRef.current !== lecture.order) return;
    if (notesDraft === initialNoteRef.current) {
      setSaveLabel('saved');
      return;
    }
    const targetOrder = lecture.order;
    const textToSave = notesDraft;
    setSaveLabel('dirty');
    const t = setTimeout(async () => {
      setSaveLabel('saving');
      await onUpdateLecture(targetOrder, { notes: textToSave });
      if (loadedLectureRef.current === targetOrder) {
        initialNoteRef.current = textToSave;
        setSaveLabel('saved');
      }
    }, 650);
    return () => clearTimeout(t);
  }, [notesDraft, lecture.order]);

  const filteredProblems = useMemo(() => {
    return lecture.problems.filter((p) => {
      if (platformFilter !== 'all' && p.platform !== platformFilter) return false;
      if (diffFilter !== 'all' && p.difficulty !== diffFilter) return false;
      if (roleFilter !== 'all' && p.role !== roleFilter) return false;
      if (cfBand !== 'all') {
        if (p.platform !== 'codeforces' || !p.rating) return false;
        if (cfBand === '800-1000' && p.rating > 1000) return false;
        if (cfBand === '1100-1300' && (p.rating < 1100 || p.rating > 1300)) return false;
        if (cfBand === '1400-1600' && (p.rating < 1400 || p.rating > 1600)) return false;
        if (cfBand === '1600+' && p.rating < 1600) return false;
      }
      return true;
    });
  }, [lecture.problems, platformFilter, diffFilter, cfBand, roleFilter]);

  const solvedInLecture = lecture.problems.filter((p) => {
    const s = problemStates[p.id]?.status;
    return s === 'solved' || s === 'revise';
  }).length;

  const handleAddTimestamp = async () => {
    const sec = parseTimestamp(tsTime);
    if (sec === null || !tsLabel.trim()) return;
    const next: LectureTimestamp[] = [
      ...timestamps,
      { id: String(Date.now()), seconds: sec, label: tsLabel.trim() },
    ].sort((a, b) => a.seconds - b.seconds);
    setTsTime('');
    setTsLabel('');
    await onUpdateLecture(lecture.order, { timestamps: next });
  };

  const handleRemoveTimestamp = async (id: string) => {
    await onUpdateLecture(lecture.order, {
      timestamps: timestamps.filter((t) => t.id !== id),
    });
  };

  const embedSrc = `https://www.youtube-nocookie.com/embed/${lecture.videoId}?rel=0&controls=1&fs=1&playsinline=1&modestbranding=1${
    startSec > 0 ? `&start=${startSec}&autoplay=1` : ''
  }`;

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
            <span className="font-mono px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] border border-[var(--border)]">
              Lecture {lecture.order}/{totalLectures}
            </span>
            <span>{moduleInfo.title}</span>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--text-faint)]">
              <Clock className="w-3 h-3" />
              {lecture.duration}
            </span>
            {lecture.isMeta && (
              <span className="uppercase text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/20">
                {lecture.metaType}
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight leading-snug">
            {lecture.shortTitle}
          </h1>
          <p className="text-sm text-[var(--text-muted)] max-w-3xl">{lecture.summary}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => onUpdateLecture(lecture.order, { watched: !watched })}
            className={`inline-flex items-center gap-1.5 text-xs font-medium px-3.5 py-2 rounded-lg border transition-colors cursor-pointer ${
              watched
                ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                : 'bg-[var(--surface)] border-[var(--border)] text-[var(--text)] hover:border-[var(--accent)]'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            {watched ? 'Watched' : 'Mark Watched'}
          </button>
          <button
            onClick={() => onUpdateLecture(lecture.order, { bookmarked: !bookmarked })}
            title={bookmarked ? 'Remove bookmark' : 'Bookmark lecture'}
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
              bookmarked
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                : 'bg-[var(--surface)] border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${bookmarked ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {/* Player + Notes Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 space-y-2.5">
          <div className="aspect-video w-full rounded-xl overflow-hidden border border-[var(--border)] bg-black shadow-sm">
            <iframe
              key={`${lecture.videoId}-${startSec}`}
              src={embedSrc}
              title={lecture.title}
              className="w-full h-full border-0"
              referrerPolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
              allowFullScreen
            />
          </div>

          {/* Prev / Next Navigation */}
          <div className="flex items-center justify-between gap-2">
            <button
              disabled={lecture.order <= 1}
              onClick={() => onSelectLecture(lecture.order - 1)}
              className="inline-flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-elevated)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>
            <span className="text-[11px] text-[var(--text-faint)] hidden sm:inline whitespace-nowrap">
              Use <kbd className="px-1 py-0.5 rounded border border-[var(--border)] font-mono text-[10px]">[</kbd> and{' '}
              <kbd className="px-1 py-0.5 rounded border border-[var(--border)] font-mono text-[10px]">]</kbd> to switch lectures
            </span>
            <button
              disabled={lecture.order >= totalLectures}
              onClick={() => onSelectLecture(lecture.order + 1)}
              className="inline-flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-elevated)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Notes & Timestamps Panel */}
        <div className="xl:col-span-4 surface-card rounded-xl flex flex-col overflow-hidden min-h-[300px] xl:max-h-[470px]">
          <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--border)]">
            <div className="flex gap-1">
              <button
                onClick={() => setRightTab('notes')}
                className={`text-xs px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  rightTab === 'notes'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-elevated)]'
                }`}
              >
                Notes
              </button>
              <button
                onClick={() => setRightTab('timestamps')}
                className={`text-xs px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  rightTab === 'timestamps'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-elevated)]'
                }`}
              >
                Timestamps ({totalTsCount})
              </button>
            </div>
            {rightTab === 'notes' && (
              <span className="text-[10px] font-mono text-[var(--text-faint)]">
                {saveLabel === 'saving' ? 'Saving...' : saveLabel === 'dirty' ? 'Editing' : 'Saved'}
              </span>
            )}
          </div>

          {rightTab === 'notes' ? (
            <textarea
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder={`Write key concepts, complexity notes, edge cases, or C++ snippets for Lecture ${lecture.order}...\n\nNotes auto-save locally to server/data/user-state.json.`}
              className="flex-1 w-full p-3.5 text-xs leading-relaxed font-mono bg-transparent text-[var(--text)] placeholder:text-[var(--text-faint)] focus:outline-none resize-none"
            />
          ) : (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-3 space-y-3">
                {chapters.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-faint)] px-1">
                      Video Chapters ({chapters.length})
                    </div>
                    {chapters.map((ch) => {
                      const active = startSec === ch.seconds && ch.seconds > 0;
                      return (
                        <button
                          key={`ch-${ch.seconds}`}
                          type="button"
                          onClick={() => setStartSec(ch.seconds)}
                          className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#ff4f00]/10 border-[#ff4f00]/40 text-[var(--text)]'
                              : 'bg-[var(--surface-elevated)]/60 hover:bg-[var(--surface-elevated)] border-[var(--border)] text-[var(--text)]'
                          }`}
                        >
                          <span className="font-mono text-[11px] font-medium text-[#ff4f00] shrink-0 w-12 tabular-nums">
                            {formatSeconds(ch.seconds)}
                          </span>
                          <span className="text-xs flex-1 truncate">{ch.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="space-y-1.5">
                  {(chapters.length > 0 || timestamps.length > 0) && (
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-faint)] px-1">
                      My Bookmarks ({timestamps.length})
                    </div>
                  )}
                  {timestamps.length === 0 && chapters.length === 0 ? (
                    <p className="text-xs text-[var(--text-faint)] py-8 text-center">
                      No official chapters published for this video. Save your own moments below (e.g. 12:30 — Dry run).
                    </p>
                  ) : timestamps.length === 0 ? (
                    <p className="text-[11px] text-[var(--text-faint)] px-1 py-1">
                      Add personal moments below.
                    </p>
                  ) : (
                    timestamps.map((ts) => (
                      <div
                        key={ts.id}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border)] group"
                      >
                        <button
                          onClick={() => setStartSec(ts.seconds)}
                          className="font-mono text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer shrink-0 w-12 text-left tabular-nums"
                        >
                          {formatSeconds(ts.seconds)}
                        </button>
                        <span className="text-xs text-[var(--text)] flex-1 truncate">{ts.label}</span>
                        <button
                          onClick={() => handleRemoveTimestamp(ts.id)}
                          className="opacity-0 group-hover:opacity-100 text-[var(--text-faint)] hover:text-rose-400 cursor-pointer transition-opacity"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
              <div className="p-2.5 border-t border-[var(--border)]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <input
                    value={tsTime}
                    onChange={(e) => setTsTime(e.target.value)}
                    placeholder="12:30"
                    className="w-16 shrink-0 font-mono text-[11px] px-2 py-1.5 rounded-md bg-[var(--surface-elevated)] border border-[var(--border)] focus:outline-none focus:border-[var(--accent)]"
                  />
                  <input
                    value={tsLabel}
                    onChange={(e) => setTsLabel(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddTimestamp()}
                    placeholder="Bookmark label..."
                    className="flex-1 min-w-0 text-xs px-2 py-1.5 rounded-md bg-[var(--surface-elevated)] border border-[var(--border)] focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    onClick={handleAddTimestamp}
                    aria-label="Add timestamp"
                    className="p-1.5 shrink-0 rounded-md bg-[var(--accent)] text-white hover:opacity-90 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Curated Post-Lecture Practice Problems */}
      <div className="space-y-3.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Practice Problems After Lecture {lecture.order}
            </h2>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              {(() => {
                const lc = lecture.problems.filter((p) => p.platform === 'leetcode').length;
                const cf = lecture.problems.filter((p) => p.platform === 'codeforces').length;
                const parts = [lc ? `${lc} LeetCode` : '', cf ? `${cf} Codeforces` : ''].filter(Boolean).join(' & ');
                return `${solvedInLecture}/${lecture.problems.length} completed · ${parts} curated`;
              })()}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'leetcode', 'codeforces'] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPlatformFilter(p)}
                className={`text-xs px-2.5 py-1 rounded-md border cursor-pointer transition-colors ${
                  platformFilter === p
                    ? p === 'leetcode'
                      ? 'bg-[var(--lc-soft)] text-[var(--lc)] border-[var(--lc)]/40 font-medium'
                      : p === 'codeforces'
                        ? 'bg-[var(--cf-soft)] text-[var(--cf)] border-[var(--cf)]/40 font-medium'
                        : 'bg-[var(--surface-elevated)] text-[var(--text)] border-[var(--text-faint)]/40 font-medium'
                    : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {p === 'all' ? 'All Platforms' : p === 'leetcode' ? 'LeetCode' : 'Codeforces'}
              </button>
            ))}

            <select
              value={diffFilter}
              onChange={(e) => setDiffFilter(e.target.value as any)}
              className="text-xs px-2 py-1 rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] focus:outline-none"
            >
              <option value="all">All Difficulty</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>

            <select
              value={cfBand}
              onChange={(e) => setCfBand(e.target.value as any)}
              className="text-xs px-2 py-1 rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] focus:outline-none"
            >
              <option value="all">CF Rating: All</option>
              <option value="800-1000">CF 800–1000</option>
              <option value="1100-1300">CF 1100–1300</option>
              <option value="1400-1600">CF 1400–1600</option>
              <option value="1600+">CF 1600+</option>
            </select>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as any)}
              className="text-xs px-2 py-1 rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] focus:outline-none"
            >
              <option value="all">All Roles</option>
              <option value="lecture">In Lecture</option>
              <option value="practice">Extra Practice</option>
            </select>
          </div>
        </div>

        <div className="space-y-2">
          {filteredProblems.length === 0 ? (
            <div className="surface-card rounded-lg py-8 text-center text-xs text-[var(--text-faint)]">
              No problems match the current filters for this lecture.
            </div>
          ) : (
            filteredProblems.map((prob) => (
              <ProblemRow
                key={prob.id}
                problem={prob}
                state={problemStates[prob.id]}
                onStatusChange={onProblemStatus}
                onBookmarkToggle={onProblemBookmark}
                onNoteSave={onProblemNote}
                onReview={onProblemReview}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
