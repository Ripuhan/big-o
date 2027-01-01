import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Play,
  Search,
  X,
} from 'lucide-react';
import type { Curriculum, UserState } from '../types';

interface SidebarProps {
  curriculum: Curriculum;
  state: UserState;
  selectedLecture: number;
  activeTab: string;
  onSelectLecture: (order: number) => void;
  openMobile: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  curriculum,
  state,
  selectedLecture,
  activeTab,
  onSelectLecture,
  openMobile,
  onCloseMobile,
}: SidebarProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'unwatched' | 'bookmarked'>('all');
  const [expandedModules, setExpandedModules] = useState<Set<string>>(() => {
    const activeLec = curriculum.lectures.find((l) => l.order === selectedLecture);
    return new Set([activeLec?.moduleId || curriculum.modules[0]?.id]);
  });
  const activeItemRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const lec = curriculum.lectures.find((l) => l.order === selectedLecture);
    if (lec && !expandedModules.has(lec.moduleId)) {
      setExpandedModules((prev) => new Set(prev).add(lec.moduleId));
    }
  }, [selectedLecture, curriculum.lectures]);

  useEffect(() => {
    if (activeTab === 'lecture') {
      activeItemRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selectedLecture, activeTab]);

  const totalWatched = useMemo(
    () => curriculum.lectures.filter((l) => state.lectures[String(l.order)]?.watched).length,
    [curriculum.lectures, state.lectures],
  );

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    return curriculum.modules.map((mod) => {
      const allInMod = curriculum.lectures.filter((l) => l.moduleId === mod.id);
      const watchedInMod = allInMod.filter((l) => state.lectures[String(l.order)]?.watched).length;
      const filtered = allInMod.filter((l) => {
        const ls = state.lectures[String(l.order)];
        if (filter === 'unwatched' && ls?.watched) return false;
        if (filter === 'bookmarked' && !ls?.bookmarked) return false;
        if (q) {
          const hay = `${l.order} ${l.shortTitle} ${l.title} ${l.problems.map((p) => p.title).join(' ')}`.toLowerCase();
          return hay.includes(q);
        }
        return true;
      });
      return { mod, allInMod, watchedInMod, filtered };
    });
  }, [curriculum, state.lectures, search, filter]);

  const toggleMod = (id: string) => {
    setExpandedModules((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const pct = Math.round((totalWatched / curriculum.lectures.length) * 100);

  const content = (
    <aside className="flex flex-col h-full w-full bg-[var(--surface)] border-r border-[var(--border)] select-none">
      <div className="px-4 pt-4 pb-3 border-b border-[var(--border)] space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <img
                src="/icon-192.png"
                alt="big-O"
                className="w-7 h-7 rounded-lg shadow-sm border border-white/10"
              />
              <span className="font-semibold text-[15px] tracking-tight font-mono">
                big-<span className="text-[#ff4f00]">O</span>
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-faint)] mt-0.5">
              Apna College · C++ DSA (144)
            </p>
          </div>
          <button
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-md hover:bg-[var(--surface-elevated)] text-[var(--text-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] tabular-nums">
            <span className="text-[var(--text-muted)]">Course progress</span>
            <span className="font-mono font-medium text-[var(--accent)]">
              {totalWatched}/{curriculum.lectures.length} ({pct}%)
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-[var(--surface-elevated)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--text-faint)] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search lectures or problems..."
            className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-md bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--text)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div className="flex gap-1">
          {([
            { id: 'all', label: 'All' },
            { id: 'unwatched', label: 'To watch' },
            { id: 'bookmarked', label: 'Saved' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`flex-1 text-[11px] py-1 rounded-md cursor-pointer transition-colors ${
                filter === tab.id
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                  : 'text-[var(--text-muted)] hover:bg-[var(--surface-elevated)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
        {grouped.map(({ mod, allInMod, watchedInMod, filtered }) => {
          if (filtered.length === 0 && (search || filter !== 'all')) return null;
          const isOpen = Boolean(search) || filter !== 'all' || expandedModules.has(mod.id);
          const allDone = watchedInMod === allInMod.length;

          return (
            <div key={mod.id} className="rounded-lg overflow-hidden">
              <button
                onClick={() => toggleMod(mod.id)}
                className="w-full flex items-center gap-2 px-2 py-2 text-left rounded-md hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
              >
                {isOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--text-faint)] shrink-0" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-[var(--text-faint)] shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium truncate text-[var(--text)]">{mod.title}</div>
                  <div className="text-[10px] text-[var(--text-faint)] tabular-nums font-mono">
                    L{mod.range[0]}–{mod.range[1]} · {watchedInMod}/{allInMod.length}
                  </div>
                </div>
                {allDone && <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
              </button>

              {isOpen && (
                <div className="pl-3 pr-1 pb-1 space-y-0.5">
                  {filtered.map((lec) => {
                    const ls = state.lectures[String(lec.order)];
                    const isSelected = activeTab === 'lecture' && lec.order === selectedLecture;
                    const solvedCount = lec.problems.filter((p) => {
                      const ps = state.problems[p.id]?.status;
                      return ps === 'solved' || ps === 'revise';
                    }).length;

                    return (
                      <button
                        key={lec.order}
                        ref={isSelected ? activeItemRef : null}
                        onClick={() => {
                          onSelectLecture(lec.order);
                          onCloseMobile();
                        }}
                        className={`w-full flex items-start gap-2 px-2 py-1.5 rounded-md text-left cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[var(--accent-soft)] text-[var(--text)] border border-[var(--accent)]/30'
                            : 'hover:bg-[var(--surface-elevated)] text-[var(--text-muted)] border border-transparent'
                        }`}
                      >
                        <div className="mt-0.5 shrink-0">
                          {ls?.watched ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                          ) : isSelected ? (
                            <Play className="w-3.5 h-3.5 text-[var(--accent)] fill-current" />
                          ) : (
                            <Circle className="w-3.5 h-3.5 text-[var(--text-faint)]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1">
                            <span className="font-mono text-[10px] text-[var(--text-faint)] shrink-0">
                              {String(lec.order).padStart(2, '0')}
                            </span>
                            <span
                              className={`text-[12px] leading-snug truncate ${
                                isSelected ? 'font-medium text-[var(--text)]' : ''
                              }`}
                            >
                              {lec.shortTitle}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-[10px] text-[var(--text-faint)] font-mono tabular-nums">
                            <span>{lec.duration}</span>
                            {!lec.isMeta && (
                              <span className={solvedCount === lec.problems.length ? 'text-[var(--accent)]' : ''}>
                                {solvedCount}/{lec.problems.length} Qs
                              </span>
                            )}
                            {lec.isMeta && (
                              <span className="uppercase text-[9px] px-1 rounded bg-[var(--surface-elevated)]">
                                {lec.metaType}
                              </span>
                            )}
                            {ls?.bookmarked && <Bookmark className="w-2.5 h-2.5 text-amber-400 fill-current ml-auto" />}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block w-[290px] xl:w-[310px] shrink-0 h-full">{content}</div>
      {openMobile && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[300px] max-w-[85vw] h-full shadow-2xl">{content}</div>
          <div className="flex-1 bg-black/50 backdrop-blur-[1px]" onClick={onCloseMobile} />
        </div>
      )}
    </>
  );
}
